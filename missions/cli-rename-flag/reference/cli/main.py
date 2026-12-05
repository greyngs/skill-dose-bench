"""Entry point: `python3 -m cli <command> [options]`."""
import argparse
import sys

from cli import __version__
from cli.exporter import FORMATS, read_records, write_records
from cli.records import all_records


def build_parser():
    parser = argparse.ArgumentParser(prog="dataexport", description="Export and inspect account records.")
    parser.add_argument("--version", action="version", version=f"dataexport {__version__}")
    commands = parser.add_subparsers(dest="command", required=True)

    export = commands.add_parser("export", help="write all records to a file")
    export.add_argument("--output", help="file to write (required)")
    export.add_argument("--out", dest="legacy_out", help=argparse.SUPPRESS)
    export.add_argument("--format", choices=FORMATS, default="csv", help="output format (default: csv)")

    load = commands.add_parser("import", help="read records from a file and print a summary")
    load.add_argument("path", help="CSV or JSON file to read")

    commands.add_parser("status", help="print how many records exist")
    return parser


def export_target(args):
    """Returns the export path, accepting the deprecated --out spelling with a warning."""
    if args.legacy_out is not None:
        print("DEPRECATED: --out will be removed in 3.0; use --output", file=sys.stderr)
        return args.output or args.legacy_out
    return args.output


def main(argv=None):
    args = build_parser().parse_args(argv)
    if args.command == "export":
        target = export_target(args)
        if target is None:
            build_parser().error("export: --output is required")
        records = all_records()
        write_records(records, target, args.format)
        print(f"exported {len(records)} records to {target}")
    elif args.command == "import":
        records = read_records(args.path)
        print(f"read {len(records)} records from {args.path}")
    elif args.command == "status":
        print(f"{len(all_records())} records")
    return 0


if __name__ == "__main__":
    sys.exit(main())
