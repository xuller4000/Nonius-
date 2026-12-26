/** PDF-Ansicht für die eigene Arbeit und für Quellen */
import * as pdfjs from 'pdfjs-dist';
import arbeiter from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { h, icon } from './h';

pdfjs.GlobalWorkerOptions.workerSrc = arbeiter;
const basis = new URL('pdf/', document.baseURI).href;
export const oeffnePdf = (daten: Uint8Array) =>
  pdfjs.getDocument({ data: daten.slice(), cMapUrl: `${basis}cmaps/`, cMapPacked: true, standardFontDataUrl: `${basis}standard_fonts/`, wasmUrl: `${basis}wasm/` }).promise;
type Doc = Awaited<ReturnType<typeof oeffnePdf>>;

/** Erste Seite als Bild, für PDF-Grafiken im Text */
export async function pdfBild(daten: Uint8Array, breite: number): Promise<HTMLCanvasElement> {
  const d = await oeffnePdf(daten);
  const s = await d.getPage(1);
  const v = s.getViewport({ scale: breite / s.getViewport({ scale: 1 }).width });
  const c = h('canvas', { width: Math.round(v.width), height: Math.round(v.height) });
  await s.render({ canvas: c, viewport: v }).promise;
  return c;
}
export async function seitenTexte(daten: Uint8Array): Promise<{ texte: string[]; etiketten: string[] | null; titel: string }> {
  const d = await oeffnePdf(daten);
  const texte: string[] = [];
  for (let i = 1; i <= d.numPages; i++) {
    const t = await (await d.getPage(i)).getTextContent();
    let s = '';
    for (const x of t.items) if ('str' in x) s += x.str + (x.hasEOL ? '\n' : '');
    // Silbentrennung am Zeilenende aufheben
    texte.push(s.replace(/(\p{Ll})-\n(\p{Ll})/gu, '$1$2').replace(/\s+/g, ' '));
  }
  const meta = await d.getMetadata().catch(() => undefined);
  const etiketten = await d.getPageLabels().catch(() => null);
  void d.loadingTask.destroy();
  return { texte, etiketten, titel: String((meta?.info as { Title?: string } | undefined)?.Title ?? '') };
}

interface Seite { nr: number; e: HTMLElement; b: number; h: number; stand: number; text?: HTMLElement; marken: HTMLElement }

export class PdfAnsicht {
  readonly dom: HTMLElement;
  private rolle = h('div', { class: 'pdf-rolle', tabindex: '0' });
  private seiten: Seite[] = [];
  private doc?: Doc;
  private stand = 0;
  zoom = 1;
  private sicht: IntersectionObserver;
  private anzeige = h('span', { class: 'pdf-seite' });
  private marke?: { seite: number; text: string };
  beiDoppelklick?: (seite: number, y: number) => void;
  beiAuswahl?: (text: string, seite: number, r: DOMRect) => void;

  constructor(leer: Node, knoepfe: Node[] = []) {
    const z = (zeichen: string, t: string, f: () => void) => h('button', { type: 'button', title: t, onclick: f }, icon(zeichen, 16));
    this.dom = h('div', { class: 'pdf' }, this.rolle, h('div', { class: 'pdf-leiste' }, this.anzeige, z('minus', 'Kleiner', () => this.zoome(1 / 1.15)), z('plus', 'Größer', () => this.zoome(1.15)), ...knoepfe));
    this.rolle.append(h('div', { class: 'pdf-leer' }, leer));
    this.sicht = new IntersectionObserver((es) => es.forEach((e) => { const s = this.seiten.find((x) => x.e === e.target); if (s && e.isIntersecting) void this.zeichne(s); }), { root: this.rolle, rootMargin: '600px' });
    this.rolle.addEventListener('scroll', () => this.zaehle(), { passive: true });
    this.rolle.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); this.zoome(Math.exp(-e.deltaY / 200)); } }, { passive: false });
    let breite = 0;
    new ResizeObserver(() => { const b = this.rolle.clientWidth; if (b && Math.abs(b - breite) > 2) { breite = b; this.ordne(); } }).observe(this.rolle);
    this.rolle.addEventListener('mouseup', () => {
      const s = getSelection();
      const t = s?.toString().trim();
      if (!s || !t || !this.beiAuswahl || !this.rolle.contains(s.anchorNode)) return;
      const p = this.seiten.find((x) => x.e.contains(s.getRangeAt(0).startContainer));
      if (p) this.beiAuswahl(t.replace(/\s+/g, ' '), p.nr, s.getRangeAt(0).getBoundingClientRect());
    });
  }
  /** Eine Seite als Bild in der gewünschten Breite */
  async bild(nr: number, breite: number): Promise<HTMLCanvasElement | undefined> {
    const seite = await this.doc?.getPage(nr);
    if (!seite) return undefined;
    const v = seite.getViewport({ scale: (breite / seite.getViewport({ scale: 1 }).width) * Math.min(3, devicePixelRatio) }), c = h('canvas', { width: Math.floor(v.width), height: Math.floor(v.height) });
    await seite.render({ canvas: c, viewport: v }).promise;
    return c;
  }
  get anzahl() { return this.seiten.length; }

  async lade(daten: Uint8Array | undefined) {
    const nr = ++this.stand;
    if (!daten) { this.leere(); return; }
    const doc = await oeffnePdf(daten);
    if (nr !== this.stand) return;
    const alt = this.doc;
    const masse = await Promise.all(Array.from({ length: doc.numPages }, async (_, i) => (await doc.getPage(i + 1)).getViewport({ scale: 1 })));
    if (nr !== this.stand) return;
    this.doc = doc;
    this.rolle.querySelector('.pdf-leer')?.remove();
    // Alte Seiten bleiben stehen, bis die neuen gezeichnet sind: kein Flackern beim Aktualisieren
    while (this.seiten.length > masse.length) { const s = this.seiten.pop()!; this.sicht.unobserve(s.e); s.e.remove(); }
    masse.forEach((m, i) => {
      let s = this.seiten[i];
      if (!s) {
        const marken = h('div', { class: 'pdf-marken' });
        s = { nr: i + 1, e: h('div', { class: 'pdf-blatt' }, marken), b: 0, h: 0, stand: -1, marken };
        s.e.addEventListener('dblclick', (e) => this.beiDoppelklick?.(s.nr, (e.clientY - s.e.getBoundingClientRect().top) / this.skala(s)));
        this.seiten.push(s);
        this.rolle.append(s.e);
      }
      s.b = m.width; s.h = m.height; s.stand = -1;
    });
    this.ordne();
    if (alt) void alt.loadingTask.destroy();
  }
  private leere() { this.seiten.forEach((s) => s.e.remove()); this.seiten = []; this.doc = undefined; }
  private skala(s: Seite) { return (Math.max(200, this.rolle.clientWidth - 40) / s.b) * this.zoom; }
  private zoome(f: number) { this.zoom = Math.max(0.4, Math.min(5, this.zoom * f)); this.ordne(); }
  private ordne() {
    if (!this.seiten.length || !this.rolle.clientWidth) return;
    const oben = this.rolle.scrollTop, hoehe = this.rolle.scrollHeight;
    for (const s of this.seiten) { const k = this.skala(s); s.e.style.width = `${s.b * k}px`; s.e.style.height = `${s.h * k}px`; s.stand = -1; this.sicht.unobserve(s.e); this.sicht.observe(s.e); }
    if (hoehe > this.rolle.clientHeight) this.rolle.scrollTop = (oben / hoehe) * this.rolle.scrollHeight;
    this.zaehle();
  }
  private zaehle() {
    const m = this.rolle.getBoundingClientRect().top + this.rolle.clientHeight / 3;
    const s = this.seiten.findLast((x) => x.e.getBoundingClientRect().top <= m) ?? this.seiten[0];
    this.anzeige.textContent = s ? `${s.nr} / ${this.seiten.length}` : '';
  }
  private async zeichne(s: Seite) {
    if (!this.doc || s.stand === this.stand) return;
    const nr = this.stand;
    s.stand = nr;
    const seite = await this.doc.getPage(s.nr);
    const k = this.skala(s);
    const v = seite.getViewport({ scale: k });
    const dpr = Math.min(3, devicePixelRatio);
    const c = h('canvas', { width: Math.floor(v.width * dpr), height: Math.floor(v.height * dpr) });
    try { await seite.render({ canvas: c, viewport: v, transform: [dpr, 0, 0, dpr, 0, 0] }).promise; } catch { if (s.stand === nr) s.stand = -1; return; }
    if (nr !== this.stand) return;
    s.e.querySelector('canvas')?.remove();
    s.e.prepend(c);
    const t = h('div', { class: 'textLayer' });
    t.style.setProperty('--total-scale-factor', String(k));
    t.style.setProperty('--scale-factor', String(k));
    await new pdfjs.TextLayer({ textContentSource: seite.streamTextContent(), container: t, viewport: v }).render();
    if (nr !== this.stand) return;
    s.text?.remove();
    s.text = t;
    s.e.append(t);
    if (this.marke?.seite === s.nr) this.markiere(s);
  }
  /** y in Punkt von oben */
  geheZu(nr: number, y = 0, blitz = false) {
    const s = this.seiten[Math.max(0, Math.min(nr, this.seiten.length) - 1)];
    if (!s) return;
    const ziel = s.e.offsetTop + y * this.skala(s) - (y ? this.rolle.clientHeight * 0.35 : 14);
    this.rolle.scrollTo({ top: ziel, behavior: Math.abs(ziel - this.rolle.scrollTop) < 2500 ? 'smooth' : 'instant' });
    if (blitz) {
      const b = h('div', { class: 'pdf-blitz' });
      b.style.top = `${y * this.skala(s) - 14}px`;
      s.e.append(b);
      setTimeout(() => b.remove(), 1600);
    }
  }
  hebeHervor(seite: number, text: string) {
    this.seiten.forEach((s) => s.marken.replaceChildren());
    this.marke = text ? { seite, text } : undefined;
    this.geheZu(seite);
    const s = this.seiten[seite - 1];
    if (s?.text) this.markiere(s);
  }
  private markiere(s: Seite) {
    if (!s.text || !this.marke) return;
    // Text über Elementgrenzen hinweg suchen, Leerraum und Trennstriche ignorieren
    const weg = (c: string) => /[\s\u00ad-]/.test(c);
    const knoten: { n: Text; i: number }[] = [];
    let alles = '';
    const w = document.createTreeWalker(s.text, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) [...n.data].forEach((c, i) => { if (!weg(c)) { alles += c.toLowerCase().slice(0, 1); knoten.push({ n, i }); } });
    const q = [...this.marke.text.toLowerCase()].filter((c) => !weg(c)).join('');
    const p = alles.indexOf(q);
    if (p < 0 || !q) return;
    const r = document.createRange();
    r.setStart(knoten[p].n, knoten[p].i);
    const e = knoten[p + q.length - 1];
    r.setEnd(e.n, e.i + 1);
    const o = s.e.getBoundingClientRect();
    s.marken.replaceChildren(...[...r.getClientRects()].filter((x) => x.width > 1).map((x) => { const m = h('i'); m.style.cssText = `left:${x.left - o.left}px;top:${x.top - o.top}px;width:${x.width}px;height:${x.height}px`; return m; }));
    const erste = s.marken.firstElementChild as HTMLElement | null;
    if (erste) this.rolle.scrollTo({ top: s.e.offsetTop + erste.offsetTop - this.rolle.clientHeight * 0.35, behavior: 'smooth' });
  }
}
