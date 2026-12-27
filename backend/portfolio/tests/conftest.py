"""Offline market data for the tests that exercise the provider adapter."""
import sys
from types import SimpleNamespace

import pandas as pd
import pytest


@pytest.fixture
def sample_market(monkeypatch: pytest.MonkeyPatch) -> None:
    def download(tickers: list[str], period: str, **kwargs: object) -> pd.DataFrame:
        days = {"1mo": 3, "1y": 252}[period]
        return pd.DataFrame(
            {("Close", symbol): range(100, 100 + days) for symbol in tickers},
            index=pd.bdate_range("2025-01-02", periods=days),
        )

    def ticker(symbol: str) -> SimpleNamespace:
        def history(period: str) -> pd.DataFrame:
            if symbol != "AAPL":
                return pd.DataFrame()
            return pd.DataFrame(
                {
                    "Open": [99, 100], "Close": [100, 101], "High": [101, 102],
                    "Low": [98, 99], "Volume": [1000, 2000],
                },
                index=pd.bdate_range("2025-01-02", periods=2),
            )

        return SimpleNamespace(fast_info={}, history=history)

    monkeypatch.setitem(sys.modules, "yfinance", SimpleNamespace(download=download, Ticker=ticker))
    monkeypatch.setattr("portfolio.api_clients._cache", {})
