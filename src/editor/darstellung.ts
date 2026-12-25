/** Ruhiger Text: blendet LaTeX aus und zeigt, was gemeint ist. Der Quelltext selbst bleibt unangetastet. */
import { EditorSelection, StateEffect, StateField, type EditorState, type Range, type Extension } from '@codemirror/state';
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view';
import katex from 'katex';
import { AUF, findeBloecke, wertAn } from '../dokument/format';
import { jahr, kurz, zusatz } from '../literatur/bib';
import { maskiere } from './einfuegen';
import type { Ergebnis } from '../rechnen/auswerten';
import { ANZEIGEN, type Anzeige } from '../rechnen/baum';
import { einheitText } from '../rechnen/einheiten';
import { wertAnzeige, zeileTex } from '../rechnen/satz';
import { farbwahl, h, HELL, icon, menue } from '../ui/h';
import { ergebnisVon, kontext, neuerStand, type Kontext } from './kontext';
import { zeichne } from './kurve';
import { css, kern, klartext, lies } from './zeichen';
import { liesTabelle, schreibTabelle, type Tabelle } from './tabelle';
import { fuelle, machZelle, mitFarbe, roh, zellenfarbe } from './zelle';

export const tex = (t: string, block = false): HTMLElement => {
  const e = h('span', { class: 'formel' });
  try { katex.render(t, e, { displayMode: block, throwOnError: true, strict: false, output: 'html' }); } catch (f) {
    e.className = 'formel kaputt';
    e.textContent = t.trim() || 'Leere Formel';
    e.title = (f as Error).message.replace(/^KaTeX parse error: /, '');
  }
  return e;
};
/** Setzt den Cursor an die Stelle eines Bausteins und macht damit den Quelltext sichtbar */
const oeffne = (v: EditorView, dom: Element, plus = 0) => { const p = v.posAtDOM(dom); v.dispatch({ selection: { anchor: Math.min(p + plus, v.state.doc.length) }, scrollIntoView: true }); v.focus(); };

class Baustein extends WidgetType {
  constructor(readonly id: string, readonly bau: (v: EditorView, dom: () => HTMLElement) => HTMLElement, readonly eigen = false) { super(); }
  eq(o: Baustein) { return o.id === this.id; }
  toDOM(v: EditorView) { const e: HTMLElement = this.bau(v, () => e); return e; }
  ignoreEvent() { return this.eigen; }
}

class TabellenBaustein extends WidgetType {
  constructor(readonly quelle: string, readonly t: Tabelle, readonly nr: string) { super(); }
  eq(o: TabellenBaustein) { return o.quelle === this.quelle && o.nr === this.nr; }
  ignoreEvent() { return true; }
  /** Während des Tippens in einer Zelle bleibt das Feld stehen, damit der Cursor nicht springt */
  updateDOM(dom: HTMLElement) {
    if (!dom.classList.contains('tabelle-block') || dom.dataset.stand !== this.quelle) return false;
    dom.querySelector('.nr')!.textContent = `Tabelle ${this.nr}`;
    return true;
  }
  toDOM(v: EditorView) {
    let quelle = this.quelle;
    const t: Tabelle = structuredClone(this.t);
    const grund = v.state.facet(kontext).arbeit.kopf.gestaltung.groesse;
    const uebernimm = () => {
      const neu = schreibTabelle(t);
      if (neu === quelle) return;
      const von = v.posAtDOM(dom);
      if (v.state.sliceDoc(von, von + quelle.length) !== quelle) return;
      const alt = quelle.length;
      quelle = neu;
      dom.dataset.stand = neu;
      v.dispatch({ changes: { from: von, to: von + alt, insert: neu } });
    };
    const zeichneGitter = (fokus?: [number, number]) => {
      gitter.className = t.stil;
      gitter.style.setProperty('--kopf', t.farbe ? `#${t.farbe}` : 'transparent');
      gitter.classList.toggle('kopf-farbig', !!t.farbe);
      gitter.replaceChildren(...t.zeilen.map((z, i) => h('tr', {}, z.map((w, j) => {
        const c = h(i === 0 ? 'th' : 'td', { contenteditable: 'plaintext-only', spellcheck: 'true' });
        fuelle(c, w, grund);
        machZelle(c, grund, () => t.zeilen[i][j], (r) => { t.zeilen[i][j] = r; uebernimm(); });
        c.addEventListener('input', () => { t.zeilen[i][j] = roh(c, t.zeilen[i][j]); uebernimm(); });
        c.addEventListener('keydown', (e) => {
          const geh = (a: number, b: number) => { e.preventDefault(); (gitter.rows[a]?.cells[b] as HTMLElement | undefined)?.focus(); };
          if (e.key === 'Tab') {
            if (!e.shiftKey && i === t.zeilen.length - 1 && j === z.length - 1) { e.preventDefault(); t.zeilen.push(z.map(() => '')); uebernimm(); zeichneGitter([i + 1, 0]); } else if (e.shiftKey ? i + j > 0 : true) { const n = i * z.length + j + (e.shiftKey ? -1 : 1); geh(Math.floor(n / z.length), n % z.length); }
          } else if (e.key === 'Enter' || e.key === 'ArrowDown') geh(i + 1, j);
          else if (e.key === 'ArrowUp') geh(i - 1, j);
          else if (e.key === 'Escape') oeffne(v, dom, quelle.length);
        });
        c.addEventListener('contextmenu', (e) => {
          e.preventDefault(); e.stopPropagation();
          const tu = (f: () => void) => () => { f(); uebernimm(); zeichneGitter(); };
          menue({ x: e.clientX, y: e.clientY }, [
            { text: 'Zeile darüber', an: tu(() => t.zeilen.splice(i, 0, z.map(() => ''))) }, { text: 'Zeile darunter', an: tu(() => t.zeilen.splice(i + 1, 0, z.map(() => ''))) },
            { text: 'Spalte links', an: tu(() => { t.zeilen.forEach((r) => r.splice(j, 0, '')); t.spalten.splice(j, 0, 'l'); }) }, { text: 'Spalte rechts', an: tu(() => { t.zeilen.forEach((r) => r.splice(j + 1, 0, '')); t.spalten.splice(j + 1, 0, 'l'); }) }, '-',
            ...(['l', 'c', 'r'] as const).map((a) => ({ text: { l: 'Linksbündig', c: 'Zentriert', r: 'Rechtsbündig' }[a], gewaehlt: t.spalten[j] === a, an: tu(() => { t.spalten[j] = a; }) })), '-',
            { text: 'Zelle färben …', an: () => farbwahl(c, zellenfarbe(t.zeilen[i][j]), HELL, 'Keine Farbe', (f) => { t.zeilen[i][j] = mitFarbe(t.zeilen[i][j], f); uebernimm(); zeichneGitter(); }) }, '-',
            { text: 'Zeile löschen', rot: true, aus: t.zeilen.length < 2, an: tu(() => t.zeilen.splice(i, 1)) }, { text: 'Spalte löschen', rot: true, aus: z.length < 2, an: tu(() => { t.zeilen.forEach((r) => r.splice(j, 1)); t.spalten.splice(j, 1); }) },
          ]);
        });
        c.style.textAlign = { l: 'left', c: 'center', r: 'right' }[t.spalten[j] as 'l'] ?? 'left';
        return c;
      }))));
      if (fokus) (gitter.rows[fokus[0]].cells[fokus[1]] as HTMLElement).focus();
    };
    const gitter = h('table');
    const titel = h('span', { class: 'untertitel', contenteditable: 'plaintext-only', 'data-platz': 'Beschriftung' }, t.titel);
    titel.addEventListener('input', () => { t.titel = titel.textContent ?? ''; uebernimm(); });
    titel.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
    const mach = (zeichen: string, was: string, f: () => void) => h('button', { type: 'button', title: was, onclick: f }, icon(zeichen, 15));
    const dom: HTMLElement = h('div', { class: 'tabelle-block baustein' },
      h('div', { class: 'baustein-titel' }, h('b', { class: 'nr' }, `Tabelle ${this.nr}`), titel),
      h('div', { class: 'tabelle-rahmen' }, gitter,
        h('div', { class: 'plus-rechts' }, mach('plus', 'Spalte anfügen', () => { t.zeilen.forEach((r) => r.push('')); t.spalten.push('l'); uebernimm(); zeichneGitter([0, t.spalten.length - 1]); })),
        h('div', { class: 'plus-unten' }, mach('plus', 'Zeile anfügen', () => { t.zeilen.push(t.zeilen[0].map(() => '')); uebernimm(); zeichneGitter([t.zeilen.length - 1, 0]); }))),
      h('div', { class: 'baustein-knoepfe' }, mach('mehr', 'Mehr', () => menue(dom.querySelector('.baustein-knoepfe')!, [
        { ueber: 'Tabellenstil' },
        ...([['linien', 'Feine Linien'], ['gitter', 'Gitter'], ['streifen', 'Streifen'], ['schlicht', 'Ohne Linien']] as const).map(([x, n]) => ({ text: n, gewaehlt: t.stil === x, an: () => { t.stil = x; uebernimm(); zeichneGitter(); } })), '-',
        { text: 'Kopfzeile färben …', an: () => farbwahl(dom.querySelector('.baustein-knoepfe')!, t.farbe, HELL, 'Keine Farbe', (f) => { t.farbe = f; uebernimm(); zeichneGitter(); }) }, '-',
        { text: 'LaTeX zeigen', zeichen: 'text', an: () => oeffne(v, dom, 1) }, '-',
        { text: 'Tabelle löschen', zeichen: 'papierkorb', rot: true, an: () => { const p = v.posAtDOM(dom); v.dispatch({ changes: { from: p, to: p + quelle.length } }); } }]))));
    dom.dataset.stand = quelle;
    zeichneGitter();
    return dom;
  }
}

class BildBaustein extends WidgetType {
  constructor(readonly quelle: string, readonly d: { datei: string; breite: number; titel: string }, readonly nr: string, readonly k: Kontext, readonly fassung: number) { super(); }
  eq(o: BildBaustein) { return o.quelle === this.quelle && o.nr === this.nr && o.fassung === this.fassung; }
  ignoreEvent() { return true; }
  updateDOM(dom: HTMLElement) {
    if (!dom.classList.contains('bild-block') || dom.dataset.stand !== this.quelle || dom.dataset.fassung !== String(this.fassung)) return false;
    dom.querySelector('.nr')!.textContent = `Abbildung ${this.nr}`;
    return true;
  }
  toDOM(v: EditorView) {
    let quelle = this.quelle;
    const d = { ...this.d };
    const uebernimm = () => {
      const neu = quelle.replace(/(\\includegraphics\[)width=[\d.]+(\\(?:line|text)width)/, `$1width=${d.breite.toFixed(2)}$2`).replace(/\\caption\{((?:[^{}]|\{[^{}]*\})*)\}/, () => `\\caption{${d.titel}}`);
      if (neu === quelle) return;
      const von = v.posAtDOM(dom);
      if (v.state.sliceDoc(von, von + quelle.length) !== quelle) return;
      const alt = quelle.length;
      quelle = neu; dom.dataset.stand = neu;
      v.dispatch({ changes: { from: von, to: von + alt, insert: neu } });
    };
    const bild = h('div', { class: 'bild' });
    bild.style.width = `${d.breite * 100}%`;
    void this.k.arbeit.bild(d.datei).then(async (u) => {
      if (/\.pdf$/i.test(d.datei)) { const { pdfBild } = await import('../ui/pdf'); bild.append(await pdfBild(await window.nonius.lies(`bilder/${d.datei}`), 900)); } else bild.append(h('img', { src: u, alt: d.titel }));
      v.requestMeasure();
    }).catch(() => bild.append(h('div', { class: 'fehlt' }, icon('warnung'), `Das Bild ${d.datei} fehlt.`)));
    const griff = h('div', { class: 'griff', title: 'Größe ziehen' });
    griff.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      griff.setPointerCapture(e.pointerId);
      const ganz = dom.clientWidth, start = e.clientX, b0 = d.breite;
      griff.onpointermove = (m) => { d.breite = Math.max(0.15, Math.min(1, b0 + ((m.clientX - start) * 2) / ganz)); bild.style.width = `${d.breite * 100}%`; };
      griff.onpointerup = () => { griff.onpointermove = griff.onpointerup = null; uebernimm(); v.requestMeasure(); };
    });
    bild.append(griff);
    const titel = h('span', { class: 'untertitel', contenteditable: 'plaintext-only', 'data-platz': 'Bildunterschrift' }, d.titel);
    titel.addEventListener('input', () => { d.titel = titel.textContent ?? ''; uebernimm(); });
    titel.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); oeffne(v, dom, quelle.length + 1); } });
    const dom: HTMLElement = h('div', { class: 'bild-block baustein' }, bild, h('div', { class: 'baustein-titel' }, h('b', { class: 'nr' }, `Abbildung ${this.nr}`), titel),
      h('div', { class: 'baustein-knoepfe' }, h('button', { type: 'button', title: 'Mehr', onclick: () => menue(dom.querySelector('.baustein-knoepfe')!, [
        ...[0.4, 0.6, 0.8, 1].map((b) => ({ text: `${b * 100} % breit`, gewaehlt: Math.abs(d.breite - b) < 0.01, an: () => { d.breite = b; bild.style.width = `${b * 100}%`; uebernimm(); } })), '-' as const,
        { text: 'LaTeX zeigen', zeichen: 'text', an: () => oeffne(v, dom, 1) }, '-' as const,
        { text: 'Bild entfernen', zeichen: 'papierkorb', rot: true, an: () => { const p = v.posAtDOM(dom); v.dispatch({ changes: { from: p, to: p + quelle.length } }); } }]) }, icon('mehr', 15))));
    dom.dataset.stand = quelle;
    dom.dataset.fassung = String(this.fassung);
    return dom;
  }
}

const ANZEIGE_TEXT: Record<Anzeige, string> = { verborgen: 'Verborgen', ergebnis: 'Nur Ergebnis', formel: 'Formel', rechengang: 'Rechengang' };
/** Hängt „| formel“ an eine Rechenzeile an oder tauscht es */
export function setzeAnzeige(v: EditorView, zeile: { from: number; to: number; text: string }, a: Anzeige) {
  const rest = zeile.text.replace(/\s*\|\s*(verborgen|ergebnis|formel|rechengang)\s*$/i, '');
  v.dispatch({ changes: { from: zeile.from + rest.length, to: zeile.to, insert: ` | ${a}` } });
}
function zeilenmenue(v: EditorView, dom: Element, e: Ergebnis) {
  const z = v.state.doc.lineAt(v.posAtDOM(dom));
  const nurZahl = e.eingabe || e.typ === 'nachweis';
  menue(dom, [
    { ueber: 'Im PDF zeigen' },
    ...ANZEIGEN.map((a) => ({ text: ANZEIGE_TEXT[a], gewaehlt: e.anzeige === a, aus: nurZahl && a === 'formel' && e.typ !== 'nachweis', an: () => setzeAnzeige(v, z, a) })), '-',
    { text: 'Zeile löschen', rot: true, an: () => v.dispatch({ changes: { from: z.from, to: Math.min(z.to + 1, v.state.doc.length) } }) },
  ]);
}

function gesetzteZeile(e: Ergebnis): HTMLElement {
  const t = zeileTex(e, 'schirm', e.anzeige === 'verborgen' ? 'formel' : e.anzeige);
  if (!t) return h('span', {}, e.quelltext);
  const teile = t.schritte.map((s, i) => h('span', { class: `schritt ${i === t.schritte.length - 1 && i > 0 ? 'ergebnis' : ''}` }, tex((t.links || i > 0 ? '=\\;' : '') + `\\displaystyle ${s}`)));
  return h('span', { class: 'gesetzt' }, t.links ? tex(`\\displaystyle ${t.links}\\;`) : undefined, teile);
}
const ergebnisText = (e: Ergebnis) => (e.wert && (e.typ === 'groesse' || e.typ === 'ausdruck') ? `= ${wertAnzeige(e.wert, e.einheit)}` : '');

const KURZ: Record<string, string> = { Abbildung: 'Abb.', Tabelle: 'Tab.', Gleichung: 'Gl.', Kapitel: 'Kap.', Abschnitt: 'Abschn.', Unterabschnitt: 'Abschn.' };
const INLINE = /\\((?:text)?cite|autoref|pageref|nameref|ref|eqref|wert|label|footnote|notiz|href)\*?((?:\[[^\]]*\])*)\{((?:[^{}]|\{[^{}]*\})*)\}|(?<!\\)\$((?:[^$\\]|\\.)+)\$|\\([%&#_$]|\^\{\})|(?<!\\)%.*$|(~)/g;
const ABSATZ = /^\\(chapter|addchap|section|subsection|subsubsection)(\*?)\{(.*)\}\s*$/;

/** Umgebungen, die als Ganzes dargestellt werden */
const UMGEBUNG = /^\\begin\{(figure|table|equation\*?|align\*?|gather\*?)\}(?:\[[^\]]*\])?[\s\S]*?^\\end\{\1\}|^\\\[[\s\S]*?\\\]$/gm;

function baue(state: EditorState): { deko: DecorationSet; atom: DecorationSet } {
  const k = state.facet(kontext);
  const text = state.doc.toString();
  const deko: Range<Decoration>[] = [];
  const atom: Range<Decoration>[] = [];
  const kap = k.kapitel();
  const a = k.arbeit;
  const { main } = state.selection;
  const beruehrt = (von: number, bis: number) => main.from <= bis && main.to >= von;
  const ersetze = (von: number, bis: number, w?: WidgetType, block = false) => { const d = Decoration.replace({ widget: w, block }).range(von, bis); deko.push(d); atom.push(d); };
  /** Bereiche, in denen keine Zeichenformate gesucht werden */
  const gesperrt: [number, number][] = [];
  const grund = a.kopf.gestaltung.groesse;
  const nr = (marke: string | undefined, art: string, pos: number) => a.ziele.find((z) => (marke ? z.marke === marke : z.kapitel === kap && z.pos === pos && z.art === art))?.nr ?? '';

  // --- Rechnungen ---
  findeBloecke(text).forEach((b, bi) => {
    gesperrt.push([b.von, b.bis]);
    ersetze(b.von, b.von + AUF.length, new Baustein('rechnung-kopf', (v, dom) => h('div', { class: 'rechnung-kopf' }, h('button', { type: 'button', title: 'Optionen der Rechnung', onclick: () => {
      const p = v.posAtDOM(dom());
      const block = findeBloecke(v.state.doc.toString()).find((x) => x.von === p);
      if (!block) return;
      const alle = (an: Anzeige) => v.dispatch({ changes: block.zeilen.filter((z) => z.text.trim()).map((z) => { const r = z.text.replace(/\s*\|\s*(verborgen|ergebnis|formel|rechengang)\s*$/i, ''); return { from: z.von + r.length, to: z.von + z.text.length, insert: ` | ${an}` }; }) });
      menue(dom(), [{ ueber: 'Ganze Rechnung im PDF' }, ...ANZEIGEN.map((x) => ({ text: ANZEIGE_TEXT[x], an: () => alle(x) })), '-', { text: 'Rechnung löschen', zeichen: 'papierkorb', rot: true, an: () => v.dispatch({ changes: { from: block.von, to: Math.min(block.bis + 1, v.state.doc.length) } }) }]);
    } }, icon('rechnung', 15), 'Rechnung', icon('pfeil', 12))), true), true);
    b.zeilen.forEach((z, zi) => {
      const bis = z.von + z.text.length;
      const e = ergebnisVon(k, bi, zi, z.text);
      const aktiv = state.field(fokus, false) !== false && beruehrt(z.von, bis);
      const klassen = ['rz', aktiv ? 'aktiv' : '', e?.typ === 'fehler' ? 'fehler' : '', e?.anzeige === 'verborgen' && e.typ !== 'leer' ? 'verborgen' : '', e?.typ === 'nachweis' ? ((e.wert as { w: boolean }).w ? 'erfuellt' : 'verfehlt') : ''].filter(Boolean).join(' ');
      deko.push(Decoration.line({ class: klassen }).range(z.von));
      if (!e || e.typ === 'leer') return;
      if (aktiv || e.typ === 'fehler') {
        const r = ergebnisText(e);
        if (r) deko.push(Decoration.widget({ side: 1, widget: new Baustein(`r${r}`, () => h('span', { class: 'live' }, r)) }).range(bis));
      } else if (e.typ !== 'diagramm') {
        const neben = [e.zeile?.beschreibung, e.zeile?.quelle ? quelleKurz(k, e.zeile.quelle, e.zeile.stelle) : ''].filter(Boolean).join('  ·  ');
        ersetze(z.von, bis, new Baustein(`z${z.text}|${ergebnisText(e)}|${[...e.benutzt.values()].map((x) => wertAnzeige(x.wert, x.einheit)).join()}|${neben}|${(e.wert as { w?: unknown })?.w === true}`, () => h('span', { class: 'rz-inhalt' }, gesetzteZeile(e),
          e.typ === 'nachweis' ? h('span', { class: 'urteil' }, icon((e.wert as { w: boolean }).w ? 'haken' : 'warnung', 17), (e.wert as { w: boolean }).w ? 'erfüllt' : 'nicht erfüllt') : undefined,
          h('span', { class: 'neben' }, neben))));
      }
      if (!aktiv || e.typ !== 'fehler') deko.push(Decoration.widget({ side: 2, widget: new Baustein(`m${e.anzeige}${e.typ}${e.eingabe}`, (v, dom) => h('button', { class: 'rz-menue', type: 'button', title: `Im PDF: ${ANZEIGE_TEXT[e.anzeige]}`, onclick: () => zeilenmenue(v, dom(), ergebnisVon(k, bi, zi, v.state.doc.lineAt(v.posAtDOM(dom())).text) ?? e) }, icon(e.anzeige === 'verborgen' ? 'auge' : 'mehr', 15)), true) }).range(bis));
      if (e.typ === 'diagramm' && e.kurven) {
        const s = `${z.text}|${JSON.stringify(e.kurven.map((c) => [c.y, c.x[0], c.x.at(-1), einheitText(c.yEinheit)]))}`;
        deko.push(Decoration.widget({ side: 3, block: true, widget: new Baustein(s, (v, dom) => h('div', { class: 'diagramm', onmousedown: (x: Event) => { x.preventDefault(); const p = v.posAtDOM(dom()); v.dispatch({ selection: { anchor: v.state.doc.lineAt(Math.max(0, p - 1)).to } }); v.focus(); } }, zeichne(e.kurven!), h('div', { class: 'baustein-titel' }, e.zeile?.beschreibung ?? ''))) }).range(bis));
        if (!aktiv) deko.push(Decoration.mark({ class: 'leise' }).range(z.von, bis));
      }
      const hinweis = e.fehler ?? e.warnungen.join(' ');
      if (hinweis) deko.push(Decoration.widget({ side: 4, block: true, widget: new Baustein(`f${hinweis}`, () => h('div', { class: `rz-hinweis ${e.fehler ? 'fehler' : ''}` }, icon(e.fehler ? 'warnung' : 'info', 15), hinweis)) }).range(bis));
    });
    ersetze(b.bis - 12, b.bis, new Baustein('rechnung-fuss', (v, dom) => h('div', { class: 'rechnung-fuss' }, h('button', { type: 'button', title: 'Neue Rechenzeile', onclick: () => { const p = v.posAtDOM(dom()); v.dispatch({ changes: { from: p, insert: '\n' }, selection: { anchor: p } }); v.focus(); } }, icon('plus', 14), 'Zeile')), true), true);
  });

  // --- Bilder, Tabellen, abgesetzte Formeln ---
  for (const m of text.matchAll(UMGEBUNG)) {
    const von = m.index, bis = von + m[0].length;
    if (gesperrt.some(([x, y]) => von < y && bis > x)) continue;
    const marke = /\\label\{([^}]*)\}/.exec(m[0])?.[1];
    // Ein Klick auf „LaTeX zeigen“ setzt den Cursor hinein, sonst bleibt der Baustein geschlossen
    const innen = main.from > von && main.to < bis;
    if (m[1] === 'figure') {
      const g = /\\includegraphics\[width=([\d.]+)\\(?:line|text)width\]\{(?:bilder\/)?([^}]+)\}/.exec(m[0]);
      const c = /\\caption\{((?:[^{}]|\{[^{}]*\})*)\}/.exec(m[0]);
      if (g && c && !innen && (m[0].match(/\\includegraphics/g) ?? []).length === 1) {
        ersetze(von, bis, new BildBaustein(m[0], { datei: g[2], breite: +g[1], titel: c[1] }, nr(marke, 'Abbildung', von), k, bildFassung), true);
        gesperrt.push([von, bis]);
        continue;
      }
    } else if (m[1] === 'table') {
      const t = innen ? undefined : liesTabelle(m[0]);
      if (t) { ersetze(von, bis, new TabellenBaustein(m[0], t, nr(marke, 'Tabelle', von)), true); gesperrt.push([von, bis]); continue; }
    } else {
      gesperrt.push([von, bis]);
      const q = (m[1] ? m[0] : m[0].slice(2, -2)).replace(/\\label\{[^}]*\}/g, '').replace(/\\(?:notag|nonumber)/g, '');
      const n = m[1] && !m[1].endsWith('*') ? nr(marke, 'Gleichung', von) : '';
      const roh = q.replace(/^\\begin\{equation\*?\}|\\end\{equation\*?\}$/g, '').replace(/\{(align|gather)\*?\}/g, '{$1ed}').trim();
      const w = (id: string) => new Baustein(`${id}${roh}|${n}`, (v, dom) => h('div', { class: `gleichung ${id === 'v' ? 'vorschau' : ''}`, onmousedown: (e: Event) => { e.preventDefault(); if (id !== 'v') { const p = v.posAtDOM(dom()); const l = v.state.doc.lineAt(p); v.dispatch({ selection: { anchor: Math.min(l.to + 1, v.state.doc.length) } }); v.focus(); } } }, tex(roh || '\\square', true), n ? h('span', { class: 'gl-nr' }, `(${n})`) : undefined));
      if (innen || beruehrt(von, bis)) {
        for (let p = von; p <= bis;) { const l = state.doc.lineAt(p); deko.push(Decoration.line({ class: 'quell' }).range(l.from)); p = l.to + 1; }
        deko.push(Decoration.widget({ side: 5, block: true, widget: w('v') }).range(bis));
      } else ersetze(von, bis, w('g'), true);
      continue;
    }
    // Unbekannter Aufbau: Quelltext zeigen
    gesperrt.push([von, bis]);
    for (let p = von; p <= bis;) { const l = state.doc.lineAt(p); deko.push(Decoration.line({ class: 'quell' }).range(l.from)); p = l.to + 1; }
  }

  // --- Zeilen ---
  gesperrt.sort((x, y) => x[0] - y[0]);
  const listen: { art: string; n: number; wert: number }[] = [];
  let gi = 0;
  for (let i = 1; i <= state.doc.lines; i++) {
    const l = state.doc.line(i);
    while (gi < gesperrt.length && gesperrt[gi][1] < l.from) gi++;
    if (gi < gesperrt.length && l.from >= gesperrt[gi][0] && l.from <= gesperrt[gi][1]) continue;
    const aktiv = beruehrt(l.from, l.to);
    const u = ABSATZ.exec(l.text);
    if (u) {
      const e = { chapter: 0, addchap: 0, section: 1, subsection: 2, subsubsection: 3 }[u[1]]!;
      const g = a.gliederung.find((x) => x.kapitel === kap && x.pos === l.from);
      deko.push(Decoration.line({ class: `ueber u${e}` }).range(l.from));
      const innen = l.from + u[1].length + u[2].length + 2;
      ersetze(l.from, innen, g?.nr ? new Baustein(`n${g.nr}`, () => h('span', { class: 'u-nr' }, g.nr)) : undefined);
      ersetze(innen + u[3].length, l.to);
    }
    let m = /^\s*\\(begin|end)\{(itemize|enumerate|quote|center|flushleft|flushright|spacing)\}(?:\[.*\]|\{([\d.]+)\})?\s*$/.exec(l.text);
    if (m) {
      if (m[1] === 'begin') listen.push({ art: m[2], n: 0, wert: Number(m[3]) || 1 }); else listen.pop();
      if (aktiv) deko.push(Decoration.line({ class: 'quell klein' }).range(l.from)); else ersetze(l.from, l.to, new Baustein('leer', () => h('div', { class: 'huelle' })), true);
      continue;
    }
    const echte = listen.filter((x) => x.art === 'itemize' || x.art === 'enumerate');
    if (listen.length) {
      const abstand = listen.findLast((x) => x.art === 'spacing');
      const klassen = [echte.length ? `li li${Math.min(3, echte.length)}` : '', ...listen.map((x) => ({ quote: 'zitatblock', center: 'mitte', flushright: 'rechtsbuendig', flushleft: 'linksbuendig' })[x.art] ?? '')].filter(Boolean).join(' ');
      deko.push(Decoration.line({ class: klassen, ...(abstand ? { attributes: { style: `line-height:${(abstand.wert * 1.22).toFixed(2)}` } } : {}) }).range(l.from));
    }
    // Leerzeile zwischen zwei Absätzen: nur der Abstand, keine ganze Zeile
    if (!l.text.trim() && i > 1 && i < state.doc.lines && state.doc.line(i - 1).text.trim() && state.doc.line(i + 1).text.trim()) deko.push(Decoration.line({ class: main.empty && main.head === l.from ? 'zwischen hier' : 'zwischen' }).range(l.from));
    // Absätze, die nicht auf eine Überschrift folgen. Bei Einzug statt Abstand rückt ihre erste Zeile ein.
    if (l.text.trim() && !u && !listen.length && !/^\s*\\(begin|end|clearpage|newpage|label|vspace|noindent)\b/.test(l.text)) {
      let j = i - 1;
      while (j > 0 && (!state.doc.line(j).text.trim() || /^\\label\{[^}]*\}\s*$/.test(state.doc.line(j).text))) j--;
      if (j > 0 && !/^\\(chapter|addchap|section|subsection|subsubsection)\b/.test(state.doc.line(j).text)) deko.push(Decoration.line({ class: 'fliess' }).range(l.from));
    }
    m = /^(\s*\\item)(\s?)/.exec(l.text);
    if (m && echte.length) {
      const li = echte[echte.length - 1];
      li.n++;
      const zeichen = li.art === 'enumerate' ? `${li.n}.` : ['•', '–', '·'][Math.min(2, echte.length - 1)];
      deko.push(Decoration.line({ class: 'punkt' }).range(l.from));
      ersetze(l.from, l.from + m[0].length, new Baustein(`p${zeichen}`, () => h('span', { class: 'marker' }, zeichen)));
    } else if (/^\\(clearpage|newpage)\s*$/.test(l.text) && !aktiv) { ersetze(l.from, l.to, new Baustein('umbruch', (v, dom) => h('div', { class: 'umbruch', onclick: () => menue(dom(), [{ text: 'Seitenumbruch entfernen', zeichen: 'papierkorb', rot: true, an: () => { const z = v.state.doc.lineAt(v.posAtDOM(dom())); v.dispatch({ changes: { from: z.from, to: Math.min(z.to + 1, v.state.doc.length) } }); } }]) }, h('span', {}, 'Seitenumbruch')), true), true); continue; }
    else if ((m = /^\\vspace\*?\{(\d+)mm\}\s*$/.exec(l.text)) && !aktiv) {
      const mm = Number(m[1]);
      ersetze(l.from, l.to, new Baustein(`leerraum${mm}`, (v, dom) => h('div', { class: 'leerraum', style: `height:${Math.min(300, mm * 3.2)}px`, title: 'Klick ändert den Leerraum', onclick: () => menue(dom(), [...[5, 10, 20, 40].map((x) => ({ text: `${x} mm`, gewaehlt: x === mm, an: () => { const z = v.state.doc.lineAt(v.posAtDOM(dom())); v.dispatch({ changes: { from: z.from, to: z.to, insert: `\\vspace{${x}mm}` } }); } })), '-', { text: 'Entfernen', rot: true, zeichen: 'papierkorb', an: () => { const z = v.state.doc.lineAt(v.posAtDOM(dom())); v.dispatch({ changes: { from: z.from, to: Math.min(z.to + 1, v.state.doc.length) } }); } }]) }, h('span', {}, `${mm} mm`)), true), true);
      continue;
    } else if (/^\\(label\{[^}]*\}|noindent|centering)\s*$/.test(l.text) && !aktiv) { ersetze(l.from, l.to, new Baustein('leer', () => h('div', { class: 'huelle' })), true); continue; }

    // --- im Satz ---
    const [ka, kb] = kern(l.text);
    for (const x of lies(l.text.slice(ka, kb)).huellen) {
      const o = l.from + ka;
      ersetze(o + x.von, o + x.innenVon); ersetze(o + x.innenBis, o + x.bis);
      if (x.innenBis > x.innenVon) deko.push(Decoration.mark({ attributes: { style: css({ [x.was]: x.wert }, grund) } }).range(o + x.innenVon, o + x.innenBis));
    }
    if (!u && kb < l.text.length && l.text.slice(kb).includes('\\\\')) ersetze(l.from + kb, l.to, new Baustein('zeilenende', () => h('span', { class: 'zeilenende' }, '↵')));
    INLINE.lastIndex = 0;
    for (let t = INLINE.exec(l.text); t; t = INLINE.exec(l.text)) {
      const von = l.from + t.index, bis = von + t[0].length;
      const offen = beruehrt(von, bis);
      if (t[4] !== undefined) {
        if (offen) deko.push(Decoration.mark({ class: 'code-inline' }).range(von, bis)); else ersetze(von, bis, new Baustein(`$${t[4]}`, () => tex(t![4])));
      } else if (t[5]) { ersetze(von, bis, new Baustein(`\\${t[5]}`, () => h('span', {}, t![5][0]))); }
      else if (t[6]) { ersetze(von, bis, new Baustein('~', () => h('span', { class: 'fest' }, '\u00a0'))); }
      else if (t[0][0] === '%') deko.push(Decoration.mark({ class: 'kommentar' }).range(von, bis));
      else if (offen && main.empty && main.from > von && main.from < bis) deko.push(Decoration.mark({ class: 'code-inline' }).range(von, bis));
      else if (t[1] === 'cite' || t[1] === 'textcite') {
        const { vor, stelle: st } = zusatz(t[2]), stelle = st.replace(/~/g, '\u00a0');
        const keys = t[3].split(',').map((x) => x.trim()), stil = a.kopf.angaben, qs = keys.map((x) => a.quellen.find((y) => y.schluessel === x));
        const fehlt = qs.some((x) => !x), davor = vor ? `${vor} ` : '', danach = stelle ? `, ${stelle}` : '';
        const namen = qs.map((q, i) => (q ? kurz(q) : `${keys[i]}?`)).join('; ');
        const imSatz = t[1] === 'textcite', q0 = qs[0], jahr0 = q0 ? jahr(q0) : '';
        const [auf, zuK] = stil.zitierstil === 'autorjahr' && stil.zitatKlammer === 'rund' ? '()' : stil.zitierstil === 'fussnote' ? ['', ''] : '[]';
        const anzeige = imSatz ? `${namen.replace(new RegExp(` ${jahr0}$`), '')} ${stil.zitierstil === 'autorjahr' || stil.zitierstil === 'fussnote' ? '(' : '['}${davor}${jahr0}${danach}${stil.zitierstil === 'autorjahr' || stil.zitierstil === 'fussnote' ? ')' : ']'}` : `${auf}${davor}${namen}${danach}${zuK}`;
        const setz = (v: EditorView, dom: Element, wie: { art?: string; vor?: string; stelle?: string }) => { const p = v.posAtDOM(dom), x = { art: t![1], vor, stelle: st, ...wie }; v.dispatch({ changes: { from: p, to: p + t![0].length, insert: `\\${x.art}${x.vor ? `[${x.vor}][${x.stelle}]` : x.stelle ? `[${x.stelle}]` : ''}{${t![3]}}` } }); };
        ersetze(von, bis, new Baustein(`c${anzeige}${fehlt}${t[0]}`, (v, dom) => h('span', { class: `chip zitat ${fehlt ? 'fehlt' : ''} ${stil.zitierstil === 'fussnote' && !imSatz ? 'als-fussnote' : ''}`, title: fehlt ? 'Diese Quelle gibt es nicht' : 'Klick für Seite und Form', onclick: () => menue(dom(), [
          { text: 'Belegstelle öffnen', zeichen: 'buch', aus: fehlt, an: () => k.zitatOeffnen(keys[0], Number(/\d+/.exec(stelle)?.[0]) || undefined) },
          { text: stelle ? 'Seite ändern …' : 'Seite angeben …', an: () => k.frageText('Stelle in der Quelle', st.replace(/~/g, ' '), 'S. 12 oder Kap. 3', (x) => setz(v, dom(), { stelle: x.replace(/[[\]{}]/g, '').replace(/^(\d[\d\s,–-]*)$/, 'S. $1').replace(/\. (?=\d)/g, '.~') })) },
          '-', { ueber: 'Form' }, { text: `Beleg ${stil.zitierstil === 'fussnote' ? 'als Fußnote' : 'in Klammern'}`, gewaehlt: !imSatz, an: () => setz(v, dom(), { art: 'cite' }) }, { text: 'Name im Satz', gewaehlt: imSatz, an: () => setz(v, dom(), { art: 'textcite' }) }, { text: 'Mit „vgl.“ davor', gewaehlt: vor === 'vgl.', an: () => setz(v, dom(), { vor: vor === 'vgl.' ? '' : 'vgl.' }) },
          '-', { text: 'Zitierweise der Arbeit …', an: () => void k.tu('quellenstil') }, { text: 'Als LaTeX bearbeiten', zeichen: 'text', an: () => oeffne(v, dom(), t![0].length - 1) }, { text: 'Zitat entfernen', zeichen: 'papierkorb', rot: true, an: () => { const p = v.posAtDOM(dom()), l = v.state.sliceDoc(p - 1, p) === ' ' ? 1 : 0; v.dispatch({ changes: { from: p - l, to: p + t![0].length } }); } }]) }, anzeige), true));
      } else if (/^(auto|eq|page|name)?ref$/.test(t[1])) {
        const z = a.ziele.find((x) => x.marke === t![3]), knapp = a.kopf.gestaltung.verweisKurz;
        const art = z ? (knapp ? KURZ[z.art] ?? z.art : z.art) : '', nr = z ? z.nr || klartext(z.titel) : '';
        const form = { autoref: () => `${art}\u00a0${nr}`, eqref: () => `(${nr})`, ref: () => nr, pageref: () => a.seiteVon(t![3]) ?? '…', nameref: () => klartext(z!.titel) } as Record<string, () => string>;
        const anzeige = z ? form[t[1]]() : `${t[3]}?`;
        // „Abbildung 2.1 auf Seite 14“ gehört zusammen
        const mit = t[1] === 'autoref' && l.text.startsWith(` auf Seite~\\pageref{${t[3]}}`, t.index + t[0].length);
        const lang = t[0].length + (mit ? ` auf Seite~\\pageref{${t[3]}}`.length : 0);
        const setz = (v: EditorView, dom: Element, x: string) => { const p = v.posAtDOM(dom); v.dispatch({ changes: { from: p, to: p + lang, insert: x } }); };
        const m0 = t[3], art0 = t[1];
        ersetze(von, bis, new Baustein(`v${anzeige}${t[0]}${mit}${z?.art}`, (v, dom) => h('span', { class: `chip verweis ${z ? '' : 'fehlt'}`, title: z ? `${z.art} ${z.nr} ${klartext(z.titel)}`.trim() : 'Dieses Ziel gibt es nicht', onclick: () => menue(dom(), [
          { text: 'Zum Ziel springen', zeichen: 'rechts', aus: !z, an: () => k.springe(m0) }, '-', { ueber: 'Form' },
          ...(z ? [[`${art} ${nr}`, `\\autoref{${m0}}`, art0 === 'autoref' && !mit], [`${art} ${nr} auf Seite ${a.seiteVon(m0) ?? '…'}`, `\\autoref{${m0}} auf Seite~\\pageref{${m0}}`, mit], [nr, `\\ref{${m0}}`, art0 === 'ref'], ...(z.titel && z.art !== 'Gleichung' ? [[klartext(z.titel), `\\nameref{${m0}}`, art0 === 'nameref']] : []), [`Seite ${a.seiteVon(m0) ?? '…'}`, `Seite~\\pageref{${m0}}`, false]] as [string, string, boolean][] : []).map(([n, x, g]) => ({ text: n, gewaehlt: g, an: () => setz(v, dom(), x) })),
          '-', { text: 'Verweise der Arbeit …', an: () => k.tu('verweisstil') }, { text: 'Verweis entfernen', zeichen: 'papierkorb', rot: true, an: () => setz(v, dom(), '') }]) }, anzeige), true));
      } else if (t[1] === 'wert') {
        const d = wertAn(a.stand, t[3], kap, von);
        const anzeige = d ? wertAnzeige(d.eintrag.wert, d.eintrag.einheit, d.eintrag.text) : `${t[3]}?`;
        ersetze(von, bis, new Baustein(`w${anzeige}${t[3]}`, (v, dom) => h('span', { class: `chip wert ${d ? '' : 'fehlt'}`, title: d ? `${d.name}${d.eintrag.beschreibung ? `, ${d.eintrag.beschreibung}` : ''}. Klick springt zur Rechnung.` : 'Diese Größe gibt es nicht', onclick: () => (d ? k.springe(`wert:${d.kapitel}:${d.pos}`) : oeffne(v, dom(), 6)) }, anzeige), true));
      } else if (t[1] === 'href') {
        const e = /^\{([^}]*)\}\{((?:[^{}]|\{[^{}]*\})*)\}/.exec(l.text.slice(t.index + 5));
        if (!e) continue;
        const ende = von + 5 + e[0].length;
        if (!(main.empty && main.from > von && main.from < ende)) ersetze(von, ende, new Baustein(`l${e[0]}`, (v, dom) => h('span', { class: 'verknuepfung', title: `${e[1]}\nKlick für Optionen`, onclick: () => menue(dom(), [{ text: 'Im Browser öffnen', zeichen: 'teilen', an: () => void window.nonius.aussen(e[1].replace(/\\([%#&_])/g, '$1')) }, { text: 'Bearbeiten', an: () => oeffne(v, dom(), 6) }, { text: 'Link entfernen', rot: true, an: () => { const p = v.posAtDOM(dom()); v.dispatch({ changes: { from: p, to: p + 5 + e[0].length, insert: e[2] } }); } }]) }, klartext(e[2])), true));
        INLINE.lastIndex = t.index + 5 + e[0].length;
      } else if (t[1] === 'notiz') {
        const text = klartext(t[3]);
        ersetze(von, bis, new Baustein(`n${t[3]}`, (v, dom) => h('span', { class: 'chip notiz', title: 'Notiz, erscheint nicht im PDF. Klick bearbeitet.', onclick: () => menue(dom(), [{ text: 'Bearbeiten …', an: () => k.frageText('Notiz', text, '', (x) => { const p = v.posAtDOM(dom()); v.dispatch({ changes: { from: p, to: p + t![0].length, insert: x ? `\\notiz{${maskiere(x)}}` : '' } }); }) }, { text: 'Erledigt, entfernen', zeichen: 'ok', an: () => { const p = v.posAtDOM(dom()); v.dispatch({ changes: { from: p, to: p + t![0].length } }); } }]) }, text), true));
      } else if (t[1] === 'label') ersetze(von, bis);
      else if (t[1] === 'footnote') ersetze(von, bis, new Baustein(`f${t[3]}`, (v, dom) => h('span', { class: 'chip fussnote', title: t![3], onclick: () => oeffne(v, dom(), t![0].length - 1) }, 'Fußnote'), true));
    }
  }
  return { deko: Decoration.set(deko, true), atom: Decoration.set(atom, true) };
}
const quelleKurz = (k: Kontext, s: string, stelle?: string) => { const q = k.arbeit.quellen.find((x) => x.schluessel === s); return (q ? kurz(q) : s.toLowerCase() === 'annahme' ? 'Annahme' : `${s}?`) + (stelle ? `, ${stelle}` : ''); };

/** Zählt hoch, wenn Bilddateien ersetzt wurden */
let bildFassung = 0;
export const bilderNeu = () => { bildFassung++; };

export const setzeFokus = StateEffect.define<boolean>();
const fokus = StateField.define<boolean>({ create: () => false, update: (w, tr) => { for (const e of tr.effects) if (e.is(setzeFokus)) return e.value; return w; } });

const feld = StateField.define<{ deko: DecorationSet; atom: DecorationSet }>({
  create: baue,
  update(w, tr) {
    if (tr.docChanged || tr.selection || tr.effects.some((e) => e.is(neuerStand) || e.is(setzeFokus)) || tr.startState.facet(kontext) !== tr.state.facet(kontext)) return baue(tr.state);
    return w;
  },
  provide: (f) => [EditorView.decorations.from(f, (w) => w.deko), EditorView.atomicRanges.of((v) => v.state.field(f).atom)],
});
export const darstellung: Extension = [
  fokus, feld,
  EditorView.focusChangeEffect.of((_, an) => setzeFokus.of(an)),
  // Klick auf eine gesetzte Rechenzeile setzt den Cursor ans Ende der Formel statt daneben
  EditorView.domEventHandlers({
    mousedown(e, v) {
      const z = (e.target as Element).closest?.('.rz-inhalt');
      if (!z || e.button) return false;
      e.preventDefault();
      const l = v.state.doc.lineAt(v.posAtDOM(z));
      const kern = l.text.replace(/\s*(?:"[^"]*"\s*)?(?:@.*)?(?:\|\s*\w+\s*)?$/, '').replace(/\s*=\s*[^=:<>!]*$/, (x) => (/:=/.test(l.text) || !/=/.test(x) ? x : ''));
      v.dispatch({ selection: EditorSelection.cursor(l.from + kern.length) });
      v.focus();
      return true;
    },
  }),
];
