# Egatari Player 1.2

**Status:** Editor's Draft of Egatari Player 1.2; the current release is 1.1 (2026-12-30, tag `v1.1.0`). 1.2 adds one recommendation: captions name the speakers (P3). 1.1 added one to Egatari Player 1.0 (frozen on 2026-12-20, tag `v1.0.0`): playback pauses before the answer to a question (P1). Changes are listed in [CHANGES.md](CHANGES.md). It is versioned separately from the format: a player states which Egatari format versions it plays and which version of this document it follows.
**Editors:** Gendo Kumoi (Nagaoka University of Technology).
**Companion:** [Egatari 1.2](egatari-1.0.md), the format (referred to as *format*). References written §n are to the format; references written Pn are to this document.
**License of this document:** [CC BY 4.0](LICENSE.md).

The format describes what a document is: its slides, steps, narration, article, audio and components, and how they are stored in one HTML file. This document describes how a **player** shows an Egatari file. Players are separate from the format and anyone may write one (format §4.1); every Egatari file carries one conforming player, the bundled player, so that it plays anywhere.

## P0. Conventions

The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be interpreted as in BCP 14 [RFC 2119] [RFC 8174] when they appear in all capitals.

## P1. Display modes

| Mode | Who drives | Time | Typical use |
|---|---|---|---|
| `talk` (default) | the presenter step by step, or anyone through playback: start, pause, previous/next, jump, playback rate | real time of each step; during playback, advances along the timeline (format §5.5) with narration audio | live presentation, class, self-study, LMS |
| `video` | nobody (no controls) | advances along the timeline | recording and video export |

When a file opens in `video` for a viewer (not an export, e.g. through `offer.open`), the player shows one start control, because audio needs a user gesture (P3), and then advances along the timeline without further controls.

Self-study is not a mode: a learner plays the file in `talk` with playback. What a learner adds on top (annotations, saved progress, a library of files) belongs to the application that opens the file, not to the player (P5). Earlier drafts defined a third mode, `learn`; a player that meets `learn` in `offer`, an address parameter or an embedding command treats it as `talk`.

**Preview of later steps** is an option of every interactive mode, not a mode: steps not yet reached are either hidden (default) or shown faintly. The current step renders and animates as usual; only content of later steps is shown faintly, and components keep rendering their current step. Content marked `data-preview="none"` (format §8.4), and components that declare `preview: "none"` (format §8.4), keep their later steps hidden under preview: they are answers the audience is meant to work out first. Players draw faint content at the opacity given by the theme's `--preview-opacity` (default 0.45).

**Playback.** In `talk`, a player MUST offer playback: a start/pause control that advances along the timeline with the narration audio, and previous/next and jump that seek while keeping the playing state. During playback it MUST offer playback rates of at least 0.75, 1, 1.25, 1.5 and 2, keeping the pitch of speech; the timeline clock advances at the same rate, so the screen stays a function of *(i, k, t)*. Stepping by hand (the presenter's step keys) pauses playback; the playback controls for previous/next, going to a page number and choosing from the slide list seek and keep the playing state. During playback in `talk`, a player SHOULD pause before the step in which a component that asks the viewer a question (format §8.4, `questions`) shows its answer, and continue from that step when the viewer starts playback again; the viewer can always go on without answering. It does not pause when the answer is shown at the slide's first step or at the step in which the component first appears, in `video` or in a video export (new in 1.1). Presenter tools (presenter view, laser, pen) stay available; a player MAY tuck them away when the screen is narrow.

When embedded by a host (P8, format §10), the host MAY hide the player's own controls (`controls=0`) and provide equivalent ones itself (chapter list, playback rate, pause), and MAY restrict forward navigation as a course policy. The requirement to offer controls is then met by the host.

**Offered views.** Players SHOULD show only the modes and faces in `deck-meta.offer` (format §1.2) and open as `offer.open` states (defaults: all modes, the faces present, `metadata.primary`). What a player opens in is decided in this order, the first that applies winning: the viewer's or host's explicit choice (an address parameter such as `?mode=`, the embedding interface P8), then `offer.open`, then `metadata.primary` (face only), then the defaults by context (P2). Players MAY let the viewer override the offer.

## P2. Layouts and panes

Independently of the mode, a player arranges the file in **panes**. A layout is an arrangement of panes; every pane shows the same position, and layouts are views of one source (format §1.0), not different documents.

| Pane | Shows | In the file |
|---|---|---|
| **stage** | the talk face: one 16:9 slide stage at a time, animated | yes |
| **text** | the read face: the article (format §9C) when present, otherwise the narration of each step as body text, with each slide's stage scaled (not re-flowed) at its place | yes |

A pane of kind text is either **scrolled** (a vertical document) or **paginated** (single pages or a two-page **spread**). Page breaks MUST NOT split a step's block, a figure, a table or a display equation; a block taller than a page is scaled down to fit rather than split. Players choose the page breaks and the pairing of pages in a spread; page breaks can be switched off. Page breaks depend on the pane's size, fonts and language and are not part of the *(i, k, t)* determinism (format §1), which covers the stage; conformance tests of video frames and stage rendering do not cover pagination. A stage pane can also be paginated (one slide per page, for printing and handouts).

The usual layouts are named combinations:

| Layout | Panes | Typical use |
|---|---|---|
| `slides` | stage | talk, video |
| `flow` | text, scrolled | reading, portrait phones |
| `pages` (`pages=single\|spread`) | text, paginated — the read face as pages is a **book**; the talk face as pages is *slides in a book* | books, printing |
| `split` | stage + text | self-study on wide screens |
| — | stage + notes, text + notes, stage + text + notes | self-study with note-taking |

- **Synchronization.** All panes follow one position. Moving any pane — advancing the stage, scrolling or turning pages of the text — moves the others: the text to the step's block or to the article section of the slide (format §9C.5), the stage to the corresponding step. Switching layout MUST preserve the position (slide and step). During audio playback the current narration turn SHOULD be highlighted in the text, and a text pane follows it. When the viewer scrolls or turns the pages of a text pane during playback, the player MUST stop that pane following, without moving the position or stopping playback, and SHOULD offer a control that returns the pane to the playing position and resumes following (as lyrics and read-aloud views do); following also resumes when playback is started again. Outside playback, moving a text pane moves the position as above.
- **Stages placed in the text.** A text pane without an article places each slide's stage at its place in the narration (P2 table). Placed stages show their slide's final state *(i, last step, ∞)* and scroll with the text; scrolling moves the position (above) but does not play steps. A placed stage SHOULD NOT stay fixed over the text, which it would hide, with one exception: during playback, when the playing stage and the line being read cannot both be in view, a player MAY show a small copy of the playing stage in a corner of the pane (like a video's picture-in-picture), which the viewer can close or move and which disappears when the playing stage is in view again or playback stops; players SHOULD first scroll so that both are in view where they fit. Players SHOULD let the viewer open a placed stage on a stage pane (e.g. by activating it) to play its steps there. During playback, the stage of the playing slide is live (it shows the motion at *(i, k, t)*) and the text follows it as above; the others stay at their final states. With `prefers-reduced-motion`, the playing stage too shows final states of each step.
- **Detached panes.** A player SHOULD let the viewer move a pane into a separate window (e.g. the stage on a projector or a second display, the text on the laptop) and back. A detached pane stays synchronized with the others without network access, also when the document is opened from a local file; the mechanism is the player's (e.g. messages through the opening window; a same-origin broadcast channel only as an optimization). Closing it returns the pane to the main window. **Exactly one window plays the audio** at any time (by default the opening window; the viewer MAY move it, e.g. to the projector's speakers); other windows show the stage silently. The presenter view of `talk` is a detached arrangement of the same kind.
- **Reading aids.** A player that shows an article (format §9C) in a text pane MUST offer a table of contents (chapters and sections, marking the current one), search within the text, and a way back after following a link (P4.1); it SHOULD reopen a file where the viewer left off, remembered per viewer (P5). Page numbers of a paginated pane belong to that pane alone, since they change with its size, fonts and text size: players SHOULD NOT present them as references, and point at places by section, figure and table numbers (format §9C.1A). Players SHOULD let the viewer choose the background of a text pane (at least light, sepia and dark); the choice never changes the stage, whose colours carry meaning (format §8.4).
- **Text size.** In a text pane, players MUST let the viewer change the text size in at least three steps (e.g. small, medium, large) without horizontal scrolling, reflowing the text (scrolled or paginated); stages placed in the text scale with the pane, not with the text size. The choice is the viewer's, remembered per viewer (P5), never written into the file. Players SHOULD follow the user settings model of EPUB reading systems (e.g. Readium CSS) for text size and, where offered, line spacing.
- **Writing mode and page direction.** An article with `writing-mode: vertical-rl` (format §9C.2) is shown in vertical writing; paginated, its pages progress from right to left and a spread puts the earlier page on the right. "Next page" then moves leftward: the left arrow key and a tap or swipe on the left side go forward. Slides (the stage) stay horizontal.
- **Keys (informative).** Players with keyboard control are encouraged to use `r` (read) to cycle stage → stage + text → text, `Shift+R` to switch the text pane between scrolled and paginated (single page or spread chosen by width; by default scrolled beside the stage, a spread when the text pane alone fills a wide screen), and to keep `b` (black screen) and `w` (white screen) for their meaning in presentation software.
- **Defaults.** Players SHOULD choose by context: `slides` for `talk` and `video`; during playback of a document whose primary face is `read`, `split` on wide screens and `flow` on narrow (portrait phone) screens; `flow` for `read`; `pages` when printing. A document declares which face is primary in `metadata.primary` (`"talk"` or `"read"`, default `"talk"`); players open on that face. A file may carry both faces, but typically one is primary: slides for a talk, a book for a textbook. A viewer's choice of layout and panes MAY be remembered per viewer (P5), never in the file. Hosts MAY set `layout=` when embedding (P8). **Precedence:** when embedded, the host's `layout=` and mode win over the viewer's remembered choice; otherwise the viewer's choice wins over `metadata.offer.open` (P1), which wins over the defaults above.

## P3. Playback

A conforming player MUST: render any *(i, k, t)* deterministically; implement the modes that P9 requires and the preview option (P1); play the formats in format §5.1; start audio only after a user gesture (a visible start/resume control); pause when the page is hidden; honor `prefers-reduced-motion` by rendering final states, except for a component that declares elapsed time as its content (a clock or countdown, `clock` declared on the component, format §8.4), which still receives the real *t* and drops only decorative motion; and work from `file://` with no network access.

**Captions.** A player SHOULD offer captions of the narration (the turns of the current step, format §4) during playback in `talk` and in `video`, let the viewer turn them on and off and change their size, and remember the choice per viewer (P5). In a document that declares two or more speakers (format §8.2 *Speakers*; `speakers` in `deck-meta`), captions SHOULD start each turn of a declared speaker with the speaker's name, set apart from what is said, in every step, also in a step of one turn: whoever starts in the middle can tell who speaks. In a document that declares one speaker, they SHOULD do so in a step that also has a turn of another speaker. Where names are shown, a turn without a declared speaker SHOULD start with a word for its role in the same way, so that it does not look like a turn of the speaker before it; a player MAY let the viewer turn the names off. The presenter's notes and the script, where a player shows them, SHOULD name the speakers in the same way, at least where captions do; they MAY also do so elsewhere. A turn whose `speaker` is not in `speakers` is shown by its role (new in 1.2).

**Files that cannot be played.** When a file is malformed or truncated, or a runtime block or audio record fails its integrity check (format §3), a player SHOULD say so instead of silently showing part of the document, naming what is missing (for example, the audio of some steps).

**Information panel.** Players SHOULD show, in their information panel, the format version the file follows, the bundled player and the producer, in that order (format §4.1).

## P4. Links

### P4.1 Links to slides

The syntax of links to slides is in format §9.1A.

- Following a link moves to step 0 of that slide (or the given step) at its final state in `talk` mode; during playback and in `video` mode it seeks there and keeps the current playing state. In the `flow` and `pages` layouts it scrolls to that step's block (in `split`, both sides move). Players SHOULD offer "back" to the position before the most recent link.
- Players MAY accept other address forms (for example a slide number such as `#3`); they are not part of the format, and files and hosts MUST NOT rely on them.
- Players MUST keep link navigation inside the document (no top-level navigation). When embedded (P8), a link produces a `position` event with `cause: "link"`, and a host that restricts navigation (P1) MAY veto it; players then stay where they are.

### P4.2 Links that leave the file

**Links that leave the file** are a phishing surface like links in PDF files, and a browser shows less context than a PDF reader. A player MUST open them outside the file (a new browsing context, `noopener`, `noreferrer`) and MUST let the viewer see the destination's host before leaving (a confirmation, or a preview on hover or long press). It MUST ask for confirmation, showing the full destination, when the link's visible text names a different host than the destination, when the destination is not `https:`, or when it would download a file; it SHOULD NOT ask again for the same host in the same viewing session. Links within the file (format §9.1A) need no confirmation. Hosts that play files apply the same rule to links the file asks them to open. In detail: (a) players open only `https:`, `http:`, `mailto:` and `tel:` destinations and refuse every other scheme (`javascript:`, `data:`, `blob:`, `file:` as an absolute address, …); every destination other than plain `https:` is confirmed each time; (b) in a document opened from a file, a relative link to a neighbouring file is confirmed each time; (c) a destination carrying user information (`user:pass@`) or an internationalized host (`xn--` labels) is treated like a different host and confirmed each time; (d) "names a different host" means any host-like token in the link's visible text that differs from the destination's host, ignoring a leading `www.`, a subdomain counting as different (players MAY narrow host-like tokens with a public-suffix list to avoid needless confirmations); (e) "would download" means a `download` attribute (a player cannot know a server's response in advance); (f) only plain `https:` hosts are remembered for the session, in memory only; where the platform needs a fresh tap to open a new browsing context (e.g. a host acting on `openLink`, P8, on Safari), a single tap on an open control without the warning counts as not asking again; (g) where the player cannot open a new browsing context (an editor's sandboxed preview), it shows the destination without a way to open it; (h) links the player itself generates (e.g. joining a live room in the browser, saving an attachment) are not file content and need no confirmation, provided the player shows their destination host in its own interface and no document markup can mark a link as such; (i) a browser's own "open in new tab" cannot be intercepted, and the browser then shows the address itself.

### P4.3 Bookmarks

The markup of bookmarks is in format §8.0 (`data-bookmark`).

- In `talk` mode a player SHOULD offer one control per bookmark, labelled with its name, in its control bar and in the presenter view. Choosing one moves to that slide's final state as a link to `#<slide id>:concl` does (P4.1), and "back" returns to the position before it.
- Players with keyboard control SHOULD use `q` to go to the next bookmark after the current position; pressing it after the last bookmark returns to the position before the first `q` of the series.
- A slide list SHOULD show a slide's bookmark name beside its title.
- Bookmark controls are presenter tools: players MUST NOT show them in `video` mode or in print.

## P5. Viewer preferences and learner data

Learner data never enters the file (format §9.1B).

- **Preferences.** A viewer's choices of layout, panes, text size and text background, and the position to reopen at (P2), are remembered per viewer by the player in the browser's own storage, never in the file. A player MUST work when that storage is empty, unavailable or cleared. A player in a sandboxed frame has no storage of its own (format §10.1); there the host keeps them: the player sends a `prefs` event when the viewer changes a preference and applies a `prefs` command (P8), and a host that keeps them SHOULD reopen the file at the last `position` it received (with `seek`) and send `prefs` before the first step.
- **Annotations are not the player's.** Highlights, ink that is kept, comments, recall masks and their export are the work of the application that opens the file (Egatari Viewer, a learning platform). How they are anchored and exchanged is described in [Egatari annotations](annotations.md) (draft, informative), so that applications agree. The player's own pen and laser (P1) are presenter tools: their strokes last for the viewing session and are not learner data to be saved.

## P6. Tracking adapters

A player SHOULD expose progress through a tracking adapter, detected in this order: SCORM 1.2 API (`window.API` in a parent frame), then `postMessage` to the parent, then local storage. Events: `started`, `step` (`{slideKey, stepKey, index, total, via}`), `answer` (`{slideKey, id, correct, value?}`, when a component reports an answer, format §8.4), `completed`, `suspend` (`{location, data}`). `via` is `"stage"` when the step was played on a stage, or `"text"` when it was read in a text pane: its block, or the article section of its slide (format §9C.5), was in view for a few seconds (players choose, e.g. three) and not scrolled past. A step the stage only moved to because it followed the text pane (synchronization, P2) is not played on the stage; it counts as `"text"` if it was read as above. Players record the two separately. The SCORM 1.2 binding is defined in [`bindings/scorm12.md`](bindings/scorm12.md). A player lists the adapters it implements in `deck-meta.tracking`; completion rules are read from `deck-meta.completion` so that play-only files can be tracked. Completion defaults to "every step visited", played or read; `metadata.completion` MAY set `{"visitedFraction": number}` or `{"reachedEnd": true}`, and `"played": true` to count only steps played on a stage, and `"checks"` to require answered or correct questions (format §9.2). Questions are not assessment: their answers are in the file (format §9.2); a host that needs grades uses its own.

## P7. Source extraction

A player SHOULD offer to save the archive layer as a ZIP of `files` plus `audio/manifest.json`, so the source remains recoverable without any editor.

## P8. Embedding

A host page (a learning platform, an LMS plugin, a video tool) MAY embed an Egatari file in an `<iframe>` and drive it. A player that supports embedding MUST, when loaded with the query parameter `embed=1`, accept messages from `window.parent` via `postMessage` (objects with a string member `egatari`) and ignore messages from any other source. Query parameters `mode`, `layout`, `controls=0` and `preview=1` set the initial state. Every command MAY carry an `id`; the player echoes it in the reply or acknowledgement. Times are seconds as floating-point numbers.

Commands (host → player):

| Message | Effect / reply |
|---|---|
| `{egatari:"seek", id?, slide, step, t}` | go to *(slide, step, t)*; `slide` is a slide key or index, `step` a step key, `t` seconds or `null` for ∞. Reply `seeked` |
| `{egatari:"play", id?}` / `{egatari:"pause", id?}` | start / pause timeline playback with audio. If the browser refuses to start audio, reply `playBlocked` |
| `{egatari:"rate", id?, value}` | playback rate (P1) |
| `{egatari:"mode", id?, mode}` / `{egatari:"layout", id?, layout}` / `{egatari:"preview", id?, on}` / `{egatari:"controls", id?, visible}` | display mode, preview of later steps, the player's own controls |
| `{egatari:"prefs", id?, prefs}` | apply viewer preferences the host kept (P5): an object with any of `layout`, `textSize`, `textBackground`, `captions`, `captionSize`, `characters`; unknown members are ignored |
| `{egatari:"snapshot", id, slide, step, t, maxWidth?}` | OPTIONAL: reply `{egatari:"snapshot", id, png}` with a `data:image/png` of that position (`t` `null` = ∞), without changing the visible position. A player that does not implement it replies `{egatari:"error", id, code:"unsupported"}` |

Events (player → host; target origin `*`; payloads contain no private data):

| Message | When |
|---|---|
| `{egatari:"ready", version, formats, player, commands, docId, sourceSha256?, timeline:[{slideIndex, slideKey, stepKey, slideTitle, dur}]}` | once per loaded document, after the parts have mounted and the opening position is settled, before the first `position`; commands sent in reply take effect. `version` is the player's own version (`deck-meta.player.version`); `formats` lists the major.minor versions of the format it plays (e.g. `["1.0"]`), `player` the version of this document it follows (e.g. `"1.0"`), `commands` the commands it accepts; `docId` is `null` when the file has none; `slideTitle` is the slide's title as in the readable layer (format §2.1); `dur` is the step's duration in seconds at rate 1 |
| `{egatari:"seeked", id?, slideKey, stepKey, t}` | after a seek has been applied |
| `{egatari:"position", slideKey, stepKey, t, cause}` | MUST on every step change (`cause`: `play`, `seek`, `control`, `link`); during playback a player MAY also send it between step changes, at most 4 times per second, driven by a clock it already has (e.g. the audio element's `timeupdate`); it need not add a timer for this. Scrolling or turning pages in a text pane is a `seek` |
| `{egatari:"stepEnded", slideKey, stepKey}` | when a step has played to its end during playback (not when skipped; moving to another step by scrolling or turning pages in a text pane is a skip) |
| `{egatari:"state", playing, rate}` | whenever playing state or rate changes, including by the player's own controls |
| `{egatari:"playBlocked", id?}` | audio could not start for lack of a user gesture |
| `{egatari:"turn", slideKey, stepKey, index}` | OPTIONAL: when narration turn `index` starts; `index` is 0-based within the step's turns (format §4). It marks the same moments at which a text pane highlights the current turn |
| `{egatari:"ended"}` | after the last step of the timeline |
| `{egatari:"openLink", href, text, download?}` | when the viewer activates a link that leaves the file (format §11) and the player cannot open it itself (e.g. in a sandboxed frame without popups); sent only on the viewer's own activation. `text` is the link's visible text (at most 200 characters); `download: true` when the link has a `download` attribute, which the host confirms every time or refuses. A host that acts on it treats it as untrusted and applies format §11 itself (schemes, confirmation showing the full destination, opening outside the file); it never opens anything without a tap in its own interface |
| `{egatari:"prefs", prefs}` | when the viewer changes a preference that P5 says is remembered, with the same members as the `prefs` command |
| `{egatari:"error", id?, code, message}` | a command failed or the file cannot be played |

Details of the commands and events: `slide` in `seek` is a slide key or a 0-based index (as `slideIndex` in `ready`); `step` is a step key, and an integer is read as that key; a missing `step` means `"0"` and a missing `t` means ∞. A seek replies with `position` (`cause: "seek"`) and then `seeked`. A seek with `t: null` during playback continues playback from the start of that step (`seeked` reports `t: 0`); while paused it shows the step at ∞ and stays paused (`seeked` reports `t: null`). `controls` shows or hides exactly what `controls=0` hides. `preview` applies only in the modes that have a preview of later steps (P1); in `video` it replies with `error`. `stepEnded` is sent only when playback reaches the end of a step, never for a skipped step; `ended` follows the last `stepEnded` and the `state` with `playing: false`. A command with a bad argument replies `{egatari:"error", id, code}` with the command's name as `code`; an unknown command replies with `code: "unsupported"`.

Preferences in `prefs` (command, reply and event) have these values: `layout` as in the `layout` command (`"slides"`, `"flow"` or `"split"`); `textSize` a number, the scale of a text pane's type (1 is the player's default; a player that offers only some sizes uses the nearest one); `textBackground` `"white"`, `"sepia"` or `"black"`; `captions` `true` or `false`; `captionSize` `"s"`, `"m"` or `"l"`; `characters` `true` or `false` (whether the characters of the [`cast`](extensions/cast.md) extension are shown). A player ignores a member whose value it does not know, as it ignores unknown members. The `prefs` command replies `{egatari:"prefs", id, prefs}` with the preferences now in effect. The `prefs` event is sent only when the viewer changes a preference with the player's own controls, not when a command changed it.

The first start of audio SHOULD happen through the player's own start control, because browsers (notably Safari on iPad) may not pass a user gesture in the host page into the frame; hosts SHOULD allow `autoplay` on the frame and MUST handle `playBlocked`. Since a sandboxed frame has the origin `null`, hosts MUST identify the player by `event.source === iframe.contentWindow`. The same messages serve the `postMessage` tracking adapter (P6). Embedding commands are unprivileged: they can only do what a viewer could do with the controls. Narration text is not sent at run time; hosts read `deck-narration` from the file.

## P9. Conformance

A conforming player of Egatari Player 1.1:

- MUST render any *(i, k, t)* of the stage deterministically (format §1.1), including *(i, k, ∞)*;
- MUST implement the `talk` mode with playback (P1); the `read` face of an article (format §9C) belongs to the `article-v1` feature, which a player MAY implement (a player that does not shows the slides and narration, format §9C.10) and, when it does, MUST implement as this document and format §9C describe;
- MAY implement the `video` mode;
- MUST provide components the context of format §8.4 and run them as format §6 requires;
- MUST play the audio formats of format §5.1, start audio only after a user gesture, pause when the page is hidden, honour `prefers-reduced-motion` as P3 says, and work from `file://` without network access;
- MUST leave the file's network policy (format §4.2) in force and handle links as P4 requires;
- MUST NOT write learner data into the file (format §9.1B).

- SHOULD make its own controls accessible: every control operable from the keyboard alone, with an accessible name and a visible focus; single-character key shortcuts can be turned off or remapped, or act only while the stage has focus (WCAG 2.2, 2.1.4); content revealed by a step is announced to assistive technology (e.g. a polite live region carrying the text of what appeared); the names of images, figures and components (format §8.0) are exposed; captions as P3; in a text pane, text enlarged to 400% reflows without horizontal scrolling (P2 Text size). Conformance to WCAG 2.2 level AA is the target for the player's own interface.

## References

- [RFC 2119], [RFC 8174] Key words. W3C Web Annotation Data Model. ADL SCORM 1.2 Run-Time Environment.
