// SCORM 1.2 lifecycle cases (bindings/scorm12.md §2, §3, §4 cases 1-4) against the player inside a package.
//   node tools/scorm12/run.mjs [--chrome <path>]
// For each case in fixtures/scorm12/lifecycle.json it serves the package's files over http, opens a host page
// that provides a SCORM 1.2 `API` (a strict model written from the binding and the SCORM 1.2 run-time
// rules: committed values only survive a session, the vocabularies and formats are checked, calls after
// LMSFinish fail) and loads `index.html?embed=1` in an iframe. The player is driven only through the
// embedding protocol of Player P8 (`ready` gives the timeline, `seek` moves, `position` reports) and one
// click as the first user gesture, so any player that implements P8 and the binding can be checked.
// Closing a session is the iframe navigating away (pagehide). The committed data carry over to the next
// session of the case (entry `resume` when the committed exit was `suspend`).
// Uses the installed Chrome (channel "chrome") or --chrome / CHROME_PATH, as tools/mini-player/run.mjs.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const DIR = path.join(ROOT, 'fixtures', 'scorm12');
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const chrome = opt('--chrome') || process.env.CHROME_PATH || null;
let chromium;
try { ({ chromium } = await import('playwright-core')); } catch {
  console.error('run.mjs needs playwright-core (npm install) and Chrome (--chrome or CHROME_PATH)'); process.exit(2);
}

// ---- ZIP (stored or deflated entries; enough for SCORM packages)
function readZip(buf) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a ZIP');
  const count = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16);
  const out = new Map();
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nlen).toString('utf8');
    const d = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    const raw = buf.subarray(d, d + csize);
    out.set(name, method === 0 ? raw : zlib.inflateRawSync(raw));
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

// ---- the host page: a strict SCORM 1.2 API and the iframe
const HOST = `<!doctype html><meta charset="utf-8"><title>LMS</title>
<style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%}</style>
<iframe id="sco" allow="autoplay"></iframe>
<script>
const S = window.__session; // {store, entry, mode}
const log = []; const msgs = [];
let state = 'new'; let err = '0';
const cur = Object.assign({}, S.store); // values seen this session
const ok = (r) => { err = '0'; return r; };
const fail = (code) => { err = String(code); return 'false'; };
const VOC = { 'cmi.core.lesson_status': ['passed','completed','failed','incomplete','browsed','not attempted'], 'cmi.core.exit': ['', 'time-out', 'suspend', 'logout'] };
const RO = new Set(['cmi.core.lesson_mode','cmi.core.entry','cmi.core.student_id','cmi.core.student_name','cmi.core.total_time','cmi.core.credit','cmi.launch_data']);
const WO = new Set(['cmi.core.session_time','cmi.core.exit']);
function check(k, v) {
  if (RO.has(k)) return 403;
  if (VOC[k] && !VOC[k].includes(v)) return 405;
  if (k === 'cmi.core.session_time' && !/^\\d{2,4}:\\d{2}:\\d{2}(\\.\\d{1,2})?$/.test(v)) return 405;
  if (k === 'cmi.core.lesson_location' && (v.length > 255 || /[^\\x20-\\x7e]/.test(v))) return 405;
  if (k === 'cmi.suspend_data' && v.length > 4096) return 405;
  if (/^cmi\\.core\\.score\\.(raw|min|max)$/.test(k) && !(v === '' || (/^\\d+(\\.\\d+)?$/.test(v) && +v >= 0 && +v <= 100))) return 405;
  return 0;
}
window.API = {
  LMSInitialize(a) { log.push(['LMSInitialize', a, performance.now()]); if (state !== 'new') return fail(101); state = 'running'; return ok('true'); },
  LMSFinish(a) { log.push(['LMSFinish', a, performance.now()]); if (state !== 'running') return fail(301); commit(); state = 'done'; return ok('true'); },
  LMSGetValue(k) {
    log.push(['LMSGetValue', k, performance.now()]); if (state !== 'running') return fail(301);
    if (WO.has(k)) return fail(404);
    if (k === 'cmi.core.entry') return ok(S.entry);
    if (k === 'cmi.core.lesson_mode') return ok(S.mode);
    if (k === 'cmi.core.lesson_status') return ok(cur[k] || 'not attempted');
    if (k === 'cmi.core.credit') return ok(S.mode === 'normal' ? 'credit' : 'no-credit');
    return ok(cur[k] ?? '');
  },
  LMSSetValue(k, v) {
    v = String(v); const c = state !== 'running' ? 301 : check(k, v); log.push(['LMSSetValue', k, v, performance.now(), c]);
    if (c) return fail(c);
    cur[k] = v; return ok('true');
  },
  LMSCommit(a) { log.push(['LMSCommit', a, performance.now()]); if (state !== 'running') return fail(301); commit(); return ok('true'); },
  LMSGetLastError() { return err; }, LMSGetErrorString(c) { return 'error ' + c; }, LMSGetDiagnostic(c) { return ''; },
};
const committed = Object.assign({}, S.store);
function commit() { Object.assign(committed, cur); }
window.__result = () => ({ log, msgs, committed, state });
window.addEventListener('message', (e) => { if (e.source === document.getElementById('sco').contentWindow && e.data && typeof e.data.egatari === 'string') msgs.push(e.data); });
window.__send = (m) => document.getElementById('sco').contentWindow.postMessage(m, '*');
document.getElementById('sco').src = 'pkg/index.html?embed=1';
</script>`;

function serve(files) {
  const types = { html: 'text/html; charset=utf-8', xml: 'application/xml', js: 'text/javascript' };
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (u === '/host.html') { r.writeHead(200, { 'content-type': types.html }); return r.end(HOST); }
    const f = u.startsWith('/pkg/') ? files.get(u.slice(5)) : null;
    if (!f) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': types[u.split('.').pop()] || 'application/octet-stream' }); r.end(f);
  });
  return new Promise((res) => srv.listen(0, '127.0.0.1', () => res(srv)));
}

const stepsHash = (keys) => crypto.createHash('sha256').update(keys.map((k) => k + '\n').join(''), 'utf8').digest('hex').slice(0, 8);
function bits(b64, n) {
  const b = Buffer.from(b64.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  const out = new Set(); for (let j = 0; j < n; j++) if (b[j >> 3] >> (j & 7) & 1) out.add(j);
  return { set: out, bytes: b.length };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(page, fn, arg, ms = 15000) {
  const t0 = Date.now();
  for (;;) { const v = await page.evaluate(fn, arg); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timeout'); await wait(100); }
}

const cases = JSON.parse(fs.readFileSync(path.join(DIR, 'lifecycle.json'), 'utf8')).cases;
const browser = await chromium.launch(chrome ? { executablePath: chrome } : { channel: 'chrome' });
let total = 0, failed = 0;
for (const c of cases) {
  const bad = [];
  let store = {}, entry = 'ab-initio';
  for (const [si, s] of c.sessions.entries()) {
    const files = readZip(fs.readFileSync(path.join(DIR, s.package)));
    const srv = await serve(files);
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const tag = `${c.name} session ${si + 1}`;
    try {
      if (s.store) store = { ...s.store };
      if (s.entry) entry = s.entry;
      const mode = s.mode || 'normal';
      await page.addInitScript((x) => { window.__session = x; }, { store, entry, mode });
      await page.goto(`http://127.0.0.1:${srv.address().port}/host.html`);
      const ready = await until(page, () => window.__result().msgs.find((m) => m.egatari === 'ready'));
      // full step keys (format §4: <slide key>:<step>); Player P8 messages carry the two parts
      const keys = ready.timeline.map((x) => `${x.slideKey}:${x.stepKey}`);
      const ord = (m) => keys.indexOf(`${m.slideKey}:${m.stepKey}`);
      const n = keys.length;
      await until(page, () => window.__result().msgs.find((m) => m.egatari === 'position'));
      // the first user gesture: a click on the frame (its effect on the position is whatever the player does)
      await page.mouse.click(640, 400);
      await wait(800);
      // where the player went on its own (load, resume, the gesture), before any seek of ours
      const pre = (await page.evaluate(() => window.__result().msgs)).filter((m) => m.egatari === 'position').map(ord);
      if (s.expectStartAt !== undefined) {
        const stored = Number((store['cmi.core.lesson_location'] || '#-1').slice(1));
        if (s.expectStartAt === 'stored') {
          // §2.2: on resume the player restores the position (it may first show the opening position)
          if (pre.at(-1) !== stored && pre.at(-1) !== stored + 1) bad.push(`${tag}: did not resume at #${stored} (positions before any seek: ${pre.join(',')})`);
        } else {
          if (pre[0] !== s.expectStartAt) bad.push(`${tag}: opened at #${pre[0]}, expected #${s.expectStartAt}`);
          if (stored > 1 && pre.includes(stored)) bad.push(`${tag}: went to the stored position #${stored} although the file changed`);
        }
      }
      const targets = s.visit === 'all' ? keys.map((_, i) => i) : (s.visit || []);
      for (const i of targets) {
        const tl = ready.timeline[i];
        await page.evaluate(([slide, step]) => window.__send({ egatari: 'seek', slide, step, t: null }), [tl.slideKey, tl.stepKey]);
        await until(page, ([a, b]) => window.__result().msgs.some((m) => m.egatari === 'seeked' && m.slideKey === a && m.stepKey === b), [tl.slideKey, tl.stepKey]);
      }
      await wait(600);
      const before = await page.evaluate(() => window.__result());
      // close: navigate the SCO away (pagehide)
      await page.evaluate(() => { document.getElementById('sco').src = 'about:blank'; });
      await until(page, () => window.__result().log.some((x) => x[0] === 'LMSFinish'), null, 10000).catch(() => bad.push(`${tag}: no LMSFinish after pagehide`));
      await wait(300);
      const r = await page.evaluate(() => window.__result());
      if (process.env.SCORM_DEBUG) console.log(JSON.stringify({ keys, msgs: r.msgs.filter((m) => m.egatari !== 'ready').map((m) => [m.egatari, m.slideKey, m.stepKey, m.cause]), sets: r.log.filter((x) => x[0] === 'LMSSetValue' && x[1] !== 'cmi.core.session_time').map((x) => [x[1], x[2]]) }, null, 0).slice(0, 4000));
      const L = r.log;
      const count = (fn) => L.filter((x) => x[0] === fn).length;
      if (L[0]?.[0] !== 'LMSInitialize' || count('LMSInitialize') !== 1) bad.push(`${tag}: LMSInitialize must be the first call, once (${count('LMSInitialize')})`);
      if (count('LMSFinish') !== 1 || L[L.length - 1][0] !== 'LMSFinish') bad.push(`${tag}: LMSFinish must be the last call, once (${count('LMSFinish')})`);
      const sets = L.filter((x) => x[0] === 'LMSSetValue');
      const refused = sets.filter((x) => x[4]);
      if (refused.length) bad.push(`${tag}: the LMS refused ${refused.map((x) => `${x[1]}=${JSON.stringify(x[2])} (${x[4]})`).join(', ')}`);
      const late = L.slice(L.findIndex((x) => x[0] === 'LMSFinish') + 1).filter((x) => x[0] !== 'LMSGetLastError');
      if (L.some((x) => x[0] === 'LMSFinish') && late.length) bad.push(`${tag}: calls after LMSFinish: ${late.map((x) => x[0]).join(', ')}`);
      const v = r.committed;
      // positions reached in this session (in any way)
      const reached = new Set(r.msgs.filter((m) => m.egatari === 'position' || m.egatari === 'seeked').map(ord).filter((x) => x >= 0));
      if (mode === 'review') {
        // §2.1: in review mode write nothing except at termination (session time and exit)
        const other = sets.filter((x) => !['cmi.core.session_time', 'cmi.core.exit'].includes(x[1]));
        if (other.length) bad.push(`${tag}: review mode wrote ${other.map((x) => x[1]).join(', ')}`);
        const beforeClose = before.log.filter((x) => x[0] === 'LMSSetValue');
        if (beforeClose.length) bad.push(`${tag}: review mode wrote before termination: ${beforeClose.map((x) => x[1]).join(', ')}`);
      }
      if (s.expect) {
        const e = s.expect;
        if (e.status && v['cmi.core.lesson_status'] !== e.status) bad.push(`${tag}: lesson_status ${v['cmi.core.lesson_status']}, expected ${e.status}`);
        if ('exit' in e && v['cmi.core.exit'] !== e.exit) bad.push(`${tag}: exit ${JSON.stringify(v['cmi.core.exit'])}, expected ${JSON.stringify(e.exit)}`);
        if (e.neverIncompleteAfterCompleted) {
          // §3: once completed (in this session or before), never set back
          const i = store['cmi.core.lesson_status'] === 'completed' ? 0 : sets.findIndex((x) => x[1] === 'cmi.core.lesson_status' && x[2] === 'completed');
          if (i >= 0 && sets.slice(i).some((x) => x[1] === 'cmi.core.lesson_status' && x[2] !== 'completed')) bad.push(`${tag}: lesson_status set back from completed`);
        }
      }
      if (!sets.some((x) => x[1] === 'cmi.core.session_time')) bad.push(`${tag}: no session_time`);
      if (mode !== 'review') {
        const loc = v['cmi.core.lesson_location'] || '';
        if (!/^#(0|[1-9][0-9]*)$/.test(loc)) bad.push(`${tag}: lesson_location ${JSON.stringify(loc)} is not #<ordinal>`);
        const lastPos = [...r.msgs].reverse().find((m) => m.egatari === 'position' || m.egatari === 'seeked');
        if (lastPos && loc !== '#' + ord(lastPos)) bad.push(`${tag}: lesson_location ${loc}, last position #${ord(lastPos)}`);
        let sd = null; try { sd = JSON.parse(v['cmi.suspend_data'] || ''); } catch { bad.push(`${tag}: suspend_data is not JSON`); }
        if (sd) {
          if (/[^\x20-\x7e]/.test(v['cmi.suspend_data'])) bad.push(`${tag}: suspend_data is not ASCII`);
          if (sd.v !== 1 || sd.n !== n) bad.push(`${tag}: suspend_data v=${sd.v} n=${sd.n}, expected 1 and ${n}`);
          if (sd.h !== stepsHash(keys)) bad.push(`${tag}: h ${sd.h}, expected ${stepsHash(keys)} (first 8 hex of SHA-256 of the step keys, each + LF)`);
          const seen = bits(sd.seen || '', n);
          if (seen.bytes !== Math.ceil(n / 8)) bad.push(`${tag}: seen has ${seen.bytes} bytes, expected ${Math.ceil(n / 8)}`);
          const carried = s.expectSeenCarried ? (() => { try { const o = JSON.parse(store['cmi.suspend_data']); return bits(o.seen, n).set; } catch { return new Set(); } })() : new Set();
          const want = new Set([...reached, ...carried]);
          const got = seen.set;
          const miss = [...want].filter((x) => !got.has(x)), extra = [...got].filter((x) => !want.has(x));
          if (miss.length || extra.length) bad.push(`${tag}: seen differs from the steps reached (missing ${miss.join(',') || '-'}, extra ${extra.join(',') || '-'})`);
          if (s.expect?.seenAll && got.size !== n) bad.push(`${tag}: ${got.size}/${n} steps seen, expected all`);
        }
      }
      // carry the committed data to the next session
      store = { ...v };
      entry = v['cmi.core.exit'] === 'suspend' ? 'resume' : '';
    } catch (e) {
      bad.push(`${tag}: ${e.message}`);
    } finally {
      await page.close(); srv.close();
    }
  }
  total++; if (bad.length) failed++;
  console.log(`${bad.length ? 'FAIL' : 'ok  '} scorm12/${c.name}${bad.length ? '\n     ' + bad.join('\n     ') : ''}`);
}
await browser.close();
console.log(`\n${total - failed}/${total} SCORM 1.2 lifecycle cases`);
process.exit(failed ? 1 : 0);
