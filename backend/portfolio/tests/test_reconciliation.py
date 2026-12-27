"""An independent check across the API, chart and CSV, without a market feed."""
import csv
from decimal import Decimal
from unittest.mock import patch

import pandas as pd
import pytest
from rest_framework.test import APIClient

from portfolio.models import Holding, Portfolio


@pytest.mark.django_db
def test_fractional_shares_reconcile_across_endpoints(user) -> None:
    client = APIClient()
    client.force_authenticate(user)
    portfolio = Portfolio.objects.create(name="Example", user=user)
    for symbol in ("AAA", "BBB"):
        Holding.objects.create(
            portfolio=portfolio, symbol=symbol, shares="0.5",
            avg_cost="150.01", current_price="145.67",
        )
    url = f"/api/portfolios/{portfolio.pk}/"
    prices = pd.DataFrame(
        {"AAA": [142.46, 145.67], "BBB": [142.46, 145.67]},
        index=pd.date_range("2026-01-29", periods=2),
    )
    with patch("portfolio.services._fetch_historical_prices", return_value=prices):
        returns = client.get(url + "returns/").data
    details = client.get(url).data
    export = client.get("/api/portfolio/export/").content.decode()
    rows = list(csv.reader(export.splitlines()))[2:4]
    assert details["total_value"] == returns["total_value"] == 145.68
    assert details["total_gain"] == returns["total_gain"] == -4.34
    assert returns["total_cost"] == 150.02
    assert [p["value"] for p in returns["time_series"]] == [142.46, 145.68]
    assert returns["daily_change"] == 3.22
    assert returns["period_return"] == 2.26
    assert client.get(url + "allocation/").data["sectors"][0]["value"] == 145.68
    assert sum(Decimal(row[5]) for row in rows) == Decimal("145.68")
    assert sum(Decimal(row[6]) for row in rows) == Decimal("-4.34")
    for row, holding in zip(rows, details["holdings"]):
        assert float(row[7]) == holding["gain_loss_percent"] == -2.89


@pytest.mark.django_db
def test_partial_history_does_not_report_a_subset_as_the_portfolio(user) -> None:
    client = APIClient()
    client.force_authenticate(user)
    portfolio = Portfolio.objects.create(name="Example", user=user)
    for symbol in ("AAA", "BBB"):
        Holding.objects.create(
            portfolio=portfolio, symbol=symbol, shares=1, avg_cost=10, current_price=20,
        )
    prices = pd.DataFrame(
        {"AAA": [10, 20]}, index=pd.date_range("2026-01-29", periods=2)
    )
    url = f"/api/portfolios/{portfolio.pk}/returns/"
    with patch("portfolio.services._fetch_historical_prices", return_value=prices):
        result = client.get(url).data
    assert result["total_value"] == 40
    assert result["time_series"] == []
    assert result["data_source"] == "unavailable"
    assert result["period_return"] is None
    assert result["period_start"] is result["period_end"] is None
    assert result["daily_change"] is None

    # BBB is new: only the last two days cover both positions.
    prices = pd.DataFrame(
        {"AAA": [10, 20, 30, 33], "BBB": [None, None, 30, 33]},
        index=pd.date_range("2026-01-29", periods=4),
    )
    with patch("portfolio.services._fetch_historical_prices", return_value=prices):
        result = client.get(url).data
    assert result["period_return"] == 10
    assert (result["period_start"], result["period_end"]) == ("2026-01-31", "2026-02-01")
    assert client.get(url, {"period": "bad"}).status_code == 400


@pytest.mark.django_db
@pytest.mark.parametrize("shares", [-1, 0])
def test_a_holding_needs_shares_whichever_way_it_is_added(user, shares) -> None:
    client = APIClient()
    client.force_authenticate(user)
    portfolio = Portfolio.objects.create(name="Example", user=user)
    holding = {"symbol": "BBB", "name": "B", "shares": shares, "avg_cost": 30}
    nested = client.post(f"/api/portfolios/{portfolio.pk}/holdings/", holding)
    direct = client.post("/api/holdings/", {**holding, "portfolio": portfolio.pk})
    assert (nested.status_code, direct.status_code) == (400, 400)
    assert list(nested.data) == list(direct.data) == ["shares"]
    assert not portfolio.holdings.exists()
