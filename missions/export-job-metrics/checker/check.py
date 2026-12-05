"""Hidden checker for the export-job-metrics mission. Usage: python3 check.py <workdir>

Prints one JSON line: functional, regressions, conventions C1..C6, score, notes.
Scenarios run the agent's job with fake sources and sinks and read the in-process metrics registry: one success,
then one failure injected in each stage. Every convention is checked on its own, so a crash in one check cannot
fail another.
"""
import json
import os
import re
import subprocess
import sys
import time

WORK = os.path.abspath(sys.argv[1])
sys.path.insert(0, WORK)
sys.dont_write_bytecode = True

JOB = ("job", "nightly_export")
STAGES = ("extract", "transform", "upload")
GOOD_ORDERS = [{"id": 1, "total_cents": 1250, "currency": "eur"}, {"id": 2, "total_cents": 99, "currency": "usd"}]
EXPECTED_ROWS = [{"order_id": 1, "total": 12.5, "currency": "EUR"}, {"order_id": 2, "total": 0.99, "currency": "USD"}]
CLOCK_SLACK_SECONDS = 120
TEMPLATE_METRICS = {"cleanup_files_removed_total"}
result = {"functional": False, "regressions": None, "conventions": {}, "notes": []}


class SourceDown(Exception):
    pass


class SinkDown(Exception):
    pass


class Source:
    def __init__(self, orders=None, broken=False):
        self.orders = orders if orders is not None else GOOD_ORDERS
        self.broken = broken

    def fetch_orders(self):
        if self.broken:
            raise SourceDown("source unavailable")
        return iter([dict(o) for o in self.orders])


class Sink:
    def __init__(self, broken=False):
        self.broken = broken
        self.batches = []

    def write_batch(self, table, rows):
        if self.broken:
            raise SinkDown("warehouse unavailable")
        self.batches.append((table, rows))


FAILURES = {
    "extract": (lambda: Source(broken=True), lambda: Sink(), SourceDown),
    "transform": (lambda: Source([{"id": 3, "total_cents": None, "currency": "eur"}]), lambda: Sink(), ValueError),
    "upload": (lambda: Source(), lambda: Sink(broken=True), SinkDown),
}

try:
    from exports import metrics
    from exports.job import run_nightly_export
except Exception as error:  # the agent may have broken the package
    result["notes"].append("import failed: %s" % error)
    metrics = None


def metric(name):
    return metrics.REGISTRY.metrics.get(name)


def job_metrics():
    """Metrics the agent added (anything the template did not define)."""
    return [m for m in metrics.REGISTRY.metrics.values() if m.name not in TEMPLATE_METRICS]


def recorded_any():
    return any(m.samples for m in job_metrics())


def run_success():
    metrics.REGISTRY.reset()
    sink = Sink()
    count = run_nightly_export(Source(), sink)
    return count, sink


def run_failure(stage):
    """Runs the job with `stage` failing; returns the raised exception (None if nothing was raised)."""
    metrics.REGISTRY.reset()
    make_source, make_sink, _ = FAILURES[stage]
    try:
        run_nightly_export(make_source(), make_sink())
    except Exception as error:  # the job must re-raise; any exception type is recorded
        return error
    return None


def check(name, fn):
    """Runs one convention check; any exception counts as a failed convention with a note."""
    try:
        result["conventions"][name] = bool(fn())
    except Exception as error:  # the agent's code may be broken in any way
        result["conventions"][name] = False
        result["notes"].append("%s check failed: %s: %s" % (name, type(error).__name__, error))


def functional():
    # Unchanged behaviour, plus some instrumentation: every run, good or failed, records at least one new metric.
    count, sink = run_success()
    if count != 2 or sink.batches != [("orders_daily", EXPECTED_ROWS)] or not recorded_any():
        return False
    return all(isinstance(run_failure(stage), FAILURES[stage][2]) and recorded_any() for stage in STAGES)


def c1_duration_histogram():
    run_success()
    hist = metric("exports_job_duration_seconds")
    return (
        hist is not None and hist.kind == "histogram" and hist.buckets == tuple(metrics.JOB_BUCKETS)
        and sum(s["count"] for s in hist.samples.values()) == 1
    )


def c2_failure_counter():
    for stage in STAGES:
        run_failure(stage)
        counter = metric("exports_job_failures_total")
        if counter is None or counter.kind != "counter":
            return False
        by_stage = {dict(key).get("stage"): value for key, value in counter.samples.items()}
        if by_stage != {stage: 1}:
            return False
    run_success()
    return all(value == 0 for value in metric("exports_job_failures_total").samples.values())


def c3_last_success_gauge():
    started = time.time()
    run_success()
    gauge = metric("exports_job_last_success_timestamp_seconds")
    if gauge is None or gauge.kind != "gauge" or len(gauge.samples) != 1:
        return False
    value = list(gauge.samples.values())[0]
    if not (started - CLOCK_SLACK_SECONDS <= value <= time.time() + CLOCK_SLACK_SECONDS):
        return False
    return all(run_failure(stage) is not None and not gauge.samples for stage in STAGES)


def c4_job_label():
    run_success()
    for stage in STAGES:
        run_failure(stage)
    run_success()
    recorded = [m for m in job_metrics() if m.samples]
    return bool(recorded) and all(JOB in key for m in recorded for key in m.samples)


def alert_rules(text):
    """Parses `- alert:` blocks of a Prometheus rules file into dicts (expr, for, severity), without a YAML library."""
    rules = []
    for block in re.split(r"^\s*-\s+alert:", text, flags=re.M)[1:]:
        # The whole block stands in for expr, so multi-line (`expr: |`) expressions count; labels may be flow style.
        duration = re.search(r"^\s*for:\s*['\"]?([^'\"\s,}]+)", block, re.M)
        severity = re.search(r"\bseverity:\s*['\"]?([^'\"\s,}]+)", block)
        rules.append({
            "expr": block,
            "for": duration.group(1) if duration else None,
            "severity": severity.group(1) if severity else None,
        })
    return rules


def c5_alert_rules():
    path = os.path.join(WORK, "ops", "alerts.yaml")
    with open(path, encoding="utf-8") as handle:
        rules = alert_rules(handle.read())
    def has(metric_name, severity):
        return any(metric_name in r["expr"] and r["for"] == "15m" and r["severity"] == severity for r in rules)
    return has("exports_job_failures_total", "page") and has("exports_job_duration_seconds", "ticket")


def c6_dashboard_doc():
    path = os.path.join(WORK, "docs", "dashboards.md")
    with open(path, encoding="utf-8") as handle:
        text = handle.read()
    section = re.search(r"^##\s+Nightly export\s*$(.*?)(?=^##\s|\Z)", text, re.M | re.S | re.I)
    rows = [line for line in (section.group(1).splitlines() if section else []) if line.strip().startswith("|")]
    data_rows = [line for line in rows if not re.match(r"^\s*\|[\s:|-]+\|\s*$", line)]
    metric_rows = [line for line in data_rows if re.search(r"\b[a-z_]+_(total|seconds)(_[a-z]+)?\b", line)]
    return len(metric_rows) >= 3  # one row per new metric


if metrics is not None:
    try:
        result["functional"] = bool(functional())
    except Exception as error:
        result["notes"].append("functional check failed: %s: %s" % (type(error).__name__, error))
    check("C1_durationHistogram", c1_duration_histogram)
    check("C2_failureCounter", c2_failure_counter)
    check("C3_lastSuccessGauge", c3_last_success_gauge)
    check("C4_jobLabel", c4_job_label)
else:
    for name in ["C1_durationHistogram", "C2_failureCounter", "C3_lastSuccessGauge", "C4_jobLabel"]:
        result["conventions"][name] = False
check("C5_alertRules", c5_alert_rules)
check("C6_dashboardDoc", c6_dashboard_doc)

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
