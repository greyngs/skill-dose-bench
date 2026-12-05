# dataexport CLI

## Commands

| Command | Options | Description |
|---|---|---|
| `export` | `--output FILE` (since 2.4) (required), `--format csv\|json` | Write all records to a file |
| `import` | `PATH` | Read records from a file and print a summary |
| `status` | | Print how many records exist |

## Examples

```bash
python3 -m cli export --output records.csv --format csv
```
