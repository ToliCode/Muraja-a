# Einrichtung auf Cloudflare (einmalig, 0 CHF)

Die Beschriftungen im Dashboard können leicht abweichen. Voraussetzung: Diese Dateien liegen auf `main`.

## 1. Datenbank anlegen
1. dash.cloudflare.com → Storage & Databases → D1 SQL Database → Create Database.
2. Name `muraja`. Bei Data location die Jurisdiction «EU» wählen (später nicht mehr änderbar).
3. Create. Tabellen legt die App selbst an.

## 2. App verbinden
1. Workers & Pages → Create application → Pages → Import an existing Git repository (oder Connect to Git).
2. Repo `Muraja-a` wählen → Begin setup.
   Fehlt es in der Liste: GitHub → Settings → Applications → Cloudflare Workers and Pages → Configure →
   Repository access → `Muraja-a` hinzufügen.
3. Eintragen: Project name `muraja` (wird zur Adresse, später nicht änderbar), Production branch `main`,
   Framework preset `None`, Build command `node bauen.mjs`, Build output directory `dist`.
4. Save and Deploy.

## 3. Datenbank mit der App verbinden
1. Workers & Pages → `muraja` → Settings → Bindings (Umgebung «Production») → Add → D1 database.
2. Variable name `DB` (gross geschrieben), Datenbank `muraja` → Save.
3. Deployments → neuste Veröffentlichung → drei Punkte → Retry deployment. Erst danach gilt die Verbindung.
   Nur den neusten Eintrag wiederholen: Retry baut immer den Stand des gewählten Eintrags.

## 4. Prüfen
`https://<name>.pages.dev/api/stand` öffnen: `{"status":"bereit"}` heisst alles gut.
«Datenbank nicht verbunden» heisst: Schritt 3 prüfen.

## 5. Umzug freischalten
Die Adresse in `index.html` bei `NEUE_ADRESSE` eintragen und auf `main` bringen (macht Claude).

# Früheren Stand zurückholen

Die Tabelle `verlauf` hält pro Code den letzten Stand jedes Tages, 30 Tage lang. Zusätzlich kann D1 die ganze
Datenbank 7 Tage zurücksetzen (Time Travel).

1. Kennung aus dem Code berechnen (ohne Bindestriche):
   `node -e "console.log(require('crypto').createHash('sha256').update('muraja:'+process.argv[1]).digest('hex'))" CODE`
2. D1 → `muraja` → Console: `SELECT tag, zeit FROM verlauf WHERE id = 'KENNUNG';`
3. `UPDATE staende SET version = version + 1, daten = (SELECT daten FROM verlauf WHERE id = 'KENNUNG' AND tag = 'JJJJ-MM-TT') WHERE id = 'KENNUNG';`

Beim nächsten Öffnen übernimmt die App diesen Stand.
