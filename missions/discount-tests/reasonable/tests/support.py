"""Shared test helpers."""
from decimal import Decimal


def money(text):
    """A Decimal amount from its string form."""
    if not isinstance(text, str):
        raise TypeError("money() takes a string so amounts are exact")
    return Decimal(text)


class Case:
    """A named record; keyword fields become attributes."""

    def __init__(self, id, **fields):
        self.id = id
        self.__dict__.update(fields)

    def __repr__(self):
        return "Case(%s)" % self.id
