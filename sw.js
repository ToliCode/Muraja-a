/* Muraja'a ohne Internet öffnen. Zuerst immer das Netz, damit Updates sofort ankommen;
   die gespeicherte Seite kommt nur, wenn das Netz fehlt, hängt oder einen Fehler liefert.
   Gespeichert wird einzig die Seite «/». /api und /version.json laufen nie hierüber.
   Der Fortschritt liegt nicht hier, sondern in localStorage und D1. */
const LAGER = 'muraja-app-1', SEITE = '/', WARTEN = 3000;

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(LAGER).then(l => l.add(new Request(SEITE, { cache: 'reload' }))));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const n of await caches.keys()) if (n.startsWith('muraja-app-') && n !== LAGER) await caches.delete(n);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.mode !== 'navigate' || u.origin !== self.location.origin || u.pathname !== SEITE) return;
  e.respondWith(seite(e));
});

async function holen(anfrage) {
  const r = await fetch(anfrage);
  if (!r.ok) return r;
  const kopie = r.clone();
  await r.clone().arrayBuffer();                 // nur vollständig geladene Seiten behalten
  try { await (await caches.open(LAGER)).put(SEITE, kopie); } catch (e) { /* Speicher voll: egal */ }
  return r;
}
async function seite(e) {
  const netz = holen(e.request);
  e.waitUntil(netz.catch(() => {}));             // auch eine späte Antwort noch speichern
  const da = await caches.match(SEITE, { cacheName: LAGER });
  if (!da) return netz;
  const spaet = new Promise(f => setTimeout(() => f(da), WARTEN));
  // Weiterleitungen (Status 0) durchlassen, etwa auf eine spätere eigene Domain
  return Promise.race([netz.then(r => r.ok || r.type === 'opaqueredirect' ? r : da, () => da), spaet]);
}
