const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { starte, arbeit, ende, waehlt } = require('./start.cjs');

const tex = async (w, x, datei) => {
  await w.evaluate(() => window.__nonius.a.sichere());
  const o = path.join(x.daten, 'Entwürfe'), n = fs.readdirSync(o).find((d) => d.endsWith('.nonius'));
  return fs.readFileSync(path.join(o, n, datei), 'utf8');
};

test('Kopf- und Fußzeile, Verweise, Zitate', { timeout: 60000 }, async (t) => {
  const x = await starte();
  t.after(() => ende(x));
  const w = await arbeit(x, 'Beispiel ansehen');
  await w.waitForSelector('.seitenwechsel');
  await w.waitForTimeout(400);
  // Doppelklick auf den Seitenrand öffnet Kopf und Fuß
  await w.dblclick('.sw-kopfzone', { position: { x: 200, y: 20 } });
  await w.waitForSelector('.kf-feld');
  const feld = (n) => w.locator(`textarea[aria-label="${n}"]`);
  await feld('Kopfzeile Rechts').fill('Nur ein Entwurf');
  await feld('Fußzeile Links').click();
  await w.click('.kf-feld:has(textarea[aria-label="Fußzeile Links"]) button');
  await w.click('.bausteine button:has-text("Dein Name")');
  assert.equal(await feld('Fußzeile Links').inputValue(), '{Name}');
  await feld('Fußzeile Rechts').fill('Seite {Seite} von {Seiten}');
  await w.foto('kopf-fuss');
  await w.click('.gestaltung .segmente button:has-text("Bilder und Verweise")');
  await w.click('.gest-inhalt button:has-text("Abb. 2.1")');
  await w.foto('verweise');
  await w.click('.blatt button:has-text("Übernehmen")');
  await w.waitForFunction(() => /Alex Beispiel/.test(document.querySelector('.sw-fuss')?.textContent ?? ''));
  assert.match(await w.textContent('.sw-kopf'), /Festigkeitsnachweis.*Nur ein Entwurf/s);
  const g = await tex(w, x, 'gestaltung.tex');
  assert.match(g, /\\ohead\{Nur ein Entwurf\}/);
  assert.match(g, /\\ofoot\*\{Seite \\pagemark\{\} von \\pageref\*\{LastPage\}\{\}\}/);
  assert.match(g, /\\def\\tableautorefname\{Tab\.\}/);
  await w.evaluate(() => { document.querySelector('.schreibblatt').scrollTop = 700; });
  await w.foto('kopf-im-text');

  // Form eines Verweises und eines Zitats ändern
  const verweis = w.locator('[data-datei="nachweis.tex"] .chip.verweis').first();
  assert.equal((await verweis.textContent()).replace(/\s/g, ' '), 'Tab. 2.1');
  await verweis.click(); await w.foto('verweismenue');
  await w.click('.menue button:has-text("auf Seite")');
  assert.match(await w.text(), /\\autoref\{tab:lastfaelle\} auf Seite~\\pageref\{tab:lastfaelle\}/);
  await w.locator('.chip.zitat').first().click(); await w.foto('zitatmenue');
  await w.click('.menue button:has-text("Seite angeben")');
  await w.fill('.blatt input', '47'); await w.click('.blatt button:has-text("Übernehmen")');
  await w.waitForFunction(() => /\\cite\[S\.~47\]\{wittel2021\}/.test(window.__nonius.ed.view.state.doc.toString()));
  await w.locator('.chip.zitat').first().click(); await w.click('.menue button:has-text("Name im Satz")');
  assert.match(await w.text(), /\\textcite\[S\.~47\]\{wittel2021\}/);
  assert.match(await w.locator('.chip.zitat').first().textContent(), /Wittel u\. a\. \[2021, S\.\s47\]/);

  // Notiz
  await w.click('.aktiv .cm-content'); await w.p('Control+End');
  await w.tu('notiz'); await w.fill('.blatt input', 'Betreuung fragen, 5 % Reserve?'); await w.click('.blatt button:has-text("Übernehmen")');
  await w.waitForSelector('.chip.notiz');
  assert.match(await w.text(), /\\notiz\{Betreuung fragen, 5 \\% Reserve\?\}/);
  await w.tu('ansicht-pruefen');
  await w.waitForSelector('.befund:has-text("Betreuung fragen")');
  assert.deepEqual(x.fehler, []);
});

test('Angaben: Zitierweise, Abkürzungen, Logo, Erklärung', { timeout: 60000 }, async (t) => {
  const x = await starte();
  t.after(() => ende(x));
  const w = await arbeit(x, 'Beispiel ansehen');
  await w.click('.aktiv .cm-content'); await w.p('Control+End'); await w.p('Enter');
  await w.t('Die Finite-Elemente-Methode (FEM) hilft.');
  await waehlt(x.app, path.join(__dirname, '..', '..', 'test', 'app', 'dateien', 'logo-test.png'));
  await w.tu('angaben');
  await w.click('.angaben button:has-text("Bild wählen")'); await w.waitForSelector('.angaben :text("logo-test.png")');
  await w.foto('angaben-titel');
  await w.click('.angaben .segmente button:has-text("Quellen")'); await w.click('.gest-inhalt button:has-text("Fußnote")');
  await w.foto('angaben-quellen');
  await w.click('.angaben .segmente button:has-text("Abkürzungen")'); await w.click('button:has-text("1 aus dem Text übernehmen")');
  await w.foto('angaben-abk');
  await w.click('.angaben .segmente button:has-text("Erklärung")'); await w.fill('.angaben textarea >> nth=1', 'DeepL');
  await w.foto('angaben-erklaerung');
  await w.click('.blatt button:has-text("Übernehmen")');
  const m = await tex(w, x, 'arbeit.tex');
  assert.match(m, /\\AngabeLogo\}\{bilder\/logo-test\.png\}/);
  assert.match(m, /FEM & Finite-Elemente-Methode/);
  assert.match(m, /\\let\\cite\\smartcite/);
  assert.match(m, /\\AngabeHilfsmittel\}\{DeepL\}/);
  assert.deepEqual(x.fehler, []);
});

test('Einstellungen, Fokus, Ersetzen in der ganzen Arbeit, Ziel', { timeout: 60000 }, async (t) => {
  const x = await starte();
  t.after(() => ende(x));
  const w = await arbeit(x, 'Beispiel ansehen');
  await w.waitForSelector('.seitenwechsel');
  await w.tu('einstellungen'); await w.foto('einstellungen');
  await w.click('.blatt button:has-text("Dunkel")'); await w.click('.schalter:has-text("Fokus")'); await w.click('.schalter:has-text("Schreibmaschine")');
  // Playwright gibt die Farben selbst vor, deshalb zählt hier, was macOS mitgeteilt wird
  await w.waitForTimeout(200);
  assert.equal(await x.app.evaluate(({ nativeTheme }) => nativeTheme.themeSource), 'dark');
  await w.emulateMedia({ colorScheme: 'dark' });
  await w.click('.blatt button:has-text("Fertig")');
  await w.waitForSelector('.fokus .im-fokus');
  await w.click('.aktiv .cm-content'); await w.p('Control+End'); await w.t(' Ein neuer Satz.'); await w.waitForTimeout(300);
  await w.foto('fokus-dunkel');
  const mitte = await w.evaluate(() => { const v = window.__nonius.ed.view, r = document.querySelector('.schreibblatt').getBoundingClientRect(), c = v.coordsAtPos(v.state.selection.main.head); return (c.top - r.top) / r.height; });
  assert.ok(mitte > 0.35 && mitte < 0.65, `Zeile steht bei ${mitte}`);
  // Ersetzen geht über Kapitel, lässt aber Marken und Rechnungen in Ruhe, und lässt sich widerrufen
  const alles = () => w.evaluate(() => [...window.__nonius.a.texte.values()].join('\n'));
  const vorher = await alles();
  await w.tu('ersetzen');
  await w.fill('.blatt input >> nth=0', 'Anker'); await w.fill('.blatt input >> nth=1', 'Bolzen');
  await w.click('.schalter:has-text("Nur ganze")'); await w.waitForSelector('.funde mark'); await w.foto('ersetzen');
  await w.click('.blatt button:has-text("Alle ersetzen")');
  assert.match(await alles(), /Der Bolzen hält/); assert.match(await alles(), /Der Bolzen besteht/);
  assert.match(await alles(), /Zuganker/);
  await w.click('button:has-text("Widerrufen")');
  assert.equal(await alles(), vorher);
  await w.click('.woerter'); await w.click('.menue button:has-text("Ziel festlegen")'); await w.fill('.blatt input', '1.000'); await w.click('.blatt button:has-text("Übernehmen")');
  await w.waitForFunction(() => /\d+ %/.test(document.querySelector('.woerter').textContent));
  await w.tu('fokus'); await w.waitForSelector('.im-fokus', { state: 'detached' });
  assert.deepEqual(x.fehler, []);
});
