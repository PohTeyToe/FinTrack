"""Pandas data processing pipelines for portfolio analytics.

Stored positions supply the current balances. Historical prices supply the
comparison series for the same quantities.
"""
import logging
from decimal import Decimal
from typing import Any

import pandas as pd

from .models import Holding, cents

logger = logging.getLogger(__name__)

_YF_PERIOD_MAP = {"1W": "5d", "1M": "1mo", "3M": "3mo", "1Y": "1y", "ALL": "5y"}


def _fetch_historical_prices(
    symbols: list[str], period: str
) -> pd.DataFrame | None:
    """Fetch historical closing prices from yfinance.

    Returns a DataFrame indexed by date with one column per symbol,
    or None if the download fails.
    """
    yf_period = _YF_PERIOD_MAP.get(period, "1mo")
    try:
        import yfinance as yf

        data = yf.download(
            tickers=symbols,
            period=yf_period,
            progress=False,
            threads=True,
        )
        if data.empty:
            return None

        # yf.download returns MultiIndex columns for multiple tickers
        if isinstance(data.columns, pd.MultiIndex):
            closes = data["Close"]
        else:
            # Single ticker -- column is just 'Close'
            closes = data[["Close"]].rename(columns={"Close": symbols[0]})

        closes = closes.dropna(how="all")
        if closes.empty:
            return None
        return closes
    except Exception:
        logger.warning("yfinance download failed for %s", symbols, exc_info=True)
        return None


def calculate_portfolio_returns(
    portfolio_id: int, period: str = "1M"
) -> dict[str, Any]:
    """Calculate portfolio return metrics over a given period.

    Fetches real historical closing prices from yfinance for each
    holding, computes a weighted portfolio value per day, and derives
    return metrics from the actual price history.

    Args:
        portfolio_id: Primary key of the portfolio.
        period: Time window -- one of 1W, 1M, 3M, 1Y, ALL.

    Returns:
        Dictionary with return metrics and a time-series of values.

    Raises:
        ValueError: If period is not a recognised time window.
    """
    if period not in _YF_PERIOD_MAP:
        raise ValueError(
            f"Invalid period '{period}'. Must be one of {sorted(_YF_PERIOD_MAP)}."
        )

    holdings = list(Holding.objects.filter(portfolio_id=portfolio_id, shares__gt=0))
    total_value = sum(h.market_value for h in holdings)
    total_cost = sum(h.total_cost for h in holdings)
    total_gain = total_value - total_cost
    result = {
        "total_value": float(total_value),
        "total_cost": float(total_cost),
        "total_gain": float(total_gain),
        "total_gain_percent": float(cents(total_gain * 100 / total_cost)) if total_cost else 0,
        "holdings": [
            {
                "symbol": h.symbol,
                "market_value": float(h.market_value),
                "gain_loss": float(h.gain_loss),
                "gain_loss_pct": h.gain_loss_percent,
            }
            for h in holdings
        ],
        "daily_change": None,
        "period_return": None,
        "period_start": None,
        "period_end": None,
        "time_series": [],
        "data_source": "unavailable",
    }
    if not holdings:
        return result

    # A partial download must never look like the return of the whole portfolio.
    # Compare only dates with a close for every position, without inventing prices.
    symbols = [h.symbol for h in holdings]
    closes = _fetch_historical_prices(symbols, period)
    if closes is None:
        return result
    complete = closes.reindex(columns=symbols).dropna().sort_index()
    if complete.empty:
        return result

    shares = [h.shares for h in holdings]
    values = [
        sum(cents(quantity * Decimal(str(price))) for quantity, price in zip(shares, row))
        for row in complete.itertuples(index=False, name=None)
    ]
    result["data_source"] = "yfinance"
    result["time_series"] = [
        {"date": day.strftime("%Y-%m-%d"), "value": float(value)}
        for day, value in zip(complete.index, values)
    ]
    if len(values) >= 2:
        result["daily_change"] = float(values[-1] - values[-2])
        if values[0] > 0:
            result["period_return"] = float(cents((values[-1] - values[0]) * 100 / values[0]))
            # A young position can leave far fewer days than the period asked for.
            result["period_start"] = result["time_series"][0]["date"]
            result["period_end"] = result["time_series"][-1]["date"]
    return result


def portfolio_allocation_analysis(portfolio_id: int) -> dict[str, Any]:
    """Analyse sector allocation and diversification metrics.

    Groups holdings by sector, computes percentage weights, and
    calculates a Herfindahl-Hirschman Index for concentration.

    Args:
        portfolio_id: Primary key of the portfolio.

    Returns:
        Dictionary with sector breakdown and diversification score.
    """
    holdings = Holding.objects.filter(portfolio_id=portfolio_id, shares__gt=0)
    df = pd.DataFrame([
        {"sector": h.sector, "symbol": h.symbol, "market_value": int(h.market_value * 100)}
        for h in holdings
    ])
    if df.empty:
        return {"sectors": [], "hhi": 0, "diversification_score": 0}

    total = df["market_value"].sum()
    if total == 0:
        return {"sectors": [], "hhi": 0, "diversification_score": 0}

    sector_df = (
        df.groupby("sector")
        .agg(
            value=("market_value", "sum"),
            count=("symbol", "count"),
            symbols=("symbol", list),
        )
        .reset_index()
    )
    sector_df["percentage"] = (sector_df["value"] / total) * 100

    # Herfindahl-Hirschman Index (lower = more diversified)
    hhi = float((sector_df["percentage"] ** 2).sum())
    max_hhi = 10000  # single sector
    diversification = max(0, (1 - hhi / max_hhi)) * 100

    sectors = sector_df.sort_values("value", ascending=False).to_dict(
        orient="records"
    )
    for s in sectors:
        s["value"] = s["value"] / 100
        s["percentage"] = round(s["percentage"], 2)

    return {
        "sectors": sectors,
        "hhi": round(hhi, 2),
        "diversification_score": round(diversification, 2),
    }
