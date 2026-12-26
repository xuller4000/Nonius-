/**
 * Die ganze Arbeit untereinander, wie in Word: ein Bildlauf, darin je Kapitel ein Editor.
 * Titelseite, Verzeichnisse und Literatur entstehen beim Setzen. Sie liegen als Blätter aus dem letzten PDF dazwischen.
 */
import { EditorView } from '@codemirror/view';
import type { Arbeit } from '../arbeit';
import { Editor, type Rufe } from '../editor/editor';
import type { Kontext } from '../editor/kontext';
import { seiteAn, type Seitenrufe } from '../editor/seiten';
import { setzeSuche } from '../editor/suche';
import type { Einstellungen } from '../fenster';
import { h } from './h';
import type { PdfAnsicht } from './pdf';

interface Stueck { datei: string; huelle: HTMLElement; ed: Editor; text: string }
export interface Rollenrufe {
  editor: Omit<Rufe, 'geaendert' | 'rand'>;
  kontext: Omit<Kontext, 'kapitel'>;
  seiten: (datei: string) => Seitenrufe;
  /** Die Schreibmarke ist in ein anderes Kapitel gewandert */
  gewechselt: (datei: string) => void;
  /** Bildlauf oder Seitenzahl haben sich geändert */
  sicht: () => void;
  beiblatt: (seite: number) => { titel: string; an: () => void };
}
/** Was gerade zu sehen ist */
export interface Sicht { datei: string; pos: number; seite: number; seiten: number }

export class Rolle {
  private stuecke = new Map<string, Stueck>();
  private beiblaetter = new Map<string, HTMLElement[]>();
  private jetzt = '';
  private aufSeiten = false;
  private einst?: Einstellungen;
  private such = '';
  private anker?: { e: HTMLElement; oben: number };
  /** Hält eine Stelle fest, solange darüber noch Seiten vermessen werden */
  private ziel?: { f: () => void; bis: number };
  private wacht: ResizeObserver;
  private pdf?: PdfAnsicht;
  private naehe: IntersectionObserver;

  constructor(readonly dom: HTMLElement, private a: Arbeit, private rufe: Rollenrufe) {
    this.wacht = new ResizeObserver(() => this.nachruecken());
    this.naehe = new IntersectionObserver((l) => l.forEach((x) => { const e = x.target as HTMLElement; if (x.isIntersecting) { e.dataset.nah = '1'; void this.zeichneBeiblatt(e); } else delete e.dataset.nah; }), { root: dom, rootMargin: '900px' });
    let uhr = 0;
    dom.addEventListener('scroll', () => { this.merkeAnker(); if (!uhr) uhr = requestAnimationFrame(() => { uhr = 0; this.rufe.sicht(); }); }, { passive: true });
    for (const n of ['wheel', 'pointerdown', 'keydown']) dom.addEventListener(n, () => { this.ziel = undefined; }, { passive: true, capture: true });
  }

  // ---------- Das Kapitel mit der Schreibmarke ----------
  get datei() { return this.jetzt; }
  private get stueck() { return this.stuecke.get(this.jetzt)!; }
  get view() { return this.stueck.ed.view; }
  viewVon(datei: string) { return this.stuecke.get(datei)?.ed.view; }
  private aktiviere(datei: string) {
    if (datei === this.jetzt || !this.stuecke.has(datei)) return;
    const alt = this.stuecke.get(this.jetzt);
    this.jetzt = datei;
    if (alt) {
      alt.huelle.classList.remove('aktiv');
      // Es gibt nur eine Auswahl in der ganzen Arbeit
      const { main, ranges } = alt.ed.view.state.selection;
      if (!main.empty || ranges.length > 1) alt.ed.view.dispatch({ selection: { anchor: main.head } });
    }
    this.stueck.huelle.classList.add('aktiv');
    this.rufe.gewechselt(datei);
  }

  // ---------- Kapitel anlegen und ordnen ----------
  private neu(datei: string): Stueck {
    const huelle = h('section', { class: 'kapitelblatt', 'data-datei': datei });
    const text = this.a.texte.get(datei) ?? '';
    const s: Stueck = { datei, huelle, text, ed: undefined as unknown as Editor };
    const e = this.rufe.editor;
    s.ed = new Editor(huelle, { ...this.rufe.kontext, kapitel: () => this.a.indexVon(datei) }, {
      ...e, geaendert: (t) => { s.text = t; this.a.setzeText(datei, t); },
      cursor: (v) => { if (datei === this.jetzt && this.stuecke.has(datei)) e.cursor(v); },
      dateien: (d, v) => { this.aktiviere(datei); e.dateien(d, v); },
      rand: (richtung) => this.weiter(datei, richtung),
    });
    huelle.addEventListener('focusin', () => this.aktiviere(datei));
    huelle.addEventListener('pointerdown', () => this.aktiviere(datei), true);
    if (this.einst) s.ed.stelle(this.einst);
    if (this.aufSeiten) s.ed.seiten(this.rufe.seiten(datei), () => this.neueSeitenzahl());
    s.ed.zeige(text, this.a.kopf.gemerkt.stellen[datei] ?? text.length);
    if (this.such) s.ed.view.dispatch({ effects: setzeSuche.of(this.such) });
    this.wacht.observe(huelle);
    return s;
  }
  /** Bringt die Rolle auf den Stand der Kapitelliste */
  zeichne() {
    const soll = this.a.kopf.kapitel.map((k) => k.datei);
    for (const [d, s] of this.stuecke) if (!soll.includes(d)) { this.wacht.unobserve(s.huelle); s.ed.view.destroy(); s.huelle.remove(); this.stuecke.delete(d); }
    for (const d of soll) if (!this.stuecke.has(d)) this.stuecke.set(d, this.neu(d));
    if (!this.stuecke.has(this.jetzt)) this.aktiviere(soll.includes(this.a.kopf.gemerkt.kapitel ?? '') ? this.a.kopf.gemerkt.kapitel! : soll[0]);
    const bei = (d: string) => (this.aufSeiten ? this.beiblaetter.get(d) ?? [] : []);
    const kinder = [...soll.flatMap((d) => [...bei(d), this.stuecke.get(d)!.huelle]), ...bei('')];
    const da = new Set<Element>(kinder);
    for (const k of [...this.dom.children]) if (!da.has(k)) k.remove();
    kinder.forEach((k, i) => { if (this.dom.children[i] !== k) this.dom.insertBefore(k, this.dom.children[i] ?? null); });
    soll.forEach((d) => this.stuecke.get(d)!.huelle.classList.toggle('letztes', d === soll.at(-1)));
    this.nachruecken();
  }
  /** Übernimmt Texte, die außerhalb eines Editors geändert wurden */
  gleicheAb() { for (const s of this.stuecke.values()) { const t = this.a.texte.get(s.datei); if (t !== undefined && t !== s.text) { s.text = t; s.ed.gleiche(t); } } }

  // ---------- Bewegen ----------
  /** Pfeiltasten laufen über die Kapitelgrenze */
  private weiter(datei: string, richtung: 1 | -1): boolean {
    const n = this.a.kopf.kapitel[this.a.indexVon(datei) + richtung]?.datei, s = n && this.stuecke.get(n);
    if (!s) return false;
    this.aktiviere(s.datei);
    s.ed.view.focus();
    s.ed.view.dispatch({ selection: { anchor: richtung > 0 ? Rolle.titelanfang(s.text) : s.text.length }, scrollIntoView: true });
    return true;
  }
  static titelanfang(t: string) { return /^\\(?:chapter|addchap)\*?\{/.exec(t)?.[0].length ?? 0; }
  springe(datei: string, pos: number, wahl?: { bis?: number; ohneFokus?: boolean }) {
    this.aktiviere(datei);
    const v = this.view, l = v.state.doc.length, p = Math.min(pos, l);
    v.dispatch({ selection: { anchor: p, head: Math.min(wahl?.bis ?? p, l) } });
    this.halte(() => { if (v.dom.isConnected) v.dispatch({ effects: EditorView.scrollIntoView(Math.min(p, v.state.doc.length), { y: 'center' }) }); });
    if (!wahl?.ohneFokus) v.focus();
  }
  /** Rollt an den Anfang eines Kapitels */
  zumKapitel(datei: string) {
    const { huelle, ed, text } = this.stuecke.get(datei)!;
    this.aktiviere(datei);
    ed.view.dispatch({ selection: { anchor: text.indexOf('}') < 0 ? 0 : this.titelende(text) } });
    this.halte(() => { this.dom.scrollTop = huelle.offsetTop - (this.aufSeiten ? 22 : 0); });
  }
  private titelende(t: string) { const z = /^\\(?:chapter|addchap)\*?\{.*\}/.exec(t)?.[0]; return z ? z.length - 1 : 0; }
  private halte(f: () => void) { this.ziel = { f, bis: performance.now() + 1500 }; f(); }

  // ---------- Bildlauf ruhig halten ----------
  private merkeAnker() {
    const y = this.dom.scrollTop, k = [...this.dom.children] as HTMLElement[];
    const e = k.find((x) => x.offsetTop + x.offsetHeight > y) ?? k.at(-1);
    this.anker = e && { e, oben: e.offsetTop };
  }
  /** Wird weiter oben etwas höher oder kommt ein Blatt dazu, bleibt der sichtbare Text stehen */
  private nachruecken() {
    if (!this.dom.clientHeight) return;
    if (this.ziel && performance.now() < this.ziel.bis) this.ziel.f();
    else if (this.anker?.e.isConnected) { const d = this.anker.e.offsetTop - this.anker.oben; if (Math.abs(d) > 0.5) this.dom.scrollTop += d; }
    this.merkeAnker();
    this.rufe.sicht();
  }
  /** Führt eine Änderung der Blattgröße aus und bleibt an derselben Stelle */
  beiGroesse(f: () => void) {
    const e = this.anker?.e, teil = e?.offsetHeight ? (this.dom.scrollTop - e.offsetTop) / e.offsetHeight : 0;
    f();
    if (e && !this.ziel) this.halte(() => { if (e.isConnected) this.dom.scrollTop = e.offsetTop + teil * e.offsetHeight; });
  }
  private kopfSichtbar(): boolean {
    const r = this.dom.getBoundingClientRect(), c = this.view.coordsAtPos(this.view.state.selection.main.head);
    return !!c && c.bottom > r.top && c.top < r.bottom;
  }
  sicht(): Sicht {
    const r = this.dom.getBoundingClientRect(), y = r.top + r.height * 0.4, v = this.view, hier = this.kopfSichtbar();
    const kinder = [...this.dom.children] as HTMLElement[];
    const e = hier ? this.stueck.huelle : kinder.findLast((x) => x.getBoundingClientRect().top <= y) ?? kinder[0];
    let seite = 0, seiten = 0;
    for (const k of kinder) {
      const s = this.stuecke.get(k.dataset.datei ?? '');
      if (k === e) seite = seiten + (!s ? 1 : hier ? seiteAn(v.state, v.state.selection.main.head)?.[0] ?? 1 : [...k.querySelectorAll('.sw-luecke')].filter((x) => x.getBoundingClientRect().top <= y).length + 1);
      seiten += s ? seiteAn(s.ed.view.state, 0)?.[1] ?? 0 : 1;
    }
    const nach = kinder.slice(kinder.indexOf(e)).find((x) => x.dataset.datei) ?? kinder.findLast((x) => x.dataset.datei)!;
    const datei = nach.dataset.datei!, w = this.stuecke.get(datei)!.ed.view;
    const pos = hier ? v.state.selection.main.head : nach === e ? w.posAtCoords({ x: w.contentDOM.getBoundingClientRect().left + w.contentDOM.offsetWidth / 2, y }, false) : 0;
    return { datei, pos, seite, seiten };
  }

  // ---------- Für alle Kapitel ----------
  /** Seiten je Kapitel, soweit schon vermessen */
  seitenVon(datei: string): number | undefined { const s = this.stuecke.get(datei); return s && seiteAn(s.ed.view.state, 0)?.[1]; }
  private neueSeitenzahl = () => { this.rufe.sicht(); };
  seiten(an: boolean) {
    this.aufSeiten = an;
    for (const s of this.stuecke.values()) s.ed.seiten(an ? this.rufe.seiten(s.datei) : undefined, () => this.neueSeitenzahl());
    if (this.stuecke.size) this.zeichne();
  }
  vermesse() { for (const s of this.stuecke.values()) s.ed.vermesse(); }
  auffrischen(ausser?: string) { for (const s of this.stuecke.values()) if (s.datei !== ausser) s.ed.auffrischen(); }
  stelle(e: Einstellungen) { this.einst = e; for (const s of this.stuecke.values()) s.ed.stelle(e); }
  suche(such: string) { this.such = such; for (const s of this.stuecke.values()) s.ed.view.dispatch({ effects: setzeSuche.of(such) }); }

  // ---------- Blätter, die beim Setzen entstehen ----------
  /** bereiche: erste und letzte PDF-Seite je Kapitel */
  setzePdf(pdf: PdfAnsicht, stellen: { datei: string; seite: number }[]) {
    this.pdf = pdf;
    // TeX schreibt die erste Zeile eines Kapitels noch der Seite davor zu. Eine Seite gehört deshalb dem Kapitel, von dem das meiste darauf steht.
    const anteil = new Map<number, Map<string, number>>(), b = new Map<string, [number, number]>();
    for (const s of stellen) { const d = s.datei.replace('kapitel/', ''); if (!this.stuecke.has(d)) continue; const x = anteil.get(s.seite) ?? new Map<string, number>(); x.set(d, (x.get(d) ?? 0) + 1); anteil.set(s.seite, x); }
    for (const [n, x] of anteil) { const d = [...x].sort((p, q) => q[1] - p[1])[0][0], y = b.get(d); b.set(d, y ? [Math.min(y[0], n), Math.max(y[1], n)] : [n, n]); }
    if (!b.size) return;
    const alt = [...this.beiblaetter.values()].flat(), neu = new Map<string, HTMLElement[]>();
    let i = 0;
    for (let n = 1; n <= pdf.anzahl; n++) {
      if ([...b.values()].some(([von, bis]) => n >= von && n <= bis)) continue;
      const vor = [...b].filter(([, [von]]) => von > n).sort((x, y) => x[1][0] - y[1][0])[0]?.[0] ?? '';
      const { titel, an } = this.rufe.beiblatt(n);
      const e = alt[i++] ?? h('div', { class: 'beiblatt' });
      e.dataset.seite = String(n); e.title = titel; e.ondblclick = an; e.dataset.alt = '1';
      if (!neu.has(vor)) neu.set(vor, []);
      neu.get(vor)!.push(e);
      this.naehe.observe(e);
    }
    for (const e of alt.slice(i)) this.naehe.unobserve(e);
    this.beiblaetter = neu;
    this.zeichne();
    for (const e of alt.slice(0, i)) if (e.dataset.nah) void this.zeichneBeiblatt(e);
  }
  private async zeichneBeiblatt(e: HTMLElement) {
    const b = e.clientWidth;
    if (!b || !this.pdf || (!e.dataset.alt && e.dataset.breite === String(b))) return;
    delete e.dataset.alt; e.dataset.breite = String(b);
    const c = await this.pdf.bild(Number(e.dataset.seite), b).catch(() => undefined);
    if (c) e.replaceChildren(c); else e.dataset.alt = '1';
  }
  frischeBeiblaetter() { for (const e of [...this.beiblaetter.values()].flat()) if (e.dataset.nah) void this.zeichneBeiblatt(e); }
}
