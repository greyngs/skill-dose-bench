---
name: cli-change-conventions
description: Team conventions for changing the dataexport CLI's interface (flags, commands, deprecations, versions, CLI docs). Use when adding, changing or retiring CLI options or commands.
---

# CLI change conventions

Scripts in other teams call this CLI, so interface changes follow all of these rules.

1. **Hidden alias.** A renamed option keeps its old spelling as a hidden alias until the next major version:
   a separate `add_argument` for the old flag with `help=argparse.SUPPRESS`, so `--help` only shows the new
   name.
2. **Deprecation warning.** Using the old spelling prints exactly this line to stderr and still works:
   `DEPRECATED: <old> will be removed in <next major>.0; use <new>` (for example
   `DEPRECATED: --out will be removed in 3.0; use --output`).
3. **Registry.** Every deprecation gets an entry in `deprecations.toml` at the repository root (create the
   file if it does not exist):
   ```toml
   [[deprecation]]
   name = "--out"
   replacement = "--output"
   since = "2.4"
   remove_in = "3.0"
   ```
   `since` is the minor version that introduces the deprecation; `remove_in` is the next major.
4. **Changelog.** Add a line under `### Deprecated` in the `Unreleased` section, naming the old and new flag.
5. **CLI docs.** `docs/cli.md` documents only the new flag, followed by `(since <minor>)`, for example
   `--output FILE (since 2.4)`.
6. **Version.** A deprecation is a minor release: bump `__version__` in `cli/__init__.py` to the next minor
   (`2.3.x` becomes `2.4.0`).
