import unittest
from decimal import Decimal

from pricing.discounts import Coupon, apply_coupons, fixed_off, percentage_off, tier_percent


class PercentageOffTest(unittest.TestCase):
    def test_simple_percentage(self):
        self.assertEqual(percentage_off(Decimal("80.00"), 10), Decimal("8.00"))

    def test_rounds_half_to_even(self):
        self.assertEqual(percentage_off(Decimal("0.25"), 10), Decimal("0.02"))

    def test_rejects_out_of_range(self):
        with self.assertRaises(ValueError):
            percentage_off(Decimal("10.00"), 150)


class FixedOffTest(unittest.TestCase):
    def test_caps_at_amount(self):
        self.assertEqual(fixed_off(Decimal("3.00"), Decimal("5.00")), Decimal("3.00"))


class TierTest(unittest.TestCase):
    tiers = {Decimal("100"): 5, Decimal("500"): 10}

    def test_threshold_is_inclusive(self):
        self.assertEqual(tier_percent(Decimal("100"), self.tiers), 5)

    def test_highest_tier(self):
        self.assertEqual(tier_percent(Decimal("600"), self.tiers), 10)


class CouponTest(unittest.TestCase):
    def test_only_largest_percent(self):
        coupons = [Coupon("A", "percent", Decimal("10")), Coupon("B", "percent", Decimal("20"))]
        self.assertEqual(apply_coupons(Decimal("100.00"), coupons), Decimal("80.00"))

    def test_percent_applied_before_fixed(self):
        coupons = [Coupon("A", "fixed", Decimal("10.00")), Coupon("B", "percent", Decimal("10"))]
        self.assertEqual(apply_coupons(Decimal("100.00"), coupons), Decimal("80.00"))

    def test_minimum_subtotal(self):
        coupons = [Coupon("A", "fixed", Decimal("10.00"), min_subtotal=Decimal("50.00"))]
        self.assertEqual(apply_coupons(Decimal("40.00"), coupons), Decimal("40.00"))


if __name__ == "__main__":
    unittest.main()
