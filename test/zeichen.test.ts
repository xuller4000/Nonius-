import { describe, expect, it } from 'vitest';
import { kern, klartext, lies, schreib, stilAn, stilVon, teile, wende } from '../src/editor/zeichen';

const mit = (s: string, wort: string, p: Parameters<typeof wende>[3]) => { const i = s.indexOf(wort); return wende(s, i, i + wort.length, p).text; };
describe('Zeichenformate', () => {
  it('setzt und entfernt', () => {
    expect(mit('ein Wort hier', 'Wort', { fett: true })).toBe('ein \\textbf{Wort} hier');
    expect(mit('ein \\textbf{Wort} hier', 'Wort', { fett: undefined })).toBe('ein Wort hier');
  });
  it('überschneidende Formate bleiben paarig', () => {
    const a = mit('abc def ghi', 'abc def', { fett: true });
    const b = mit(a, 'def', { kursiv: true });
    const i = b.indexOf('def');
    const c = wende(b, i, b.length, { farbe: 'C00000' }).text;
    expect(klartext(c)).toBe('abc def ghi');
    expect(stilVon(c, c.indexOf('def'), c.indexOf('def') + 3)).toEqual({ fett: true, kursiv: true, farbe: 'C00000' });
    expect(stilVon(c, c.indexOf('ghi'), c.indexOf('ghi') + 3)).toEqual({ farbe: 'C00000' });
  });
  it('mitten in einem Format aufheben', () => expect(mit('\\textbf{abc def ghi}', 'def', { fett: undefined })).toBe('\\textbf{abc }def\\textbf{ ghi}'));
  it('Befehle, Formeln und Sonderzeichen bleiben ganz', () => {
    const s = 'x $a_{1}$ \\cite[S.~3]{b} 5\\,\\% \\wert{F} {g}';
    expect(lies(s).zeichen.map((z) => z.t).filter((t) => t.length > 1)).toEqual(['$a_{1}$', '\\cite[S.~3]{b}', '\\,', '\\%', '\\wert{F}', '{g}']);
    expect(schreib(lies(s).zeichen).text).toBe(s);
  });
  it('ohne Auswahl: neuer Stil zum Weitertippen', () => {
    expect(wende('ab', 2, 2, { fett: true })).toEqual({ text: 'ab\\textbf{}', von: 10, bis: 10 });
    const r = wende('\\textbf{ab}', 10, 10, { fett: undefined });
    expect(r).toEqual({ text: '\\textbf{ab}', von: 11, bis: 11 });
    expect(stilAn(r.text, 10)).toEqual({ fett: true });
    expect(stilAn(r.text, 11)).toEqual({});
  });
  it('teilt einen Absatz im Format', () => {
    const s = 'a \\textbf{bc} d', p = s.indexOf('c');
    const t = teile(s, p);
    expect([schreib(t.links).text, schreib(t.rechts).text]).toEqual(['a \\textbf{b}', '\\textbf{c} d']);
  });
  it('hoch und tief schließen sich aus', () => expect(mit('m\\textsuperscript{2}', '2', { tief: true, hoch: undefined })).toBe('m\\textsubscript{2}'));
  it('kaputte Klammern gehen nicht verloren', () => { for (const s of ['\\textbf{abc', 'a}b', '\\textcolor[HTML]{', '\\', '$x']) expect(schreib(lies(s).zeichen).text).toBe(s); });
  it('kern lässt Überschriften und Listenpunkte aus', () => { expect(kern('\\section{A {b} c}')).toEqual([9, 16]); expect(kern('  \\item x')).toEqual([8, 9]); });
});
