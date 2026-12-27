"""Tests for portfolio API views."""
from decimal import Decimal

import pytest
from django.contrib.auth.models import User
from rest_framework.test import APIClient

from portfolio.models import Holding, Portfolio, Transaction


@pytest.mark.django_db
class TestPortfolioViewSet:
    def setup_method(self):
        self.user = User.objects.create_user("testuser", password="testpass")
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_list_portfolios(self):
        Portfolio.objects.create(name="P1", user=self.user)
        Portfolio.objects.create(name="P2", user=self.user)
        response = self.client.get("/api/portfolios/")
        assert response.status_code == 200
        assert len(response.data["results"]) == 2

    def test_create_portfolio(self):
        response = self.client.post(
            "/api/portfolios/", {"name": "New"}, format="json",
        )
        assert response.status_code == 201

    def test_retrieve_portfolio(self):
        p = Portfolio.objects.create(name="Test", user=self.user)
        response = self.client.get(f"/api/portfolios/{p.id}/")
        assert response.status_code == 200

    def test_delete_portfolio(self):
        p = Portfolio.objects.create(name="Del", user=self.user)
        response = self.client.delete(f"/api/portfolios/{p.id}/")
        assert response.status_code == 204

    def test_portfolio_isolation(self):
        other = User.objects.create_user("other", password="pass")
        Portfolio.objects.create(name="Other", user=other)
        response = self.client.get("/api/portfolios/")
        assert len(response.data["results"]) == 0


@pytest.mark.django_db
class TestHoldingsEndpoint:
    def setup_method(self):
        self.user = User.objects.create_user("testuser", password="testpass")
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.portfolio = Portfolio.objects.create(name="Test", user=self.user)

    def test_list_holdings(self):
        Holding.objects.create(
            portfolio=self.portfolio, symbol="AAPL",
            shares=Decimal("10"), avg_cost=Decimal("150"),
            current_price=Decimal("175"),
        )
        response = self.client.get(f"/api/portfolios/{self.portfolio.id}/holdings/")
        assert response.status_code == 200

    def test_create_holding(self):
        response = self.client.post(
            f"/api/portfolios/{self.portfolio.id}/holdings/",
            {"symbol": "MSFT", "shares": 5, "avg_cost": 300},
            format="json",
        )
        assert response.status_code == 201

    def test_symbol_uppercased(self):
        self.client.post(
            f"/api/portfolios/{self.portfolio.id}/holdings/",
            {"symbol": "aapl", "shares": 5, "avg_cost": 150},
            format="json",
        )
        assert Holding.objects.filter(symbol="AAPL").exists()


@pytest.mark.django_db
class TestParentOwnership:
    """Holdings and transactions may only point at the caller's own rows."""

    def setup_method(self):
        self.user = User.objects.create_user("testuser", password="testpass")
        other = User.objects.create_user("other", password="pass")
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.portfolio = Portfolio.objects.create(name="Mine", user=self.user)
        self.other_portfolio = Portfolio.objects.create(name="Other", user=other)
        self.holding = self._holding(self.portfolio)
        self.other_holding = self._holding(self.other_portfolio)
        self.trade = {"type": "BUY", "shares": 1, "price": 150, "date": "2025-11-03"}

    def _holding(self, portfolio):
        return Holding.objects.create(
            portfolio=portfolio, symbol="AAPL",
            shares=Decimal("10"), avg_cost=Decimal("150"),
        )

    def test_create_holding_in_own_portfolio(self):
        body = {"portfolio": self.portfolio.id, "symbol": "MSFT", "shares": 5, "avg_cost": 300}
        response = self.client.post("/api/holdings/", body, format="json")
        assert response.status_code == 201

    def test_other_portfolio_looks_like_a_missing_one(self):
        body = {"symbol": "MSFT", "shares": 5, "avg_cost": 300}
        for pk in (self.other_portfolio.id, 999999):
            response = self.client.post("/api/holdings/", {**body, "portfolio": pk}, format="json")
            assert response.status_code == 400
            assert response.data == {"portfolio": [f'Invalid pk "{pk}" - object does not exist.']}
        assert self.other_portfolio.holdings.count() == 1

    def test_cannot_move_holding_to_other_portfolio(self):
        url = f"/api/holdings/{self.holding.id}/"
        body = {"portfolio": self.other_portfolio.id, "symbol": "MSFT", "shares": 5, "avg_cost": 300}
        assert self.client.put(url, body, format="json").status_code == 400
        assert self.client.patch(url, body, format="json").status_code == 400
        self.holding.refresh_from_db()
        assert self.holding.portfolio_id == self.portfolio.id

    def test_create_transaction_on_own_holding(self):
        body = {**self.trade, "holding": self.holding.id}
        response = self.client.post("/api/transactions/", body, format="json")
        assert response.status_code == 201
        response = self.client.post(
            f"/api/portfolios/{self.portfolio.id}/transactions/", body, format="json",
        )
        assert response.status_code == 201

    def test_other_holding_looks_like_a_missing_one(self):
        for pk in (self.other_holding.id, 999999):
            response = self.client.post("/api/transactions/", {**self.trade, "holding": pk}, format="json")
            assert response.status_code == 400
            assert response.data == {"holding": [f'Invalid pk "{pk}" - object does not exist.']}
        assert self.other_holding.transactions.count() == 0

    def test_cannot_move_transaction_to_other_holding(self):
        trade = Transaction.objects.create(holding=self.holding, **self.trade)
        url = f"/api/transactions/{trade.id}/"
        body = {**self.trade, "holding": self.other_holding.id}
        assert self.client.put(url, body, format="json").status_code == 400
        assert self.client.patch(url, body, format="json").status_code == 400
        trade.refresh_from_db()
        assert trade.holding_id == self.holding.id


@pytest.mark.django_db
@pytest.mark.usefixtures("sample_market")
class TestMarketDataEndpoint:
    def setup_method(self):
        self.user = User.objects.create_user("testuser", password="testpass")
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_get_quote(self):
        response = self.client.get("/api/market/AAPL/")
        assert response.data["change_percent"] == 1.0
        assert response.status_code == 200

    def test_get_quote_unknown(self):
        response = self.client.get("/api/market/ZZZZZ/")
        assert response.status_code == 404

    def test_get_history(self):
        response = self.client.get("/api/market/AAPL/history/")
        assert [item["close"] for item in response.data] == [100, 101]
        assert response.status_code == 200
