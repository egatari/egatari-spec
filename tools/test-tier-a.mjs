// Check the tier A fixtures in fixtures/tier-a/ (§7.2): each file is a tier A edit of its base
// (expect.json `base`, relative to fixtures/). Written from the specification text, without a producer:
// 1. Every byte outside the tier A regions is identical to the base: the regions are the runtime JSON
//    blocks, the readable layer's step entries, the index (`egatari-index`), the blobs, and the new
//    font supplements.
// 2. The index's data-sha256 is the SHA-256 of its text (§2.2); every blob listed in the index is present.
// 3. Font supplements: `egatari-font-supplement-<n>`, n canonical decimal, one greater than the largest
//    existing one (from 0); each new supplement directly follows the last font style element of the base
//    (whitespace only between); it holds only @font-face rules whose family, weight and style are those of
//    an embedded face; every character of the edited narration that the base's embedded faces do not
//    cover is covered by a supplement range afterwards; existing font style elements are unchanged.
// 4. The edit is what expect.json says: `narration` lists texts the readable layer must now contain.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dir = path.join(root, 'fixtures', 'tier-a');
const sha = (s) => crypto.createHash('sha256').update(Buffer.from(s, 'utf8')).digest('hex');
const SUP = /^egatari-font-supplement-(0|[1-9][0-9]*)$/;
const RUNTIME = ['deck-meta', 'deck-narration', 'deck-marks', 'deck-audio', 'deck-timing', 'deck-attachments', 'deck-extensions'];

// Elements are found by their start tags; the documents are producer output, so attribute values hold no '>'.
function elements(html, re) {
  const out = [];
  for (const m of html.matchAll(re)) {
    const tag = m[1];
    const end = html.indexOf(`</${tag}>`, m.index) + tag.length + 3;
    out.push({ start: m.index, end, text: html.slice(m.index, end), open: m[0] });
  }
  return out;
}
const fontStyles = (html) => elements(html, /<(style)\b[^>]*>/g).filter((e) => e.text.includes('@font-face'));
const idOf = (open) => (/\bid="([^"]*)"/.exec(open) || [])[1];

// Replace the tier A regions with placeholders; what remains must be byte-identical.
function skeleton(html) {
  const cut = [];
  for (const e of elements(html, /<(script)\b[^>]*>/g)) {
    const id = idOf(e.open) || '';
    if (id === 'egatari-index' || RUNTIME.includes(id)) cut.push([e.start, e.end, `«${id}»`]);
    else if (id.startsWith('egatari-b-')) cut.push([e.start, e.end, '«blob»']);
  }
  for (const e of elements(html, /<(div) data-step-key="[^"]*"[^>]*>/g)) cut.push([e.start, e.end, '«step»']);
  for (const e of elements(html, /<(style) id="egatari-font-supplement-[^"]*"[^>]*>/g)) {
    // the supplement and the whitespace before it
    let s = e.start; while (s > 0 && /\s/.test(html[s - 1])) s--;
    cut.push([s, e.end, '']);
  }
  cut.sort((a, b) => a[0] - b[0]);
  let out = '', at = 0;
  for (const [s, e, r] of cut) { out += html.slice(at, s) + r; at = e; }
  out += html.slice(at);
  // several blobs in a row are one region: their number may change
  return out.replace(/(«blob»\s*)+/g, '«blobs»');
}

function parseRange(v) {
  return v.split(',').map((x) => x.trim().replace(/^U\+/i, '')).filter(Boolean).map((x) => {
    if (x.includes('?')) return [parseInt(x.replace(/\?/g, '0'), 16), parseInt(x.replace(/\?/g, 'f'), 16)];
    const [a, b] = x.split('-'); return [parseInt(a, 16), parseInt(b || a, 16)];
  });
}
function faces(css) {
  return [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => {
    const p = (k) => (new RegExp(`(?:^|;)\\s*${k}\\s*:\\s*([^;]*)`).exec(m[1]) || [])[1]?.trim();
    return { family: (p('font-family') || '').replace(/^["']|["']$/g, ''), weight: p('font-weight') || '400', style: p('font-style') || 'normal', range: p('unicode-range') ? parseRange(p('unicode-range')) : null };
  });
}
const covers = (fs_, cp) => fs_.some((f) => !f.range || f.range.some(([a, b]) => cp >= a && cp <= b));
const readable = (html) => elements(html, /<(div) data-step-key="[^"]*"[^>]*>/g).map((e) => e.text.replace(/<[^>]*>/g, '')).join('\n');

let total = 0, failed = 0;
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.expect.json')).sort()) {
  const name = f.slice(0, -'.expect.json'.length);
  const expect = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const html = fs.readFileSync(path.join(dir, `${name}.ega.html`), 'utf8');
  const base = fs.readFileSync(path.join(root, 'fixtures', expect.base), 'utf8');
  const bad = [];

  // 1. outside the regions
  const sa = skeleton(base), sb = skeleton(html);
  if (sa !== sb) {
    let i = 0; while (i < sa.length && sa[i] === sb[i]) i++;
    bad.push(`bytes outside the tier A regions differ at ${i}: ${JSON.stringify(sa.slice(i, i + 60))} vs ${JSON.stringify(sb.slice(i, i + 60))}`);
  }

  // 2. index hash and blobs
  const idx = elements(html, /<(script)\b[^>]*\bid="egatari-index"[^>]*>/g)[0];
  const body = idx.text.slice(idx.open.length, -'</script>'.length);
  if ((/data-sha256="([0-9a-f]{64})"/.exec(idx.open) || [])[1] !== sha(body)) bad.push('index data-sha256 does not match');
  const index = JSON.parse(body);
  const present = new Set(elements(html, /<(script)\b[^>]*\bid="egatari-b-[^"]*"[^>]*>/g).map((e) => idOf(e.open)));
  for (const [h, b] of Object.entries(index.blobs || {})) {
    for (let k = 0; k < (b.chunks || 1); k++) if (!present.has(`egatari-b-${h}-${k}`)) bad.push(`blob ${h} chunk ${k} missing`);
  }

  // 3. font supplements
  const before = fontStyles(base), after = fontStyles(html);
  for (const e of before) if (!after.some((x) => x.text === e.text)) bad.push(`font style ${idOf(e.open)} changed or removed`);
  const nums = (list) => list.map((e) => idOf(e.open)).filter((id) => SUP.test(id || '')).map((id) => Number(SUP.exec(id)[1]));
  const had = nums(before), now = nums(after);
  const added = after.filter((e) => !before.some((x) => x.text === e.text));
  let next = had.length ? Math.max(...had) + 1 : 0;
  const lastBefore = before[before.length - 1];
  const anchor = html.indexOf(lastBefore.text) + lastBefore.text.length;
  let pos = anchor;
  for (const e of added) {
    const id = idOf(e.open);
    if (id !== `egatari-font-supplement-${next}`) bad.push(`supplement id ${id}, expected egatari-font-supplement-${next}`);
    if (html.slice(pos, e.start).trim() !== '') bad.push(`${id} does not follow the last font style element`);
    pos = e.end; next++;
  }
  if (now.length !== new Set(now).size) bad.push('duplicate supplement numbers');
  const embedded = before.flatMap((e) => faces(e.text));
  const key = (x) => `${x.family}|${x.weight}|${x.style}`;
  for (const e of added) {
    const css = e.text.replace(/^<style[^>]*>|<\/style>$/g, '');
    if (css.replace(/@font-face\s*\{[^}]*\}/g, '').trim() !== '') bad.push(`${idOf(e.open)} holds more than @font-face rules`);
    for (const x of faces(css)) if (!embedded.some((y) => key(y) === key(x))) bad.push(`${idOf(e.open)}: face ${key(x)} is not embedded`);
  }
  // characters the edit brought in: in the readable layer now, not before
  const old = new Set(readable(base));
  const newText = [...readable(html)].filter((c) => c.codePointAt(0) > 0x7f && !old.has(c));
  const allAfter = after.flatMap((e) => faces(e.text));
  // the families the narration is shown in (expect.json); a character the base does not cover in
  // such a family must be covered there afterwards
  const missing = new Set();
  for (const ch of new Set(newText)) {
    const cp = ch.codePointAt(0);
    for (const fam of expect.supplement?.families || []) {
      const fb = embedded.filter((x) => x.family === fam), fa = allAfter.filter((x) => x.family === fam);
      if (!fb.length) { missing.add(`${fam} is not embedded`); continue; }
      if (!covers(fb, cp) && !covers(fa, cp)) missing.add(`${fam}:${ch}`);
    }
  }
  if (missing.size) bad.push(`not covered after the edit: ${[...missing].join(' ')}`);
  // the characters the fixture is about: not covered by the base, covered afterwards
  for (const ch of expect.supplement?.chars || '') {
    for (const fam of expect.supplement.families) {
      if (covers(embedded.filter((x) => x.family === fam), ch.codePointAt(0))) bad.push(`${fam} already covers ${ch} in the base`);
      if (!newText.includes(ch)) bad.push(`${ch} is not in the edited narration`);
    }
  }
  if (expect.supplement) {
    if (added.length !== expect.supplement.count) bad.push(`${added.length} supplements added, expected ${expect.supplement.count}`);
    const got = added.map((e) => idOf(e.open)).join(',');
    if (got !== expect.supplement.ids.join(',')) bad.push(`supplement ids ${got}, expected ${expect.supplement.ids.join(',')}`);
  }

  // 4. the edit
  for (const t of expect.narration || []) if (!readable(html).includes(t)) bad.push(`readable layer lacks ${JSON.stringify(t)}`);

  total++;
  if (bad.length) failed++;
  console.log(`${bad.length ? 'FAIL' : 'ok  '} tier-a/${name}${bad.length ? '\n     ' + bad.join('\n     ') : ''}`);
}
console.log(`\n${total - failed}/${total} tier A fixtures`);
process.exit(failed ? 1 : 0);
