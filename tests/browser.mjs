/* Prüft die App im Browser mit nachgestelltem Server: node bauen.mjs && node tests/browser.mjs
   Braucht Playwright (in Claude-Cloud-Sitzungen vorhanden). Bilder: BILDER=/pfad node tests/browser.mjs */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { onRequest } from '../functions/api/stand.js';
import { d1 } from './d1.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const NEU = 'https://muraja.test', ALT = 'https://tolicode.github.io';
const DB = d1();
let html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8').replace(/const NEUE_ADRESSE="[^"]*"/, `const NEUE_ADRESSE="${NEU}"`);
let version = html.match(/const VERSION="(\w+)"/)[1];
const altHtml = html.replace(/const VERSION="\w+"/, 'const VERSION="dev"');
const fehler = [];
const browser = await chromium.launch();

/* Ein Gerät mit eigenem Speicher. netz.aus = offline, netz.stumm = Server speichert, Antwort geht verloren */
async function geraet(stand, start = NEU + '/') {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'de-CH', serviceWorkers: 'block' });
  const netz = { aus: false, stumm: false };
  await ctx.route('**/*', async route => {
    const q = route.request(), u = new URL(q.url());
    if (u.pathname === '/api/stand' && u.origin === NEU) {
      if (netz.aus) return route.abort();
      if (netz.ohneZip && q.headers()['content-type'] === 'application/gzip') return route.fulfill({ status: 400, json: { fehler: 'Daten ungültig' } });
      const r = await onRequest({ env: { DB }, request: new Request(q.url(), { method: q.method(), headers: q.headers(), body: q.postDataBuffer() ?? undefined }) });
      if (q.method() === 'PUT') { netz.art = q.headers()['content-type']; netz.bytes = q.postDataBuffer().length; }
      if (netz.stumm) return route.abort();
      return route.fulfill({ status: r.status, headers: Object.fromEntries(r.headers), body: await r.text() });
    }
    if (u.pathname === '/version.json') return route.fulfill({ json: { version } });
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: u.origin === ALT ? altHtml : html });
  });
  if (stand !== undefined) await ctx.addInitScript(s => { if (!localStorage.getItem('gesetzt')) { localStorage.setItem('gesetzt', '1'); localStorage.setItem('quranRevision_v2', s); } }, stand);
  const seite = async (adr = start) => {
    const p = await ctx.newPage();
    p.on('pageerror', e => fehler.push(String(e)));
    await p.goto(adr);
    return p;
  };
  return { ctx, netz, seite, p: await seite() };
}
const lies = p => p.evaluate(() => JSON.parse(localStorage.getItem('quranRevision_v2') || 'null'));
const code = p => p.evaluate(() => localStorage.getItem('muraja_code'));
const sync = p => p.evaluate(async () => { while (syncLaeuft) await new Promise(f => setTimeout(f, 20)); await sync(); });
const bild = async (p, n) => { if (process.env.BILDER) await p.screenshot({ path: `${process.env.BILDER}/${n}.png` }); };
const enthalten = (alt, neu, pfad = '') => { // jeder alte Wert muss noch da sein
  if (alt && typeof alt === 'object') for (const k of Object.keys(alt)) enthalten(alt[k], neu?.[k], pfad + '/' + k);
  else assert.deepEqual(neu, alt, 'verloren: ' + pfad);
};
const eingeben = async (p, c) => { await p.fill('#codeInput', c); await p.click('#codeSaveBtn'); };
const ok = t => console.log('  ok  ' + t);

const ordner = new URL('alte-staende/', import.meta.url);
for (const datei of readdirSync(ordner)) {
  const text = readFileSync(new URL(datei, ordner), 'utf8').trim();
  const a = await geraet(text);
  await a.p.waitForFunction(() => localStorage.getItem('muraja_code'));
  await sync(a.p);
  enthalten(JSON.parse(text), await a.p.evaluate(() => state));
  const b = await geraet(undefined, NEU + '/#code=' + await code(a.p));
  await b.p.waitForFunction(() => localStorage.getItem('muraja_code'));
  enthalten(JSON.parse(text), await lies(b.p));
  assert.equal(new URL(b.p.url()).hash, '');
  await a.ctx.close(); await b.ctx.close();
  ok('alter Stand bleibt erhalten: ' + datei);
}

const voll = readFileSync(new URL('2-vor-dem-umzug.json', ordner), 'utf8').trim();
{
  const a = await geraet(), b = await geraet();
  await bild(a.p, 'neu-leer');
  assert.equal(await code(a.p), null, 'ohne Eintrag kein Code');
  await a.p.click('#verwGruppen summary'); await a.p.click('#addGroupBtn'); await a.p.fill('#groupNameInput', 'Meine Gruppe'); await a.p.click('#saveGroupBtn');
  const c = await code(a.p); assert.match(c, /^[2-9A-HJKMNP-Z]{12}$/);
  await bild(a.p, 'neu-code');
  await sync(a.p);
  await b.p.click('#syncTop button'); await eingeben(b.p, 'AAAA-AAAA-AAAA');
  await b.p.waitForFunction(() => document.getElementById('codeError').textContent.includes('gibt es nicht'));
  await eingeben(b.p, c.toLowerCase().replace(/(.{4})(?=.)/g, '$1 '));
  await b.p.waitForFunction(() => state.groups.length === 3);
  assert.equal(await code(b.p), c);
  ok('neues Gerät mit Code verbinden');
  await a.ctx.close(); await b.ctx.close();
}
{
  const a = await geraet(voll); await a.p.waitForFunction(() => localStorage.getItem('muraja_code')); await sync(a.p);
  const c = await code(a.p), b = await geraet(undefined, NEU + '/#code=' + c);
  await b.p.waitForFunction(() => localStorage.getItem('muraja_code')); await sync(b.p);
  a.netz.aus = b.netz.aus = true;
  await a.p.evaluate(() => { state.checks['2026-10-05'] = { s1: true }; delete state.checks['2026-10-01'].s1; getGroup('a').surahs.push({ id: 'neuA', n: 1, name: 'Al-Fatihah', ar: '', p: 1 }); save(); render(); });
  await b.p.evaluate(() => { state.checks['2026-10-05'] = { s2: 'memo' }; state.checks['2026-10-01'].s9 = true; getGroup('a').name = 'Morgen'; getGroup('a').surahs.unshift({ id: 'neuB', n: 114, name: 'An-Nas', ar: '', p: 1 }); state.groups = state.groups.filter(g => g.id !== 'b'); save(); render(); });
  await sync(a.p); await sync(b.p);
  assert.match(await a.p.textContent('#standSicherung'), /Noch nicht gesichert/);
  a.netz.aus = b.netz.aus = false;
  await sync(a.p); await sync(b.p); await sync(a.p); await sync(b.p);
  const sa = await lies(a.p), sb = await lies(b.p);
  assert.deepEqual(sa, sb);
  assert.deepEqual(sa.checks['2026-10-05'], { s1: true, s2: 'memo' });
  assert.deepEqual(sa.checks['2026-10-01'], { s2: 'read', s9: true });
  assert.deepEqual(sa.groups.map(g => [g.id, g.name, g.surahs.map(s => s.id).join()]), [['a', 'Morgen', 'neuB,s1,s2,neuA']]);
  const v = await a.p.evaluate(() => basis().version); await sync(a.p); await sync(b.p); await sync(a.p);
  assert.equal(await a.p.evaluate(() => basis().version), v, 'kein Hin und Her ohne Änderung');
  ok('zwei Geräte offline geändert: nichts geht verloren');

  a.netz.stumm = true;
  await a.p.evaluate(() => { state.checks['2026-10-06'] = { s1: true, s2: true }; save(); }); await sync(a.p);
  a.netz.stumm = false;
  await a.p.evaluate(() => { delete state.checks['2026-10-06'].s1; save(); }); await sync(a.p); await sync(b.p);
  assert.deepEqual((await lies(b.p)).checks['2026-10-06'], { s2: true });
  ok('verlorene Antwort des Servers');

  await b.p.click('#verwGruppen summary'); await b.p.click('#addGroupBtn'); await b.p.fill('#groupNameInput', 'Offen');
  await a.p.evaluate(() => { state.checks['2026-10-07'] = { s1: true }; save(); }); await sync(a.p); await sync(b.p);
  assert.equal(await b.p.inputValue('#groupNameInput'), 'Offen');
  await b.p.click('#saveGroupBtn'); await sync(b.p);
  const nach = await lies(b.p); assert.ok(nach.checks['2026-10-07'] && nach.groups.some(g => g.name === 'Offen'));
  ok('Abgleich stört kein offenes Fenster');

  const p2 = await b.seite();
  await p2.evaluate(() => { window.addEventListener('storage', e => e.stopImmediatePropagation(), true); fensterAbgleich(); });
  await b.p.evaluate(() => { state.checks['2026-10-08'] = { s1: true }; save(); });
  await p2.evaluate(() => { state.checks['2026-10-09'] = { s1: true }; save(); });
  const zwei = await lies(p2); assert.ok(zwei.checks['2026-10-08'] && zwei.checks['2026-10-09']);
  ok('zwei Fenster auf demselben Gerät');
  await sync(p2); await p2.close();

  const vorUpdate = await lies(b.p);
  version = 'neueversion1'; html = html.replace(/const VERSION="\w+"/, 'const VERSION="neueversion1"');
  await Promise.all([b.p.waitForEvent('load'), b.p.evaluate(() => { versionPruefen(); })]);
  assert.equal(await b.p.evaluate(() => VERSION), 'neueversion1');
  await sync(b.p); assert.deepEqual(await lies(b.p), vorUpdate); assert.equal(await code(b.p), c);
  ok('Update lädt neu und behält Fortschritt und Code');

  await b.p.evaluate(() => { localStorage.setItem('quranRevision_v2', '{"groups":[{"id'); }); await b.p.reload(); await sync(b.p);
  assert.deepEqual(await lies(b.p) ?? await b.p.evaluate(() => state), vorUpdate);
  assert.equal(await b.p.evaluate(() => Object.keys(localStorage).filter(k => k.includes('_defekt_')).length), 1);
  ok('beschädigter Speicher wird wiederhergestellt');

  DB.roh.exec(`UPDATE staende SET version = version + 1, daten = json_set(daten, '$.v', 99) WHERE daten LIKE '%2026-10-09%'`);
  await b.p.evaluate(() => { state.checks['2026-10-10'] = { s1: true }; save(); }); await sync(b.p);
  assert.match(await b.p.textContent('#standSicherung'), /neue Version/);
  assert.ok((await lies(b.p)).checks['2026-10-10']);
  ok('ältere App überschreibt neueres Datenformat nicht');
  await a.ctx.close(); await b.ctx.close();
}
{
  const a = await geraet(voll, ALT + '/Muraja-a/');
  assert.equal(await code(a.p), null, 'vor dem Umzug wird nichts übertragen');
  await bild(a.p, 'umzug-vorher');
  await a.p.click('#syncTop button'); await a.p.waitForSelector('#syncTop a');
  await bild(a.p, 'umzug-nachher');
  const link = await a.p.getAttribute('#syncTop a', 'href');
  const b = await geraet(undefined, link); await b.p.waitForFunction(() => localStorage.getItem('muraja_code'));
  enthalten(JSON.parse(voll), await lies(b.p));
  await b.p.evaluate(() => window.scrollTo(0, 99999)); await bild(b.p, 'neu-sicherung');
  await a.p.evaluate(() => { state.checks['2026-10-11'] = { s1: true }; save(); }); await sync(a.p); await sync(b.p);
  assert.ok((await lies(b.p)).checks['2026-10-11']);
  ok('Umzug von der alten Adresse');

  const d = await geraet(voll.replace('Tag A', 'Andere')); await d.p.waitForFunction(() => localStorage.getItem('muraja_code'));
  const alterCode = await code(d.p);
  d.p = await d.seite(link); await d.p.waitForSelector('#confirmModal.open');
  await bild(d.p, 'ersetzen');
  await d.p.click('#confirmYes'); await d.p.waitForFunction(c => localStorage.getItem('muraja_code') !== c, alterCode);
  assert.equal((await lies(d.p)).groups[0].name, 'Tag A');
  const e = await geraet(undefined, NEU + '/#code=' + alterCode); await e.p.waitForFunction(() => localStorage.getItem('muraja_code'));
  assert.equal((await lies(e.p)).groups[0].name, 'Andere');
  ok('Ersetzen fragt nach, der bisherige Stand bleibt unter seinem Code');
}
{
  const gross = JSON.parse(voll), haken = Object.fromEntries(Array.from({ length: 25 }, (_, i) => ['s' + i, 'both']));   // vier Monate, 25 Suren am Tag
  for (let t = 1; t <= 120; t++) gross.checks[new Date(Date.UTC(2026, 5, t)).toISOString().slice(0, 10)] = haken;
  const text = JSON.stringify(gross), a = await geraet(text, ALT + '/Muraja-a/');
  await a.p.click('#syncTop button'); await a.p.waitForSelector('#syncTop a');
  assert.equal(a.netz.art, 'application/gzip'); assert.ok(a.netz.bytes < text.length / 10, 'gepackt: ' + a.netz.bytes);
  const b = await geraet(undefined, await a.p.getAttribute('#syncTop a', 'href')); await b.p.waitForFunction(() => localStorage.getItem('muraja_code'));
  enthalten(gross, await lies(b.p));
  b.netz.ohneZip = true;
  await b.p.evaluate(() => { state.checks['2026-12-01'] = { s1: true }; save(); }); await sync(b.p); await sync(a.p);
  assert.equal(b.netz.art, 'application/json', 'geht auch ungepackt'); assert.ok((await lies(a.p)).checks['2026-12-01']);
  ok('grosser Stand wird gepackt gesendet');
}
{
  const ohne = await browser.newContext();
  await ohne.route('**/*', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: altHtml.replace(/const NEUE_ADRESSE="[^"]*"/, 'const NEUE_ADRESSE=""') }));
  const p = await ohne.newPage(); p.on('pageerror', e => fehler.push(String(e)));
  await p.goto(ALT + '/Muraja-a/'); await p.click('#verwGruppen summary'); await p.click('#addGroupBtn'); await p.fill('#groupNameInput', 'X'); await p.click('#saveGroupBtn');
  assert.ok(!await p.isVisible('#syncTop') && !await p.isVisible('#syncSection') && !await code(p));
  assert.equal((await lies(p)).groups.length, 3);
  ok('alte Adresse ohne NEUE_ADRESSE: sieht aus wie bisher, überträgt nichts');
}
assert.deepEqual(fehler, []);
await browser.close();
console.log('Browser: alles in Ordnung');
