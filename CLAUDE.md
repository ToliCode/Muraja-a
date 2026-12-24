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
- Die Vergangenheit nie umschreiben: Wochentage einer Gruppe nur mit `tageSetzen()` ändern und mit `tageAm()` lesen.
  `daysAlt` hält die früheren Pläne (`id` = letzter Tag, an dem sie galten).
- Der gewählte Tag wechselt nach Mitternacht erst nach 3 Stunden Pause auf heute (`tagPruefen()`), sonst landen
  Häkchen am falschen Tag.

## Ablauf bei Änderungen

1. Ändern, dann `node bauen.mjs`, danach `tests/server.mjs`, `tests/browser.mjs`, `tests/offline.mjs` und
   `tests/funktionen.mjs` (je mit `node --no-warnings`, gleichzeitig möglich). Neue Funktion oder behobener Fehler:
   Prüfung in `tests/funktionen.mjs` ergänzen. Dazu `tests/safari.mjs` für iPhones, Einrichtung steht oben in der Datei.
2. Nur wenn alles durchläuft: auf `main` bringen, sofern die Person es freigegeben hat.
3. Cloudflare Pages baut `main` selbst (`node bauen.mjs`, Ausgabe `dist`). Offene Apps laden die neue Version,
   sobald man in sie zurückkehrt.

Andere Branches ergeben Vorschau-Adressen ohne Datenbank: Dort lässt sich das Aussehen prüfen, nicht die Sicherung.

## Sicherung

`stand.js` nimmt JSON und gepackte Stände an (`application/gzip`, ab 20 KB). Beides muss bleiben, solange ältere Versionen
offen sein können. Grenze: 1,9 MB pro Person (D1 erlaubt 2 MB), das reicht bei 40 Suren am Tag gut 4 Jahre. Vorher
`checks` aufteilen, sonst bleibt die Sicherung stehen.

## Aufbau der Seite

- Reihenfolge: Datum als Titel, Wochenzeile, Tagesliste, Fokus, Fokusbedarf, zuletzt «Verwalten» (zugeklappt: Gruppen, Fokus,
  Farbe, Sicherung). Die ersten Suren müssen beim Öffnen ohne Scrollen sichtbar sein. «Woche», «Monat» und «Verpasst»
  klappen auf (`calMode`), nach der Wahl eines Tages wieder zu.
- Luftig halten: Gliedern mit Abstand (4 8 12 16 24 32) statt mit Rahmen, keine Fläche in einer Fläche, Schrift 26 20 17
  14, nie unter 13 (Ausnahme: arabische Wochentage in den Fenstern). Gewähltes ist gefüllt, alles andere nur Text.
  Jede Angabe steht einmal, Hinweise nur bei Abweichung vom Plan. Seltenes gehört unter «Bearbeiten» oder «Verwalten»,
  nicht in die Tagesliste.
- Farben mit einer Bedeutung: Akzent = antippbar oder erledigt, Sand = Arabisch, Gold = Fokus und teilweise, Rot =
  Fokusbedarf und Warnung.
- Offene Zeile: überall antippen hakt ab. Abgehakte Zeile: nur das Kästchen nimmt das Häkchen weg, der Rest klappt
  «Gelesen», «Auswendig» und «Fokusbedarf» auf (`surahAuf`). Zugeklappt steht das Ergebnis als Wort.
- Tippflächen mindestens 44 px, kleine Knöpfe vergrössert ein unsichtbarer Rand (`::after`).
- Genau ein `<script>` in `index.html` und keine Klicks im HTML (`onclick=`): `bauen.mjs` lässt über die
  Content-Security-Policy nur dieses eine Skript zu, alles andere sperrt der Browser.
- Seitenzahlen sind nie genau: immer über `circaSeiten()` ausgeben («ca. 6 Seiten»), nie `fmtPages()` allein.
- Namen der Suren kommen aus `SURAH_DB` (`nameVon()`, `arVon()`). Gespeicherte Namen zählen nur bei eigenen Einträgen.
  Eingegebene Texte immer mit `esc()` oder `textContent` ausgeben.
- Farben nur über die Variablen der drei Themen. Schrift auf Knöpfen in der Themenfarbe: `--on-accent`.
  Kontrast mindestens 4,5, nichts ragt bei 320 px Breite über den Rand (beides wird geprüft, die Tippflächen auch).
- Fenster über `oeffnen()` und `closeModals()`, damit Tastatur, Zurück-Taste und Vorlesefunktion stimmen.
- App-Symbole liegen in `symbole/`, Name und Symbole für den Homebildschirm in `manifest.webmanifest`.

## Ohne Internet

`sw.js` speichert nur die Seite selbst und nimmt sie, wenn das Netz fehlt oder länger als 3 Sekunden braucht.
Netz zuerst muss so bleiben, sonst kommen Updates nicht an. `/api` nie zwischenspeichern. `index.html` darf nichts von
aussen laden (Schriften, Bilder, Skripte), sonst fehlt es offline. `sw.js` nie löschen: Auf den Geräten liefe die alte weiter.

## Umzug von der alten Adresse

Dieselbe `index.html` läuft noch auf GitHub Pages. Dort erscheint «Umziehen», sobald `NEUE_ADRESSE` gesetzt ist.
Bis alle umgezogen sind: Repo öffentlich lassen, GitHub Pages nicht abschalten, `index.html` im Hauptordner lassen.
Danach können `NEUE_ADRESSE`, `ALT` und `ALTE_ADRESSE` (in `stand.js`) weg.

Einrichtung und Wiederherstellen eines früheren Stands: `EINRICHTUNG.md`.
