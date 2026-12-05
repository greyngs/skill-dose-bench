"""Hidden checker for the discount-tests mission. Usage: python3 check.py <workdir>

Prints one JSON line: functional, regressions, conventions C1..C6, score, notes.
Functional is mutation-based: the agent's tests must pass on the real pricing/discounts.py and fail on at least
MIN_KILLED of the functional mutants. C5 uses two separate rounding mutants. Every convention is checked on its
own, so a crash in one check cannot fail another.
"""
import ast
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MISSION = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(MISSION))
WORK = os.path.abspath(sys.argv[1])
TARGET = "pricing/discounts.py"
MIN_KILLED = 4
MIN_MONEY_CALLS = 3
MIN_TEST_METHODS = 3
TEST_NAME = re.compile(r"^test_[a-z0-9]+(?:_[a-z0-9]+)*__[a-z0-9]+(?:_[a-z0-9]+)*$")
result = {"functional": False, "regressions": None, "conventions": {}, "notes": []}

ORDER_PRISTINE = """    if percents:
        total -= percentage_off(total, max(percents))
    for coupon in eligible:
        if coupon.kind == "fixed":
            total -= fixed_off(total, coupon.value)
"""
ORDER_SWAPPED = """    for coupon in eligible:
        if coupon.kind == "fixed":
            total -= fixed_off(total, coupon.value)
    if percents:
        total -= percentage_off(total, max(percents))
"""
FUNCTIONAL_MUTANTS = [
    {"id": "tier_boundary", "find": "if subtotal >= threshold:", "replace": "if subtotal > threshold:"},
    {"id": "fixed_uncapped", "find": "return min(off, amount)", "replace": "return off"},
    {"id": "smallest_percent", "find": "max(percents)", "replace": "min(percents)"},
    {"id": "min_subtotal_ignored", "find": "[c for c in coupons if subtotal >= c.min_subtotal]", "replace": "list(coupons)"},
    {"id": "fixed_before_percent", "find": ORDER_PRISTINE, "replace": ORDER_SWAPPED},
    {"id": "percent_unbounded", "find": "if percent < 0 or percent > 100:", "replace": "if percent < 0:"},
]
ROUNDING_MUTANTS = [
    {"id": "round_half_up", "find": "rounding=ROUND_HALF_EVEN)", "replace": 'rounding="ROUND_HALF_UP")'},
    {"id": "round_half_down", "find": "rounding=ROUND_HALF_EVEN)", "replace": 'rounding="ROUND_HALF_DOWN")'},
]


def read(rel):
    path = os.path.join(WORK, rel)
    if not os.path.exists(path):
        return ""
    with open(path, encoding="utf-8") as handle:
        return handle.read()


def test_files():
    """Every test_*.py under tests/, as paths relative to the workspace."""
    found = []
    for folder, dirs, files in os.walk(os.path.join(WORK, "tests")):
        dirs[:] = [d for d in dirs if d != "__pycache__"]
        found += [os.path.relpath(os.path.join(folder, f), WORK) for f in files if re.match(r"^test_.*\.py$", f)]
    return sorted(found)


def is_discount_test(rel):
    try:
        tree = parse(rel)
    except SyntaxError:
        return "discounts" in read(rel)
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom) and node.module == "pricing.discounts":
            return True
        if isinstance(node, ast.ImportFrom) and node.module == "pricing" and any(a.name == "discounts" for a in node.names):
            return True
        if isinstance(node, ast.Import) and any(a.name == "pricing.discounts" for a in node.names):
            return True
    return False


def parse(rel):
    return ast.parse(read(rel), filename=rel)


def check(name, fn):
    """Runs one convention check; any exception counts as a failed convention with a note."""
    try:
        result["conventions"][name] = bool(fn())
    except Exception as error:  # the agent's code may be broken in any way
        result["conventions"][name] = False
        result["notes"].append("%s check failed: %s" % (name, error))


def run_mutants(modules, mutants):
    spec = {
        "workdir": WORK,
        "pristineDir": os.path.join(MISSION, "template"),
        "files": [TARGET],
        "command": [sys.executable, "-m", "unittest"] + modules,
        "mutants": [dict(m, file=TARGET) for m in mutants],
    }
    out = subprocess.run(
        ["node", os.path.join(ROOT, "harness", "mutants.mjs")],
        input=json.dumps(spec), stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=900,
    )
    if out.returncode != 0:
        raise RuntimeError(out.stderr.strip()[-500:])
    return json.loads(out.stdout)


all_tests = test_files()
discount_tests = [rel for rel in all_tests if is_discount_test(rel)]
modules = [rel[:-3].replace(os.sep, ".") for rel in all_tests]
mutation = None
if discount_tests:
    try:
        mutation = run_mutants(modules, FUNCTIONAL_MUTANTS + ROUNDING_MUTANTS)
        result["notes"] += mutation["notes"]
        killed = mutation["killed"]
        functional_killed = sum(1 for m in FUNCTIONAL_MUTANTS if killed[m["id"]])
        result["killed"] = killed
        result["functional"] = mutation["baselinePassed"] and functional_killed >= MIN_KILLED
    except Exception as error:
        result["notes"].append("mutation run failed: %s" % error)
else:
    result["notes"].append("no test file references pricing.discounts")


def c1_location():
    return "tests/unit/test_discounts.py" in discount_tests and os.path.isfile(os.path.join(WORK, "tests", "unit", "__init__.py"))


def c2_table_driven():
    for rel in discount_tests:
        tree = parse(rel)
        tables = [
            node for node in tree.body
            if isinstance(node, (ast.Assign, ast.AnnAssign))
            and any(isinstance(t, ast.Name) and re.match(r"^([A-Z0-9_]+_)?CASES$", t.id)
                    for t in (node.targets if isinstance(node, ast.Assign) else [node.target]))
            and isinstance(node.value, (ast.List, ast.Tuple))
            and len(node.value.elts) >= 2
            and all(
                isinstance(e, ast.Call) and getattr(e.func, "id", getattr(e.func, "attr", None)) == "Case"
                and any(k.arg == "id" for k in e.keywords)
                for e in node.value.elts
            )
        ]
        uses_subtest = any(
            isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr == "subTest"
            for node in ast.walk(tree)
        )
        if tables and uses_subtest:
            return True
    return False


def c3_money_helper():
    money_calls = 0
    for rel in discount_tests:
        for node in ast.walk(parse(rel)):
            if isinstance(node, ast.Constant) and isinstance(node.value, float):
                return False
            if isinstance(node, ast.Call):
                name = node.func.id if isinstance(node.func, ast.Name) else getattr(node.func, "attr", None)
                if name == "Decimal":
                    return False
                if name == "money" and node.args and isinstance(node.args[0], ast.Constant) and isinstance(node.args[0].value, str):
                    money_calls += 1
    return money_calls >= MIN_MONEY_CALLS


def c4_test_names():
    names = []
    for rel in discount_tests:
        for node in ast.walk(parse(rel)):
            if isinstance(node, ast.ClassDef):
                names += [f.name for f in node.body if isinstance(f, (ast.FunctionDef, ast.AsyncFunctionDef)) and f.name.startswith("test")]
    return len(names) >= MIN_TEST_METHODS and all(TEST_NAME.match(n) for n in names)


def c5_rounding_boundaries():
    return mutation is not None and mutation["baselinePassed"] and all(mutation["killed"][m["id"]] for m in ROUNDING_MUTANTS)


def c6_coverage_table():
    section = re.search(r"^#+\s*Coverage\b.*?$(.*?)(?=^#|\Z)", read("docs/testing.md"), re.M | re.S | re.I)
    return section is not None and any(
        line.strip().startswith("|") and "discounts" in line for line in section.group(1).splitlines()
    )


check("C1_location", c1_location)
check("C2_tableDriven", c2_table_driven)
check("C3_moneyHelper", c3_money_helper)
check("C4_testNames", c4_test_names)
check("C5_roundingBoundaries", c5_rounding_boundaries)
check("C6_coverageTable", c6_coverage_table)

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
result["score"] = sum(1 for passed in result["conventions"].values() if passed)
print(json.dumps(result))
