# Analytics API views -- spending breakdown and trend endpoints
"""API views for spending analytics."""
from datetime import date
from decimal import Decimal, ROUND_HALF_UP

from django.db.models import Q, Sum
from rest_framework import status, viewsets
from rest_framework.decorators import action, api_view
from rest_framework.request import Request
from rest_framework.response import Response

from .models import SpendingCategory, SpendingEntry
from .processors import analyze_spending_patterns, detect_trends, generate_spending_report
from .serializers import SpendingCategorySerializer, SpendingEntrySerializer


class SpendingCategoryViewSet(viewsets.ModelViewSet):
    """ViewSet for spending category CRUD."""

    serializer_class = SpendingCategorySerializer

    def get_queryset(self):
        return SpendingCategory.objects.filter(user=self.request.user)

    def perform_create(self, serializer) -> None:
        serializer.save(user=self.request.user)


class SpendingEntryViewSet(viewsets.ModelViewSet):
    """ViewSet for spending entry CRUD."""

    serializer_class = SpendingEntrySerializer

    def get_queryset(self):
        return SpendingEntry.objects.filter(
            category__user=self.request.user
        ).select_related("category")


class SpendingAnalyticsViewSet(viewsets.ViewSet):
    """Analytics endpoints powered by pandas data processing."""

    @action(detail=False, methods=["get"], url_path="breakdown")
    def spending_breakdown(self, request: Request) -> Response:
        """Get spending breakdown by category.

        Returns category totals, percentages, monthly trends,
        and anomaly detection results.
        """
        period = request.query_params.get("period", "3M")
        result = analyze_spending_patterns(request.user.id, period)
        return Response(result)

    @action(detail=False, methods=["get"], url_path="trends")
    def spending_trends(self, request: Request) -> Response:
        """Get spending trend analysis.

        Returns rolling averages, trend direction, and slope
        computed via linear regression on daily spending.
        """
        result = detect_trends(request.user.id)
        return Response(result)

    @action(detail=False, methods=["get"], url_path="report")
    def spending_report(self, request: Request) -> Response:
        """Generate a spending report.

        Query params: start (YYYY-MM-DD), end (YYYY-MM-DD).
        Defaults to the current month.
        """
        today = date.today()
        start_str = request.query_params.get("start")
        end_str = request.query_params.get("end")

        try:
            start = date.fromisoformat(start_str) if start_str else today.replace(day=1)
            end = date.fromisoformat(end_str) if end_str else today
        except ValueError:
            return Response(
                {"error": "Invalid date format. Use YYYY-MM-DD."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if end < start:
            return Response(
                {"error": "End must be on or after start."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        result = generate_spending_report(request.user.id, start, end)
        return Response(result)


@api_view(["GET"])
def budget_summary(request: Request) -> Response:
    """Return categories with budget limits vs actual spending this month.

    Each category includes its budget_limit, total spent this month,
    remaining budget, and whether the budget has been exceeded.
    """
    today = date.today()
    month_start = today.replace(day=1)

    categories = SpendingCategory.objects.filter(user=request.user).annotate(
        month_spent=Sum("entries__amount", filter=Q(entries__date__range=(month_start, today)))
    ).order_by("name")
    results = []
    for cat in categories:
        spent = cat.month_spent or Decimal(0)
        budget = cat.budget_limit
        percentage = None
        if budget is not None and budget > 0:
            percentage = (spent * 100 / budget).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

        results.append({
            "id": cat.id,
            "name": cat.name,
            "color": cat.color,
            "budget_limit": float(budget) if budget is not None else None,
            "spent": float(spent),
            "remaining": float(budget - spent) if budget is not None else None,
            "percentage_used": float(percentage) if percentage is not None else None,
            "over_budget": budget is not None and spent > budget,
        })

    return Response({
        "month": today.strftime("%Y-%m"),
        "categories": results,
    })
