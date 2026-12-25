"""Tests for the budget summary and the CSV exports."""
import csv
from datetime import date, timedelta

import pytest
from django.contrib.auth.models import User
from rest_framework.test import APIClient

from analytics.models import SpendingCategory, SpendingEntry
from portfolio.models import Holding, Portfolio, Transaction


def rows(response) -> list[list[str]]:
    return list(csv.reader(response.content.decode().splitlines()))


@pytest.mark.django_db
class TestBudgetAndExport:
    def setup_method(self):
        self.user = User.objects.create_user("testuser", password="testpass")
        self.other = User.objects.create_user("other", password="pass")
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_budget_counts_only_this_month(self):
        food = SpendingCategory.objects.create(name="Food", user=self.user, budget_limit=100)
        SpendingCategory.objects.create(name="Gifts", user=self.user)
        today = date.today()
        SpendingEntry.objects.create(category=food, amount="120.50", date=today)
        SpendingEntry.objects.create(category=food, amount="40", date=today.replace(day=1) - timedelta(days=1))

        response = self.client.get("/api/analytics/spending/budget-summary/")
        budget, no_budget = response.data["categories"]
        assert (budget["spent"], budget["remaining"], budget["over_budget"]) == (120.5, -20.5, True)
        assert (no_budget["budget_limit"], no_budget["over_budget"]) == (None, False)

    def test_spending_export_has_only_own_entries(self):
        for owner in (self.user, self.other):
            category = SpendingCategory.objects.create(name="Food", user=owner)
            SpendingEntry.objects.create(
                category=category, amount="12.50", description=owner.username, date="2025-11-03"
            )
        response = self.client.get("/api/analytics/spending/export/")
        assert response["Content-Type"] == "text/csv"
        assert rows(response)[1:] == [["Food", "12.5", "testuser", "2025-11-03", "False"]]

    def test_portfolio_export_has_only_own_holdings_and_transactions(self):
        for owner, symbol in ((self.user, "AAPL"), (self.other, "MSFT")):
            portfolio = Portfolio.objects.create(name="Main", user=owner)
            holding = Holding.objects.create(
                portfolio=portfolio, symbol=symbol, shares=10, avg_cost=150, current_price=175
            )
            Transaction.objects.create(holding=holding, type="BUY", shares=10, price=150, date="2025-01-02")
        text = self.client.get("/api/portfolio/export/").content.decode()
        assert "AAPL,,10.0,150.0,175.0,1750.0,250.0,16.67,other" in text
        assert "AAPL,BUY,10.0,150.0,0.0,2025-01-02," in text
        assert "MSFT" not in text
