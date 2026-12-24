/* Baut dist/ für Cloudflare Pages aus index.html (Build command: node bauen.mjs, Output: dist).
   Bricht ab, wenn eine Änderung den Fortschritt der Leute gefährden würde. */
import { readFileSync, writeFileSync, copyFileSync, cpSync, mkdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';

const pfad = n => new URL(n, import.meta.url);
const html = readFileSync(pfad('index.html'), 'utf8').replace(/\r\n?/g, '\n');   // sonst passt die Prüfsumme des Skripts nicht

const einmal = (text, warum) => {
  if (html.split(text).length !== 2) { console.error(`Abbruch: «${text}» muss genau einmal vorkommen. ${warum}`); process.exit(1); }
};
einmal('const KEY="quranRevision_v2";', 'Unter diesem Namen liegt der Fortschritt auf den Geräten, er darf sich nie ändern.');
einmal('const CODE_KEY="muraja_code";', 'Unter diesem Namen liegt der persönliche Code, er darf sich nie ändern.');
einmal('const BASIS_KEY="muraja_basis";', 'Unter diesem Namen liegt der letzte gesicherte Stand, er darf sich nie ändern.');
einmal('const VERSION="dev";', 'Der Bauschritt setzt hier die Version ein.');
einmal('<script>', 'Die Seite hat genau ein Skript, nur dieses wird im Browser zugelassen.');

const version = createHash('sha256').update(html).digest('hex').slice(0, 12);
rmSync(pfad('dist/'), { recursive: true, force: true });
mkdirSync(pfad('dist/'));
const fertig = html.replace('const VERSION="dev";', `const VERSION="${version}";`);
writeFileSync(pfad('dist/index.html'), fertig);
for (const n of ['sw.js', 'manifest.webmanifest']) copyFileSync(pfad(n), pfad('dist/' + n));
cpSync(pfad('symbole/'), pfad('dist/symbole/'), { recursive: true });
writeFileSync(pfad('dist/version.json'), JSON.stringify({ version }));
/* Nur das Skript aus index.html darf laufen und nur mit der eigenen Adresse sprechen. */
const skript = createHash('sha256').update(fertig.split('<script>')[1].split('</script>')[0]).digest('base64');
const csp = `default-src 'none'; script-src 'self' 'sha256-${skript}'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; ` +
  `manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
writeFileSync(pfad('dist/_headers'), `/*
  Content-Security-Policy: ${csp}
  X-Robots-Tag: noindex
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
/version.json
  Cache-Control: no-store
`);
console.log('dist/ gebaut, Version ' + version);
