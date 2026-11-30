// Run the mini player (tools/mini-player/mini-player.js) on a page and report what a conforming host sees.
//
//   node tools/mini-player/run.mjs <file.ega.html | page.html> [--expect <expect.json>] [--chrome <path>]
//   node tools/mini-player/run.mjs --all     (npm run test:player) every document fixture whose expect.json has a "miniPlayer" member
//
// An .ega.html file is first turned into a page (pageOf, below): its slides, styles, data blocks and parts, with the bundled
// player removed. A .html page is used as it is. The runner loads the mini player into it, starts it, and visits every
// step of every slide: first at a time inside the step, then at the final state. It checks
//   - no page errors, and no exception escaping a part (the mini player records those it catches, §6.1 Containment);
//   - determinism (§1, §6.1 Identifiers): each component's rendering at (i, K, ∞) is the same when reached directly and when
//     reached again after visiting the last step of the last slide (a component that reported a contained failure, code error,
//     shows its fallback and is left out);
// and prints a JSON report. With --expect it compares the report with the fixture's expectations and exits 1 on a difference:
//   {"registry": {"defined": [...], "failed": [{name, version, reason}]}, "reports": [{code}], "steps": {"<slide key>": max},
//    "deterministic": true}
// Members left out are not compared. The browser is the system's Chrome through playwright-core (a dev dependency of this
// repository; no browser is downloaded): the Chrome at --chrome or CHROME_PATH, else the installed Chrome (channel "chrome").
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : null; };
const expectPath = opt('--expect');
const chrome = opt('--chrome') || process.env.CHROME_PATH || null;
const all = args.includes('--all');
if (all) args.splice(args.indexOf('--all'), 1);
const page = args[0];
if (!page && !all) { console.error('usage: node tools/mini-player/run.mjs <page.html> [--expect <expect.json>] [--chrome <path>] | --all'); process.exit(2); }

let chromium;
try { ({ chromium } = await import('playwright-core')); } catch {
  console.error('run.mjs needs playwright-core (npm install) and a Chromium or Chrome (--chrome or CHROME_PATH)');
  process.exit(2);
}

export async function runPage(file, { executablePath = chrome } = {}) {
  const browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' });
  try {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const pageErrors = [];
    p.on('pageerror', (e) => pageErrors.push(String(e.message)));
    await p.goto(pathToFileURL(path.resolve(file)).href);
    await p.addScriptTag({ content: fs.readFileSync(path.join(HERE, 'mini-player.js'), 'utf8') });
    const st = await p.evaluate(() => globalThis.MiniPlayer.start());
    const keysOf = (s) => [...Array.from({ length: s.max + 1 }, (_, k) => k), ...(s.concl ? ['concl'] : [])];
    // the components' rendering, as markup (what a part writes into its element and shadow root)
    // each component as [its index among the document's components, its markup]; compared below only for components that never
    // reported a contained failure (they show their fallback from the failure on)
    const snap = () => p.evaluate(() => {
      const all = Array.from(document.querySelectorAll('#stage *')).filter((e) => e.localName.includes('-') && customElements.get(e.localName));
      return Array.from(document.querySelectorAll('#stage section.slide')).filter((s) => s.style.display !== 'none')
        .flatMap((s) => Array.from(s.querySelectorAll('*')).filter((e) => all.includes(e)))
        .map((e) => [all.indexOf(e), e.localName + ':' + e.innerHTML + (e.shadowRoot ? '|' + e.shadowRoot.innerHTML : '')]);
    });
    const failedIdx = () => p.evaluate(() => Array.from(document.querySelectorAll('#stage *')).filter((e) => e.localName.includes('-') && customElements.get(e.localName))
      .map((e, j) => (globalThis.MiniPlayer.failed(e) ? j : -1)).filter((j) => j >= 0));
    const first = [];
    for (let i = 0; i < st.slides.length; i++) {
      for (const K of keysOf(st.slides[i])) {
        await p.evaluate(([i, K]) => globalThis.MiniPlayer.seek(i, K, 0.25), [i, K]);
        await p.evaluate(([i, K]) => globalThis.MiniPlayer.go(i, K), [i, K]);
        first.push({ i, K, snap: await snap() });
      }
    }
    const differ = [], second = [];
    for (const f of first) {
      await p.evaluate(([i, K]) => globalThis.MiniPlayer.go(i, K), [f.i, f.K]);
      second.push(await snap());
    }
    const skip = new Set(await failedIdx());
    const kept = (x) => JSON.stringify(x.filter(([j]) => !skip.has(j)));
    first.forEach((f, n) => { if (kept(second[n]) !== kept(f.snap)) differ.push({ slide: st.slides[f.i].key, step: f.K }); });
    const end = await p.evaluate(() => globalThis.MiniPlayer.state());
    return {
      deckGlobal: await p.evaluate(() => typeof globalThis.DECK),
      steps: Object.fromEntries(end.slides.map((s) => [s.key, s.max])),
      slides: end.slides, registry: end.registry, reports: end.reports, errors: end.errors, pageErrors,
      deterministic: differ.length === 0, differ,
    };
  } finally { await browser.close(); }
}

function compare(report, expect) {
  const out = [];
  if (report.deckGlobal !== 'undefined') out.push('the page still has the bundled player (DECK is defined)');
  if (report.pageErrors.length) out.push(`page errors: ${report.pageErrors.join(' | ')}`);
  if (report.errors.length) out.push(`exceptions reached the player: ${report.errors.map((e) => `${e.element}.${e.call}: ${e.message}`).join(' | ')}`);
  if (expect.registry) {
    const r = report.registry || { defined: [], failed: [] };
    if (expect.registry.defined && JSON.stringify(r.defined) !== JSON.stringify(expect.registry.defined)) out.push(`registry.defined ${JSON.stringify(r.defined)} ≠ ${JSON.stringify(expect.registry.defined)}`);
    if (expect.registry.failed) {
      const got = r.failed.map((f) => `${f.name}@${f.version}:${f.reason}`), want = expect.registry.failed.map((f) => `${f.name}@${f.version}:${f.reason}`);
      if (JSON.stringify(got) !== JSON.stringify(want)) out.push(`registry.failed ${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`);
    }
  }
  if (expect.reports) {
    const got = report.reports.map((x) => x.code), want = expect.reports.map((x) => x.code);
    if (JSON.stringify(got) !== JSON.stringify(want)) out.push(`reports ${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`);
  }
  if (expect.steps && JSON.stringify(report.steps) !== JSON.stringify(expect.steps)) out.push(`steps ${JSON.stringify(report.steps)} ≠ ${JSON.stringify(expect.steps)}`);
  if (expect.deterministic !== undefined && report.deterministic !== expect.deterministic) out.push(`deterministic ${report.deterministic}: ${JSON.stringify(report.differ)}`);
  return out;
}

// The page for a document: the file with every executable <script> removed except the parts registry and the parts
// (§6.1 Placement: <script data-egatari-registry>, then <script data-egatari-part="name@version">). Data blocks (a type other
// than JavaScript, such as deck-meta and the index) stay. The bundled player is not run: the mini player plays from these parts.
// Script elements are found as an HTML parser finds them at the top level of the document's raw text: an element's content runs
// to the first "</script" (any case), which escaping (§6.1 Placement) keeps out of the parts.
const DATA_TYPE = /^\s*(?!(?:text|application)\/(?:x-)?(?:java|ecma)script\b|module\b)[^\s;]+/i;
export function pageOf(html) {
  return String(html).replace(/<script\b([^>]*)>[\s\S]*?<\/script\s*>/gi, (el, attrs) => {
    if (/\sdata-egatari-(?:registry|part)(?:[\s=>]|$)/i.test(attrs + ' ')) return el;
    const type = /\stype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    const t = type ? (type[1] ?? type[2] ?? type[3]) : '';
    return t && DATA_TYPE.test(t) ? el : '';
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && all) {
  const dir = path.join(HERE, '..', '..', 'fixtures', 'documents-1.0');
  const cases = fs.readdirSync(dir).filter((f) => f.endsWith('.expect.json')).map((f) => ({ name: f.slice(0, -'.expect.json'.length), expect: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }))
    .filter((c) => c.expect.miniPlayer);
  let failed = 0;
  for (const c of cases) {
    const tmp = path.join(fs.mkdtempSync(path.join((await import('node:os')).tmpdir(), 'mini-player-')), c.name + '.page.html');
    fs.writeFileSync(tmp, pageOf(fs.readFileSync(path.join(dir, c.name + '.ega.html'), 'utf8')));
    const problems = compare(await runPage(tmp), c.expect.miniPlayer);
    console.log((problems.length ? 'FAIL ' : 'ok   ') + c.name + (problems.length ? ': ' + problems.join('; ') : ''));
    if (problems.length) failed++;
  }
  console.log(cases.length ? `${cases.length - failed}/${cases.length} fixtures play in the mini player` : 'no document fixture declares "miniPlayer"');
  process.exit(failed ? 1 : 0);
} else if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let target = page;
  if (/\.ega\.html$/i.test(page)) {
    target = path.join(fs.mkdtempSync(path.join((await import('node:os')).tmpdir(), 'mini-player-')), path.basename(page).replace(/\.ega\.html$/i, '.page.html'));
    fs.writeFileSync(target, pageOf(fs.readFileSync(page, 'utf8')));
  }
  const report = await runPage(target);
  console.log(JSON.stringify(report, null, 1));
  if (expectPath) {
    const problems = compare(report, JSON.parse(fs.readFileSync(expectPath, 'utf8')));
    for (const x of problems) console.error('FAIL ' + x);
    process.exit(problems.length ? 1 : 0);
  }
}
