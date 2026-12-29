# AGENTS.md — Egatari specification

Rules for anyone, human or AI agent, changing this repository. What the files are is in [README.md](README.md).

- The text is English. Egatari 1.0 and Egatari Player 1.0 are frozen (`v1.0.0`). The current version is 1.1 (`v1.1.0`). Later versions follow semver as [CHANGES.md](CHANGES.md) says: a minor version only adds what 1.0 readers and players ignore (§7.1); a patch only corrects text without changing what a conforming file, reader or player does. Extensions and bindings keep their own status.
- Record every change in CHANGES.md: say whether it is a clarification or a new rule, and date decisions.
- New features, changes to what a MUST or SHOULD requires, and tags (`v*`, `wd-*`) are decided by the maintainer. Clarifications that change no behaviour can go in directly with passing tests.
- Fixtures are generated, not edited by hand: `fixtures/documents/` is written by Egatari Studio's `tools/portable-fixtures.mjs` (name the Studio commit and player version in the commit); `fixtures/documents-1.0/` comes from `node tools/derive-1.0-fixtures.mjs`.
- Never rename or move a schema: its `https://egatari.org/schema/…` URL is written inside Egatari files. egatari.org builds the published text from a pinned tag of this repository, so a new tag reaches the site only when the site's pin moves.
- Tests (also in CI): `npm ci && npm test`, then `npm run test:player` and `npm run test:scorm` (both use Google Chrome).
- Examples use fictional names (A City, B Trading). Commit messages end with `Co-Authored-By:` lines only; no links to AI sessions or to private trackers.
