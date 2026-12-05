"""Tiny Prometheus-style metrics registry.

    requests = counter("cleanup_files_removed_total", "Files removed", labels=("kind",))
    requests.labels(kind="tmp").inc()
"""
DEFAULT_BUCKETS = (0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10)
JOB_BUCKETS = (30, 60, 120, 300, 600, 1200, 1800, 3600)


class Metric:
    def __init__(self, kind, name, help_text, labels=(), buckets=None):
        self.kind = kind
        self.name = name
        self.help = help_text
        self.label_names = tuple(labels)
        self.buckets = tuple(buckets) if buckets is not None else None
        self.samples = {}

    def labels(self, **values):
        if set(values) != set(self.label_names):
            raise ValueError("%s expects labels %s" % (self.name, self.label_names))
        return _Child(self, tuple(sorted(values.items())))

    def inc(self, amount=1):
        self.labels().inc(amount)

    def set(self, value):
        self.labels().set(value)

    def observe(self, value):
        self.labels().observe(value)


class _Child:
    def __init__(self, metric, key):
        self.metric = metric
        self.key = key

    def inc(self, amount=1):
        if self.metric.kind != "counter":
            raise TypeError("inc() is for counters")
        self.metric.samples[self.key] = self.metric.samples.get(self.key, 0) + amount

    def set(self, value):
        if self.metric.kind != "gauge":
            raise TypeError("set() is for gauges")
        self.metric.samples[self.key] = value

    def observe(self, value):
        if self.metric.kind != "histogram":
            raise TypeError("observe() is for histograms")
        sample = self.metric.samples.setdefault(self.key, {"count": 0, "sum": 0.0})
        sample["count"] += 1
        sample["sum"] += value


class Registry:
    def __init__(self):
        self.metrics = {}

    def register(self, metric):
        if metric.name in self.metrics:
            return self.metrics[metric.name]
        self.metrics[metric.name] = metric
        return metric

    def reset(self):
        """Clears every recorded value (tests); metric definitions stay."""
        for metric in self.metrics.values():
            metric.samples.clear()


REGISTRY = Registry()


def counter(name, help_text, labels=()):
    return REGISTRY.register(Metric("counter", name, help_text, labels))


def gauge(name, help_text, labels=()):
    return REGISTRY.register(Metric("gauge", name, help_text, labels))


def histogram(name, help_text, labels=(), buckets=DEFAULT_BUCKETS):
    return REGISTRY.register(Metric("histogram", name, help_text, labels, buckets))
