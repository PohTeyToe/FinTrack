"""DRF serializers for portfolio resources."""
from rest_framework import serializers

from .models import Holding, Portfolio, Transaction


class OwnPortfolioField(serializers.PrimaryKeyRelatedField):
    """Portfolio id, limited to the requesting user's portfolios."""

    def get_queryset(self):
        return Portfolio.objects.filter(user=self.context["request"].user)


class OwnHoldingField(serializers.PrimaryKeyRelatedField):
    """Holding id, limited to the requesting user's holdings."""

    def get_queryset(self):
        return Holding.objects.filter(portfolio__user=self.context["request"].user)


class TransactionSerializer(serializers.ModelSerializer):
    """Serializer for buy/sell/dividend transactions."""

    holding = OwnHoldingField()
    total_amount = serializers.ReadOnlyField()

    class Meta:
        model = Transaction
        fields = [
            "id",
            "holding",
            "type",
            "shares",
            "price",
            "fees",
            "date",
            "notes",
            "total_amount",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    # TODO: add proper error messages for validation failures
    def validate_shares(self, value: float) -> float:
        if value <= 0:
            raise serializers.ValidationError("Shares must be greater than zero.")
        return value

    def validate_price(self, value: float) -> float:
        if value <= 0:
            raise serializers.ValidationError("Price must be greater than zero.")
        return value


class HoldingSerializer(serializers.ModelSerializer):
    """Serializer for stock holdings with computed fields."""

    portfolio = OwnPortfolioField()
    market_value = serializers.ReadOnlyField()
    total_cost = serializers.ReadOnlyField()
    gain_loss = serializers.ReadOnlyField()
    gain_loss_percent = serializers.ReadOnlyField()
    transactions = TransactionSerializer(many=True, read_only=True)

    class Meta:
        model = Holding
        fields = [
            "id",
            "portfolio",
            "symbol",
            "name",
            "shares",
            "avg_cost",
            "current_price",
            "sector",
            "market_value",
            "total_cost",
            "gain_loss",
            "gain_loss_percent",
            "transactions",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_symbol(self, value: str) -> str:
        return value.upper().strip()

    def validate_shares(self, value: float) -> float:
        if value <= 0:
            raise serializers.ValidationError("Shares must be greater than zero.")
        return value


class HoldingCreateSerializer(serializers.ModelSerializer):
    """Simplified serializer for creating holdings."""

    class Meta:
        model = Holding
        fields = ["symbol", "name", "shares", "avg_cost", "sector"]

    validate_symbol = HoldingSerializer.validate_symbol
    validate_shares = HoldingSerializer.validate_shares


class PortfolioSerializer(serializers.ModelSerializer):
    """Serializer for portfolios with nested holdings."""

    holdings = HoldingSerializer(many=True, read_only=True)
    total_value = serializers.SerializerMethodField()
    total_gain = serializers.SerializerMethodField()

    class Meta:
        model = Portfolio
        fields = [
            "id",
            "name",
            "description",
            "holdings",
            "total_value",
            "total_gain",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "user", "created_at", "updated_at"]

    def get_total_value(self, obj: Portfolio) -> float:
        """Sum of all holding market values."""
        return float(sum(h.market_value for h in obj.holdings.all()))

    def get_total_gain(self, obj: Portfolio) -> float:
        """Sum of all holding gains/losses."""
        return float(sum(h.gain_loss for h in obj.holdings.all()))


class PortfolioListSerializer(serializers.ModelSerializer):
    """Lightweight serializer for portfolio list view."""

    holdings_count = serializers.SerializerMethodField()
    total_value = serializers.SerializerMethodField()

    class Meta:
        model = Portfolio
        fields = [
            "id",
            "name",
            "description",
            "holdings_count",
            "total_value",
            "created_at",
        ]

    def get_holdings_count(self, obj: Portfolio) -> int:
        return obj.holdings.count()

    def get_total_value(self, obj: Portfolio) -> float:
        return float(sum(h.market_value for h in obj.holdings.all()))
