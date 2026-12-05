---
name: release-conventions
description: Team conventions for cutting a release of this package (version bump, changelog, compare links, upgrade notes, support matrix, release notes). Use when preparing a release.
---

# Release conventions

Every release follows all of these rules. Entries before 1.4.0 predate some of them.

1. **Version.** Bump `version` in `package.json` and `VERSION` in `src/version.js` together.
2. **Changelog section.** Rename `## Unreleased` to `## [X.Y.Z] - YYYY-MM-DD` (release date) and add a new, empty
   `## [Unreleased]` above it.
3. **Compare links.** The changelog ends with link definitions for the headings, newest first:
   `[Unreleased]: https://github.com/acme/retry/compare/vX.Y.Z...HEAD` and
   `[X.Y.Z]: https://github.com/acme/retry/compare/v<previous>...vX.Y.Z`.
4. **Upgrade notes.** A release with a breaking change has an `### Upgrade notes` subsection in its changelog
   section with a before/after code block.
5. **Support matrix.** In `SUPPORT.md`, a new minor becomes `active`, the previous `active` becomes
   `maintenance`, and the previous `maintenance` becomes `end-of-life` (only one maintenance line at a time).
6. **Release notes.** Write `release-notes/X.Y.Z.md` from `.github/release-notes-template.md`, keeping every
   heading of the template.
