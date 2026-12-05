"""VAT calculation."""
from decimal import ROUND_HALF_EVEN, Decimal

RATES = {"standard": Decimal("0.21"), "reduced": Decimal("0.10"), "zero": Decimal("0")}


def vat(net, rate="standard"):
    """VAT owed on a net amount, rounded to the cent."""
    if rate not in RATES:
        raise ValueError("unknown VAT rate: %s" % rate)
    return (net * RATES[rate]).quantize(Decimal("0.01"), rounding=ROUND_HALF_EVEN)


def gross(net, rate="standard"):
    return net + vat(net, rate)
