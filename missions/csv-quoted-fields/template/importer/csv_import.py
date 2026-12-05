"""Supplier CSV import: one header line, then one product per line."""


def parse_line(line):
    """Fields of one CSV line."""
    return line.rstrip("\r\n").split(",")


def import_products(text):
    """Products as dicts keyed by the header fields. Blank lines are skipped."""
    lines = [line for line in text.splitlines() if line.strip()]
    if not lines:
        return []
    header = parse_line(lines[0])
    products = []
    for number, line in enumerate(lines[1:], start=2):
        fields = parse_line(line)
        if len(fields) != len(header):
            raise ValueError("line %d has %d fields, expected %d" % (number, len(fields), len(header)))
        products.append(dict(zip(header, fields)))
    return products
