# Muraja'a – App zur Koran-Wiederholung

Single-File-App (`index.html`) für mehrere Personen, dazu eine kleine Schnittstelle zur Sicherung
(`functions/api/stand.js`, Cloudflare Pages Function mit D1). Deutsch (Schweiz), ss statt ß. Alles im Gratisplan.

## Oberste Regel: Niemand verliert Fortschritt

Der Fortschritt liegt auf dem Gerät (localStorage) und unter dem persönlichen Code in D1. Bei jeder Änderung gilt:

- `quranRevision_v2`, `muraja_code` und `muraja_basis` nie umbenennen (`bauen.mjs` bricht sonst ab).
- Bestehende Felder nie umbenennen, umdeuten oder löschen. Neue Felder in `normalisieren()` mit Standardwert nachrüsten.
- IDs von Gruppen, Suren und Fokus nie ändern: Daran hängen die Häkchen.
- Neue Listen brauchen Einträge mit `id`, sonst kann `zusammen()` Änderungen zweier Geräte nicht zusammenführen.
- `SCHEMA` nur erhöhen, wenn ältere App-Versionen die Daten nicht mehr lesen können. Sie hören dann auf zu sichern
  und bitten um Neuladen.
- Kommt ein Feld dazu: Beispielstand in `tests/alte-staende/` ergänzen. Bestehende Beispiele nie ändern.
- Tabellen in D1 nur erweitern, nie löschen oder neu anlegen.

## Ablauf bei Änderungen

1. Ändern, dann `node bauen.mjs`, danach `tests/server.mjs`, `tests/browser.mjs` und `tests/offline.mjs`
   (je mit `node --no-warnings`, gleichzeitig möglich).
2. Nur wenn alles durchläuft: auf `main` bringen, sofern die Person es freigegeben hat.
3. Cloudflare Pages baut `main` selbst (`node bauen.mjs`, Ausgabe `dist`). Offene Apps laden die neue Version,
   sobald man in sie zurückkehrt.

Andere Branches ergeben Vorschau-Adressen ohne Datenbank: Dort lässt sich das Aussehen prüfen, nicht die Sicherung.

## Ohne Internet

`sw.js` speichert nur die Seite selbst und nimmt sie, wenn das Netz fehlt oder länger als 3 Sekunden braucht.
Netz zuerst muss so bleiben, sonst kommen Updates nicht an. `/api` nie zwischenspeichern. `index.html` darf nichts von
aussen laden (Schriften, Bilder, Skripte), sonst fehlt es offline. `sw.js` nie löschen: Auf den Geräten liefe die alte weiter.

## Umzug von der alten Adresse

Dieselbe `index.html` läuft noch auf GitHub Pages. Dort erscheint «Umziehen», sobald `NEUE_ADRESSE` gesetzt ist.
Bis alle umgezogen sind: Repo öffentlich lassen, GitHub Pages nicht abschalten, `index.html` im Hauptordner lassen.
Danach können `NEUE_ADRESSE`, `ALT` und `ALTE_ADRESSE` (in `stand.js`) weg.

Einrichtung und Wiederherstellen eines früheren Stands: `EINRICHTUNG.md`.
