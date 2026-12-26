/**
 * Seitenansicht: Der Text liegt auf A4-Blättern mit den Rändern der Arbeit.
 * Gemessen wird das fertige Bild ohne Seitenwechsel, danach kommt an jede volle Seite ein Wechsel aus Fuß, Lücke und Kopf.
 */
import { StateEffect, StateField, type EditorState, type Extension, type Range as Bereich } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view';

/** Fertig eingesetzte Texte einer Seite, jeweils links, Mitte, rechts */
export interface Beschriftung { kopf: string[]; fuss: string[]; kopfLinie: boolean; fussLinie: boolean }
export interface Blattmass { mm: number; oben: number; unten: number; links: number }
export interface Seitenrufe {
  mass: () => Blattmass;
  /** Seite im Kapitel ab 1 und wo sie im Text endet */
  beschriftung: (seite: number, ende: number) => Beschriftung;
  /** Doppelklick auf Kopf oder Fuß */
  bearbeite: () => void;
}
interface Bruch { pos: number; innen: boolean; rest: number; versatz: number }
export const LUECKE = 22;

const setzeBrueche = StateEffect.define<{ brueche: Bruch[]; rufe: Seitenrufe }>();
export const neuVermessen = StateEffect.define<null>();

const el = (klasse: string, text?: string) => { const d = document.createElement('div'); d.className = klasse; if (text !== undefined) d.textContent = text; return d; };
function zone(b: Beschriftung, wo: 'kopf' | 'fuss', rufe: Seitenrufe) {
  const z = el(`sw-zone sw-${wo}zone`), da = b[wo].some(Boolean);
  z.title = 'Doppelklick ändert Kopf- und Fußzeile';
  if (da || b[`${wo}Linie`]) { const t = el(`sw-zeile${b[`${wo}Linie`] ? ' linie' : ''}`); t.append(...b[wo].map((x) => el('', x))); z.append(t); }
  z.ondblclick = (e) => { e.preventDefault(); rufe.bearbeite(); };
  z.onmousedown = (e) => { if (e.detail > 1) e.preventDefault(); };
  return z;
}
/** Kopf der ersten und Fuß der letzten Seite */
class Rand extends WidgetType {
  private schluessel: string;
  constructor(readonly b: Beschriftung, readonly wo: 'kopf' | 'fuss', readonly rufe: Seitenrufe) { super(); this.schluessel = JSON.stringify([wo, b[wo], b[`${wo}Linie`]]); }
  eq(o: Rand) { return o.schluessel === this.schluessel; }
  get estimatedHeight() { return 0; }
  toDOM() { const d = el(`seitenrand ${this.wo}`); d.setAttribute('aria-hidden', 'true'); d.append(zone(this.b, this.wo, this.rufe)); return d; }
  ignoreEvent() { return true; }
}
class Wechsel extends WidgetType {
  private schluessel: string;
  constructor(readonly b: Bruch, readonly m: Blattmass, readonly unten: Beschriftung, readonly oben: Beschriftung, readonly rufe: Seitenrufe) {
    super();
    this.schluessel = JSON.stringify([b.innen, Math.round(b.rest * 2), Math.round(b.versatz), m, unten.fuss, unten.fussLinie, oben.kopf, oben.kopfLinie]);
  }
  eq(o: Wechsel) { return o.schluessel === this.schluessel; }
  get estimatedHeight() { return this.b.rest + (this.m.unten + this.m.oben) * this.m.mm + LUECKE; }
  toDOM() {
    const { b, m } = this;
    const d = el(`seitenwechsel${b.innen ? ' innen' : ''}`), fuss = el('sw-fuss'), luecke = el('sw-luecke'), kopf = el('sw-kopf');
    if (b.innen) d.style.marginLeft = `${-m.links * m.mm - b.versatz}px`;
    d.setAttribute('aria-hidden', 'true');
    fuss.style.height = `${Math.max(12, b.rest + m.unten * m.mm)}px`; fuss.append(zone(this.unten, 'fuss', this.rufe));
    luecke.style.height = `${LUECKE}px`;
    kopf.style.height = `${m.oben * m.mm}px`; kopf.append(zone(this.oben, 'kopf', this.rufe));
    d.append(fuss, luecke, kopf);
    return d;
  }
  /** Die Schreibmarke steht am Anfang der neuen Seite, nicht neben der Lücke */
  coordsAt(dom: HTMLElement) {
    const r = dom.getBoundingClientRect(), x = r.left + this.m.links * this.m.mm + this.b.versatz, hoehe = parseFloat(getComputedStyle(dom.parentElement!).lineHeight) || 22;
    return { left: x, right: x, top: r.bottom, bottom: r.bottom + hoehe };
  }
  ignoreEvent() { return false; }
}

const feld = StateField.define<{ brueche: Bruch[]; deko: DecorationSet }>({
  create: () => ({ brueche: [], deko: Decoration.none }),
  update(w, tr) {
    for (const e of tr.effects) if (e.is(setzeBrueche)) {
      const { brueche, rufe } = e.value, m = rufe.mass(), ende = tr.state.doc.length;
      const texte = Array.from({ length: brueche.length + 1 }, (_, i) => rufe.beschriftung(i + 1, brueche[i]?.pos ?? ende + 1));
      const liste: Bereich<Decoration>[] = brueche.map((b, i) => {
        const widget = new Wechsel(b, m, texte[i], texte[i + 1], rufe);
        return (b.innen ? Decoration.widget({ widget, side: -1 }) : Decoration.widget({ widget, block: true, side: -1000 })).range(b.pos);
      });
      liste.push(Decoration.widget({ widget: new Rand(texte[0], 'kopf', rufe), block: true, side: -2000 }).range(0), Decoration.widget({ widget: new Rand(texte[texte.length - 1], 'fuss', rufe), block: true, side: 2000 }).range(ende));
      return { brueche, deko: Decoration.set(liste, true) };
    }
    if (!tr.docChanged) return w;
    return { brueche: w.brueche.map((b) => ({ ...b, pos: tr.changes.mapPos(b.pos, 1) })), deko: w.deko.map(tr.changes) };
  },
  provide: (f) => EditorView.decorations.from(f, (w) => w.deko),
});

/** Seite im Kapitel, auf der die Stelle liegt, und Zahl der Seiten */
export const seiteAn = (s: EditorState, pos: number): [number, number] | undefined => {
  const f = s.field(feld, false);
  return f && [f.brueche.filter((b) => b.pos <= pos).length + 1, f.brueche.length + 1];
};

type Blatt = { knoten: Text } | { knoten: HTMLElement };
/** Textstücke und Bausteine einer Zeile in Lesereihenfolge */
function blaetter(zeile: Element): Blatt[] {
  const aus: Blatt[] = [];
  const geh = (n: Node) => {
    for (const k of n.childNodes) {
      if (k.nodeType === 3) { if (k.nodeValue) aus.push({ knoten: k as Text }); }
      else if (k instanceof HTMLElement && k.tagName !== 'IMG' && !k.classList.contains('seitenwechsel')) { if (k.contentEditable === 'false') aus.push({ knoten: k }); else geh(k); }
    }
  };
  geh(zeile);
  return aus;
}
const mitte = (r: DOMRect) => (r.top + r.bottom) / 2;

/** Teilt einen Absatz in seine sichtbaren Zeilen: Mitte jeder Zeile von oben nach unten */
function reihen(l: Blatt[], hoehe: number): number[] {
  const m: number[] = [];
  for (const { knoten } of l) {
    let r: DOMRect[];
    if (knoten instanceof Text) { const b = document.createRange(); b.selectNodeContents(knoten); r = [...b.getClientRects()]; } else r = [knoten.getBoundingClientRect()];
    for (const x of r) if (x.width > 0) m.push(mitte(x));
  }
  m.sort((a, b) => a - b);
  return m.reduce<number[]>((a, y) => { if (!a.length || y - a[a.length - 1] > hoehe * 0.6) a.push(y); return a; }, []);
}
/** Erste Stelle unterhalb von y, zurück bis zum Wortanfang */
function stelleAb(v: EditorView, l: Blatt[], y: number): number | undefined {
  const b = document.createRange();
  const unter = (k: Text, i: number) => { b.setStart(k, i); b.setEnd(k, Math.min(k.length, i + 1)); const r = b.getClientRects(); const x = r[r.length - 1]; return !!x && mitte(x) > y; };
  for (let i = 0; i < l.length; i++) {
    const k = l[i].knoten;
    if (!(k instanceof Text)) { if (mitte(k.getClientRects()[0] ?? k.getBoundingClientRect()) > y) return v.posAtDOM(k); continue; }
    if (!unter(k, k.length - 1)) continue;
    let von = 0, bis = k.length - 1;
    while (von < bis) { const m = (von + bis) >> 1; if (unter(k, m)) bis = m; else von = m + 1; }
    // Getrennte Wörter ziehen ganz auf die nächste Seite
    for (let j = i, o = von; j >= 0; j--) {
      const t = l[j].knoten;
      if (!(t instanceof Text)) return v.posAtDOM(l[j + 1].knoten, 0);
      const s = (t.nodeValue ?? '').slice(0, j === i ? o : undefined);
      const w = /[\s\u2013-](?=[^\s]*$)/.exec(s);
      if (w) return w.index + 1 < s.length || j === i ? v.posAtDOM(t, w.index + 1) : v.posAtDOM(l[j + 1].knoten, 0);
      o = 0;
    }
    return undefined;
  }
  return undefined;
}

const ist = (e: Element, k: string) => e.classList.contains(k);

function vermesse(v: EditorView, m: Blattmass): { brueche: Bruch[]; schluss: number } {
  const H = (297 - m.oben - m.unten) * m.mm;
  const doc = v.state.doc;
  // Alles, was zu einer Zeile gehört (Kopf der Rechnung, Diagramm, Hinweis), bleibt zusammen
  const gruppen: { teile: Element[]; pos: number }[] = [];
  for (const e of v.contentDOM.children) {
    if (ist(e, 'seitenwechsel') || ist(e, 'seitenrand')) continue;
    const pos = doc.lineAt(v.posAtDOM(e)).from, g = gruppen[gruppen.length - 1];
    if (g?.pos === pos) g.teile.push(e); else gruppen.push({ teile: [e], pos });
  }
  const g = gruppen.map((x) => {
    const oben = x.teile[0].getBoundingClientRect().top, unten = x.teile[x.teile.length - 1].getBoundingClientRect().bottom, e = x.teile[0];
    return { ...x, oben, unten, leer: x.teile.length === 1 && (ist(e, 'zwischen') || unten - oben < 1), kopf: x.teile.some((t) => ist(t, 'ueber') || ist(t, 'rechnung-kopf') || !!t.querySelector('.rechnung-kopf')), umbruch: /^\\(clearpage|newpage)\s*$/.test(doc.lineAt(x.pos).text) };
  });
  const brueche: Bruch[] = [];
  if (!g.length) return { brueche, schluss: H };
  let anfang = g[0].oben, erste = 0;
  const vor = (i: number) => { brueche.push({ pos: g[i].pos, innen: false, rest: H - (g[i].oben - anfang), versatz: 0 }); anfang = g[i].oben; erste = i; };
  for (let i = 0; i < g.length; i++) {
    const x = g[i];
    if (i && g[i - 1].umbruch && !x.leer || i > 1 && g[i - 1].leer && g[i - 2].umbruch) { if (erste !== i) vor(i); }
    if (x.leer || x.unten - anfang <= H + 0.5) continue;
    const z = x.teile[0], teilbar = x.teile.length === 1 && ist(z, 'cm-line') && !x.kopf && !ist(z, 'rz') && !ist(z, 'quell');
    if (teilbar) {
      const hoehe = parseFloat(getComputedStyle(z).lineHeight) || 20, l = blaetter(z), r = reihen(l, hoehe);
      const innenLinks = z.getBoundingClientRect().left + parseFloat(getComputedStyle(z).paddingLeft) - v.contentDOM.getBoundingClientRect().left - m.links * m.mm;
      let ab = 0;
      while (r.length - ab >= 4 && x.unten - anfang > H + 0.5) {
        let n = ab;
        while (n < r.length && r[n] + hoehe / 2 - anfang <= H + 0.5) n++;
        // Nie eine einzelne Zeile allein lassen
        if (n > r.length - 2) n = r.length - 2;
        if (n - ab < 2) break;
        const grenze = (r[n - 1] + r[n]) / 2, pos = stelleAb(v, l, grenze);
        if (pos === undefined || pos <= x.pos || pos >= doc.lineAt(x.pos).to) break;
        brueche.push({ pos, innen: true, rest: H - (grenze - anfang), versatz: innenLinks });
        anfang = grenze; ab = n; erste = i + 1;
      }
      if (ab) continue;
    }
    // Überschriften ziehen mit auf die neue Seite
    let j = i;
    while (j - 1 > erste && (g[j - 1].kopf || (g[j - 1].leer && j - 2 > erste && g[j - 2].kopf))) j--;
    if (j <= erste) j = i;
    if (j > erste) vor(j);
  }
  return { brueche, schluss: Math.max(0, H - (g[g.length - 1].unten - anfang)) };
}

export function seitenansicht(rufe: Seitenrufe, fertig: () => void): Extension {
  const plugin = ViewPlugin.fromClass(class {
    private uhr = 0;
    private beob: ResizeObserver;
    private alt = '';
    constructor(readonly v: EditorView) {
      // Für den Umbruch muss das ganze Kapitel gezeichnet sein, nicht nur der sichtbare Teil
      this.druck(true);
      this.beob = new ResizeObserver(() => this.plane());
      this.beob.observe(v.contentDOM);
      void document.fonts.ready.then(() => this.plane());
      this.plane();
    }
    druck(an: boolean) {
      type Zustand = { state: EditorView['state']; printing: boolean; viewportIsAppropriate?: unknown; getViewport?: unknown };
      const z = (this.v as unknown as { viewState: Zustand }).viewState;
      z.printing = an;
      // „printing“ allein genügt nicht: Springt der Ausschnitt, lässt CodeMirror in langen Kapiteln die ersten Zeilen weg
      if (an) {
        z.viewportIsAppropriate = (p: { from: number; to: number }) => p.from === 0 && p.to === z.state.doc.length;
        z.getViewport = () => ({ from: 0, to: z.state.doc.length });
      } else { delete z.viewportIsAppropriate; delete z.getViewport; }
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.geometryChanged || u.viewportChanged || u.transactions.some((t) => t.effects.some((e) => e.is(neuVermessen)))) this.plane();
    }
    plane() { if (!this.uhr) this.uhr = requestAnimationFrame(() => { this.uhr = 0; this.rechne(); }); }
    rechne() {
      const { v } = this;
      if (!v.dom.isConnected || !v.contentDOM.offsetWidth || v.composing) return;
      const ende = v.viewport.from === 0 && v.viewport.to === v.state.doc.length;
      if (!ende) { v.requestMeasure(); this.plane(); return; }
      const m = rufe.mass(), rolle = v.dom.closest<HTMLElement>('.schreibblatt') ?? v.scrollDOM, roll = rolle.scrollTop;
      v.scrollDOM.classList.add('vermisst');
      const e = vermesse(v, m);
      v.scrollDOM.classList.remove('vermisst');
      rolle.scrollTop = roll;
      const n = e.brueche.length + 1;
      const schluessel = JSON.stringify([e.brueche.map((b) => [b.pos, b.innen, Math.round(b.rest), Math.round(b.versatz)]), Math.round(e.schluss), m, Array.from({ length: n }, (_, i) => rufe.beschriftung(i + 1, e.brueche[i]?.pos ?? v.state.doc.length + 1))]);
      const jetzt = v.state.field(feld).brueche;
      if (schluessel === this.alt && jetzt.length === e.brueche.length && jetzt.every((b, i) => b.pos === e.brueche[i].pos)) { this.gleicheAus(m); return; }
      this.alt = schluessel;
      v.scrollDOM.style.setProperty('--schluss', `${e.schluss}px`);
      v.dispatch({ effects: setzeBrueche.of({ brueche: e.brueche, rufe }) });
      this.gleicheAus(m);
      fertig();
    }
    /** Ein Wechsel trennt Abstände, die vorher ineinander lagen. Der Fuß nimmt den Unterschied auf, damit jedes Blatt genau A4 bleibt. */
    gleicheAus(m: Blattmass) {
      const c = this.v.contentDOM, soll = 297 * m.mm;
      let oben = c.getBoundingClientRect().top, geaendert = false;
      const fuss = [...c.querySelectorAll<HTMLElement>('.sw-fuss')];
      for (const f of fuss) {
        const ist = f.getBoundingClientRect().bottom - oben, alt = parseFloat(f.style.height), neu = Math.max(12, alt + soll - ist);
        if (Math.abs(neu - alt) > 0.3) { f.style.height = `${neu}px`; geaendert = true; }
        oben = f.nextElementSibling!.getBoundingClientRect().bottom;
      }
      const s = this.v.scrollDOM.style, ist = c.getBoundingClientRect().bottom - oben, alt = parseFloat(s.getPropertyValue('--schluss')) || 0, neu = Math.max(0, alt + soll - ist);
      if (Math.abs(neu - alt) > 0.3) { s.setProperty('--schluss', `${neu}px`); geaendert = true; }
      if (geaendert) this.v.requestMeasure();
    }
    destroy() { cancelAnimationFrame(this.uhr); this.beob.disconnect(); this.druck(false); this.v.requestMeasure(); }
  });
  return [feld, plugin];
}
