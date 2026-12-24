/* Baut dist/ für Cloudflare Pages aus index.html (Build command: node bauen.mjs, Output: dist).
   Bricht ab, wenn eine Änderung den Fortschritt der Leute gefährden würde. */
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';

const pfad = n => new URL(n, import.meta.url);
const html = readFileSync(pfad('index.html'), 'utf8');

const einmal = (text, warum) => {
  if (html.split(text).length !== 2) { console.error(`Abbruch: «${text}» muss genau einmal vorkommen. ${warum}`); process.exit(1); }
};
einmal('const KEY="quranRevision_v2";', 'Unter diesem Namen liegt der Fortschritt auf den Geräten, er darf sich nie ändern.');
einmal('const CODE_KEY="muraja_code";', 'Unter diesem Namen liegt der persönliche Code, er darf sich nie ändern.');
einmal('const BASIS_KEY="muraja_basis";', 'Unter diesem Namen liegt der letzte gesicherte Stand, er darf sich nie ändern.');
einmal('const VERSION="dev";', 'Der Bauschritt setzt hier die Version ein.');

const version = createHash('sha256').update(html).digest('hex').slice(0, 12);
rmSync(pfad('dist/'), { recursive: true, force: true });
mkdirSync(pfad('dist/'));
writeFileSync(pfad('dist/index.html'), html.replace('const VERSION="dev";', `const VERSION="${version}";`));
copyFileSync(pfad('sw.js'), pfad('dist/sw.js'));
writeFileSync(pfad('dist/version.json'), JSON.stringify({ version }));
writeFileSync(pfad('dist/_headers'), `/*
  X-Robots-Tag: noindex
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
/version.json
  Cache-Control: no-store
`);
console.log('dist/ gebaut, Version ' + version);
