# Egatari extension `cast` — Draft v1

**Status:** draft, 2026-12-04. Registered in [../extensions.md](../extensions.md). Owner: Egatari editors.

## 1. Purpose

Characters for the narration's speakers. A file declares its characters once. Players show the speaking character beside the slide while the narration plays, with its mouth moving with the voice, its eyes blinking and its expression following the narration; components show the same characters inside a slide (e.g. a conversation part). Consumers: producers (layout, checks, mouth timing, speech synthesis), players (characters, lines, credits), components through the context (§8.4).

## 2. Data

```json
"cast": {
  "v": 1,
  "form": "face" | "band",
  "size": "small" | "medium" | "large"?,
  "characters": { "<id>": <character> },
  "roles": {"expert": "<id>", "novice": "<id>"?},
  "speakers": {"<speaker id>": "<id>", …}?,
  "side": {"expert": "right", "novice": "left"}?,
  "faces": { "<stepKey>": [[turn, bound, "<expression>"], …] }?,
  "timing": { "<stepKey>": <timing> }?,
  "facePart": "<name>@<version>"?
}
```

- `form`: `face` (a head at a bottom corner of the slide) or `band` (a band along the bottom holding the heads and the current line). Without `form`, characters are declared for components only and the layout is unchanged.
- `size`: the size of the heads with `form: face` (§2.4): `small` (default), `medium` or `large`. One size for the file, chosen by the author for the lesson (small beside a talk, large when the characters carry the narration). Ignored with `form: band`.
- `roles`: the character of each narration role (core §1.3: single-speaker files use `expert` only). `side`: defaults `expert` right, `novice` left.
- `speakers` (Egatari 1.2): the character of each declared speaker (core §8.2 *Speakers*), and, under the keys `facilitator` and `peer`, of turns of these roles without a declared speaker. A turn whose speaker is not listed uses `roles`; one of role `facilitator` then counts as `expert`, and of role `peer` as `novice`. A character stands on the side of its speaker's role, `facilitator` as `expert` and `peer` as `novice`. A key that is neither a declared speaker nor `facilitator` or `peer` (e.g. left after a speaker was removed) is ignored by players, and producers SHOULD report it. When several characters share a side, one is shown at a time: the one that spoke last on that side of the slide up to the current position, or, before any has spoken, the first that will. In captions and lines, the declared name of a speaker is used, not the character's `name`.
- `faces`: where the narration's expressions (§2.5) stand, written by the producer from the `{face}` constructs of each step: `turn` the index of the turn in the step, `bound` the index in the step's `bounds` of the boundary before it in that turn, or `null` when it stands before any boundary of the turn. In source order.
- `timing`: §2.3. Steps are addressed by step key (`<slide id>:<step>`), as in `index.audio`.
- `facePart`: in `deck-extensions` only, the library part that draws drawn looks (§2.1), written by the producer when a character has a drawn look and the producer carries such a part (core §6.1).
- At most 8 characters; ids `^[a-z][a-z0-9-]{0,31}$`.

### 2.1 Character

```json
{
  "name": "<name>" | {"<lang>": "<name>", …},
  "colour": "<theme colour role>",
  "look": <drawn> | <layered>,
  "motion": {"blink": {"every": 4, "spread": 0.5, "for": 0.15}?, "sway": {"x": 2, "y": 3, "period": 3.5}?}?,
  "credit": "<credit line>"?, "license": "<SPDX id or URL>"?
}
```

- `colour`: a theme colour role (e.g. `term`, `emph`), used for the frame of the character's lines and for a drawn look.
- **Drawn look** `{"kind": "face", "style": "round" | "square" | "drop"}`: players and components draw a simple face (eyes, mouth, brows) for every state below, in the theme's colours. When the data names a `facePart`, a player that knows that part's interface (given in its library's catalogue) SHOULD draw with the value `egatariParts.get(facePart)` returns, so that players and components show the same faces; when it returns `null`, or the player does not know the part, the player draws its own simple face.
- **Layered look** `{"kind": "layers", "size": [w, h], "layers": [<layer>, …]}`, drawn in order (first at the back). A layer is `{"part": "base" | "eyes" | "mouth" | "brows" | "other", "images": {"<state>": "<image>", …}}`. An image is a file of the document, not data inside the index (which would make the index too large and carry each image twice): in the index, `<image>` is its archive path (core §3.3), RECOMMENDED under `cast/<character id>/`; in `deck-extensions`, it is `egatari:<blobId>` or, in a build that is not portable, a `data:` URI, as `src` in `deck-audio` (core §4). Each image is `image/png` or `image/webp`, at most 200,000 bytes, of size `size` (at most 1024 px on each side). The images of all characters together are at most 8,000,000 bytes; producers SHOULD warn above 2,000,000. States by part:
  - `eyes`: `open` (required), `closed`, optional in-between `half`; a blink plays open → half → closed → half → open.
  - `mouth`: `closed` (required), `open`; optional `a`, `i`, `u`, `e`, `o` (vowel mouths, reserved, §2.3).
  - `base`, `brows`, `other`: `default`.
  - Any state may have expression variants `<state>@<expression>` (e.g. `open@happy`, `default@angry`); a missing variant falls back to the plain state.
- **Expressions** (closed set): `neutral`, `happy`, `sad`, `angry`, `surprised`, `fear`, `relaxed` — VRM 1.0's emotion presets plus `fear`, which most speech engines also offer.
- **Motion** is a function of time, so that rendering stays a function of *(i, k, t)* (core §1): no unseeded randomness, no wall clock. `blink.every` seconds on average (default 4), intervals within `every × (1 ± spread)`, eyes closed for `for` seconds; the sequence of intervals is drawn from a pseudo-random generator seeded by the character id and the slide, so that characters do not blink in step and every player and every video export blinks the same way: mulberry32 seeded with the FNV-1a 32-bit hash of the UTF-8 bytes of `<character id>\n<slide key>`, each interval `every × (1 + spread × (2u − 1))` for the next value `u` in [0, 1). Each interval ends at the start of a blink: eyes `half` for 0.05 s, `closed` for `for` seconds, `half` for 0.05 s (open instead of `half` when a layered look has no `half` image); where blinks overlap, `closed` wins over `half` and `half` over `open`. Motion time is **slide time**: the lengths of the slide's earlier steps (core §5.5) plus *t*, so that blinking does not restart, and sway does not jump, at each step; *t* beyond a step's length (a presenter staying on a step) keeps it going. `sway`: a slow sine movement of the head (px, seconds); default none for `layers`, small for `face`.
- Under `prefers-reduced-motion` the characters are still images: eyes open, mouth closed, no sway (Player P3).

### 2.2 Speaking and lines

- **Who is speaking.** During a turn's interval (§2.3 `turns`), that turn's role's character is fully opaque and the other characters are shown at reduced opacity. Without `turns` for the step, the character of the step's first turn is highlighted.
- **Mouth.** The speaking character's mouth is `open` within the intervals of §2.3 `mouth` and `closed` otherwise. Without `mouth` for the step, the mouth alternates at a fixed rhythm (8 changes per second, from the start of the turn) within the turn's interval; a step of one turn has the whole of its audio as that turn's interval (as §2.3 writes for recorded audio of one turn); without either, in a step of several turns, it does not move. When the narration is read by the device (core §5.6), a player MAY move the mouth at the fixed rhythm while the device speaks a turn; this is outside the timeline and never in video.
- **Lines** are the captions (Player P3). With `form: band` they appear inside the band, beside the speaking character, framed in that character's `colour`; otherwise as ordinary captions, kept between the heads, with the speaker's name first.
- Characters are decorative for assistive technology (hidden from it); the speaker's name is in the captions and the readable layer already labels roles.

### 2.3 Timing (producers)

A producer that writes audio for a step writes its timing, computed from that audio:

```json
"<stepKey>": {"audio": "<sha256 of the audio blob>", "turns": [[start, end], …]?, "mouth": [[start, end], …]?}
```

- `turns`: one interval per turn of the step, in order, in seconds of the step's audio (as `cues`, core §5.3). The producer knows them when it joins the turns (core §5.1). For recorded or imported audio of one turn, the whole step is one interval; with several turns, `turns` is omitted unless they were placed by the user or measured.
- `mouth`: the intervals in which the voice is loud enough to show an open mouth (informative: RMS in 20 ms windows above a threshold, e.g. 15 dB below the −20 LUFS target for normalized speech (−35 dBFS), or relative to the step's own speech level for recorded or imported audio that was not normalized; open intervals at least 0.06 s, closed gaps at least 0.04 s). Times rounded to 0.01 s.
- `audio` binds the timing to the audio it was computed from: a player uses the timing only when it equals the `sha256` of the step's current audio, and otherwise behaves as without timing. Editors recompute timing whenever they replace a step's audio.
- **Edits.** Changing a step's narration or audio stays a tier A edit (core §7.2): the editor rewrites that step's entries of `faces` and `timing`, in the index and in `deck-extensions` (affected entries of the runtime JSON blocks), without rebuilding. Changing `form`, `size`, `roles`, `side` or the characters changes the layout and is a tier B edit.
- *Reserved for a later version:* vowel intervals `[[start, end, "a"|"i"|"u"|"e"|"o"], …]` selecting the vowel mouths, from speech synthesis that reports mora timing (e.g. VOICEVOX) or from alignment. v1 players ignore vowel mouths.

### 2.4 Layout (producers)

- `face`: each head sits at a bottom corner, on the side of its role. Its side is the theme metric `--cast-head` (default 160 px of the 1280×720 slide: the space the slide layout leaves below the body, so that a small head reaches up to the body's bottom edge) for `size: small`, 1.5 times it for `medium` and 2 times it for `large` (240 and 320 px by default, a quarter of the slide's width). The conclusion line ends short by the head's width on each side with a character. Slides without a conclusion line (`cover`, `sec`, `noconcl`) keep the head at the same corner; producers' quality checks report body content inside the head's square. On vertical slides (`layout-tate`), the heading column and the conclusion column end short by the head's height at the bottom. The body is otherwise unchanged.
- `band`: a band of theme metric `--cast-band` (default 112 px) along the bottom; the body and the conclusion line sit above it, and the page number moves above it. Quality checks measure the body in the remaining area as usual.
- The layout is written into the slides at build; a player that ignores `cast` shows the same slides with the space empty.

### 2.5 Expressions in the narration (core §8.2)

`{face:<expression>}` inside a turn, with an expression of §2.1. Like `{note}`, it is not a boundary: it is removed from the display text, captions, `ttsParts` and `inputHash` (core §5.4), so adding or changing expressions never makes audio stale. The expression changes at the start of the turn when it stands before any boundary, otherwise at the time of the boundary before it; it lasts to the next `{face}` or to the end of the turn, then returns to `neutral`. Readers that do not implement `cast` drop it.

**Speech synthesis.** By default, expressions do not reach the speech engine. A producer MAY pass them when the authoring folder's voice configuration asks for it, through a mapping kept there, never in the file (informative: Irodori-TTS emoji 😊 happy, 😭 sad, 😠 angry, 😲 surprised, 😰 fear, 😌 relaxed; Fish Audio `[happy]`; VOICEVOX and Style-Bert-VITS2 a style per character; Azure `mstts:express-as`; Gemini the turn's `style`). It then records this in `recipe.processing` (e.g. `face=<mapping id>`), and treats a step whose expressions changed since the audio was made as needing new audio, by its own record of the expressions used. *(Informative: with the same mapping for every engine, the change of voice can sound unnatural; lessons usually do not need it.)*

### 2.6 Viewer control

Players MUST let the viewer show or hide the characters and, separately, the lines (the captions control) at any time, and SHOULD remember both per file. Initial state: `face` — characters on, lines off; `band` — both on. Embedding hosts read and set the choice as the preference `characters` (`true` or `false`, Player P5).

### 2.7 Modes

Talk, lecture and video modes show characters. Video export MAY offer to leave them out (the reserved space stays empty). The presenter's notes keep speaker labels. The book face and print show neither characters nor lines; the space reserved at build stays blank.

### 2.8 Components (core §8.4)

The component context gains an optional member `cast` (`{id: {name, colour, look}}`, names resolved), present when the player implements this extension. Components refer to characters by id; without `cast` they show names only.

## 3. Authoring source

`egatari.json` `extensions.cast` (core §3.3) of the same shape without `faces` and `timing`, with image paths in the working folder (`"cast/bob/eyes-open.png"`), which are also their archive paths; producers add them to the file at export after stripping metadata (core §3.3) and write `faces` from the narration and `timing` from the audio. Narration: `Expert:` / `Novice:` as today, and `{face:…}`.

## 4. Play-only derivatives

Copied into `deck-extensions` (core §3.7, §4), with images as `egatari:<blobId>`; a play-only derivative keeps the image blobs so referenced (core §3.7). Nothing is withheld.

## 5. Network

None.

## 6. Data leaving the device

None.

## 7. When ignored

Same rendering and timing as without the extension, the reserved space empty; `{face:…}` dropped; components show names only.

## 8. Security and privacy

Images are raster only, decoded as images; limits as above. `egatari:<blobId>` carries no media type (a play-only derivative has no index): players take the type from the bytes and accept only a PNG signature (`89 50 4E 47 0D 0A 1A 0A`) or a WebP one (`RIFF`, four bytes, `WEBP`), never SVG or any other format; producers check the same when they add an image. Players SHOULD show each character's `credit` and `license` with the file's credits ("About this lesson"). Producers SHOULD warn when a `layers` character has no `credit`. Character material whose terms forbid redistribution must not be embedded (informative: many yukkuri and standing-character materials forbid redistribution, including giving the material to others).

## 9. Tests

Valid and invalid data; a file with and without `cast` rendered identically by an ignoring player apart from the reserved space; the same frame for the same *(i, k, t)* (blink, sway, mouth) in two players and in video; the mouth opens only within `mouth` intervals of the speaking role's turn; timing whose `audio` does not match is ignored; adding `{face}` leaves `inputHash` unchanged; the expression changes at the turn start or the preceding boundary; viewer choices persist; nothing in print; quality check reports body content in the head's square, for each `size`.

## 10. Changes

- 2026-12-04: draft v1 registered (owner 2026-12-04, handoff #142).
