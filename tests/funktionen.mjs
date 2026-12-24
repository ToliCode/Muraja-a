/* Prüft Bedienung, Rechnen und Aussehen: node bauen.mjs && node --no-warnings tests/funktionen.mjs */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const dist = n => new URL('../dist/' + n, import.meta.url), html = readFileSync(dist('index.html'), 'utf8');
const browser = await chromium.launch(), fehler = [];
const surah = (id, n, name, p, mehr = {}) => ({ id, n, name, ar: 'ا', p, vFrom: null, vTo: null, added: '2026-12-01', ...mehr });
/* Tag A: So Di Do Sa, Tag B: Mo Mi Fr. Do 24.12.2026 ist heute. Bis Mi 23.12. ist alles erledigt ausser Mo 14.12. (halb) und Di 15.12. (nichts) */
function stand(mehr = {}) {
  const checks = {};
  for (let t = 1; t <= 23; t++) {
    const d = new Date(2026, 11, t), k = `2026-12-${String(t).padStart(2, '0')}`;
    if (t !== 15) checks[k] = [0, 2, 4, 6].includes(d.getDay()) ? { a1: true, a2: 'read' } : t === 14 ? { b1: true } : { b1: true, b2: 'both' };
  }
  return {
    groups: [
      { id: 'a', name: 'Tag A', days: [0, 2, 4, 6], surahs: [surah('a1', 36, 'Ya-Sin', 6), surah('a2', 2, 'Al-Baqarah', 8.5, { vFrom: 1, vTo: 50 })] },
      { id: 'b', name: 'Tag B', days: [1, 3, 5], surahs: [surah('b1', 3, "Al-'Imran", 27), surah('b2', null, 'Dua', 0.5)] }],
    checks, dayGroups: {}, focus: [], focusLog: {}, needs: {}, theme: 'gruen', ...mehr
  };
}
async function app(st = stand(), { breite = 390, zeit = '2026-12-24T22:00:00' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: breite, height: 844 }, locale: 'de-CH', timezoneId: 'Europe/Zurich', serviceWorkers: 'block', reducedMotion: 'reduce' });
  const p = await ctx.newPage(); p.setDefaultTimeout(5000); p.on('pageerror', e => fehler.push(String(e))); p.geladen = [];
  await p.clock.install({ time: new Date(zeit) });
  await p.route('**/*', r => { const w = new URL(r.request().url()).pathname; p.geladen.push(r.request().url()); return w === '/' ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }) : r.abort(); });
  await p.addInitScript(s => { localStorage.setItem('quranRevision_v2', s); localStorage.setItem('muraja_code_gesehen', '1'); }, JSON.stringify(st));
  await p.goto('https://muraja.test/');
  p.zurueck = async z => { await p.evaluate(() => { zuletzt = Date.now(); }); await p.clock.setSystemTime(new Date(z)); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); };
  p.haken = t => p.evaluate(k => Object.keys(state.checks[k] || {}).sort().join(), t);
  p.tage = (bis = 23) => p.evaluate(b => Array.from({ length: b }, (_, i) => { const t = dayTotals(new Date(2026, 11, i + 1)); return t.done + '/' + t.total; }).join(' '), bis);
  p.auf = w => p.click(`#${w} summary`);   // Verwalten ist zugeklappt
  p.wochentage = async t => { for (const x of t.split(' ')) await p.click(`#wdPick button:has-text("${x}")`); };
  return p;
}
const ok = t => console.log('  ok  ' + t);
const pruefungen = {
  async tageswechsel() {
    const p = await app(); await p.click('.surah-tap');
    await p.zurueck('2026-12-25T00:10:00');
    assert.ok(!await p.isVisible('#dayBadge') && await p.isVisible('#jumpToday')); assert.match(await p.textContent('#todayLabel'), /Donnerstag, 24/);
    await p.locator('.surah-tap').nth(1).click(); assert.equal(await p.haken('2026-12-24'), 'a1,a2', 'kurz nach Mitternacht noch der alte Tag');
    await p.auf('verwGruppen'); await p.click('#addGroupBtn'); await p.fill('#groupNameInput', 'Offen');
    await p.zurueck('2026-12-25T06:30:00');
    assert.ok(await p.isVisible('#dayBadge') && !await p.isVisible('#jumpToday')); assert.match(await p.textContent('#todayLabel'), /Freitag, 25/);
    assert.equal(await p.inputValue('#groupNameInput'), 'Offen', 'angefangene Eingabe bleibt'); await p.keyboard.press('Escape');
    await p.click('.surah-tap'); assert.equal(await p.haken('2026-12-25'), 'b1'); assert.equal(await p.haken('2026-12-24'), 'a1,a2');
    assert.equal(await p.textContent('#missedBtn'), 'Verpasst 2'); await p.click('#missedBtn');
    await p.click('.mrow'); assert.match(await p.textContent('#todayLabel'), /Dienstag, 15/);
    assert.ok(!await p.isVisible('#missedBox')); assert.equal(await p.evaluate(() => scrollY), 0, 'Datum und Liste sind gleich zu sehen');
    await p.zurueck('2026-12-25T07:20:00'); assert.match(await p.textContent('#todayLabel'), /Dienstag, 15/, 'nachholen: gewählter Tag bleibt');
    await p.click('#jumpToday'); assert.match(await p.textContent('#todayLabel'), /Freitag, 25/);
    ok('neuer Tag: Häkchen landen am richtigen Tag');
  },
  async tagesliste() {
    const p = await app(stand({ focus: [{ id: 'f1', title: 'Vertiefen', items: [surah('x', 67, 'Al-Mulk', 2.5)], mode: 'open', days: [], start: '2026-12-01', date: null }] }));
    const oben = w => p.locator(w).first().evaluate(x => x.getBoundingClientRect().top + scrollY);
    assert.ok(await oben('.surah') < 420, 'die ersten Suren sind ohne Scrollen da'); assert.equal(await p.locator('.cal-cell').count(), 7);
    assert.ok(!await p.isVisible('#suggestNote'), 'Hinweis nur, wenn der Tag vom Plan abweicht'); assert.equal(await p.locator('.verwalten details[open]').count(), 0);
    assert.deepEqual(await p.locator('.stand').allTextContents(), ['Tag A, Tag B', '1 aktiv', 'Grün', await p.textContent('#standSicherung')]);
    await p.click('#zumFokus'); assert.ok(await p.locator('#focusBox').evaluate(x => { const r = x.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; }), 'springt zum Fokus');
    for (const [m, w, n] of [['week', '.wkrow', 7], ['month', '.cal-cell:not(.leer)', 31]]) {
      await p.click(`[data-mode=${m}]`); assert.equal(await p.locator(w).count(), n); await p.locator(w).nth(m === 'week' ? 1 : 20).click();
      assert.equal(await p.locator('.cal-cell').count(), 7, 'Tag gewählt, Kalender klappt zu'); assert.match(await p.textContent('#todayLabel'), /Montag, 21/); assert.ok(!await p.isVisible('#zumFokus'));
      await p.click('#jumpToday'); assert.match(await p.textContent('#todayLabel'), /Donnerstag, 24/);
    }
    await p.click('[data-mode=week]'); await p.click('[data-mode=week]'); assert.equal(await p.locator('.wkrow').count(), 0, 'nochmals tippen klappt zu');
    assert.ok(!await p.isVisible('#missedBox')); await p.click('#missedBtn'); assert.equal(await p.locator('.mrow').count(), 2);
    await p.click('.mrow[data-f="v2026-12-15"]'); for (const i of ['a1', 'a2']) await p.click(`[data-f=s${i}]`);
    assert.equal(await p.textContent('#weiterBtn'), 'Nächster verpasster Tag: Mo., 14. Dez.'); await p.click('#weiterBtn'); assert.match(await p.textContent('#todayLabel'), /Montag, 14/); await p.click('[data-f=sb2]');
    assert.ok(!await p.isVisible('#missedBtn') && !await p.isVisible('#missedBox') && !await p.isVisible('#weiterBtn'), 'alles nachgeholt');
    assert.equal(await p.textContent('.gblock-meta'), 'Alles erledigt'); await p.click('#jumpToday'); assert.match(await p.textContent('.gblock-meta'), /^0 von 2 · 133\sVerse · ca\.\s14,5\sSeiten$/);
    ok('Tagesliste oben, Kalender klappt auf und zu, Verpasstes nachholen');
  },
  async abhaken() {
    const p = await app(), zeile = i => p.locator('.surah').nth(i), merk = () => p.evaluate(() => JSON.stringify(state.checks[todayKey()] || {}));
    await zeile(0).locator('.surah-ar').click(); assert.equal(await merk(), '{"a1":true}', 'offene Zeile: überall antippen hakt ab');
    await p.click('[data-f=ra1]'); await p.click('[data-f=ma1]'); assert.equal(await merk(), '{"a1":"both"}'); assert.equal(await p.locator('.method-row').count(), 1);
    const y = () => p.evaluate(() => document.querySelector('.verwalten').getBoundingClientRect().top), vorher = await y();
    await p.click('[data-f=sa2]'); assert.equal(await p.locator('.method-row').count(), 1, 'nur bei der zuletzt abgehakten offen'); assert.ok(await p.isVisible('[data-f=ra2]')); assert.equal(await y(), vorher, 'was darunter steht, springt nicht');
    assert.equal(await zeile(0).locator('.surah-num').textContent(), 'gelesen, auswendig', 'Ergebnis als Wort');
    await zeile(0).locator('.surah-ar').click(); assert.equal(await merk(), '{"a1":"both","a2":true}', 'Antippen klappt nur auf, das Häkchen bleibt'); await p.click('[data-f=ra1]'); assert.equal(await merk(), '{"a1":"memo","a2":true}');
    assert.ok(await p.evaluate(() => { const z = document.querySelector('.offen'); return z.querySelector('.mbtn').getBoundingClientRect().top - z.querySelector('.surah-tap').getBoundingClientRect().bottom >= 5; }), 'Abstand zwischen Häkchen und Knöpfen');
    await p.click('[data-f=sa1]'); assert.equal(await merk(), '{"a2":true}', 'nur das Kästchen nimmt es weg'); assert.equal(await p.locator('.method-row').count(), 0);
    await p.click('[data-f=oa2]'); assert.equal(await p.locator('.method-row').count(), 1); await p.click('[data-d="2026-12-23"]'); await p.click('#jumpToday'); assert.equal(await p.locator('.method-row').count(), 0, 'anderer Tag: alles wieder zugeklappt');
    ok('Abhaken, Ergebnis als Wort, kein Häkchen aus Versehen weg');
  },
  async wochenplan() {
    const p = await app(), vorher = await p.tage(); assert.equal(vorher.split(' ').filter(x => x === '2/2').length, 21);
    await p.click('.surah-tap'); await p.auf('verwGruppen');
    await p.locator('.grow .ren').nth(0).click(); await p.wochentage('So Di Do Sa Mo Mi Fr'); assert.match(await p.textContent('#wdHint'), /vergangene Tage bleiben/); await p.click('#saveGroupBtn');
    await p.locator('.grow .ren').nth(1).click(); await p.wochentage('Mo Mi Fr So Di Do Sa'); await p.click('#saveGroupBtn');
    assert.equal(await p.tage(), vorher, 'Vergangenheit bleibt');
    assert.deepEqual(await p.evaluate(() => [activeGroupIdsFor(new Date()), activeGroupIdsFor(new Date(2026, 11, 25))]), [['a', 'b'], ['a']], 'heute Abgehaktes bleibt sichtbar, ab morgen neuer Plan');
    assert.match(await p.textContent('#suggestText'), /Tag B · dazu Tag A, weil schon abgehakt/);
    await p.click('#addGroupBtn'); await p.fill('#groupNameInput', 'Neu'); await p.wochentage('So Mo Di Mi Do Fr Sa'); await p.click('#saveGroupBtn');
    assert.deepEqual(await p.evaluate(() => [22, 24].map(t => namen(activeGroupIdsFor(new Date(2026, 11, t))))), ['Tag A', 'Tag A, Tag B, Neu']);
    await p.zurueck('2026-12-26T09:00:00'); await p.locator('.grow .ren').nth(0).click(); await p.wochentage('Mo'); await p.click('#saveGroupBtn');
    assert.equal(await p.tage(), vorher); assert.equal(await p.evaluate(() => getGroup('a').daysAlt.length), 2);
    await p.locator('.grow .ren').nth(1).click(); await p.wochentage('So Di Do Sa'); await p.click('#saveGroupBtn');
    assert.equal(await p.tage(), vorher, 'Gruppe ohne Wochentage behält ihre Vergangenheit'); assert.ok(!await p.evaluate(() => activeGroupIdsFor(new Date()).includes('b')));
    ok('Wochentage ändern schreibt die Vergangenheit nicht um');

    const alt = stand(); alt.groups[0].days = [1, 3, 5]; alt.groups[1].days = [0, 2, 4, 6];   // Plan vor diesem Update getauscht
    const q = await app(alt); assert.equal((await q.tage()).split(' ').filter(x => x === '2/2').length, 21);
    await q.click('[data-d="2026-12-22"]'); assert.ok(await q.isVisible('#suggestNote')); assert.equal(await q.textContent('#suggestText'), 'Abgehakt: Tag A · nach Wochentag wäre es: Tag B');
    ok('früher Erledigtes zählt auch nach einem alten Planwechsel');
  },
  async gruppen() {
    const p = await app(stand({ dayGroups: { '2026-12-26': ['b'], '2026-12-27': ['a', 'b'], '2026-12-29': [] } })), aktiv = t => p.evaluate(x => activeGroupIdsFor(new Date(2026, 11, x)).join(), t);
    await p.locator('#switch button').nth(1).click(); assert.match(await p.textContent('#suggestText'), /Nur für diesen Tag geändert/);
    await p.locator('#switch button').nth(1).click(); assert.match(await p.textContent('#suggestText'), /Nach Wochentag: Tag A/);
    assert.ok(!await p.isVisible('#undoCustom') && !await p.isVisible('#suggestNote')); await p.auf('verwGruppen');
    await p.locator('.grow .del').nth(1).click(); assert.match(await p.textContent('#confirmText'), /Häkchen von 10 Tagen/); await p.click('#confirmYes');
    assert.deepEqual([await aktiv(26), await aktiv(27), await aktiv(29)], ['a', 'a', ''], 'geplanter Tag fällt auf den Plan zurück, bewusst leerer bleibt leer');
    ok('Gruppen ein- und ausschalten, löschen');
  },
  async eintragen() {
    const p = await app(), eintrag = i => p.evaluate(i => { const s = getGroup('a').surahs.find(x => i.every(([k, v]) => x[k] === v)); return s && s.p; }, Object.entries(i));
    assert.ok(!await p.isVisible('.add-btn')); await p.click('.edit-toggle');
    const neu = async (nr, art) => { await p.click('.add-btn'); await p.selectOption('#surahPickSelect', String(nr)); if (art) await p.click(`[data-scope=${art}]`); };
    await neu(67); assert.equal(await p.inputValue('#surahPagesInput'), '2,5');
    await p.fill('#surahPagesInput', '-3'); await p.click('#saveSurahBtn'); assert.match(await p.textContent('#surahError'), /als Zahl/);
    await p.fill('#surahPagesInput', '8,5'); await p.click('#saveSurahBtn'); assert.equal(await eintrag({ n: 67 }), 8.5);
    await neu(2, 'part'); await p.fill('#vFromInput', '1'); await p.fill('#vToInput', '141'); assert.equal(await p.inputValue('#surahPagesInput'), '20');
    await p.fill('#vToInput', '999'); await p.click('#saveSurahBtn'); assert.match(await p.textContent('#surahError'), /nur 286 Verse/);
    await p.fill('#vToInput', '141'); await p.click('#saveSurahBtn'); assert.equal(await eintrag({ n: 2, vTo: 141 }), 20);
    await neu(36); assert.match(await p.textContent('#surahInfo'), /steht schon in Tag A/); await p.keyboard.press('Escape');
    await p.click('.add-btn'); await p.click('#scopeRangeBtn'); await p.selectOption('#surahFromSelect', '66'); await p.selectOption('#surahToSelect', '68'); await p.click('#rangeApplyBtn');
    assert.match(await p.textContent('#rangeHint'), /3 ausgewählt.*1 davon schon in dieser Gruppe/); await p.click('#saveSurahBtn');
    assert.equal(await p.evaluate(() => getGroup('a').surahs.map(s => s.n).join()), '68,67,66,36,2,2', 'eingeordnet wie die Gruppe (absteigend), nichts doppelt');
    await p.locator('.surah:has-text("Al-Mulk") .ed').click(); assert.equal(await p.inputValue('#surahPagesInput'), '8,5', 'eigener Wert bleibt'); await p.click('#saveSurahBtn');
    assert.equal(await eintrag({ n: 67 }), 8.5);
    await p.click('[data-d="2026-12-21"]'); await p.click('.edit-toggle'); await p.click('.add-btn'); assert.match(await p.textContent('#surahAbHint'), /Zählt ab Montag, 21/);
    ok('Suren eintragen, Seiten rechnen, nichts doppelt');
  },
  async seiten() {
    const p = await app(), ohne = async (wo, mindestens) => {   // Seitenzahlen sind nie genau
      const alle = [...(await p.evaluate(() => document.body.innerText)).matchAll(/(\S*)\s\d[\d,]*\sSeiten?(?!\S*[a-zäöü])/g)];
      assert.ok(alle.length >= mindestens, `${wo}: nur ${alle.length} Seitenzahlen gefunden`); assert.deepEqual(alle.filter(x => x[1] !== 'ca.').map(x => x[0]), [], wo + ': ohne «ca.»');
    };
    await ohne('Liste', 3); await p.click('.edit-toggle'); await ohne('Bearbeiten', 3);
    await p.click('.add-btn'); await p.selectOption('#surahPickSelect', '67'); await p.fill('#surahPagesInput', '8,5'); await ohne('Surah hinzufügen', 5);
    assert.match(await p.textContent('#surahInfo'), /ganze Surah ca\.\s2,5\sSeiten$/); assert.match(await p.textContent('#pagesHint'), /Berechnet wären es ca\.\s2,5\sSeiten\.$/);
    await p.selectOption('#surahPickSelect', '1'); assert.match(await p.textContent('#surahInfo'), /ganze Surah ca\.\s1\sSeite$/);
    await p.click('#scopeRangeBtn'); await p.selectOption('#surahFromSelect', '105'); await p.selectOption('#surahToSelect', '114'); await p.click('#rangeApplyBtn'); await ohne('Mehrere', 4);
    for (const breite of [320, 375]) {
      const q = await app(stand(), { breite }); await q.evaluate(() => { getGroup('a').surahs = SURAH_DB.map((x, i) => ({ id: 'x' + i, n: x[0], name: x[1], ar: x[2], p: x[3], vFrom: null, vTo: null, added: '2026-01-01' })); render(); });
      assert.deepEqual(await q.evaluate(() => [...document.querySelectorAll('.surah-num')].filter(x => x.offsetHeight > 1.5 * parseFloat(getComputedStyle(x).lineHeight)).map(x => x.textContent)), [], breite + ' px: Angaben brechen um');
    }
    ok('Seitenzahlen immer mit «ca.», Angaben auf einer Zeile');
  },
  async fokus() {
    const p = await app(stand({ needs: { b2: { count: 1, dates: ['2026-12-20'], resolved: 0, lastResolved: null }, a2: { count: 2, dates: ['2026-12-24', '2026-12-10'], resolved: 0, lastResolved: null } } }));
    assert.match(await p.textContent('.nsub'), /zuletzt 24. Dez. · über 2 Wochen/);
    assert.ok(!await p.isVisible('.nacts')); await p.locator('.nrow:has-text("Dua") .nkopf').click(); await p.locator('.nrow:has-text("Dua") .prim').click(); await p.click('#saveFocusBtn');
    await p.locator('.nrow:has-text("Baqarah") .nkopf').click(); await p.locator('.nrow:has-text("Baqarah") .prim').click(); assert.equal(await p.inputValue('#focusTitleInput'), 'Al-Baqarah 1–50 vertiefen');
    assert.match(await p.textContent('#focusSelHint'), /1 ausgewählt · 50 Verse/); await p.click('#focusModeSeg [data-mode=weekdays]');
    await p.click('#focusWdPick button:has-text("Do")'); await p.click('#saveFocusBtn');
    assert.deepEqual(await p.evaluate(() => state.focus.map(f => focusContentLabel(f))), ['Dua', 'Al-Baqarah 1–50']);
    await p.locator('.fitem:has-text("Baqarah") .fbtn').first().click(); await p.auf('verwFokus');
    await p.locator('.frow:has-text("Baqarah") .ren').click(); await p.click('#focusMultiList .mitem'); await p.click('#focusWdPick button:has-text("Do")'); await p.click('#focusWdPick button:has-text("Mo")'); await p.click('#saveFocusBtn');
    assert.equal(await p.evaluate(() => focusContentLabel(state.focus[1])), 'Al-Baqarah 1–50, Al-Fatihah');
    assert.equal(await p.locator('.fitem:has-text("Baqarah") .fbtn').first().textContent(), 'Gelesen 1', 'Gezähltes bleibt am Tag sichtbar');
    await p.click('.fminus'); assert.equal(await p.locator('.fitem:has-text("Baqarah")').count(), 0, 'zurückgenommen, an diesem Tag nicht mehr geplant');
    assert.match(await p.locator('.surah').nth(1).textContent(), /Fokusbedarf\s2×/); await p.click('[data-f=sa1]'); await p.click('[data-f=ba1]');
    assert.equal(await p.textContent('[data-f=ba1]'), 'Fokusbedarf 1'); assert.deepEqual(await p.evaluate(() => state.needs.a1.dates), ['2026-12-24']);
    ok('Fokus aus eigenen Einträgen und Versbereichen, Fokusbedarf merken');
  },
  async ziehen() {
    const st = stand(); for (let i = 0; i < 25; i++) st.groups[0].surahs.push(surah('x' + i, 80 + i, 'X', 1));
    const p = await app(st), folge = () => p.evaluate(() => getGroup('a').surahs.map(s => s.id).join()), vorher = await folge();
    await p.click('.edit-toggle'); const griff = i => p.locator('.drag').nth(i);
    await griff(1).scrollIntoViewIfNeeded(); let a = await griff(1).boundingBox(), b = await griff(0).boundingBox();
    await p.evaluate(([x, y]) => { const h = document.querySelectorAll('.drag')[1]; for (const [t, dy] of [['pointerdown', 0], ['pointermove', -90], ['pointercancel', -90]]) h.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y + dy, bubbles: true })); }, [a.x + 9, a.y + 9]);
    assert.equal(await folge(), vorher, 'Unterbrechung ändert nichts'); assert.equal(await p.locator('.dragging').count(), 0);
    await p.mouse.move(a.x + 9, a.y + 9); await p.mouse.down(); await p.mouse.move(b.x + 9, b.y + 2, { steps: 4 }); await p.mouse.up();
    assert.equal(await folge(), vorher.replace('a1,a2', 'a2,a1'));
    await griff(0).scrollIntoViewIfNeeded(); a = await griff(0).boundingBox();
    await p.mouse.move(a.x + 9, a.y + 9); await p.mouse.down(); await p.mouse.move(a.x + 9, 838, { steps: 4 });
    for (let i = 0; i < 30; i++) await p.clock.runFor(100);                 // die Seite läuft mit
    await p.mouse.up(); assert.ok((await folge()).split(',').indexOf('a2') > 15, 'weit nach unten gezogen');
    ok('Reihenfolge ziehen');
  },
  async suche() {
    const p = await app(); await p.auf('verwFokus'); await p.click('#addFocusBtn');
    for (const [q, n] of [['yasin', 36], ['Jasin', 36], ['al kahf', 18], ['imran', 3], ['annaba', 78], ['Fatiha', 1], ['ichlas', 112], ['jusuf', 12], ['quraisch', 106], ['kauthar', 108], ['الاسراء', 17], ['104', 104]]) {
      await p.fill('#focusSearch', q); assert.ok((await p.locator('#focusMultiList .mname').allTextContents()).some(t => t.startsWith(n + '.')), q);
    }
    await p.fill('#focusSearch', 'xyz'); assert.match(await p.textContent('#focusMultiList'), /Nichts gefunden/);
    ok('Suche verträgt verschiedene Schreibweisen');
  },
  async tastatur() {
    const p = await app(); await p.focus('.surah-tap'); await p.keyboard.press('Space');
    assert.equal(await p.haken('2026-12-24'), 'a1'); assert.equal(await p.evaluate(() => document.activeElement.dataset.f), 'sa1', 'Fokus bleibt auf der Surah');
    assert.equal(await p.getAttribute('.surah-tap', 'aria-checked'), 'true'); await p.focus('.surah-auf'); await p.keyboard.press('Enter');
    assert.deepEqual(await p.evaluate(() => [document.activeElement.dataset.f, document.activeElement.getAttribute('aria-expanded')]), ['oa1', 'false']);
    await p.focus('#verwGruppen summary'); await p.keyboard.press('Enter'); await p.focus('#addGroupBtn'); await p.keyboard.press('Enter'); assert.ok(await p.isVisible('#groupModal'));
    assert.ok(await p.evaluate(() => document.querySelector('main').inert && document.getElementById('groupModal').contains(document.activeElement)));
    await p.keyboard.press('Escape'); assert.ok(!await p.isVisible('#groupModal'));
    assert.deepEqual(await p.evaluate(() => [document.querySelector('main').inert, document.activeElement.id]), [false, 'addGroupBtn']);
    await p.click('.edit-toggle'); await p.auf('verwFokus');
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('button,[role]')].filter(x => x.offsetParent && !/[A-Za-zÄÖÜäöü]{2}/.test(x.textContent) && !x.getAttribute('aria-label')).map(x => x.outerHTML)), [], 'jeder Knopf hat einen Namen');
    ok('Tastatur und Vorlesefunktion');
  },
  async tippflaechen() {
    const p = await app(stand({ needs: { b2: { count: 1, dates: ['2026-12-20'], resolved: 0, lastResolved: null } }, focus: [{ id: 'f1', title: '', items: [surah('x', 67, 'Al-Mulk', 2.5)], mode: 'open', days: [], start: '2026-12-01', date: null }] }));
    const klein = async wo => assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('button,summary,input,select,[role=button],[role=checkbox]')].filter(x => x.offsetParent && !x.closest('[inert]')).map(x => {
      const b = x.getBoundingClientRect(), r = getComputedStyle(x, '::after'), mehr = r.position === 'absolute' ? -2 * parseFloat(r.top) : 0;   // unsichtbarer Rand um kleine Knöpfe
      return b.height + mehr < 43.5 || b.width < 34 ? (x.id || x.className) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height + mehr) : '';
    }).filter(Boolean)), [], wo);
    await p.click('.surah-tap'); await p.click('.nkopf'); await p.locator('.fbtn').first().click(); for (const v of ['verwGruppen', 'verwFokus', 'verwFarbe', 'syncSection']) await p.auf(v); await klein('Seite');
    for (const m of ['week', 'month', 'missed']) { await p.click(`[data-mode=${m}]`); await klein(m); }
    await p.click('.edit-toggle'); await klein('Bearbeiten'); await p.click('.add-btn'); await p.click('#scopeRangeBtn'); await klein('Surah'); await p.keyboard.press('Escape');
    await p.click('#addFocusBtn'); await p.click('#focusModeSeg [data-mode=weekdays]'); await klein('Fokus'); await p.keyboard.press('Escape'); await p.click('#addGroupBtn'); await klein('Gruppe');
    ok('alles gross genug zum Antippen');
  },
  async aussehen() {
    for (const theme of ['gruen', 'violett', 'blau']) {
      const lang = stand({ theme }); lang.groups[0].name = 'Donaudampfschifffahrtsgesellschaft'.repeat(2); lang.groups[1].surahs[1].name = 'Unteilbareswort'.repeat(4);
      lang.dayGroups = { '2026-12-24': ['a', 'b'] };
      const p = await app(lang, { breite: 320 });
      const zuBreit = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(await zuBreit() <= 0, 'nichts ragt über den Rand'); await p.click('.edit-toggle'); for (const m of ['week', 'missed', 'month']) { await p.click(`[data-mode=${m}]`); await p.click('#calPrev'); assert.ok(await p.isVisible('#jumpToday')); assert.ok(await zuBreit() <= 0, m); }
      for (const v of ['verwGruppen', 'verwFokus', 'verwFarbe', 'syncSection']) { await p.auf(v); assert.ok(await zuBreit() <= 0, v); }
      const schwach = await p.evaluate(() => {
        const s = getComputedStyle(document.body), hell = f => { const [r, g, b] = f.match(/\w\w/g).map(x => { x = parseInt(x, 16) / 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
        const v = n => { const w = s.getPropertyValue('--' + n).trim(); if (!/^#\w{6}$/.test(w)) throw new Error(n + ' ist keine Farbe: ' + w); return hell(w); };
        const paare = [['umriss', 'bg'], ['on-accent', 'accent'], ['red', 'bg'], ['red', 'surface'], ...['text', 'text-dim', 'accent-soft', 'sand-dim', 'gold'].flatMap(f => ['bg', 'surface', 'surface-2'].map(h => [f, h]))];
        return paare.map(([a, b]) => { const x = v(a), y = v(b); return [a + ' auf ' + b, +((Math.max(x, y) + .05) / (Math.min(x, y) + .05)).toFixed(2)]; }).filter(x => x[1] < (x[0] === 'umriss auf bg' ? 3 : 4.5));
      });
      assert.deepEqual(schwach, [], theme + ': zu wenig Kontrast');
      const farbe = (w, e) => p.locator(w).first().evaluate((x, e) => getComputedStyle(x)[e], e);
      assert.equal(await farbe('#switch button.active', 'color'), await p.evaluate(() => { const x = document.createElement('i'); x.style.color = 'var(--on-accent)'; document.body.append(x); return getComputedStyle(x).color; }));
      assert.deepEqual(p.geladen.filter(u => !/^https:\/\/muraja\.test\/($|api\/|symbole\/|manifest\.webmanifest|version\.json)/.test(u)), [], 'nichts von aussen');
    }
    ok('drei Farben lesbar, schmale Handys, nichts von aussen geladen');
  },
  async datum() {
    const p = await app(stand(), { zeit: '2026-12-02T12:00:00' }), titel = async () => (await p.locator('#calTitle span').allTextContents()).join(' | ');
    assert.equal(await titel(), 'Jumada II 1448 | Nov. – Dez. 2026');
    await p.click('[data-mode=week]'); assert.equal(await titel(), '19. – 25. Jumada II 1448 | 29. Nov. – 5. Dez. 2026');
    await p.click('[data-mode=month]'); assert.equal(await titel(), 'Jumada II – Rajab 1448 | Dezember 2026');
    assert.ok(!await p.isVisible('#jumpToday')); await p.click('#calNext'); assert.ok(await p.isVisible('#jumpToday')); await p.click('#jumpToday'); assert.match(await titel(), /Dezember 2026/);
    const h = await p.evaluate(() => [[2026, 1, 18], [2026, 2, 20], [2026, 4, 27], [2026, 5, 16]].map(([y, m, d]) => hijriText(hijri(new Date(y, m, d)))));
    assert.deepEqual(h, ['1. Ramadan 1447', '1. Shawwal 1447', '10. Dhul-Hijjah 1447', '1. Muharram 1448']);
    await p.evaluate(() => { calMode = 'week'; calCursor = new Date(2026, 11, 30); renderCalendar(); }); assert.match(await titel(), /27\. Dez\. 2026 – 2\. Jan\. 2027/);
    ok('Kalender und Hidschri-Datum');
  },
  async daten() {
    const p = await app(), r = await p.evaluate(() => ({ suren: SURAH_DB.length, folge: SURAH_DB.every((s, i) => s[0] === i + 1), verse: SURAH_DB.reduce((a, s) => a + s[4], 0), seiten: SURAH_DB.reduce((a, s) => a + s[3], 0), tabelle: SEITEN.length,
      ganz: Math.max(...SURAH_DB.map(s => Math.abs(seitenVon(s[0], 1, s[4]) - s[3]))), juz1: seitenVon(2, 1, 141), nisa: seitenVon(4, 1, 23) }));
    assert.deepEqual({ ...r, seiten: Math.round(r.seiten / 5) * 5, ganz: r.ganz <= .7 }, { suren: 114, folge: true, verse: 6236, seiten: 605, tabelle: 604, ganz: true, juz1: 20, nisa: 5 });
    ok('Surendaten vollständig');
  },
  async bau() {
    const csp = readFileSync(dist('_headers'), 'utf8').match(/Content-Security-Policy: (.*)/)[1];
    assert.ok(csp.includes(`'sha256-${createHash('sha256').update(html.match(/<script>([\s\S]*?)<\/script>/)[1]).digest('base64')}'`));
    assert.ok(!/\son\w+="/.test(html), 'Klicks nie im HTML, der Browser sperrt sie');
    const m = JSON.parse(readFileSync(dist('manifest.webmanifest'), 'utf8')); assert.equal(m.name, "Muraja'a");
    for (const i of [...m.icons.map(x => x.src.slice(1)), ...[...html.matchAll(/href="(symbole\/[^"]+)"/g)].map(x => x[1])]) assert.ok(existsSync(dist(i)), i);
    ok('Schutz-Header, Manifest und Symbole');
  }
};
const nur = process.argv[2], r = await Promise.allSettled(Object.entries(pruefungen).filter(([n]) => !nur || n === nur).map(async ([n, f]) => { try { await f(); } catch (e) { e.message = n + ': ' + e.message; throw e; } }));
await browser.close();
for (const x of r) if (x.status === 'rejected') { console.error('FEHLER ' + (x.reason.stack || x.reason)); process.exitCode = 1; }
assert.deepEqual(fehler, []);
if (!process.exitCode) console.log('Funktionen: alles in Ordnung');
