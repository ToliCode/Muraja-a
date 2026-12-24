/* Prüft die App in WebKit, der Technik hinter Safari und jedem Browser auf dem iPhone.
   Einmal pro Sitzung: apt-get install -y webkit2gtk-driver xvfb dbus-x11
   Dann: node bauen.mjs && node --no-warnings tests/safari.mjs   (Bild: BILD=/pfad/bild.png) */
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { onRequest } from '../functions/api/stand.js';
import { d1 } from './d1.mjs';

const fenster = ['4.1', '6.0'].map(v => `/usr/lib/x86_64-linux-gnu/webkit2gtk-${v}/MiniBrowser`).find(existsSync);
if (!fenster || !existsSync('/usr/bin/WebKitWebDriver')) { console.error('Nicht geprüft: WebKit fehlt. apt-get install -y webkit2gtk-driver xvfb dbus-x11'); process.exit(1); }
const warte = ms => new Promise(f => setTimeout(f, ms)), ok = t => console.log('  ok  ' + t);

/* Server wie im Betrieb, mit den Schutz-Headern aus dist/_headers */
const dist = n => new URL('../dist/' + n, import.meta.url), DB = d1(), gesendet = [];
const kopf = Object.fromEntries(readFileSync(dist('_headers'), 'utf8').split('/version.json')[0].split('\n').slice(1).filter(Boolean).map(z => z.trim().split(/: (.*)/)));
const typ = { html: 'text/html; charset=utf-8', js: 'text/javascript', json: 'application/json', png: 'image/png', webmanifest: 'application/manifest+json' };
const server = http.createServer(async (q, a) => {
  const pfad = q.url.split('?')[0];
  if (pfad === '/api/stand') {
    const teile = []; for await (const t of q) teile.push(t);
    const body = Buffer.concat(teile); if (q.method === 'PUT') gesendet.push([q.headers['content-type'], body.length]);
    const r = await onRequest({ env: { DB }, request: new Request('http://x' + q.url, { method: q.method, headers: q.headers, body: body.length ? body : undefined }) });
    return a.writeHead(r.status, Object.fromEntries(r.headers)).end(await r.text());
  }
  const f = dist(pfad === '/' ? 'index.html' : pfad.slice(1));
  if (!existsSync(f)) return a.writeHead(404).end();
  a.writeHead(200, { ...kopf, 'content-type': typ[f.pathname.split('.').pop()] }).end(readFileSync(f));
});
await new Promise(f => server.listen(0, '127.0.0.1', f));
const U = `http://localhost:${server.address().port}/`, PORT = 4400 + process.pid % 500;

/* Browser steuern */
const treiber = spawn('xvfb-run', ['-a', '-s', '-screen 0 1400x1200x24', 'dbus-run-session', '--', 'WebKitWebDriver', '--port=' + PORT],
  { env: { ...process.env, WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS: '1', LIBGL_ALWAYS_SOFTWARE: '1', no_proxy: 'localhost,127.0.0.1' }, stdio: 'ignore', detached: true });
let S = '';
const ruf = async (weg, body, method = 'POST') => {
  const r = await fetch(`http://127.0.0.1:${PORT}${S}${weg}`, { method, headers: { 'content-type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body || {}) : undefined }), j = await r.json();
  if (!r.ok) throw new Error(weg + ' ' + JSON.stringify(body || '').slice(0, 80) + ': ' + j.value.error + ' ' + j.value.message); return j.value;
};
const js = (f, ...args) => ruf('/execute/sync', { script: `return (${f}).apply(null, arguments)`, args });
const spaeter = async (f, ...args) => { const r = await ruf('/execute/async', { script: `const cb=arguments[arguments.length-1];(${f}).apply(null,[...arguments].slice(0,-1)).then(x=>cb([x]),e=>cb([null,String(e)]))`, args }); if (r[1]) throw new Error(r[1]); return r[0]; };
const el = async w => Object.values(await ruf('/element', { using: 'css selector', value: w }))[0];
const klick = async w => ruf(`/element/${await el(w)}/click`), tippe = async (w, text) => ruf(`/element/${await el(w)}/value`, { text });
const bis = async (was, f, ...a) => { for (let i = 0; i < 50; i++) { if (await js(f, ...a)) return; await warte(100); } assert.fail('nicht eingetroffen: ' + was); };

try {
  for (let i = 0; i < 80; i++) { try { await ruf('/status', null, 'GET'); break; } catch (e) { await warte(150); } }
  const s = await ruf('/session', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: fenster, args: ['--automation'] } } } });
  S = '/session/' + s.sessionId; await ruf('/window/rect', { width: 400, height: 860 });
  const surah = (id, n, name, p) => ({ id, n, name, ar: 'ا', p, vFrom: null, vTo: null, added: '2026-01-01' });
  const st = { groups: [{ id: 'a', name: 'Tag A', days: [0, 1, 2, 3, 4, 5, 6], surahs: [surah('a1', 36, 'Ya-Sin', 6), surah('a2', 67, 'Al-Mulk', 2.5), surah('a3', 112, 'Al-Ikhlas', 0.3)] }], checks: {}, dayGroups: {} };
  await ruf('/url', { url: U });
  await js(x => { localStorage.setItem('quranRevision_v2', x); localStorage.setItem('muraja_code_gesehen', '1'); }, JSON.stringify(st));
  await ruf('/url', { url: U + '?los' });
  await js(() => { window.pannen = []; for (const t of ['error', 'unhandledrejection', 'securitypolicyviolation']) addEventListener(t, e => pannen.push(t + ' ' + (e.message || e.reason || e.violatedDirective))); });
  assert.deepEqual(await js(() => [hijriText(hijri(new Date(2026, 1, 18))), hijriText(hijri(new Date(2026, 4, 27))), kurzTag.format(new Date(2026, 11, 24))]), ['1. Ramadan 1447', '10. Dhul-Hijjah 1447', 'Do., 24. Dez.']);
  assert.ok(await js(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.surah').getBoundingClientRect().top < 460));
  ok('Datum, Hidschri und Tagesliste');

  await klick('[data-f=sa1]'); await klick('[data-f=ra1]'); assert.equal(await js(() => state.checks[todayKey()].a1), 'read');
  const amServer = () => JSON.parse(DB.roh.prepare('SELECT daten FROM staende').get()?.daten || '{"checks":{}}').checks;
  for (let i = 0; i < 50 && !JSON.stringify(amServer()).includes('"a1":"read"'); i++) await warte(100);
  assert.match(JSON.stringify(amServer()), /"a1":"read"/); await bis('Meldung', () => /Gesichert um/.test(document.getElementById('standSicherung').textContent));
  ok('abhaken und sichern');

  await klick('.edit-toggle'); await klick('.add-btn'); await warte(500);
  assert.deepEqual(await js(() => [document.querySelector('main').inert, getComputedStyle(document.body).overflow]), [true, 'hidden']);
  await klick('[data-scope=part]'); await tippe('#vFromInput', '1'); await tippe('#vToInput', '5'); assert.equal(await js(() => document.getElementById('surahPagesInput').value), '0,7');
  await klick('#scopeRangeBtn'); await tippe('#multiSearch', 'jusuf'); await klick('#multiList .mitem'); await klick('#saveSurahBtn');
  assert.equal(await js(() => state.groups[0].surahs.map(x => x.n).join()), '12,36,67,112'); assert.ok(!await js(() => document.querySelector('main').inert));
  ok('Fenster, Suche und Eintragen');

  await js(() => document.querySelectorAll('.drag')[1].scrollIntoView({ block: 'center' }));
  const [von, nach] = await js(() => [1, 0].map(i => { const r = document.querySelectorAll('.drag')[i].getBoundingClientRect(); return [Math.round(r.x + 9), Math.round(r.y + 3)]; }));
  await ruf('/actions', { actions: [{ type: 'pointer', id: 'm', parameters: { pointerType: 'mouse' }, actions: [{ type: 'pointerMove', duration: 0, x: von[0], y: von[1] }, { type: 'pointerDown', button: 0 }, { type: 'pointerMove', duration: 200, x: nach[0], y: nach[1] }, { type: 'pointerUp', button: 0 }] }] });
  assert.equal(await js(() => state.groups[0].surahs.map(x => x.n).join()), '36,12,67,112'); await klick('.edit-toggle');
  ok('Reihenfolge ziehen');

  await klick('#syncSection summary'); assert.ok(await js(() => document.getElementById('syncSection').open && document.querySelector('#syncBox .sync-code').getBoundingClientRect().height > 40)); await klick('#syncSection summary');
  await klick('[data-mode=month]'); assert.ok(await js(() => document.querySelectorAll('.cal-cell:not(.leer)').length > 27)); await klick('.cal-cell:not(.leer)'); assert.equal(await js(() => document.querySelectorAll('.cal-cell').length), 7);
  await klick('#jumpToday'); assert.equal(await js(() => selKey() === todayKey()), true);
  ok('Verwalten und Kalender auf- und zuklappen');

  await spaeter(async () => { for (let i = 1; i < 400; i++) state.checks[keyOf(addDays(new Date(), -i))] = { a1: 'both', a2: 'both', a3: 'both' }; save(); while (syncLaeuft) await new Promise(f => setTimeout(f, 20)); await sync(); });
  assert.equal(gesendet.at(-1)[0], 'application/gzip'); assert.equal(await js(() => Object.keys(state.checks).length), 400);
  assert.equal(Object.keys(amServer()).length, 400);
  ok('grosser Stand gepackt gesichert: ' + Math.round(gesendet.at(-1)[1] / 1000) + ' KB');

  await spaeter(async () => { await navigator.serviceWorker.ready; for (let i = 0; i < 50 && !await caches.match('/', { cacheName: 'muraja-app-1' }); i++) await new Promise(f => setTimeout(f, 100)); });
  assert.deepEqual(await js(() => pannen), []);
  if (process.env.BILD) { await js(() => scrollTo(0, 0)); await warte(600); writeFileSync(process.env.BILD, Buffer.from(await ruf('/screenshot', null, 'GET'), 'base64')); }
  server.close(); server.closeAllConnections(); await warte(300);
  await ruf('/url', { url: U }); assert.equal(await js(() => Object.keys(state.checks).length), 400);
  await bis('Hinweis ohne Verbindung', () => /Keine Verbindung/.test(document.getElementById('standSicherung').textContent));
  ok('öffnet ohne Internet, alles noch da');
  console.log('Safari-Technik: alles in Ordnung (WebKit ' + s.capabilities.browserVersion + ')');
} catch (e) { console.error('FEHLER ' + (e.stack || e)); process.exitCode = 1; }
try { await ruf('', null, 'DELETE'); } catch (e) {}
try { process.kill(-treiber.pid); } catch (e) {}
process.exit();
