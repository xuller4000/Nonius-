const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { starte, arbeit, waehlt, antwortet, ende } = require('./start.cjs');
const T = path.join(__dirname, '../../node_modules/occt-import-js/test/testfiles');

test('STEP: ansehen, messen, Bild und Wert übernehmen, ersetzen', { timeout: 90000 }, async (t) => {
  const x = await starte();
  t.after(() => ende(x));
  const w = await arbeit(x, 'Neue Arbeit');
  await waehlt(x.app, path.join(T, 'cube-10x10mm/Cube 10x10.stp'), path.join(T, 'cax-if/as1-oc-214.stp'));
  await w.tu('modell');
  await w.waitForFunction(() => window.__nonius.a.kopf.modelle.length === 2, null, { timeout: 40000 });
  await w.foto('modell');
  await w.click('.quelle:has-text("Cube")'); await w.waitForTimeout(400);
  const [wuerfel] = await w.evaluate(() => window.__nonius.a.kopf.modelle);
  assert.ok(Math.abs(wuerfel.messwerte.volumen - 1000) < 1e-6 && wuerfel.geschlossen);
  await w.click('.buehne canvas'); await w.waitForSelector('.gewaehlt');
  assert.match(await w.textContent('.gewaehlt'), /Ebene Fläche.*100/);
  await w.click('.knopf:has-text("Werkstoff wählen")'); await w.click('.menue button:has-text("Stahl")');
  assert.match(await w.textContent('.modell-daten'), /7,85 g/);
  await w.foto('messen');
  await w.click('.knopf:has-text("Bild einfügen")');
  await w.waitForSelector('.bild img');
  await w.tu('ansicht-modelle'); await w.click('.mess:has-text("Masse") button');
  await w.waitForSelector('.rz');
  assert.match(await w.text(), /m := modell\("Cube 10x10"; "volumen"\)·7850 kg\/m\^3 = g/);
  await w.foto('modell-im-text');
  // Neue Fassung: Werte und Bild folgen
  await waehlt(x.app, path.join(T, 'rounded-cube/rounded-cube.step')); await antwortet(x.app, 0);
  await w.tu('ansicht-modelle'); await w.click('.quelle:has-text("Cube 10x10")', { button: 'right' }); await w.click('.menue button:has-text("ersetzen")');
  await w.waitForFunction((v) => window.__nonius.a.kopf.modelle[0].messwerte.volumen !== v, wuerfel.messwerte.volumen, { timeout: 20000 });
  assert.deepEqual(x.fehler, []);
});
