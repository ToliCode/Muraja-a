/* Prüft functions/api/stand.js: node tests/server.mjs */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { onRequest } from '../functions/api/stand.js';
import { d1 } from './d1.mjs';

const DB = d1(), C = 'ABCDEFGH2345';
const ruf = async (method, kopf = {}, body, env = { DB }) => {
  const r = await onRequest({ env, request: new Request('https://x.test/api/stand', { method, headers: kopf, body: body && JSON.stringify(body) }) });
  return { status: r.status, kopf: r.headers, ...(r.status === 204 ? {} : await r.json()) };
};
const stand = (n) => JSON.stringify({ groups: [], checks: { ['t' + n]: { a: true } } });
const put = (basis, daten, c = C) => ruf('PUT', { 'x-code': c }, { basis, daten });

assert.equal((await ruf('GET', {}, undefined, {})).status, 503);
assert.equal((await ruf('GET')).status, 'bereit');
assert.equal((await ruf('GET', { 'x-code': 'falsch' })).status, 400);
assert.equal((await ruf('GET', { 'x-code': C })).status, 404);
assert.equal((await put(3, stand(1))).status, 404, 'unbekannter Code mit Basis');
assert.equal((await put(0, stand(1))).version, 1);
assert.equal((await put(1, stand(2))).version, 2);

const konflikt = await put(1, stand(3));
assert.equal(konflikt.status, 409); assert.equal(konflikt.version, 2); assert.equal(konflikt.daten, stand(2));
assert.equal((await put(0, stand(9))).status, 409, 'bestehender Stand wird nie überschrieben');

assert.equal((await ruf('GET', { 'x-code': C })).daten, stand(2));
const gleich = await ruf('GET', { 'x-code': C, 'x-version': '2' });
assert.equal(gleich.version, 2); assert.equal(gleich.daten, undefined);

for (const d of ['x', '[]', '{}', '{"groups":[]}', 5, '"' + 'a'.repeat(900001) + '"']) assert.equal((await put(2, d)).status, 400);
assert.equal((await ruf('DELETE', { 'x-code': C })).status, 405);

const v = DB.roh.prepare('SELECT * FROM verlauf').all();
assert.equal(v.length, 1); assert.equal(v[0].daten, stand(2), 'Verlauf hält den letzten Stand des Tages');
assert.ok(!JSON.stringify(DB.roh.prepare('SELECT id FROM staende').all()).includes(C), 'Code steht nicht im Klartext');
DB.roh.prepare("INSERT INTO verlauf VALUES (?, '2020-01-01', '', '')").run(v[0].id);
await put(2, stand(4));
assert.equal(DB.roh.prepare('SELECT COUNT(*) n FROM verlauf').get().n, 1, 'alte Tage werden entfernt');

/* Wiederherstellen wie in EINRICHTUNG.md beschrieben */
const kennung = createHash('sha256').update('muraja:' + C).digest('hex');
DB.roh.prepare("INSERT INTO verlauf VALUES (?, '2099-01-01', '', ?)").run(kennung, stand(1));
DB.roh.exec(`UPDATE staende SET version = version + 1, daten = (SELECT daten FROM verlauf WHERE id = '${kennung}' AND tag = '2099-01-01') WHERE id = '${kennung}'`);
const zurueck = await ruf('GET', { 'x-code': C, 'x-version': '3' });
assert.equal(zurueck.version, 4); assert.equal(zurueck.daten, stand(1));

const alt = { origin: 'https://tolicode.github.io' };
assert.equal((await ruf('OPTIONS', alt)).kopf.get('access-control-allow-origin'), alt.origin);
assert.equal((await ruf('GET', { origin: 'https://fremd.test' })).kopf.get('access-control-allow-origin'), null);

for (let i = 0; i < 199; i++) DB.roh.prepare('INSERT INTO staende VALUES (?,1,?,?,?)').run('m' + i, '', new Date().toISOString().slice(0, 10), '');
assert.equal((await put(0, stand(1), 'ZZZZZZZZZZZZ')).status, 429);
assert.equal((await put(4, stand(5))).status, 200, 'bestehende Codes gehen auch am Tageslimit');
console.log('Server: alles in Ordnung');
