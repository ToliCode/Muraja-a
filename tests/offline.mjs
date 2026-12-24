/* Prüft sw.js mit einem echten lokalen Server: node bauen.mjs && node tests/offline.mjs */
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { onRequest } from '../functions/api/stand.js';
import { d1 } from './d1.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const DB = d1(), datei = n => readFileSync(new URL('../dist/' + n, import.meta.url), 'utf8');
let html = datei('index.html'), art = 'normal', port = 0, server;
let version = html.match(/const VERSION="(\w+)"/)[1];
async function antworten(q, a) {
  const pfad = q.url.split('?')[0];
  if (pfad === '/sw.js') return a.writeHead(200, { 'content-type': 'text/javascript' }).end(datei('sw.js'));
  if (pfad === '/version.json') return a.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ version }));
  if (pfad === '/api/stand') {
    let body = ''; for await (const t of q) body += t;
    const r = await onRequest({ env: { DB }, request: new Request('http://x' + q.url, { method: q.method, headers: q.headers, body: body || undefined }) });
    return a.writeHead(r.status, Object.fromEntries(r.headers)).end(await r.text());
  }
  if (pfad !== '/') return a.writeHead(404).end();
  if (art === 'haengt') return;
  if (art === 'fehler') return a.writeHead(500).end('kaputt');
  if (art === 'umleitung') return a.writeHead(302, { location: '/version.json' }).end();
  a.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' }).end(html);
}
const an = () => new Promise(f => { server = http.createServer(antworten).listen(port, '127.0.0.1', () => { port = server.address().port; f(); }); });
const aus = () => new Promise(f => { server.close(f); server.closeAllConnections(); });
const ok = t => console.log('  ok  ' + t);

await an();
const browser = await chromium.launch(), ctx = await browser.newContext({ locale: 'de-CH' });
const fehler = [], p = await ctx.newPage(); p.on('pageerror', e => fehler.push(String(e)));
const sync = () => p.evaluate(async () => { while (syncLaeuft) await new Promise(f => setTimeout(f, 20)); await sync(); });
const status = () => p.textContent('#syncBox .sync-status');
const imServer = () => JSON.parse(DB.roh.prepare('SELECT daten FROM staende').get().daten);

await p.goto(`http://127.0.0.1:${port}/`);
await p.waitForFunction(() => navigator.serviceWorker.controller);
await p.evaluate(() => { state.checks['2026-12-01'] = { s1: true }; save(); }); await sync();

await aus();
await p.reload();
assert.equal(await p.textContent('h1'), 'Quran Revision');
assert.ok(await p.evaluate(() => state.checks['2026-12-01'].s1)); await sync();
assert.match(await status(), /Keine Verbindung. Alles Bisherige ist gesichert/);
await p.evaluate(() => { state.checks['2026-12-02'] = { s1: true }; save(); }); await sync();
assert.match(await status(), /Noch nicht gesichert/);
await p.reload(); assert.ok(await p.evaluate(() => state.checks['2026-12-02'].s1));
ok('öffnet ohne Internet, Einträge bleiben');

await an(); await sync();
assert.ok(imServer().checks['2026-12-01'] && imServer().checks['2026-12-02']);
assert.match(await status(), /Gesichert um/);
ok('wieder online: offline Eingetragenes wird gesichert');

version = 'neueversion1'; html = html.replace(/const VERSION="\w+"/, 'const VERSION="neueversion1"');
await p.reload(); assert.equal(await p.evaluate(() => VERSION), 'neueversion1');
await aus(); await p.reload(); assert.equal(await p.evaluate(() => VERSION), 'neueversion1'); await an();
ok('Update kommt sofort an und gilt danach auch offline');

art = 'fehler'; await p.reload(); assert.equal(await p.textContent('h1'), 'Quran Revision');
art = 'haengt'; const t = Date.now(); await p.reload(); assert.equal(await p.textContent('h1'), 'Quran Revision');
assert.ok(Date.now() - t < 6000);
ok('Serverfehler und hängendes Netz: gespeicherte Seite');

await aus(); await an();   // hängende Anfrage beenden, sonst wartet der Browser-Cache auf sie
art = 'umleitung'; await p.goto(`http://127.0.0.1:${port}/`); assert.ok(p.url().endsWith('/version.json'));
ok('Weiterleitungen gehen durch');

art = 'normal'; await p.goto(`http://127.0.0.1:${port}/`);
const lager = await p.evaluate(async () => { const o = []; for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) o.push(new URL(r.url).pathname); return o; });
assert.deepEqual(lager, ['/'], 'nur die Seite selbst wird gespeichert, nie der Fortschritt');
ok('nur die Seite wird gespeichert');

assert.deepEqual(fehler, []);
await browser.close(); await aus();
console.log('Offline: alles in Ordnung');
