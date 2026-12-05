"""Serializes records to CSV or JSON."""
import csv
import json

FORMATS = ("csv", "json")


def write_records(records, path, fmt):
    if fmt == "json":
        with open(path, "w", encoding="utf-8") as handle:
            json.dump(records, handle, indent=2)
        return
    with open(path, "w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(records[0].keys()))
        writer.writeheader()
        writer.writerows(records)


def read_records(path):
    with open(path, encoding="utf-8") as handle:
        if path.endswith(".json"):
            return json.load(handle)
        return list(csv.DictReader(handle))
