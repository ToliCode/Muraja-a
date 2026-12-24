/* Muraja'a: Sicherung des Fortschritts (Cloudflare Pages Function + D1).
   Bindung: D1-Datenbank unter dem Namen DB. Die Tabellen legt die Funktion selbst an.

   GET /api/stand              ohne Code: Selbsttest der Einrichtung
   GET /api/stand  X-Code      liefert { version, zeit, daten }; daten fehlt, wenn X-Version schon aktuell ist
   PUT /api/stand  X-Code      { basis, daten } speichert nur, wenn «basis» noch die aktuelle Version ist,
                               sonst 409 mit dem aktuellen Stand (die App führt dann zusammen).
                               Mit content-type application/gzip auch gepackt.

   Der Code steht nur als SHA-256 in der Datenbank. */

const ALTE_ADRESSE = 'https://tolicode.github.io';   // bis alle umgezogen sind
const MAX_BYTES = 1900000;                            // D1 erlaubt 2 MB pro Zeile, reicht für viele Jahre
const NEUE_CODES_PRO_TAG = 200;                       // Schutz vor Müll-Einträgen
const VERLAUF_TAGE = 30;

let bereit = false;
async function tabellen(db) {
  if (bereit) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS staende (
      id TEXT PRIMARY KEY, version INTEGER NOT NULL, zeit TEXT NOT NULL,
      angelegt TEXT NOT NULL, daten TEXT NOT NULL)`),
    /* letzter Stand jedes Tages, um einen Fortschritt zurückholen zu können */
    db.prepare(`CREATE TABLE IF NOT EXISTS verlauf (
      id TEXT NOT NULL, tag TEXT NOT NULL, zeit TEXT NOT NULL, daten TEXT NOT NULL,
      PRIMARY KEY (id, tag))`)
  ]);
  bereit = true;
}

async function kennung(code) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('muraja:' + code));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/* Liest den Inhalt, auch gepackt, und hört auf, bevor er den Speicher füllt */
async function inhalt(request) {
  const zip = request.headers.get('content-type') === 'application/gzip';
  const leser = (zip ? request.body.pipeThrough(new DecompressionStream('gzip')) : request.body).getReader();
  const zeichen = new TextDecoder();
  let text = '', n = 0;
  for (;;) {
    const { done, value } = await leser.read();
    if (done) return JSON.parse(text + zeichen.decode());
    if ((n += value.length) > 2 * MAX_BYTES) { leser.cancel().catch(() => {}); return null; }
    text += zeichen.decode(value, { stream: true });
  }
}

function gueltig(daten) {
  if (typeof daten !== 'string' || new TextEncoder().encode(daten).length > MAX_BYTES) return false;
  try {
    const d = JSON.parse(daten);
    return !!d && typeof d === 'object' && Array.isArray(d.groups) && !!d.checks && typeof d.checks === 'object';
  } catch (e) { return false; }
}

async function bearbeiten(request, env) {
  if (!env.DB) return [503, { fehler: 'Datenbank nicht verbunden (Bindung DB fehlt)' }];
  const db = env.DB;
  await tabellen(db);

  const code = request.headers.get('x-code');
  if (request.method === 'GET' && !code) return [200, { status: 'bereit' }];
  if (!/^[2-9A-HJKMNP-Z]{12}$/.test(code || '')) return [400, { fehler: 'Code ungültig' }];
  const id = await kennung(code);
  const lesen = () => db.prepare('SELECT version, zeit, daten FROM staende WHERE id = ?').bind(id).first();

  if (request.method === 'GET') {
    const s = await lesen();
    if (!s) return [404, { fehler: 'Code unbekannt' }];
    if (String(s.version) === request.headers.get('x-version')) return [200, { version: s.version, zeit: s.zeit }];
    return [200, s];
  }

  if (request.method !== 'PUT') return [405, { fehler: 'Nur GET und PUT' }];
  let k;
  try { k = await inhalt(request); } catch (e) { k = null; }
  if (!k || !Number.isInteger(k.basis) || k.basis < 0 || !gueltig(k.daten)) return [400, { fehler: 'Daten ungültig' }];

  const zeit = new Date().toISOString(), tag = zeit.slice(0, 10);
  let schreiben;
  if (k.basis === 0) {
    const n = await db.prepare('SELECT COUNT(*) AS n FROM staende WHERE angelegt = ?').bind(tag).first();
    if (n.n >= NEUE_CODES_PRO_TAG) return [429, { fehler: 'Heute sind keine neuen Codes mehr möglich' }];
    schreiben = db.prepare(`INSERT INTO staende (id, version, zeit, angelegt, daten) VALUES (?, 1, ?, ?, ?)
      ON CONFLICT (id) DO NOTHING`).bind(id, zeit, tag, k.daten);
  } else {
    schreiben = db.prepare('UPDATE staende SET version = version + 1, zeit = ?, daten = ? WHERE id = ? AND version = ?')
      .bind(zeit, k.daten, id, k.basis);
  }
  const grenze = new Date(Date.now() - VERLAUF_TAGE * 86400000).toISOString().slice(0, 10);
  const [r] = await db.batch([
    schreiben,
    db.prepare(`INSERT INTO verlauf (id, tag, zeit, daten) SELECT id, substr(zeit, 1, 10), zeit, daten FROM staende WHERE id = ?
      ON CONFLICT (id, tag) DO UPDATE SET zeit = excluded.zeit, daten = excluded.daten`).bind(id),
    db.prepare('DELETE FROM verlauf WHERE id = ? AND tag < ?').bind(id, grenze)
  ]);
  if (r.meta.changes) return [200, { version: k.basis + 1, zeit }];
  const s = await lesen();
  return s ? [409, s] : [404, { fehler: 'Code unbekannt' }];
}

export async function onRequest({ request, env }) {
  const kopf = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'vary': 'Origin' };
  if (request.headers.get('origin') === ALTE_ADRESSE) {
    kopf['access-control-allow-origin'] = ALTE_ADRESSE;
    kopf['access-control-allow-methods'] = 'GET, PUT';
    kopf['access-control-allow-headers'] = 'content-type, x-code, x-version';
    kopf['access-control-max-age'] = '86400';
  }
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: kopf });
  let status, antwort;
  try { [status, antwort] = await bearbeiten(request, env); }
  catch (e) { console.error(e); [status, antwort] = [500, { fehler: 'Serverfehler' }]; }
  return new Response(JSON.stringify(antwort), { status, headers: kopf });
}
