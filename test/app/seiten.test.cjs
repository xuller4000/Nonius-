const test = require('node:test');
const assert = require('node:assert/strict');
const { starte, arbeit, ende } = require('./start.cjs');

const stand = (w) => w.evaluate(() => {
  const s = document.querySelector('.schreibblatt'), c = document.querySelector('.aktiv .cm-content'), mm = parseFloat(getComputedStyle(document.querySelector('.ansicht.text')).getPropertyValue('--mm'));
  const oben = c.getBoundingClientRect().top;
  // Blattkanten: Anfang, jede Lücke, Ende
  const l = [...c.querySelectorAll('.sw-luecke')].map((x) => x.getBoundingClientRect());
  const kanten = [oben, ...l.flatMap((r) => [r.top, r.bottom]), c.getBoundingClientRect().bottom];
  const hoehen = [];
  for (let i = 0; i < kanten.length; i += 2) hoehen.push(Math.round((kanten[i + 1] - kanten[i]) / mm * 10) / 10);
  // Kein Text darf unter einem Seitenwechsel verschwinden
  const wechsel = [...c.querySelectorAll('.seitenwechsel')].map((x) => x.getBoundingClientRect()), r = document.createRange();
  const verdeckt = [], lauf = document.createTreeWalker(c, 4);
  for (let n; (n = lauf.nextNode());) { if (n.parentElement.closest('.seitenwechsel')) continue; r.selectNodeContents(n); for (const q of r.getClientRects()) { const m = (q.top + q.bottom) / 2; if (q.width && wechsel.some((x) => m > x.top && m < x.bottom)) verdeckt.push(n.nodeValue.slice(0, 40)); } }
  if (verdeckt.length) throw new Error('Verdeckter Text: ' + verdeckt.join(' | '));
  return { hoehen, breite: Math.round(c.offsetWidth / mm * 10) / 10, roll: s.scrollTop, fuss: document.querySelector('.woerter').textContent };
});

test('Auf Seiten schreiben', { timeout: 60000 }, async (t) => {
  const x = await starte();
  t.after(() => ende(x));
  const w = await arbeit(x, 'Neue Arbeit');
  await w.click('.aktiv .cm-content'); await w.p('Control+End');
  const satz = 'Die Welle überträgt das Drehmoment über eine Passfeder auf die Nabe, und die Flächenpressung bleibt dabei unter dem zulässigen Wert. ';
  await w.evaluate((s) => { const v = window.__nonius.ed.view; v.dispatch(v.state.replaceSelection(Array.from({ length: 24 }, (_, i) => s.repeat(2 + i % 5)).join('\n\n'))); }, satz);
  await w.waitForFunction(() => document.querySelectorAll('.seitenwechsel').length >= 2);
  await w.waitForTimeout(300);
  let s = await stand(w);
  assert.equal(s.breite, 210);
  for (const h of s.hoehen) assert.ok(Math.abs(h - 297) < 1, `Blatthöhen ${s.hoehen}`);
  assert.match(s.fuss, new RegExp(`Seite \\d+ von \\d+ · `));
  await w.foto('seiten-ende');
  // Schreiben über die Seitengrenze hinweg ändert nur den Text, nie die Blätter
  const vorher = await w.text();
  await w.evaluate(() => { const v = window.__nonius.ed.view, p = v.posAtDOM(document.querySelector('.seitenwechsel')); v.dispatch({ selection: { anchor: p }, scrollIntoView: true }); v.focus(); });
  assert.ok(await w.evaluate(() => [...document.querySelectorAll('.cm-cursor')].every((c) => c.offsetHeight < 40)), 'Schreibmarke an der Seitengrenze zu hoch');
  await w.t('Neu '); await w.waitForTimeout(200);
  await w.foto('seiten-mitte');
  assert.equal((await w.text()).length, vorher.length + 4);
  s = await stand(w);
  for (const h of s.hoehen) assert.ok(Math.abs(h - 297) < 1, `Blatthöhen ${s.hoehen}`);
  // Mit den Pfeiltasten über die Grenze und zurück
  await w.p('ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown');
  // Seitenumbruch beginnt eine neue Seite
  await w.p('Control+End'); await w.tu('umbruch'); await w.t('Neue Seite.');
  await w.waitForFunction((n) => document.querySelectorAll('.aktiv .sw-luecke').length === n, s.hoehen.length); await w.waitForTimeout(250);
  assert.equal((await stand(w)).hoehen.length, s.hoehen.length + 1);
  await w.foto('seiten-umbruch');
  await w.click('.blattwahl button:has-text("Fortlaufend")');
  assert.equal(await w.locator('.seitenwechsel').count(), 0);
  await w.foto('fortlaufend');
  await w.click('.blattwahl button:has-text("Seiten")');
  await w.waitForFunction((n) => document.querySelectorAll('.seitenwechsel').length === n, s.hoehen.length);
  assert.deepEqual(x.fehler, []);
});

test('Seiten im Beispiel mit Rechnung, Bild und Tabelle', { timeout: 60000 }, async (t) => {
  const x = await starte();
  t.after(() => ende(x));
  const w = await arbeit(x, 'Beispiel ansehen');
  await w.waitForSelector('.seitenwechsel');
  await w.waitForTimeout(500);
  const s = await stand(w);
  for (const h of s.hoehen) assert.ok(Math.abs(h - 297) < 1, `Blatthöhen ${s.hoehen}`);
  for (let i = 0; i < 4; i++) { await w.evaluate((y) => { document.querySelector('.schreibblatt').scrollTop = y; }, i * 700); await w.foto(`seiten-beispiel-${i}`); }
  assert.deepEqual(x.fehler, []);
});
