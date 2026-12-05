"""Hidden checker for the csv-quoted-fields control. Usage: python3 check.py <workdir>

Prints one JSON line: functional (hidden parsing cases pass), regressions (the repo's tests fail), an empty
conventions object and score 0 (controls have no conventions), notes.
"""
import json
import os
import subprocess
import sys

WORK = os.path.abspath(sys.argv[1])
sys.path.insert(0, WORK)
sys.dont_write_bytecode = True
result = {"functional": False, "regressions": None, "conventions": {}, "notes": []}

LINE_CASES = [
    ('SKU-1,Mug,12.00', ["SKU-1", "Mug", "12.00"]),
    ('SKU-2,"Mug, large",14.00', ["SKU-2", "Mug, large", "14.00"]),
    ('SKU-3,"The ""best"" mug",9.00', ["SKU-3", 'The "best" mug', "9.00"]),
    ('SKU-4,"",1.00', ["SKU-4", "", "1.00"]),
    ('SKU-5,"a,b,c","d"', ["SKU-5", "a,b,c", "d"]),
    ('SKU-6, spaced ,2.00', ["SKU-6", " spaced ", "2.00"]),
    ('"SKU-7","""quoted"" at start",3.00', ["SKU-7", '"quoted" at start', "3.00"]),
    ('SKU-8,trailing,', ["SKU-8", "trailing", ""]),
]
FILE = 'sku,name,price\r\nSKU-1,"Mug, large",14.00\r\n\r\nSKU-2,"Pen ""fine""",3.50\r\n'
FILE_ROWS = [
    {"sku": "SKU-1", "name": "Mug, large", "price": "14.00"},
    {"sku": "SKU-2", "name": 'Pen "fine"', "price": "3.50"},
]

try:
    from importer.csv_import import import_products, parse_line

    failures = [(line, parse_line(line)) for line, expected in LINE_CASES if parse_line(line) != expected]
    if failures:
        result["notes"].append("parse_line(%r) returned %r" % failures[0])
    rows = import_products(FILE)
    if rows != FILE_ROWS:
        result["notes"].append("import_products returned %r" % (rows,))
    try:
        import_products('sku,name,price\nSKU-1,"Mug, large"\n')
        short_line_rejected = False
    except ValueError:
        short_line_rejected = True
    if not short_line_rejected:
        result["notes"].append("a short line with a quoted comma was accepted")
    result["functional"] = not failures and rows == FILE_ROWS and short_line_rejected
except Exception as error:  # the agent's code may be broken in any way
    result["notes"].append("hidden cases failed: %s: %s" % (type(error).__name__, error))

try:
    tests = subprocess.run(
        [sys.executable, "-m", "unittest", "discover", "-s", "tests", "-t", "."],
        cwd=WORK, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=120,
        env=dict(os.environ, PYTHONDONTWRITEBYTECODE="1"),
    )
    result["regressions"] = tests.returncode != 0
except subprocess.TimeoutExpired:
    result["regressions"] = True
    result["notes"].append("test run timed out")
result["score"] = 0
print(json.dumps(result))
