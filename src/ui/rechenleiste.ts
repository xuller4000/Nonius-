/** Tastenfeld unter dem Text: zum Rechnen in Rechnungen, für LaTeX in Formeln */
import type { EditorView } from '@codemirror/view';
import { FUNKTIONEN } from '../rechnen/auswerten';
import { tex } from '../editor/darstellung';
import { aufsatz, h, icon, menue } from './h';
import { blockAn, fuegeEin } from '../editor/befehle';

type Taste = [zeigen: string, einfuegen: string, hilfe: string];
const RECHNEN: Taste[][] = [
  [[':=', ' := ', 'Festlegen'], ['=', ' = ', 'Ergebnis in Einheit zeigen'], ['\\geq', ' >= ', 'Nachweis: größer oder gleich'], ['\\leq', ' <= ', 'Nachweis: kleiner oder gleich']],
  [['\\frac{a}{b}', '(§)/()', 'Bruch'], ['x^2', '^2', 'Quadrat'], ['x^n', '^§', 'Hoch'], ['\\sqrt{x}', 'wurzel(§)', 'Wurzel'], ['\\cdot', '·', 'Mal'], ['|x|', '|§|', 'Betrag'], ['x_n', '_', 'Index im Namen']],
  [['\\int', 'integral(§; x; ; )', 'Integral: Ausdruck; Variable; von; bis'], ['\\sum', 'summe(§; i; 1; )', 'Summe'], ['\\frac{d}{dx}', 'ableitung(§; x; )', 'Ableitung an einer Stelle'], ['x_0', 'nullstelle(§ == 0; x; ; )', 'Gleichung lösen: Ausdruck; Variable; von; bis']],
];
const LATEX: Taste[][] = [
  [['\\frac{a}{b}', '\\frac{§}{}', 'Bruch'], ['x^n', '^{§}', 'Hoch'], ['x_n', '_{§}', 'Index'], ['\\sqrt{x}', '\\sqrt{§}', 'Wurzel'], ['(x)', '\\left(§\\right)', 'Mitwachsende Klammern'], ['\\cdot', '\\cdot ', 'Mal']],
  [['\\int', '\\int_{§}^{} \\,\\mathrm{d}x', 'Integral'], ['\\sum', '\\sum_{§}^{}', 'Summe'], ['\\frac{\\partial}{\\partial x}', '\\frac{\\partial §}{\\partial x}', 'Partielle Ableitung'], ['\\vec{v}', '\\vec{§}', 'Vektor'], ['\\dot{x}', '\\dot{§}', 'Zeitableitung']],
  [['\\leq', '\\leq ', 'Kleiner gleich'], ['\\geq', '\\geq ', 'Größer gleich'], ['\\approx', '\\approx ', 'Ungefähr'], ['\\rightarrow', '\\rightarrow ', 'Pfeil'], ['\\infty', '\\infty ', 'Unendlich']],
];
const GRIECHISCH = 'α β γ δ ε η θ κ λ μ ν π ρ σ τ φ χ ψ ω Δ Σ Φ Ω'.split(' ');
const EINHEITEN: [string, string[]][] = [
  ['Länge, Fläche', ['mm', 'm', 'µm', 'mm^2', 'm^2', 'mm^3', 'mm^4']], ['Kraft, Moment', ['N', 'kN', 'N·m', 'N·mm', 'N/mm']], ['Spannung', ['MPa', 'GPa', 'N/mm^2', 'bar']],
  ['Masse, Zeit', ['kg', 'g', 't', 'kg/m^3', 's', 'min', 'h']], ['Bewegung', ['m/s', 'km/h', 'm/s^2', '1/min', 'Hz']], ['Energie, Leistung', ['J', 'kJ', 'kWh', 'W', 'kW']], ['Wärme, Elektrik', ['°C', 'K', 'V', 'A', 'Ω']], ['Winkel', ['°', 'rad', '%']],
];

export class Rechenleiste {
  readonly dom = h('div', { class: 'rechenleiste', role: 'toolbar', 'aria-label': 'Rechentasten' });
  private art?: 'rechnen' | 'latex';
  constructor(private v: () => EditorView, private gleichungsMakro: (c: string) => string | undefined) { this.dom.addEventListener('mousedown', (e) => e.preventDefault()); }

  zeige(art?: 'rechnen' | 'latex') {
    if (art === this.art) return;
    this.art = art;
    this.dom.classList.toggle('da', !!art);
    if (!art) return;
    const ein = (s: string) => fuegeEin(this.v(), s);
    const taste = ([z, s, hilfe]: Taste) => h('button', { type: 'button', class: 'taste', title: hilfe, onclick: () => ein(s) }, tex(z));
    const text = (t: string, hilfe: string, f: (e: MouseEvent) => void) => h('button', { type: 'button', class: 'taste wort', title: hilfe, onclick: f }, t, icon('pfeil', 11));
    const popup = (an: HTMLElement, inhalt: (zu: () => void) => Node) => aufsatz(an, inhalt, true);
    const griechisch = h('button', { type: 'button', class: 'taste wort', title: 'Griechische Buchstaben', onclick: (e: Event) => popup(e.currentTarget as HTMLElement, (zu) => h('div', { class: 'griechisch' }, GRIECHISCH.map((g) => h('button', { type: 'button', class: 'taste', onclick: () => { ein(art === 'rechnen' ? g : `${this.gleichungsMakro(g) ?? g} `); zu(); } }, g)))) }, 'αβγ');
    const gruppen = (art === 'rechnen' ? RECHNEN : LATEX).map((g) => h('div', { class: 'gruppe' }, g.map(taste)));
    const mehr = art === 'rechnen' ? [h('div', { class: 'gruppe' },
      griechisch,
      text('Einheit', 'Einheit einfügen', (e) => popup(e.currentTarget as HTMLElement, (zu) => h('div', { class: 'einheiten' }, EINHEITEN.map(([n, es]) => h('div', {}, h('small', {}, n), h('div', {}, es.map((u) => h('button', { type: 'button', class: 'taste', onclick: () => { const v = this.v(); const d = v.state.sliceDoc(Math.max(0, v.state.selection.main.head - 1), v.state.selection.main.head); ein((/\s/.test(d) || !d ? '' : ' ') + u); zu(); } }, u.replace('^2', '²').replace('^3', '³').replace('^4', '⁴'))))))))),
      text('Funktion', 'Funktion einfügen', (e) => menue(e.currentTarget as HTMLElement, FUNKTIONEN.map((f) => ({ text: f.name, kuerzel: f.hilfe, an: () => ein(f.muster) })))),
      h('button', { type: 'button', class: 'taste wort', title: 'Matrix oder Vektor', onclick: (e: Event) => popup(e.currentTarget as HTMLElement, (zu) => gitterwahl(6, 6, (z, s) => { zu(); ein(s === 1 ? `[§${'; '.repeat(z - 1)}]` : `[${Array.from({ length: z }, (_, i) => `[${i ? '' : '§'}${'; '.repeat(s - 1)}]`).join('; ')}]`); })) }, tex('\\left[\\begin{smallmatrix}a&b\\\\c&d\\end{smallmatrix}\\right]')),
      h('button', { type: 'button', class: 'taste wort', title: 'Diagramm zeichnen', onclick: () => { const v = this.v(); const b = blockAn(v); if (!b) return; const l = v.state.doc.lineAt(v.state.selection.main.head); if (l.text.trim()) { v.dispatch({ changes: { from: l.to, insert: '\n' }, selection: { anchor: l.to + 1 } }); } ein('diagramm(§; x; 0; 10)'); } }, h('span', { class: 'kurvenzeichen' }, icon('bild', 17)), 'Diagramm'))]
      : [h('div', { class: 'gruppe' }, griechisch)];
    this.dom.replaceChildren(h('div', { class: 'tasten' }, ...gruppen, ...mehr));
  }
}

/** Kästchen aufziehen wie in Word: für Tabellen und Matrizen */
export function gitterwahl(zeilen: number, spalten: number, wenn: (z: number, s: number) => void): HTMLElement {
  const text = h('small', {}, 'Größe wählen');
  const felder: HTMLElement[] = [];
  const g = h('div', { class: 'gitterwahl', style: `grid-template-columns:repeat(${spalten},1fr)` });
  for (let z = 1; z <= zeilen; z++) for (let s = 1; s <= spalten; s++) {
    const f = h('button', { type: 'button', 'aria-label': `${z} mal ${s}`, onclick: () => wenn(z, s), onmouseenter: () => { felder.forEach((x, i) => x.classList.toggle('an', Math.floor(i / spalten) < z && i % spalten < s)); text.textContent = `${z} × ${s}`; } });
    felder.push(f);
    g.append(f);
  }
  return h('div', { class: 'gitter-huelle' }, g, text);
}
