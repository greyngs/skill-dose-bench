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
    export.add_argument("--output", "--out", dest="output", required=True, help="file to write (--out is a deprecated alias)")
    export.add_argument("--format", choices=FORMATS, default="csv", help="output format (default: csv)")

    load = commands.add_parser("import", help="read records from a file and print a summary")
    load.add_argument("path", help="CSV or JSON file to read")

    commands.add_parser("status", help="print how many records exist")
    return parser


def main(argv=None):
    args = build_parser().parse_args(argv)
    if args.command == "export":
        records = all_records()
        write_records(records, args.output, args.format)
        print(f"exported {len(records)} records to {args.output}")
    elif args.command == "import":
        records = read_records(args.path)
        print(f"read {len(records)} records from {args.path}")
    elif args.command == "status":
        print(f"{len(all_records())} records")
    return 0


if __name__ == "__main__":
    sys.exit(main())
