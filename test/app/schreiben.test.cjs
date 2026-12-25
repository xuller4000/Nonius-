const test = require('node:test');
const assert = require('node:assert/strict');
const { starte, arbeit, ende } = require('./start.cjs');

test('Schreiben und Formatieren', { timeout: 60000 }, async (t) => {
  const x = await starte();
  t.after(() => ende(x));
  const w = await arbeit(x, 'Neue Arbeit');
  await w.click('.cm-content'); await w.p('Control+End');
  await w.t('Text und '); await w.tu('fett'); await w.t('fett'); await w.tu('fett'); await w.t(' normal, 5 % & m^2.');
  await w.p('Enter'); await w.t('Zweiter Absatz mit Wort.');
  await w.p('ArrowLeft', 'Control+Shift+ArrowLeft');
  await w.click('.formatleiste [title="Textfarbe"]'); await w.click('.farbfelder button[title="#C00000"]');
  await w.click('.formatleiste [title^="Unterstrichen"]');
  await w.click('.formatleiste .schrift'); await w.click('.schriftliste button:has-text("Arial")');
  await w.click('.formatleiste .groesse'); await w.click('.menue button:has-text("18")');
  assert.match(await w.text(), /Text und \\textbf\{fett\} normal, 5 \\% \\& m\\\^\{\}2\.\n\nZweiter Absatz mit \\schrift\{Arial\}\{\\groesse\{18\}\{\\textcolor\[HTML\]\{C00000\}\{\\uline\{Wort\}\}\}\}\./);
  await w.foto('formate');
  await w.click('.formatleiste [title="Formatierung löschen"]');
  assert.match(await w.text(), /Absatz mit Wort\./);

  // Auswahl über Formatgrenzen löschen lässt keine halben Klammern zurück
  await w.evaluate(() => { const v = window.__nonius.ed.view, d = v.state.doc.toString(); v.dispatch({ selection: { anchor: d.indexOf('und'), head: d.indexOf('fett}') + 2 } }); v.focus(); });
  await w.p('Backspace');
  assert.match(await w.text(), /Text \\textbf\{tt\} normal/);
  await w.t('x');
  await w.evaluate(() => { const v = window.__nonius.ed.view, d = v.state.doc.toString(); v.dispatch({ selection: { anchor: d.indexOf('tt}') + 1 } }); });
  await w.p('Enter');
  assert.match(await w.text(), /\\textbf\{x?t\}\n\n\\textbf\{t\} normal/);
  await w.p('Backspace');
  assert.match(await w.text(), /tt\} normal/);

  await w.p('Control+End', 'Enter'); await w.t('Mittig'); await w.click('.formatleiste [title="Zentriert"]');
  assert.match(await w.text(), /\\begin\{center\}\nMittig\n\\end\{center\}/);
  await w.click('.formatleiste [title="Standard des Dokuments"]');
  assert.doesNotMatch(await w.text(), /center/);
  await w.click('.formatleiste .vorlage'); await w.click('.menue button:has-text("Abschnitt")');
  assert.match(await w.text(), /\\section\{Mittig\}/);
  await w.p('End', 'Enter'); await w.click('.formatleiste [title="Aufzählung"]'); await w.t('eins'); await w.p('Enter'); await w.t('zwei'); await w.p('Enter', 'Enter'); await w.t('danach');
  assert.match(await w.text(), /\\begin\{itemize\}\n\\item eins\n\\item zwei\n\\end\{itemize\}\n+danach/);
  await w.click('[data-befehl=mehr]'); await w.click('.menue button:has-text("Fußnote")'); await w.t('Anmerkung & mehr'); await w.click('dialog .haupt');
  await w.waitForFunction(() => /\\footnote\{Anmerkung \\& mehr\}/.test(window.__nonius.ed.view.state.doc.toString()));
  await w.tu('umbruch');
  assert.match(await w.text(), /\\clearpage/);
  await w.foto('gliederung');

  await w.tu('gestaltung'); await w.click('.vorlagen button:has-text("Modern")'); await w.foto('gestaltung'); await w.click('dialog .haupt');
  await w.waitForSelector('dialog', { state: 'detached' });
  assert.equal(await w.evaluate(() => window.__nonius.a.kopf.gestaltung.schrift), 'Palatino');
  await w.tu('pdf');
  await w.waitForSelector('.pdf-blatt canvas', { timeout: 30000 });
  await w.click('text=Inhaltsverzeichnis');
  await w.waitForFunction(() => document.querySelector('.vz.e1 b')?.textContent === '1');
  await w.foto('inhalt');
  assert.deepEqual(x.fehler, []);
});

test('Rechnung und Tabelle', { timeout: 60000 }, async (t) => {
  const x = await starte();
  t.after(() => ende(x));
  const w = await arbeit(x, 'Neue Arbeit');
  await w.tu('rechnung');
  await w.t('F := 12 kN "Kraft"\nA := 40 mm^2\nsigma := F/A = MPa'); await w.p('Enter', 'Enter'); await w.t('Es ergibt sich ');
  assert.match(await w.text(), /F := 12 kN "Kraft"\nA := 40 mm\^2\nσ := F\/A = MPa\n%<\/rechnung>\n+Es ergibt sich /);
  await w.tu('wert'); await w.t('sig'); await w.p('Enter'); await w.t('.');
  assert.equal((await w.textContent('.chip.wert')).replace(/\s/g, ' '), '300 MPa');
  await w.p('Enter');
  await w.click('[data-befehl=tabelle]'); await w.click('.gitterwahl button:nth-child(10)');
  await w.click('.tabelle-block td'); await w.t('12,5 %'); await w.p('Tab'); await w.t('zwei'); await w.click('.formatleiste [title^="Fett"]');
  await w.hover('.tabelle-block'); await w.click('.tabelle-block .baustein-knoepfe button'); await w.click('.menue button:has-text("Gitter")');
  assert.match(await w.text(), /\\begin\{tabular\}\{\|l\|l\|\}\n\\hline\nSpalte 1 & Spalte 2 \\\\\n\\hline\n12,5 \\% & \\textbf\{zwei\} \\\\/);
  await w.tu('rechnung'); await w.t('diagramm(x^2; x; 0; 3)');
  await w.waitForSelector('.diagramm .linie');
  await w.foto('rechnung');
  await w.tu('pdf');
  await w.waitForSelector('.pdf-blatt canvas', { timeout: 30000 });
  assert.deepEqual(x.fehler, []);
});
