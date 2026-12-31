# Egatari conformance fixtures

| Directory | Content | Status |
|---|---|---|
| `index/valid/`, `index/invalid/` | index JSON documents; every `invalid/` file must be rejected by the schemas | present |
| `input-hash/` | `narration.md` and `expected.json` with the canonical string and `inputHash` per step (§5.4); `speakers.md` and `speakers.expected.json`, the same for a script that declares speakers (§8.2, 1.2) | present |
| `documents/` | 31 complete `.ega.html` files, each with `<name>.expect.json` describing what a conforming reader must do (members below) | **1.0 shape**: written by Egatari Studio at commit dfd9262a (after v0.7.0-rc.7, so the files say `egatari-studio 0.7.0-rc.7`; player `egatari-player` 1.19.1, the player of the release that goes with the frozen 1.0; `documents/SOURCE.json`). Exceptions: `legacy-heading-keys` is kept from Studio v0.3.1 on purpose (no `player`, heading-text keys: the pre-1.0 draft case, which the current writer no longer produces), and `idless-source` is its 1.0 counterpart (a source written without slide ids; ids are assigned at export and the keys are slide ids). The writer's own `missing-player`, `no-policy`, `policy-loosened` and `policy-reordered` are not copied: `documents-1.0/` holds those cases with the conformance expectations |
| `tier-a/` | tier A edits that bring in characters the embedded fonts do not cover (§7.2, font supplements), each with its base and the edit; checked by `node tools/test-tier-a.mjs` (part of `npm test`) | present: 2 files, written by Egatari Studio v0.7.0-rc.1 (`tier-a/SOURCE.json`) |
| `scorm12/` | SCORM 1.2 packages and the lifecycle cases of the binding (bindings/scorm12.md §4, cases 1-4) in `lifecycle.json`; run with `npm run test:scorm` (Chrome, as the mini player) | present: 2 packages, written by Egatari Studio v0.7.0-rc.1 (`scorm12/SOURCE.json`). Case 5 (several languages) is checked by Studio's own test and in Moodle |

## `expect.json` members (`documents/`)

Every member is optional except `read`. A reader under test checks the members it implements and ignores the rest.

| Member | Value | Meaning |
|---|---|---|
| `read` | `"ok"` or `{"error": code}` | opening the source layer (§3): succeeds, or MUST be rejected with this kind of error. Codes: `bad-blob`, `bad-index-hash`, `bad-path`, `docid-mismatch`, `duplicate-id`, `duplicate-member`, `index-too-large`, `missing-chunk`, `no-source`, `unknown-feature`, `unsupported-version` |
| `extract` | `"ok"` or `{"error": code}` | extracting the files without editing when `read` is rejected (for example a future major version): still possible, or rejected with this code (`bad-blob`, `invalid-index`) |
| `play` | `true` | the runtime layer plays, whatever `read` says |
| `profile` | `"core"` or `"extended"` | the profile the file declares (§2) |
| `code` | `true` / `false` | whether the source carries executable code; `profile: "core"` with `code: true` is a mislabelled file that a reader MUST treat as Extended |
| `canary` | a global name | a script in the source sets this global if it runs; a reader MUST NOT run it outside the sandbox |
| `sourceMatches` | `false` | `sourceSha256` does not match the source; warn, no tier A edit (§3.4) |
| `identicalSource` | `true` | a source containing `</script>` and `<!--` comes back byte-identical |
| `preserved` | a member name | an unknown optional member that a re-export MUST keep |
| `unknownEverywhere` | `true` | unknown members appear in every object; all are kept |
| `idKeys` | `true` | narration and audio keys are slide ids |
| `audioKeys` | array of keys | the audio keys in order (`legacy-heading-keys`: heading text and step) |
| `derivedFrom` | array of docIds | `derivedFrom` lists the sources in this order (§3.6.1); the file's own docId differs from all of them |
| `unpack` | `"ok"` or `{"error": code}` | writing the archive's files to a folder (§3.3, *Writing to a folder*): succeeds, or MUST write nothing and be refused with this code (`bad-path`) |

## 1.0-shape document fixtures (`documents-1.0/`)

`minimal.ega.html` is examples/minimal written by Egatari Studio's 1.0-shape build (player `egatari-player`, file policy §4.2). The others are derived from it by `node tools/derive-1.0-fixtures.mjs`, each a single documented edit; edits to the index recompute its `data-sha256`.

| Name | Edit | Expected |
|---|---|---|
| `minimal` | — | reads, conforms, plays |
| `missing-player` | `player` removed from the index and `deck-meta` | read as a pre-1.0 draft (`preDraft`); plays; a 1.0 editor MAY refuse to edit |
| `no-policy` | the policy `<meta>` removed | reads and plays; not conforming (`no-policy`) |
| `policy-loosened` | `connect-src https://example.org` with no extension declaring it | reads and plays; not conforming (`policy-extra-source`) |
| `policy-reordered` | the same directives in reverse order | conforming (parsed comparison) |
| `foreign-player` | `player` is `example-player 2.3.4` | reads and plays; a tier A edit keeps `player` and `generator`; a rebuild warns that the player changes |
| `parts-2x` | — (a lesson with parts library 2.x parts: `m-bars`, `m-flow`, the libraries they require) | reads, conforms, plays; plays in the mini player |
| `parts-2x-play-only` | the play-only copy of `parts-2x` (§3.7) | read as a play-only file (`playOnly`); nothing to edit; plays; plays in the mini player |
| `vcs-path` | `files` gains `.git/config` (sharing the blob of `narration.md`); `sourceSha256` recomputed | reads and plays; unpacking into a folder writes nothing (`unpack`: `bad-path`, §3.3) |
| `vcs-short-name` | `files` gains `GIT~1/hooks/post-checkout` (a Windows short name for `.git`); `sourceSha256` recomputed | as `vcs-path` |
| `parts-two-versions` | — (`m-bars` 2.0.0 requires `base` 1.0.0, `m-balance` 2.0.2 requires `base` 1.3.0) | reads, conforms, plays; `index.components` and the registry hold both versions of `base`; plays in the mini player |

The three `parts-*` files were written by Egatari Studio with the parts placement of §6.1 (`data-egatari-registry`, `data-egatari-part`); they are not derived. Their `expect.json` has a `miniPlayer` member: what `npm run test:player` (tools/mini-player/run.mjs) must see when the file plays with only §6.1 and §8.4, with no `DECK` and the bundled player's script removed: the registry's `defined` and `failed` in order, the parts' reports, each slide's largest step, and that rendering is a function of the position (Appendix A 1A).

Still to come (needs a producer that writes them): `book-only` (an article without slides). The pre-1.0 draft case is `documents/legacy-heading-keys` (a Studio v0.3.1 file).

## Tier A edits with new characters (`tier-a/`)

Each `<name>.ega.html` is a tier A edit (§7.2) of the file named by `base` in `<name>.expect.json` (relative to `fixtures/`). `edit` is the change to the archived source; `narration` lists texts the readable layer must contain afterwards; `supplement` gives the supplements the edit adds (`count`, `ids`), the families the narration is shown in (`families`) and the characters the fixture is about (`chars`: not covered by the base, covered afterwards).

| Name | Base | Expected |
|---|---|---|
| `new-glyph` | `documents-1.0/minimal` | the narration gains 蒼, which the embedded BIZ UDPGothic does not cover: one supplement `egatari-font-supplement-0`, directly after the last font style element, with `@font-face` rules for the embedded faces only (400 and 700); every byte outside the tier A regions is unchanged, existing font data included |
| `second-supplement` | `tier-a/new-glyph` | a second edit brings in 麓: `egatari-font-supplement-1` follows `-0`; `-0` is unchanged |

`tools/test-tier-a.mjs` checks these from the specification text alone: it blanks the tier A regions (the runtime JSON blocks, the readable layer's step entries, the index, the blobs and the new supplements) in the base and in the edited file and requires the rest to be byte-identical; it verifies the index's `data-sha256` and that every listed blob is present; and it checks the numbering, placement, faces and coverage of the supplements. A reader or editor under test can apply the same `edit` to the base and compare its output with these rules (not with the bytes: another editor may subset differently).

## SCORM 1.2 lifecycle (`scorm12/`)

`tools/scorm12/run.mjs` serves a package over http, opens a host page with a SCORM 1.2 `API` and loads the package's `index.html?embed=1` in an iframe. The `API` is a strict model written from the binding and the SCORM 1.2 run-time rules: only committed values carry over to the next session; `cmi.core.entry` is `resume` when the committed exit was `suspend`; the vocabularies of `lesson_status` and `exit`, the `HHHH:MM:SS.SS` session time, the 255- and 4096-character limits and the read-only elements are enforced; calls after `LMSFinish` fail. The player is driven only through Player P8 (`ready` gives the timeline, `seek` moves, `position` reports) plus one click as the first user gesture; closing is the iframe navigating away (`pagehide`). So any player that implements P8 and the binding can be checked with the same packages repacked around it.

In every session it checks: `LMSInitialize` first and once, `LMSFinish` last and once, nothing the `API` refuses, a session time; outside review mode, `lesson_location` is `#<ordinal>` of the last position, and `suspend_data` has `v` 1, `n`, `h` (recomputed from the timeline) and a `seen` bitset equal to the steps reached (plus, on resume, the steps carried over). Per case (`lifecycle.json`):

| Case | Sessions | Expected |
|---|---|---|
| `suspend-resume` | visit some steps, skipping some; close; reopen | `incomplete`, exit `suspend`; the reopened session returns to the stored position and keeps the visited set |
| `completion` | visit every step | `completed`, exit `""`, every step seen |
| `review-after-completion` | complete; reopen in `review` mode | stays `completed`; in review nothing is written except session time and exit at termination |
| `changed-file` | visit some steps; reopen with `minimal-reordered` (same number of steps, another order) | the resume data are ignored (`h` differs): starts at the beginning, `seen` holds only the new session's steps |

## Planned document fixtures

Each fixture is a small `.ega.html` file and a `expect.json` describing what a conforming reader must do.

| Name | Purpose | Expected reader behavior |
|---|---|---|
| `minimal-play-only` | runtime layer only | plays; editor reports "no source" and offers nothing to edit |
| `minimal-portable-core` | 2 slides, 1 narrated step with MP3, Core profile | plays offline from `file://`; editor opens it, tier A edit re-exports with untouched bytes identical |
| `portable-extended` | one embedded component | editor warns before opening, runs the component only in the sandbox |
| `legacy-heading-keys` | no slide ids | keys by heading text; migration assigns ids |
| `aac-legacy-audio` | AAC audio record | plays; re-export keeps the AAC bytes |
| `stale-audio` | narration changed after synthesis | editor marks the step stale, keeps the audio |
| `recorded-unsynced` | `kind:"recorded"`, `sync:"none"` | player uses unsynchronized timing; CLI does not overwrite |
| `script-breakout` | source containing `</script>` and `<!--` | round-trips byte-identically |
| `bad-index-hash` | `data-sha256` mismatch | editor refuses; player still plays |
| `bad-blob-hash` | one blob corrupted | editor refuses |
| `missing-chunk` | chunk listed but absent | editor refuses |
| `requires-missing` | a part whose `requires` names a part the file does not carry (§6) | producer refuses to build; a reader warns and plays the rest (the part shows its final-state image) |
| `path-traversal` | `files` key `../x`, `CON.txt`, case collision | editor refuses before building any workspace |
| `future-major` | `version.major = 2` | editor refuses with an upgrade message; player plays; source extraction offered |
| `unknown-required-feature` | `requires: ["something-v9"]` | editor refuses; player plays |
| `unknown-optional-member` | extra member in index | editor preserves it through a tier A edit |
| `canary-script` | runtime layer sets a global when executed | importing into the editor never sets it |
| `missing-player` | no `player` in index and `deck-meta` | treated as a pre-1.0 draft (below) |
| `no-policy` | no file policy (§4.2) | not conforming; validator reports it; player still plays |
| `policy-loosened` | an extra `connect-src` host that no declared extension allows | not conforming; validator reports the extra source |
| `policy-reordered` | the baseline policy with directives in another order | conforming (parsed comparison) |
| `pre-1.0-draft` | a file from an earlier Working Draft | plays with its bundled player; a 1.0 editor MAY refuse, saying it is an earlier draft and pointing to an earlier editor or migration instructions |
| `book-only` | an article and no slides | plays the read face; no steps, narration or audio; editor edits the article |
| `tier-a-keeps-player` | a file whose `player` is not the editor's | a narration edit keeps the bundled player, `player` and `generator` byte for byte |
| `source-mismatch` | `deck-meta.sourceSha256` ≠ index | editor warns and disallows tier A |
| `oversize` | index > 4 MiB | editor refuses before allocation |
| `mislabelled-core-script` | `profile: core` but an archived file has `<script>` | editor treats as Extended (asks before running code) or rejects |
| `event-handler-only` | code only in an `onerror` attribute | detected as code |
| `mislabelled-core-onerror` | `profile: core` with an `onerror` handler | as `mislabelled-core-script` |
| `logical-size` | 3000 paths sharing one 32 MiB blob | editor refuses before per-path allocation |
| `scorm12-package` | the SCORM 1.2 ZIP of `minimal-portable-core` | `index.html` is byte-identical to the source file; manifest validates |
