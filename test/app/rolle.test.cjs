const test = require('node:test');
const assert = require('node:assert/strict');
const { starte, arbeit, ende } = require('./start.cjs');

const lage = (w) => w.evaluate(() => {
  const s = document.querySelector('.schreibblatt');
  return { oben: s.scrollTop, hoehe: s.scrollHeight, sicht: s.clientHeight, kapitel: document.querySelector('.gl[aria-current=true] span')?.textContent, fuss: document.querySelector('.woerter').textContent, aktiv: window.__nonius.ed.datei, folge: [...s.children].map((e) => e.dataset.datei ?? `Blatt ${e.dataset.seite}`) };
});

test('Durch die ganze Arbeit scrollen', { timeout: 90000 }, async (t) => {
  const x = await starte();
  t.after(() => ende(x));
  const w = await arbeit(x, 'Beispiel ansehen');
  await w.waitForSelector('.seitenwechsel');
  // Titelseite, Verzeichnisse und Literatur liegen nach dem ersten PDF an ihrem Platz, der Text bleibt dabei stehen
  const text = w.locator('.aktiv .cm-line', { hasText: 'Beide Lastfälle' });
  const vorher = await text.boundingBox();
  await w.waitForSelector('.beiblatt', { state: 'attached', timeout: 60000 });
  await w.waitForTimeout(500);
  assert.ok(Math.abs((await text.boundingBox()).y - vorher.y) < 3, 'Der Text ist gesprungen');
  let l = await lage(w);
  assert.deepEqual(l.folge, ['Blatt 1', 'kurzfassung.tex', 'Blatt 3', 'Blatt 4', 'Blatt 5', 'Blatt 6', 'einleitung.tex', 'nachweis.tex', 'fazit.tex', 'Blatt 11', 'Blatt 12']);

  // Mit dem Mausrad vom Anfang bis zum Ende
  await w.mouse.move(700, 500);
  await w.mouse.wheel(0, -200000); await w.waitForTimeout(500);
  l = await lage(w);
  assert.equal(l.oben, 0); assert.match(l.fuss, /^Seite 1 von 12 · /);
  await w.waitForSelector('.beiblatt canvas'); await w.foto('rolle-anfang');
  const gesehen = new Set(), seiten = [];
  for (let i = 0; i < 60; i++) {
    await w.mouse.wheel(0, 500); await w.waitForTimeout(60);
    l = await lage(w); gesehen.add(l.kapitel); seiten.push(Number(/^Seite (\d+)/.exec(l.fuss)[1]));
    if (l.oben + l.sicht >= l.hoehe - 2) break;
  }
  assert.ok(l.oben + l.sicht >= l.hoehe - 2, 'Das Ende ist nicht erreichbar');
  assert.deepEqual([...gesehen], ['Kurzfassung', 'Einleitung', 'Festigkeitsnachweis', 'Fazit']);
  assert.deepEqual(seiten, [...seiten].sort((a, b) => a - b)); assert.equal(seiten.at(-1), 12);
  assert.equal(l.aktiv, 'nachweis.tex', 'Scrollen allein versetzt die Schreibmarke nicht');

  // In ein anderes Kapitel klicken und dort schreiben
  await w.click('.gl:has-text("Fazit")');
  assert.equal((await lage(w)).aktiv, 'fazit.tex');
  await w.locator('.kapitelblatt[data-datei="fazit.tex"] .cm-line').last().click(); await w.p('Control+End'); await w.t(' Ganz am Schluss.');
  assert.match(await w.evaluate(() => window.__nonius.a.texte.get('fazit.tex')), /Ganz am Schluss\./);
  await w.foto('rolle-fazit');
  // Die Pfeiltasten laufen über die Kapitelgrenze
  await w.evaluate(() => { const v = window.__nonius.ed.view; v.dispatch({ selection: { anchor: v.state.doc.line(1).to } }); });
  await w.p('ArrowUp'); assert.equal((await lage(w)).aktiv, 'nachweis.tex');
  await w.t('Letzter Satz.'); assert.match(await w.evaluate(() => window.__nonius.a.texte.get('nachweis.tex')), /Letzter Satz\.\s*$/);
  await w.p('ArrowDown'); assert.equal((await lage(w)).aktiv, 'fazit.tex');

  // Suchen geht über alle Kapitel und fängt hinten wieder vorn an
  await w.tu('suchen'); await w.fill('.suchleiste input', 'Zuganker');
  const zahl = () => w.locator('.suchleiste small').textContent(), orte = [];
  const n = Number(/von (\d+)/.exec(await zahl())[1]);
  assert.ok(n >= 2);
  for (let i = 0; i < n; i++) { await w.p('Enter'); orte.push([await zahl(), await w.evaluate(() => { const v = window.__nonius.ed.view, m = v.state.selection.main; return v.state.sliceDoc(m.from, m.to); })]); }
  assert.equal(new Set(orte.map((o) => o[0])).size, n); assert.ok(orte.every((o) => /zuganker/i.test(o[1])));
  await w.foto('rolle-suche'); await w.p('Escape'); assert.equal(await w.locator('.fundstelle').count(), 0);

  // Kapitel verschieben, anlegen und löschen ordnet die Rolle neu
  await w.evaluate(() => window.__nonius.a.verschiebe('fazit.tex', 1));
  assert.deepEqual((await lage(w)).folge.filter((d) => d.endsWith('.tex')), ['kurzfassung.tex', 'fazit.tex', 'einleitung.tex', 'nachweis.tex']);
  // Ohne Seitengrenzen genauso durchgehend
  await w.tu('seiten'); await w.waitForTimeout(300);
  l = await lage(w); assert.equal(l.folge.length, 4); assert.ok(l.hoehe > l.sicht * 1.5);
  await w.foto('rolle-fortlaufend');
  assert.deepEqual(x.fehler, []);
});

test('Lange Kapitel bekommen Seiten, Bild auf und ab geht ins nächste Kapitel', { timeout: 60000 }, async (t) => {
  const x = await starte();
  t.after(() => ende(x));
  const w = await arbeit(x, 'Beispiel ansehen');
  await w.evaluate(() => {
    const { a } = window.__nonius, absatz = `${'Der Zuganker nimmt die Last auf und gibt sie an die Mutter weiter. '.repeat(9).trim()}\n\n`;
    for (const d of ['einleitung.tex', 'fazit.tex']) a.setzeText(d, a.texte.get(d) + Array.from({ length: 9 }, (_, i) => `\n\\section{Abschnitt ${i + 1}}\n\n${absatz.repeat(5)}`).join(''));
  });
  await w.waitForFunction(() => window.__nonius.ed.seitenVon('einleitung.tex') > 8 && window.__nonius.ed.seitenVon('fazit.tex') > 8);
  await w.waitForTimeout(400);
  const hoch = await w.evaluate(() => { const mm = parseFloat(getComputedStyle(document.querySelector('.ansicht.text')).getPropertyValue('--mm')); return ['einleitung.tex', 'fazit.tex'].map((d) => { const c = window.__nonius.ed.viewVon(d).contentDOM, n = window.__nonius.ed.seitenVon(d); return c.offsetHeight - (n * 297 * mm + (n - 1) * 22); }); });
  assert.ok(hoch.every((h) => Math.abs(h) < 6), `Blätter sind nicht A4: ${hoch}`);
  // Beim Springen an ein weit entferntes Kapitelende steht die Schreibmarke im Bild
  await w.evaluate(() => { const n = window.__nonius; n.ed.springe('fazit.tex', n.a.texte.get('fazit.tex').length); });
  await w.waitForTimeout(300);
  assert.ok(await w.evaluate(() => { const v = window.__nonius.ed.view, c = v.coordsAtPos(v.state.selection.main.head), r = document.querySelector('.schreibblatt').getBoundingClientRect(); return c.top > r.top && c.bottom < r.bottom; }));
  await w.evaluate(() => { const n = window.__nonius; n.ed.springe('kurzfassung.tex', n.a.texte.get('kurzfassung.tex').length); });
  await w.p('PageDown'); assert.equal(await w.evaluate(() => window.__nonius.ed.datei), 'einleitung.tex');
  await w.p('PageUp'); assert.equal(await w.evaluate(() => window.__nonius.ed.datei), 'kurzfassung.tex');
  assert.deepEqual(x.fehler, []);
});
