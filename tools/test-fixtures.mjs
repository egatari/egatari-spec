// Check the JSON Schemas against fixtures/index/{valid,invalid} and fixtures/runtime/{valid,invalid},
// the runtime blocks of the document fixtures, the inputHash vectors,
// and the Egatari Text fixtures in fixtures/article-text/ (§9C.2).
// `node tools/test-fixtures.mjs --update-article-text` rewrites every valid/*/expected.json.
import Ajv from 'ajv/dist/2020.js';
import { mystParse } from 'myst-parser';
import { proofDirective } from 'myst-ext-proof';
import { exerciseDirectives } from 'myst-ext-exercise';
import { egatariAsideTransform } from './egatari-aside.mjs';
import { liftMystDirectivesAndRolesTransform, mystTargetsTransform, reconstructHtmlTransform, htmlTransform, containerChildrenTransform, captionParagraphTransform } from 'myst-transforms';
import { VFile } from 'vfile';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ajv = new Ajv({ allErrors: true, strict: false });
for (const f of fs.readdirSync(path.join(root, 'schema'))) ajv.addSchema(JSON.parse(fs.readFileSync(path.join(root, 'schema', f), 'utf8')));
const validate = ajv.getSchema('https://egatari.org/schema/egatari-index.schema.json');

let failed = 0, total = 0;
for (const kind of ['valid', 'invalid']) {
  const dir = path.join(root, 'fixtures', 'index', kind);
  for (const f of fs.readdirSync(dir).sort()) {
    const ok = validate(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
    const pass = ok === (kind === 'valid');
    total++;
  if (!pass) failed++;
    console.log(`${pass ? 'ok  ' : 'FAIL'} index/${kind}/${f}${pass ? '' : ' ' + JSON.stringify(validate.errors?.slice(0, 2))}`);
  }
}
// Runtime blocks (§4): fixtures/runtime/{valid,invalid}/<block id>.<case>.json against
// schema/<block id>.schema.json, and every runtime block of the document fixtures.
const blockSchema = (id) => ajv.getSchema(`https://egatari.org/schema/${id}.schema.json`);
for (const kind of ['valid', 'invalid']) {
  const dir = path.join(root, 'fixtures', 'runtime', kind);
  for (const f of fs.readdirSync(dir).sort()) {
    const v = blockSchema(f.split('.')[0]);
    const ok = !!v && v(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
    const pass = !!v && ok === (kind === 'valid');
    total++;
    if (!pass) failed++;
    console.log(`${pass ? 'ok  ' : 'FAIL'} runtime/${kind}/${f}${pass ? '' : ' ' + (v ? JSON.stringify(v.errors?.slice(0, 2)) : 'no schema')}`);
  }
}
// What the schemas cannot say (§3.6, §4): speaker ids and names are unique; textSegments concatenate to text.
{
  const read = (...p) => JSON.parse(fs.readFileSync(path.join(root, 'fixtures', ...p), 'utf8'));
  const sp = read('index', 'valid', 'speakers.json').metadata.speakers;
  const turns = Object.values(read('runtime', 'valid', 'deck-narration.speakers.json')).flatMap((s) => Object.values(s).flat());
  const checks = { 'speakers unique': ['id', 'name'].every((k) => new Set(sp.map((s) => s[k])).size === sp.length),
    'textSegments = text': turns.every((t) => !t.textSegments || t.textSegments.map((x) => x.text).join('') === t.text) };
  for (const [name, pass] of Object.entries(checks)) { total++; if (!pass) failed++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}`); }
}
const BLOCK_IDS = ['deck-meta', 'deck-narration', 'deck-marks', 'deck-audio', 'deck-timing', 'deck-attachments', 'deck-extensions'];
for (const d of ['documents', 'documents-1.0', 'tier-a']) {
  const dir = path.join(root, 'fixtures', d);
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.ega.html')).sort()) {
    const html = fs.readFileSync(path.join(dir, f), 'utf8');
    const bad = [];
    for (const id of BLOCK_IDS) {
      const m = html.match(new RegExp(`<script[^>]*\\bid="${id}"[^>]*>([\\s\\S]*?)</script>`));
      if (!m) continue;
      let data; try { data = JSON.parse(m[1]); } catch { bad.push(`${id}: not JSON`); continue; }
      // A file without player is a pre-1.0 draft (§7.1); its deck-meta is not a 1.0 deck-meta.
      if (id === 'deck-meta' && !('player' in data)) continue;
      const v = blockSchema(id);
      if (!v(data)) bad.push(`${id}: ${JSON.stringify(v.errors.slice(0, 2))}`);
    }
    const pass = bad.length === 0;
    total++;
    if (!pass) failed++;
    console.log(`${pass ? 'ok  ' : 'FAIL'} ${d}/${f} runtime blocks${pass ? '' : ' ' + bad.join('; ')}`);
  }
}
const vectors = Object.assign({}, ...['expected.json', 'speakers.expected.json'].map((f) => JSON.parse(fs.readFileSync(path.join(root, 'fixtures', 'input-hash', f), 'utf8'))));
for (const [key, v] of Object.entries(vectors)) {
  const h = crypto.createHash('sha256').update(v.canonical, 'utf8').digest('hex');
  const pass = h === v.inputHash;
  total++;
  if (!pass) failed++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} input-hash ${key}`);
}
// Egatari Text: the front matter is read off first (myst-parser would otherwise
// return it as a `code` node with lang yaml); the rest is parsed with mystParse
// and the proof and exercise directives (mystmd's myst-ext-proof and
// myst-ext-exercise) then Egatari's `:nonumber:` on asides (tools/egatari-aside.mjs), then the structural MyST
// transforms run (lift directives and roles, attach targets, HTML tables into
// table nodes, container children, caption and legend), and `position`, `key`
// and `html_id` are dropped. The tree is before resolution (spec §9C.2).
const DROP = new Set(['position', 'key', 'html_id']);
const FRONT_MATTER = /^---\n[\s\S]*?\n---(?:\n|$)/;
function parseArticleText(text) {
  const body = text.replace(FRONT_MATTER, '');
  const tree = mystParse(body, { directives: [proofDirective, ...exerciseDirectives] });
  egatariAsideTransform(tree);
  liftMystDirectivesAndRolesTransform(tree);
  mystTargetsTransform(tree);
  reconstructHtmlTransform(tree);
  htmlTransform(tree);
  containerChildrenTransform(tree, new VFile());
  captionParagraphTransform(tree);
  return JSON.parse(JSON.stringify(tree, (k, v) => (DROP.has(k) ? undefined : v)));
}
const textDir = path.join(root, 'fixtures', 'article-text');
const update = process.argv.includes('--update-article-text');
for (const c of fs.readdirSync(path.join(textDir, 'valid')).sort()) {
  const dir = path.join(textDir, 'valid', c);
  const input = fs.readFileSync(path.join(dir, 'input.md'), 'utf8');
  const tree = parseArticleText(input);
  const file = path.join(dir, 'expected.json');
  if (update) fs.writeFileSync(file, JSON.stringify(tree, null, 2) + '\n');
  let pass = true, why = '';
  try { assert.deepStrictEqual(tree, JSON.parse(fs.readFileSync(file, 'utf8'))); } catch (e) { pass = false; why = ' ' + e.message.split('\n').slice(0, 6).join(' '); }
  // §9C.1: a section target is `sec-` and 6 base32 characters; a valid fixture must not break it.
  const badIds = [...input.matchAll(/^\((sec-[^)]*)\)=\s*$/gm)].map((m) => m[1]).filter((id) => !/^sec-[a-z2-7]{6}$/.test(id));
  if (pass && badIds.length) { pass = false; why = ` section id not sec- + 6 base32 (§9C.1): ${badIds.join(', ')}`; }
  total++;
  if (!pass) failed++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} article-text/valid/${c}${why}`);
}
for (const c of fs.readdirSync(path.join(textDir, 'invalid')).sort()) {
  const dir = path.join(textDir, 'invalid', c);
  let pass = ['input.md', 'expect.json'].every((f) => fs.existsSync(path.join(dir, f)));
  if (pass) {
    const e = JSON.parse(fs.readFileSync(path.join(dir, 'expect.json'), 'utf8'));
    pass = typeof e.error === 'string' && /^§9C\.[0-9A-Z.]+$/.test(e.spec);
  }
  total++;
  if (!pass) failed++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} article-text/invalid/${c} (listed, not parsed)`);
}
if (failed) { console.error(`${failed} of ${total} failed`); process.exit(1); }
console.log(`all ${total} passed`);
