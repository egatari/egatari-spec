# Egatari LMS Binding: SCORM 1.2

**Status:** Editor's Draft, 2026-10-17. Builds on [Egatari Player 1.0](../egatari-player-1.0.md) P6 (tracking adapters); outside Egatari 1.0, the format.

SCORM 1.2 is the only packaging format that Moodle core tracks without plugins, and it is also supported by most other LMSs. This binding packages one Egatari file as a single-SCO SCORM 1.2 package and maps the player's tracking events to the SCORM 1.2 run-time API.

*This note is informative.* xAPI (IEEE 9274.1.1-2023) and cmi5 are not bound in 1.0: they need a learning record store, which few LMSs provide (Moodle core does not), and xAPI alone does not say how content learns its endpoint and credentials. A later binding would most likely target cmi5, whose launch passes a one-time token, and would map the tracking events of Player P6 to cmi5 verbs with activity IDs built from the `docId`, slide ids and question ids.

## 1. Package

A ZIP file containing, at its root:

| Path | Content |
|---|---|
| `imsmanifest.xml` | the manifest below |
| `index.html` | the Egatari file, **byte-for-byte unchanged** |

The package MUST NOT add other launch files or modify the Egatari file: extracting `index.html` from the package gives back the original Egatari file, still playable and editable. Packagers MAY add the SCORM 1.2 XSD files; LMSs do not require them.

Packagers SHOULD give the ZIP file a name made of ASCII letters, digits, `-`, `_` and `.` only (for example from the working folder's name or the `docId`), even when the title is in another script: some LMSs refuse to import a package whose file name has other characters (ILIAS refused Japanese file names, 2026-11). The title shown in the LMS comes from `imsmanifest.xml` and keeps any script. A name the author chooses is used as given.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="egatari-{docId}" version="1"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="org">
    <organization identifier="org">
      <title>{metadata.title}</title>
      <item identifier="item" identifierref="res">
        <title>{metadata.title}</title>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="res" type="webcontent" adlcp:scormtype="sco" href="index.html">
      <file href="index.html"/>
    </resource>
  </resources>
</manifest>
```

`{docId}` and `{metadata.title}` come from the Egatari index (XML-escaped). For a play-only file without an index, the packager uses a fresh UUID and the document `<title>`.

## 2. Run-time

The bridge is part of the Egatari player's tracking adapter (no separate script in the package). A packager MUST refuse an Egatari file whose `deck-meta.tracking` does not contain `"scorm12"`.

The player looks for the SCORM 1.2 `API` object by walking `window.parent` up to 7 levels and then `window.opener`, as in the ADL reference algorithm. If none is found, it falls back to the next adapter (Egatari 1.0 Player P6). API functions return the strings `"true"` / `"false"`; the player compares them literally and calls `LMSGetLastError()` immediately after any failed call and after every `LMSGetValue`.

### 2.1 Lifecycle

| Player event | SCORM 1.2 calls |
|---|---|
| load | `LMSInitialize("")` once. Read `cmi.core.lesson_mode`, `cmi.core.lesson_status`, `cmi.core.entry`, `cmi.core.lesson_location`, `cmi.suspend_data` |
| start (first user gesture) | if `lesson_mode` is `review`: write nothing except at termination. Otherwise, if `lesson_status` is `not attempted`, set `incomplete` |
| step reached | update `cmi.core.lesson_location` and `cmi.suspend_data` (§2.2); `LMSCommit("")` at most once every 30 s and on every change of slide |
| every `LMSCommit` | before committing, also set `cmi.core.session_time` (time since `LMSInitialize`) and `cmi.core.exit` (`suspend` unless completed, then `""`), so that progress, resume and time survive when a later commit is lost |
| `beforeunload` | `LMSCommit("")` (no finish) |
| completed (§3) | set `cmi.core.lesson_status` to `completed`; `LMSCommit("")` |
| `visibilitychange` to hidden | pause playback; `LMSCommit("")`. Do **not** finish |
| `pagehide` | set `cmi.core.session_time`; set `cmi.core.exit` to `suspend` unless completed (then `""`); `LMSCommit("")`; `LMSFinish("")`. Called at most once per page lifetime |
| `pageshow` with `persisted` after finishing (back/forward cache) | tracking is over for this page: the player keeps playing and shows a notice that progress is no longer recorded until the file is reopened from the LMS |

- `cmi.core.session_time` uses the SCORM 1.2 format `HHHH:MM:SS.SS`.
- Questions (Egatari 1.0 §8.4 `answer`): when the file asks any question with a right answer, the player sets `cmi.core.score.min` to `0`, `cmi.core.score.max` to `100` and `cmi.core.score.raw` to the share of such questions (the declared questions of Egatari 1.0 §9.2, a question not yet answered counting as one with a right answer) answered correctly at least once, rounded to an integer (0–100), on each commit after an answer. `passed`/`failed` are not used: questions check understanding and do not assess (Egatari 1.0 §9.2); the LMS grades with its own quizzes. The answered and correct sets are kept in `cmi.suspend_data` as optional members `qa` and `qc` (question keys `<slideKey>/<index of the component on the slide>/<id>`, comma-separated) and restored on resume like `seen`.
- On any error the player keeps playing.
- (Informative) Some LMSs store with synchronous requests and drop what is sent while the page closes (observed: ILIAS, whose runtime switches to `sendBeacon` only in Chrome and only for `unload`/`beforeunload`/click). That is why exit and session time travel with every commit and a commit happens at `beforeunload`; `pagehide` still finishes. On such an LMS in Safari, nothing sent while the page closes arrives, so resume returns to the last committed position.

### 2.2 Location and suspend data

Steps are numbered by zero-based **ordinal** in timeline order (Egatari 1.0 §5.5).

- `cmi.core.lesson_location` (CMIString255, ASCII) is always `#<ordinal>` in canonical decimal, e.g. `#42`.
- `cmi.suspend_data` (at most 4096 characters) is the ASCII JSON

```json
{"v":1,"n":<number of steps>,"h":"<8 hex>","seen":"<base64url bitset>","stage":"<base64url bitset>","text":"<base64url bitset>"}
```

- `h` is the first 8 hex digits of SHA-256 over the UTF-8 step keys in timeline order, each followed by LF.
- `seen` holds the steps visited in any way; `stage` and `text` (optional, written by players that implement Player P6 `via`) hold the steps played on a stage and read in a text pane, so that `metadata.completion.played` survives a resume. `seen` is their union when both are present. Readers that do not know `stage` and `text` ignore them.
- Bit *j* of each bitset corresponds to ordinal *j*: byte ⌊*j*/8⌋, bit *j* mod 8, least significant bit first; the bitset has ⌈*n*/8⌉ bytes, unused high bits are 0; base64url without padding.
- On resume (`entry` is `resume`), if `v`, `n` and `h` all match the current file, the player restores the visited steps and the position. Otherwise the file changed: it ignores both and starts at the beginning.
- A packager MUST refuse a file whose suspend data, with all three bitsets, could exceed 4096 characters (more than about 8,000 steps). Players never drop `stage` or `text` to save space.

## 3. Completion

Completion follows Egatari 1.0 §9.2 and Egatari Player 1.0 P6: by default every step has been reached at least once in any mode; `metadata.completion.visitedFraction` lowers the threshold; `metadata.completion.reachedEnd` requires only reaching the final step of the last slide; `metadata.completion.checks` adds that every question has been answered (`"answered"`) or answered correctly (`"correct"`) at least once. Once completed, the status is never set back to `incomplete`.

## 4. Conformance

An LMS Binding (SCORM 1.2) packager MUST produce packages as in §1. A player claiming this binding MUST implement §2 and §3. Conformance is checked with the fixtures in [`../fixtures/`](../fixtures/) and by importing a package into Moodle (activity type *SCORM package*) with these cases, recording the Moodle settings used (*Force new attempt*, *Force completed*, *standards mode*, *grading method*):

1. **Suspend/resume (incomplete):** start, visit some steps (skipping some), close; status is `incomplete`; reopen resumes at the last position with the visited set restored.
2. **Completion:** visit every step in order; status becomes `completed`.
3. **Review after completion:** reopen a completed attempt; status stays `completed` and nothing is overwritten.
4. **Changed file:** replace the package with a reordered file of the same length; resume data is ignored (`h` differs).
