"""Spending boundaries, amounts and comparisons."""
from datetime import date, timedelta

import pytest
from rest_framework.test import APIClient

from analytics.models import SpendingCategory, SpendingEntry


@pytest.mark.django_db
def test_empty_month_keeps_prior_spend_and_rejects_reversed_dates(user) -> None:
    client = APIClient()
    client.force_authenticate(user)
    category = SpendingCategory.objects.create(user=user, name="Food")
    SpendingEntry.objects.create(category=category, amount="12.50", date="2024-02-29")
    url = "/api/analytics/spending/report/"
    report = client.get(url, {"start": "2024-03-01", "end": "2024-03-31"}).data
    assert report["prior_period_total"] == 12.50
    assert report["change_percent"] == -100
    assert client.get(url, {"start": "2024-03-01", "end": "2024-02-29"}).status_code == 400


@pytest.mark.django_db
def test_budget_and_trends_exclude_future_entries_and_respect_zero_limit(user) -> None:
    client = APIClient()
    client.force_authenticate(user)
    category = SpendingCategory.objects.create(user=user, name="Food", budget_limit=0)
    today = date.today()
    SpendingEntry.objects.create(category=category, amount="0.10", date=today)
    SpendingEntry.objects.create(category=category, amount="0.20", date=today)
    SpendingEntry.objects.create(category=category, amount=90, date=today + timedelta(days=1))
    base = "/api/analytics/spending/"
    budget = client.get(base + "budget-summary/").data["categories"][0]
    assert budget["budget_limit"] == 0
    assert budget["spent"] == 0.30
    assert budget["remaining"] == -0.30
    assert budget["percentage_used"] is None
    assert budget["over_budget"]
    assert client.get(base + "breakdown/").data["total"] == 0.30
    assert client.get(base + "trends/").data["rolling_7d"][-1]["date"] == str(today)


@pytest.mark.django_db
def test_demo_fixture_matches_reports_budgets_and_csv(monkeypatch: pytest.MonkeyPatch) -> None:
    import csv
    from decimal import Decimal

    from django.contrib.auth.models import User
    from django.core.management import call_command

    class NovemberEnd(date):
        @classmethod
        def today(cls) -> date:
            return cls(2025, 11, 30)

    monkeypatch.setattr("analytics.views.date", NovemberEnd)
    monkeypatch.setattr("analytics.processors.date", NovemberEnd)
    call_command("loaddata", "fixtures/demo_data.json", verbosity=0)
    client = APIClient()
    client.force_authenticate(User.objects.get(pk=1))
    base = "/api/analytics/spending/"
    report = client.get(base + "report/").json()
    breakdown = client.get(base + "breakdown/", {"period": "1M"}).json()
    budgets = client.get(base + "budget-summary/").json()["categories"]
    expenses = client.get(base + "export/").content.decode()
    rows = list(csv.DictReader(expenses.splitlines()))

    expected = {
        "Food": 154.25, "Transport": 226.50, "Entertainment": 60.99,
        "Utilities": 150.40, "Shopping": 209.98,
    }
    assert report["total"] == breakdown["total"] == 802.12
    assert {r["category"]: r["total"] for r in report["categories"]} == expected
    assert {r["category"]: r["amount"] for r in breakdown["categories"]} == expected
    assert {r["name"]: r["spent"] for r in budgets} == expected
    for budget in budgets:
        name = budget["name"]
        spent = sum(Decimal(r["Amount"]) for r in rows if r["Category"] == name)
        limit = Decimal(str(budget["budget_limit"]))
        assert spent == Decimal(str(expected[name]))
        assert Decimal(str(budget["remaining"])) == limit - spent
        assert budget["over_budget"] == (name == "Transport")

    portfolio = client.get("/api/portfolios/1/").json()
    assert portfolio["total_value"] == 21188.13
    assert portfolio["total_gain"] == -3316.57
    lines = client.get("/api/portfolio/export/").content.decode().splitlines()
    holdings = list(csv.DictReader(lines[1:lines.index("")]))
    assert sum(Decimal(h["Market Value"]) for h in holdings) == Decimal("21188.13")
    assert sum(Decimal(h["Gain/Loss"]) for h in holdings) == Decimal("-3316.57")
