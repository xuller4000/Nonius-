/** Suchen und Ersetzen in der ganzen Arbeit. Befehle, Marken und Rechnungen bleiben dabei unberührt. */
import type { Arbeit } from '../arbeit';
import { klartext } from '../editor/zeichen';
import { blatt, feld, h, melde, schalter } from './h';

const TABU = /%<rechnung>[\s\S]*?%<\/rechnung>|\\(?:label|(?:auto|eq|page|name)?ref|(?:text)?cite|wert|includegraphics|begin|end|input|schrift|groesse|markiert|textcolor)\*?(?:\[[^\]]*\])*(?:\{[^{}]*\})?|\\[a-zA-Z]+\*?/g;
export interface Fund { von: number; bis: number }
export function finde(text: string, such: string, gross: boolean, ganz: boolean): Fund[] {
  if (!such) return [];
  const tabu = [...text.matchAll(TABU)].map((m) => [m.index, m.index + m[0].length]);
  const re = new RegExp(`${ganz ? '(?<![\\p{L}\\d])' : ''}${such.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${ganz ? '(?![\\p{L}\\d])' : ''}`, `gu${gross ? '' : 'i'}`);
  return [...text.matchAll(re)].map((m) => ({ von: m.index, bis: m.index + m[0].length })).filter((f) => !tabu.some(([a, b]) => f.von < b && f.bis > a));
}
export const ersetze = (text: string, funde: Fund[], durch: string) => funde.reduceRight((t, f) => t.slice(0, f.von) + durch + t.slice(f.bis), text);

export function ersetzenblatt(a: Arbeit, maskiere: (t: string) => string, geheZu: (k: number, von: number, bis: number) => void, setz: (texte: Map<string, string>) => void) {
  let such = '', durch = '', gross = false, ganz = false;
  const liste = h('div', { class: 'treffer-liste funde' }), zahl = h('small', { class: 'neben' });
  const alle = () => a.kopf.kapitel.map((k, i) => ({ k, i, t: a.textVon(i), f: finde(a.textVon(i), maskiere(such), gross, ganz) }));
  const zeig = () => {
    const x = alle(), n = x.reduce((s, y) => s + y.f.length, 0);
    zahl.textContent = !such ? '' : n ? `${n} ${n === 1 ? 'Fund' : 'Funde'}` : 'Nichts gefunden';
    liste.replaceChildren(...x.filter((y) => y.f.length).flatMap((y) => [h('b', {}, klartext(a.gliederung.find((g) => g.kapitel === y.i && g.ebene === 0)?.titel ?? y.k.datei)),
      ...y.f.slice(0, 60).map((f) => h('button', { type: 'button', onclick: () => { zu(); setTimeout(() => geheZu(y.i, f.von, f.bis), 170); } }, y.t.slice(Math.max(0, f.von - 40), f.von).split('\n').at(-1)!.replace(/^\S*\s/, ''), h('mark', {}, y.t.slice(f.von, f.bis)), y.t.slice(f.bis, f.bis + 60).split('\n')[0]))]));
  };
  const zu = blatt('Suchen und Ersetzen', [h('div', { class: 'felder' }, feld('Suchen', '', { an: (x) => { such = x; zeig(); } }), feld('Ersetzen durch', '', { an: (x) => { durch = x; } })),
    h('div', { class: 'ersetz-wahl' }, schalter('Groß und klein beachten', gross, (x) => { gross = x; zeig(); }), schalter('Nur ganze Wörter', ganz, (x) => { ganz = x; zeig(); }), zahl), liste],
  [{ text: 'Schließen' }, { text: 'Alle ersetzen', art: 'haupt', an: () => {
    const x = alle().filter((y) => y.f.length), n = x.reduce((s, y) => s + y.f.length, 0);
    if (!n) return false;
    const alt = new Map(x.map((y) => [y.k.datei, y.t]));
    setz(new Map(x.map((y) => [y.k.datei, ersetze(y.t, y.f, maskiere(durch))])));
    melde(`${n} ${n === 1 ? 'Stelle' : 'Stellen'} ersetzt`, 'info', 'Widerrufen', () => setz(alt));
    return true;
  } }], true);
}
