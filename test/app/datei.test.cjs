const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { starte, arbeit, helfer, speichert, naechstes, beende, ende } = require('./start.cjs');

test('Sichern, exportieren, beenden, wieder öffnen', { timeout: 90000 }, async (t) => {
  const x = await starte();
  const o = fs.mkdtempSync(path.join(x.daten, 'ziel-'));
  let y;
  t.after(() => Promise.all([ende(x), y && ende(y)]));
  const w = await arbeit(x, 'Beispiel ansehen');
  await w.foto('beispiel');
  await speichert(x.app, path.join(o, 'Meine Arbeit.nonius'));
  await w.tu('sichern');
  await w.waitForFunction(() => document.querySelector('.dokument b').textContent === 'Meine Arbeit');
  const p = path.join(o, 'Meine Arbeit.nonius');
  assert.ok(fs.existsSync(path.join(p, 'gestaltung.tex')) && fs.existsSync(path.join(p, 'kapitel/nachweis.tex')));
  await speichert(x.app, path.join(o, 'Arbeit.pdf'));
  await w.tu('export-pdf');
  await w.waitForFunction(() => /exportiert/.test(document.querySelector('.meldung')?.textContent ?? ''), null, { timeout: 45000 });
  assert.equal(fs.readFileSync(path.join(o, 'Arbeit.pdf')).subarray(0, 5).toString(), '%PDF-');
  await speichert(x.app, path.join(o, 'Arbeit.zip'));
  await w.tu('export-latex');
  await w.waitForFunction(() => /Overleaf/.test(document.querySelector('.meldung')?.textContent ?? ''));
  assert.ok(fs.statSync(path.join(o, 'Arbeit.zip')).size > 5000);
  await w.p('Control+End'); await w.t('Letzter Satz.');
  await w.tu('ansicht-pruefen'); await w.waitForTimeout(100);
  // ⌘Q sichert ohne Nachfrage
  await beende(x);
  assert.match(fs.readFileSync(path.join(p, 'kapitel/nachweis.tex'), 'utf8'), /Letzter Satz\./);
  assert.ok(fs.readdirSync(path.join(p, '.verlauf')).length >= 1);
  // Der nächste Start öffnet dieselbe Arbeit an derselben Stelle
  y = await starte(x.daten);
  const v = await helfer(y.start);
  assert.equal(await v.textContent('.dokument b'), 'Meine Arbeit');
  assert.equal(await v.getAttribute('.nav[data-ansicht=pruefen]', 'aria-current'), 'true');
  await v.tu('ansicht-text');
  assert.match(await v.text(), /Letzter Satz\./);
  assert.deepEqual([...x.fehler, ...y.fehler], []);
});

test('Beenden mit zwei offenen Arbeiten, beide kommen wieder', { timeout: 60000 }, async (t) => {
  const x = await starte();
  let y;
  t.after(() => Promise.all([ende(x), y && ende(y)]));
  const a = await arbeit(x, 'Neue Arbeit');
  await a.click('.aktiv .cm-content'); await a.p('Control+End'); await a.t('Erste Arbeit.');
  const b = await helfer(await naechstes(x.app, () => x.app.evaluate(({ Menu }) => { for (const m of Menu.getApplicationMenu().items) m.submenu?.items.find((i) => i.label === 'Neu')?.click(); })));
  await b.click('.aktiv .cm-content'); await b.p('Control+End'); await b.t('Zweite Arbeit.');
  await beende(x);
  y = await starte(x.daten);
  while (y.app.windows().length < 2) await y.app.waitForEvent('window');
  const texte = await Promise.all(y.app.windows().map(async (f) => (await helfer(f)).text()));
  assert.deepEqual(texte.map((z) => /(Erste|Zweite) Arbeit\./.exec(z)?.[1]).sort(), ['Erste', 'Zweite']);
});
