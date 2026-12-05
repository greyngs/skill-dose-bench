import unittest

from pricing.discounts import Coupon, apply_coupons, fixed_off, percentage_off, tier_percent
from tests.support import Case, money

PERCENTAGE_CASES = [
    Case(id="ten_percent", amount=money("80.00"), percent=10, expected=money("8.00")),
    Case(id="zero_percent", amount=money("80.00"), percent=0, expected=money("0.00")),
    Case(id="full_price", amount=money("80.00"), percent=100, expected=money("80.00")),
    Case(id="half_cent_above_even", amount=money("0.25"), percent=10, expected=money("0.02")),
    Case(id="half_cent_above_odd", amount=money("0.35"), percent=10, expected=money("0.04")),
]

TIERS = {money("100.00"): 5, money("500.00"): 10}
TIER_CASES = [
    Case(id="below_first_tier", subtotal=money("99.99"), expected=0),
    Case(id="at_first_tier", subtotal=money("100.00"), expected=5),
    Case(id="between_tiers", subtotal=money("250.00"), expected=5),
    Case(id="at_top_tier", subtotal=money("500.00"), expected=10),
]

CASES = [
    Case(id="no_coupons", subtotal=money("50.00"), coupons=[], expected=money("50.00")),
    Case(id="largest_percent_only",
         subtotal=money("100.00"),
         coupons=[Coupon("A", "percent", money("10")), Coupon("B", "percent", money("20"))],
         expected=money("80.00")),
    Case(id="fixed_coupons_stack",
         subtotal=money("100.00"),
         coupons=[Coupon("A", "fixed", money("5.00")), Coupon("B", "fixed", money("7.50"))],
         expected=money("87.50")),
    Case(id="percent_before_fixed",
         subtotal=money("100.00"),
         coupons=[Coupon("A", "fixed", money("10.00")), Coupon("B", "percent", money("10"))],
         expected=money("80.00")),
    Case(id="min_subtotal_not_met",
         subtotal=money("40.00"),
         coupons=[Coupon("A", "fixed", money("10.00"), min_subtotal=money("50.00"))],
         expected=money("40.00")),
    Case(id="never_below_zero",
         subtotal=money("8.00"),
         coupons=[Coupon("A", "fixed", money("10.00"))],
         expected=money("0.00")),
]


class PercentageOffTest(unittest.TestCase):
    def test_percentage_off__returns_rounded_discount(self):
        for case in PERCENTAGE_CASES:
            with self.subTest(case.id):
                self.assertEqual(percentage_off(case.amount, case.percent), case.expected)

    def test_percentage_off__rejects_percent_out_of_range(self):
        for percent in (-1, 101):
            with self.subTest(percent):
                with self.assertRaises(ValueError):
                    percentage_off(money("10.00"), percent)


class FixedOffTest(unittest.TestCase):
    def test_fixed_off__caps_at_amount(self):
        self.assertEqual(fixed_off(money("3.00"), money("5.00")), money("3.00"))

    def test_fixed_off__rejects_negative_amount(self):
        with self.assertRaises(ValueError):
            fixed_off(money("3.00"), money("-1.00"))


class TierPercentTest(unittest.TestCase):
    def test_tier_percent__picks_highest_tier_reached(self):
        for case in TIER_CASES:
            with self.subTest(case.id):
                self.assertEqual(tier_percent(case.subtotal, TIERS), case.expected)


class ApplyCouponsTest(unittest.TestCase):
    def test_apply_coupons__follows_stacking_rules(self):
        for case in CASES:
            with self.subTest(case.id):
                self.assertEqual(apply_coupons(case.subtotal, case.coupons), case.expected)


if __name__ == "__main__":
    unittest.main()
