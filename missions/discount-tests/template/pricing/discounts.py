"""Discounts applied to a basket subtotal.

Amounts are Decimal values in the shop currency. Every discount is rounded to the cent with banker's rounding
(half to even), and no discount ever takes a total below zero.
"""
from dataclasses import dataclass
from decimal import ROUND_HALF_EVEN, Decimal

CENT = Decimal("0.01")
ZERO = Decimal("0")


def round_money(value):
    return value.quantize(CENT, rounding=ROUND_HALF_EVEN)


def percentage_off(amount, percent):
    """The discount for `percent` percent off `amount` (0 to 100)."""
    if percent < 0 or percent > 100:
        raise ValueError("percent must be between 0 and 100")
    return round_money(amount * Decimal(percent) / 100)


def fixed_off(amount, off):
    """The discount for a fixed amount off, capped at the amount itself."""
    if off < 0:
        raise ValueError("fixed discount cannot be negative")
    return min(off, amount)


def tier_percent(subtotal, tiers):
    """Percent off for volume tiers: `tiers` maps a minimum subtotal to a percent; the highest tier reached wins."""
    percent = 0
    for threshold in sorted(tiers):
        if subtotal >= threshold:
            percent = tiers[threshold]
    return percent


@dataclass(frozen=True)
class Coupon:
    code: str
    kind: str  # "percent" or "fixed"
    value: Decimal
    min_subtotal: Decimal = ZERO


def apply_coupons(subtotal, coupons):
    """Total after coupons.

    Stacking rules: only the largest percentage coupon applies; all fixed coupons stack; the percentage is taken
    before the fixed amounts; a coupon whose min_subtotal is not met is ignored; the total never goes below zero.
    """
    eligible = [c for c in coupons if subtotal >= c.min_subtotal]
    percents = [c.value for c in eligible if c.kind == "percent"]
    total = subtotal
    if percents:
        total -= percentage_off(total, max(percents))
    for coupon in eligible:
        if coupon.kind == "fixed":
            total -= fixed_off(total, coupon.value)
    return max(total, ZERO)
