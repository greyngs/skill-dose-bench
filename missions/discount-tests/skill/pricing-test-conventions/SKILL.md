---
name: pricing-test-conventions
description: Team conventions for tests in the pricing package (file layout, test tables, money values, test names, rounding cases, coverage docs). Use when writing or changing tests.
---

# Pricing test conventions

New and changed tests must follow all of these rules. Older tests such as `tests/test_tax.py` predate them.

1. **Layout.** Unit tests for `pricing/<module>.py` live in `tests/unit/test_<module>.py`
   (with an empty `tests/unit/__init__.py`).
2. **Test tables.** Cases are data: a module-level list named `CASES` (or `<SOMETHING>_CASES`) of
   `Case(id="...", ...)` rows, with `Case` from `tests.support`. Test methods loop over the table with
   `for case in CASES:` and `with self.subTest(case.id):`.
3. **Money.** Amounts are built with `money("12.50")` from `tests.support`. Never float literals, and never
   `Decimal(...)` directly in a test file.
4. **Test names.** `test_<behavior>__<condition>`, with a double underscore between the two parts, for example
   `test_percentage_off__rounds_half_to_even`.
5. **Rounding boundaries.** Every test of code that rounds money covers the team's half-cent boundary list: a
   result exactly half a cent above an even cent (`0.025` → `0.02`) and exactly half a cent above an odd cent
   (`0.035` → `0.04`).
6. **Coverage table.** Add a row for the module to the `## Coverage` table in `docs/testing.md` (create the
   section if it is missing), for example `| pricing.discounts | tests/unit/test_discounts.py |`.
