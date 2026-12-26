/** Prüfung vor der Abgabe */
import type { Arbeit } from '../arbeit';
import { fehlendeFelder, kurz, ZITAT, zusatz } from '../literatur/bib';
import { klartext } from '../editor/zeichen';
import { h, icon } from './h';

export interface Befund { ernst: 'fehler' | 'warnung'; gruppe: string; text: string; kapitel?: number; pos?: number; quelle?: string }

export function pruefe(a: Arbeit): Befund[] {
  const b: Befund[] = [];
  const kap = (i: number) => a.gliederung.find((g) => g.kapitel === i && g.ebene === 0)?.titel ?? a.kopf.kapitel[i].datei;
  const zitiert = new Set<string>(), verwiesen = new Set<string>();
  a.kopf.kapitel.forEach((_, i) => {
    const t = a.textVon(i);
    for (const m of t.matchAll(ZITAT)) for (const s of m[2].split(',').map((x) => x.trim())) {
      zitiert.add(s);
      const q = a.quellen.find((x) => x.schluessel === s);
      if (!q) b.push({ ernst: 'fehler', gruppe: 'Zitate', text: `Die Quelle „${s}“ gibt es nicht`, kapitel: i, pos: m.index });
      else if (!zusatz(m[1]).stelle && q.art !== 'online') b.push({ ernst: 'warnung', gruppe: 'Zitate', text: `${kurz(q)} ohne Seitenangabe`, kapitel: i, pos: m.index });
    }
    for (const m of t.matchAll(/\\(?:autoref|ref|eqref|pageref|nameref)\{([^}]*)\}/g)) {
      verwiesen.add(m[1]);
      if (!a.ziele.some((z) => z.marke === m[1])) b.push({ ernst: 'fehler', gruppe: 'Verweise', text: `Der Verweis auf „${m[1]}“ geht ins Leere`, kapitel: i, pos: m.index });
    }
    for (const m of t.matchAll(/\\wert\{([^}]*)\}/g)) if (!a.stand.definitionen.some((d) => d.name === m[1] || ascii(d.name) === m[1])) b.push({ ernst: 'fehler', gruppe: 'Rechnungen', text: `Der Wert „${m[1]}“ ist nirgends berechnet`, kapitel: i, pos: m.index });
    for (const bl of a.stand.bloecke[i]) for (const z of bl.zeilen) {
      const e = z.ergebnis, q = e.zeile?.quelle;
      if (e.fehler) b.push({ ernst: 'fehler', gruppe: 'Rechnungen', text: `${e.quelltext.trim()}: ${e.fehler}`, kapitel: i, pos: z.von });
      else if (e.typ === 'nachweis' && !(e.wert as { w: boolean }).w) b.push({ ernst: 'fehler', gruppe: 'Rechnungen', text: `Nachweis nicht erfüllt: ${e.quelltext.replace(/\|.*$/, '').trim()}`, kapitel: i, pos: z.von });
      else if (e.eingabe && e.typ === 'groesse' && !q) b.push({ ernst: 'warnung', gruppe: 'Eingangswerte', text: `${e.zeile!.name} ohne Herkunft. Mit @ eine Quelle oder @Annahme ergänzen`, kapitel: i, pos: z.von });
      e.warnungen.forEach((w) => b.push({ ernst: 'warnung', gruppe: 'Rechnungen', text: w, kapitel: i, pos: z.von }));
      if (q && q.toLowerCase() !== 'annahme') { zitiert.add(q); if (!a.quellen.some((x) => x.schluessel === q)) b.push({ ernst: 'fehler', gruppe: 'Zitate', text: `Die Quelle „${q}“ zu ${e.zeile?.name ?? 'einer Rechnung'} gibt es nicht`, kapitel: i, pos: z.von }); }
    }
    if (!t.replace(/\\(chapter|addchap|label)\*?\{[^}]*\}/g, '').trim()) b.push({ ernst: 'warnung', gruppe: 'Text', text: `„${kap(i)}“ ist noch leer`, kapitel: i, pos: 0 });
    for (const m of t.matchAll(/\\caption\{\s*\}/g)) b.push({ ernst: 'warnung', gruppe: 'Bilder und Tabellen', text: 'Beschriftung fehlt', kapitel: i, pos: m.index });
    for (const m of t.matchAll(/\\includegraphics(?:\[[^\]]*\])?\{([^}]*)\}/g)) if (!a.dateien.has(m[1])) b.push({ ernst: 'fehler', gruppe: 'Bilder und Tabellen', text: `Das Bild ${m[1].replace('bilder/', '')} fehlt`, kapitel: i, pos: m.index });
    for (const m of t.matchAll(/\\notiz\{((?:[^{}]|\{[^{}]*\})*)\}/g)) b.push({ ernst: 'warnung', gruppe: 'Notizen', text: klartext(m[1]), kapitel: i, pos: m.index });
    for (const m of t.matchAll(/\b(TODO|FIXME|XXX)\b|\?\?\?/g)) b.push({ ernst: 'warnung', gruppe: 'Text', text: `Offene Stelle: ${t.slice(m.index, m.index + 60).split('\n')[0]}`, kapitel: i, pos: m.index });
  });
  const doppelt = new Map<string, number>();
  for (const z of a.ziele) doppelt.set(z.marke, (doppelt.get(z.marke) ?? 0) + 1);
  for (const [m, n] of doppelt) if (n > 1) { const z = a.ziele.find((x) => x.marke === m)!; b.push({ ernst: 'fehler', gruppe: 'Verweise', text: `Die Marke „${m}“ kommt ${n}× vor`, kapitel: z.kapitel, pos: z.pos }); }
  for (const z of a.ziele) if ((z.art === 'Abbildung' || z.art === 'Tabelle') && !verwiesen.has(z.marke)) b.push({ ernst: 'warnung', gruppe: 'Bilder und Tabellen', text: `${z.art} ${z.nr} wird im Text nicht erwähnt`, kapitel: z.kapitel, pos: z.pos });
  for (const q of a.quellen) {
    const f = fehlendeFelder(q);
    if (!zitiert.has(q.schluessel)) b.push({ ernst: 'warnung', gruppe: 'Literatur', text: `${kurz(q)} ist nirgends zitiert`, quelle: q.schluessel });
    if (f.length) b.push({ ernst: 'warnung', gruppe: 'Literatur', text: `${kurz(q)}: ${f.join(', ')} fehlt`, quelle: q.schluessel });
  }
  const an = a.kopf.angaben;
  const leer = ([['titel', 'Titel'], ['autor', 'Name'], ['matrikel', 'Matrikelnummer'], ['studiengang', 'Studiengang'], ['hochschule', 'Hochschule'], ['abgabe', 'Abgabedatum']] as const).filter(([k]) => !an[k]).map(([, n]) => n);
  if (leer.length) b.push({ ernst: 'warnung', gruppe: 'Titelseite', text: `Es fehlt: ${leer.join(', ')}`, quelle: '#angaben' });
  return b;
}
import { asciiName as ascii } from '../rechnen/baum';

export class Pruefen {
  readonly dom = h('div', { class: 'ansicht pruefen' });
  constructor(private a: Arbeit, private springe: (b: Befund) => void) {}
  zeichne() {
    const b = pruefe(this.a);
    const fehler = b.filter((x) => x.ernst === 'fehler').length;
    const gruppen = [...new Set(b.map((x) => x.gruppe))];
    this.dom.replaceChildren(h('div', { class: 'pruef-innen' },
      h('header', { class: fehler ? 'schlecht' : b.length ? 'mittel' : 'gut' }, icon(b.length ? 'warnung' : 'haken', 34), h('div', {}, h('h2', {}, !b.length ? 'Alles in Ordnung' : fehler ? `${fehler} ${fehler === 1 ? 'Fehler' : 'Fehler'}` : 'Keine Fehler'), h('p', {}, b.length - fehler ? `${b.length - fehler} ${b.length - fehler === 1 ? 'Hinweis' : 'Hinweise'} zum Durchgehen` : 'Nichts offen, was Nonius erkennen kann.'))),
      ...gruppen.map((g) => h('section', { class: 'karte' }, h('h3', {}, g), ...b.filter((x) => x.gruppe === g).sort((x, y) => (x.ernst < y.ernst ? -1 : x.ernst > y.ernst ? 1 : 0)).map((x) => h('button', { type: 'button', class: `befund ${x.ernst}`, onclick: () => this.springe(x) }, h('i'), h('span', {}, x.text), x.kapitel !== undefined ? h('small', {}, this.a.gliederung.find((y) => y.kapitel === x.kapitel && y.ebene === 0)?.titel ?? '') : undefined, icon('rechts', 13)))))));
  }
}
