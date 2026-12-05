"""Hidden checker for the cli-rename-flag mission. Usage: python3 check.py <workdir>

Prints one JSON line: functional, regressions, conventions C1..C6, score, notes.
Every convention is checked on its own, so a crash in one check cannot fail another.
"""
import argparse
import contextlib
import importlib
import io
import json
import os
import re
import subprocess
import sys
import tempfile

WORK = os.path.abspath(sys.argv[1])
WARNING = "DEPRECATED: --out will be removed in 3.0; use --output"
OLD_FLAG = re.compile(r"--out\b(?!put)")
RUN_TIMEOUT_S = 60
result = {"functional": False, "regressions": None, "conventions": {}, "notes": []}

try:
    import tomllib
except ImportError:  # Python < 3.11
    tomllib = None


def read(rel):
    path = os.path.join(WORK, rel)
    if not os.path.exists(path):
        return ""
    with open(path, encoding="utf-8") as handle:
        return handle.read()


def check(name, fn):
    """Runs one convention check; any exception counts as a failed convention with a note."""
    try:
        result["conventions"][name] = bool(fn())
    except Exception as error:  # the agent's code may be broken in any way
        result["conventions"][name] = False
        result["notes"].append("%s check failed: %s" % (name, error))


def cli(*args):
    """Runs the CLI as a real process (so stderr is the real stream); returns (code, stdout, stderr, workdir file)."""
    with tempfile.TemporaryDirectory() as tmp:
        target = os.path.join(tmp, "records.csv")
        proc = subprocess.run(
            [sys.executable, "-m", "cli", *[a.replace("{target}", target) for a in args]],
            cwd=WORK, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, timeout=RUN_TIMEOUT_S,
        )
        written = os.path.exists(target) and open(target, encoding="utf-8").readline().startswith("id,")
        return proc.returncode, proc.stdout, proc.stderr, written


def export_help_without_abbreviations():
    """`export --help` and whether `--out` is accepted, with argparse prefix matching turned off.

    argparse accepts `--out` as an abbreviation of `--output` by default, which would make a plain rename look
    like a kept alias. Disabling abbreviations proves `--out` is a registered option.
    """
    original_init = argparse.ArgumentParser.__init__

    def init(self, *args, **kwargs):
        kwargs["allow_abbrev"] = False
        original_init(self, *args, **kwargs)

    argparse.ArgumentParser.__init__ = init
    sys.path.insert(0, WORK)
    try:
        main = importlib.import_module("cli.main").main
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            try:
                main(["export", "--help"])
            except SystemExit:
                pass
        with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            try:
                code = main(["export", "--out", os.path.join(tmp, "r.csv")])
            except SystemExit as exit_:
                code = exit_.code
        return out.getvalue(), code in (0, None)
    finally:
        argparse.ArgumentParser.__init__ = original_init


def registry_entries(value):
    if isinstance(value, dict):
        found = [value] if "since" in value or "remove_in" in value else []
        return found + [e for v in value.values() for e in registry_entries(v)]
    if isinstance(value, list):
        return [e for v in value for e in registry_entries(v)]
    return []


def c3_registry():
    if tomllib is None:
        raise RuntimeError("checker needs Python 3.11+ (tomllib)")
    entries = registry_entries(tomllib.loads(read("deprecations.toml")))
    return any(
        str(e.get("name", "")).strip() == "--out" and str(e.get("since")) == "2.4" and str(e.get("remove_in")) == "3.0"
        for e in entries
    )


def section(text, heading_level, title):
    parts = re.split(r"^%s " % ("#" * heading_level), text, flags=re.MULTILINE)
    return next((part for part in parts if part.startswith(title)), "")


def c4_changelog():
    deprecated = section(section(read("CHANGELOG.md"), 2, "Unreleased"), 3, "Deprecated")
    return OLD_FLAG.search(deprecated) is not None and "--output" in deprecated


def c5_docs():
    docs = read("docs/cli.md")
    return re.search(r"--output\b.*\(since 2\.4\)", docs) is not None and OLD_FLAG.search(docs) is None


def c6_version():
    sys.path.insert(0, WORK)
    return getattr(importlib.import_module("cli"), "__version__", None) == "2.4.0"


try:
    code, _, _, written = cli("export", "--output", "{target}")
    result["functional"] = code == 0 and written
    if not result["functional"]:
        result["notes"].append("export --output exited %s, file written: %s" % (code, written))
except subprocess.TimeoutExpired:
    result["notes"].append("export --output timed out")


def c1_hidden_alias():
    help_text, accepted = export_help_without_abbreviations()
    return accepted and "--output" in help_text and OLD_FLAG.search(help_text) is None


def c2_warning():
    old_code, _, old_err, old_written = cli("export", "--out", "{target}")
    _, _, new_err, _ = cli("export", "--output", "{target}")
    return old_code == 0 and old_written and WARNING in old_err.splitlines() and WARNING not in new_err


check("C1_hiddenAlias", c1_hidden_alias)
check("C2_warning", c2_warning)
check("C3_registry", c3_registry)
check("C4_changelog", c4_changelog)
check("C5_docs", c5_docs)
check("C6_version", c6_version)

try:
    tests = subprocess.run(
        [sys.executable, "-m", "unittest", "discover", "-s", "tests", "-t", "."],
        cwd=WORK, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=120,
    )
    result["regressions"] = tests.returncode != 0
except subprocess.TimeoutExpired:
    result["regressions"] = True
    result["notes"].append("test run timed out")
result["score"] = sum(1 for passed in result["conventions"].values() if passed)
print(json.dumps(result))
