const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { starte, arbeit, waehlt, ende } = require('./start.cjs');
const D = path.join(__dirname, 'dateien');

test('Quelle aus PDF mit Belegstelle', { timeout: 60000 }, async (t) => {
  const x = await starte();
  t.after(() => ende(x));
  const w = await arbeit(x, 'Neue Arbeit');
  await w.click('.aktiv .cm-content'); await w.p('Control+End'); await w.t('Die Kerbwirkung zählt.');
  await w.tu('ansicht-literatur');
  await waehlt(x.app, path.join(D, 'DIN 743-1.pdf'));
  await w.click('text=PDF wählen …');
  await w.waitForSelector('dialog'); await w.foto('quelle-neu');
  await w.fill('dialog label:has-text("Titel") input', 'Tragfähigkeitsberechnung von Wellen');
  await w.click('dialog .haupt');
  // Die Textebene füllt sich Stück für Stück, deshalb auf die gesuchte Stelle warten
  await w.waitForSelector('.pdf-blatt .textLayer span:has-text("Kerbwirkungszahl")');
  // Hinter einem offenen Dialog lässt sich nichts markieren, auch nicht während er sich schließt
  await w.waitForSelector('dialog', { state: 'detached' });
  // Text im PDF markieren und zitieren
  await w.evaluate(() => { const s = [...document.querySelectorAll('.textLayer span')].find((e) => /Kerbwirkungszahl/.test(e.textContent)); const r = document.createRange(); r.selectNodeContents(s); getSelection().removeAllRanges(); getSelection().addRange(r); s.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); });
  await w.foto('beleg');
  await w.click('.auswahl-knopf button');
  await w.waitForSelector('.chip.zitat');
  assert.match(await w.text(), /zählt \\cite\[S\.~1\]\{[^}]+\}\./);
  assert.equal(await w.evaluate(() => window.__nonius.a.belege.length), 1);
  // @ durchsucht auch die PDFs
  await w.p('End'); await w.t(' '); await w.t('@'); await w.t('kerbwirkungszahl');
  await w.waitForSelector('.treffer mark'); await w.foto('zitat-suche');
  await w.p('Escape');
  await w.click('.chip.zitat'); await w.click('.menue button:has-text("Belegstelle öffnen")');
  await w.waitForSelector('.pdf-marken i'); await w.foto('belegstelle');
  await w.tu('ansicht-pruefen'); await w.waitForSelector('.befund'); await w.foto('pruefen');
  assert.deepEqual(x.fehler.filter((f) => !/Failed to load|net::/.test(f)), []);
});
