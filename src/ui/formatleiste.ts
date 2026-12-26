/** Formatleiste über dem Text, wie in Word: Vorlage, Schrift, Größe, Farbe, Ausrichtung */
import type { EditorView } from '@codemirror/view';
import type { Arbeit } from '../arbeit';
import { familie, SCHRIFTEN, schriftName } from '../dokument/gestaltung';
import * as B from '../editor/befehle';
import { abstandAn, aktuellerStil, ausrichtungAn, formatiere, OHNE, schalteEinzug, schalteFormat, setzeAbstand, setzeAusrichtung } from '../editor/formatieren';
import type { Eigenschaft } from '../editor/zeichen';
import { aktiveZelle } from '../editor/zelle';
import { aufsatz, FARBEN, farbwahl, h, HELL, icon, menue } from './h';

export const ABSATZ: Record<B.Absatz, string> = { text: 'Fließtext', chapter: 'Kapitel', section: 'Abschnitt', subsection: 'Unterabschnitt', subsubsection: 'Zwischentitel' };
const GROESSEN = [8, 9, 10, 10.5, 11, 12, 13, 14, 16, 18, 20, 24, 28, 36, 48];

let alleSchriften: string[] | undefined;
/** Alle Schriften des Rechners. Der erste Aufruf braucht einen Klick, sonst lehnt Chromium ab. */
async function installierte(): Promise<string[]> {
  if (alleSchriften) return alleSchriften;
  try {
    const l = await (window as unknown as { queryLocalFonts: () => Promise<{ family: string }[]> }).queryLocalFonts();
    alleSchriften = [...new Set(l.map((x) => x.family))].filter((n) => !n.startsWith('.') && schriftName(n) === n).sort((a, b) => a.localeCompare(b, 'de'));
  } catch { alleSchriften = []; }
  return alleSchriften;
}
export function schriftwahl(an: Element, aktiv: string, wenn: (n: string) => void, ohne?: string) {
  aufsatz(an, (zu) => {
    const such = h('input', { type: 'search', placeholder: 'Schrift suchen', class: 'suchfeld' });
    const liste = h('div', { class: 'schriftliste' });
    const zeig = (alle: string[]) => {
      const q = such.value.toLowerCase();
      const z = (n: string, t = n) => h('button', { type: 'button', style: n ? `font-family:${familie(n).replace(/"/g, "'")}` : '', 'aria-pressed': String(n === aktiv), onclick: () => { zu(); wenn(n); } }, h('i', {}, n === aktiv ? icon('ok', 13) : undefined), t);
      const bekannt = SCHRIFTEN.map((s) => s.name);
      const rest = alle.filter((n) => !bekannt.includes(n) && n.toLowerCase().includes(q));
      liste.replaceChildren(...(ohne && !q ? [z('', ohne)] : []), h('small', {}, 'Bewährt für Abschlussarbeiten'), ...bekannt.filter((n) => n.toLowerCase().includes(q)).map((n) => z(n)), ...(rest.length ? [h('small', {}, 'Auf diesem Mac'), ...rest.map((n) => z(n))] : []));
    };
    such.addEventListener('input', () => zeig(alleSchriften ?? []));
    zeig(alleSchriften ?? []);
    void installierte().then(zeig);
    return h('div', { class: 'schriftwahl' }, such, liste);
  });
}

export class Formatleiste {
  readonly dom: HTMLElement;
  private vorlage = h('span', {}, 'Fließtext');
  private schrift = h('span', {}, '');
  private groesse = h('span', {}, '');
  private farbe = h('i', { class: 'strich' });
  private marker = h('i', { class: 'strich' });
  private formate = new Map<Eigenschaft, HTMLElement>();
  private aus = new Map<string, HTMLElement>();

  constructor(private a: Arbeit, private v: () => EditorView, tu: (b: string) => void) {
    const k = (inhalt: Node | string, titel: string, an: (e: HTMLElement) => void, klasse = '') => { const e: HTMLElement = h('button', { type: 'button', class: `fk ${klasse}`, title: titel, 'aria-label': titel, onclick: () => an(e) }, inhalt); return e; };
    const f = (was: Eigenschaft, zeichen: string, titel: string) => { const e = k(h('span', { class: `z-${was}` }, zeichen), titel, () => { schalteFormat(this.v(), was); this.zeige(); }); this.formate.set(was, e); return e; };
    const x = (id: string, zeichen: string, titel: string, an: () => void) => { const e = k(icon(zeichen, 18), titel, () => { an(); this.zeige(); }); this.aus.set(id, e); return e; };
    const wahl = (inhalt: Node, titel: string, klasse: string, an: (e: HTMLElement) => void) => { const e: HTMLElement = h('button', { type: 'button', class: `fk wahl ${klasse}`, title: titel, onclick: () => an(e) }, inhalt, icon('pfeil', 11)); return e; };
    const g = (...n: Node[]) => h('div', { class: 'fgruppe' }, ...n);
    const pt = () => Number(aktuellerStil(this.v()).groesse ?? a.kopf.gestaltung.groesse);
    const setzePt = (n: number) => { formatiere(this.v(), { groesse: n === a.kopf.gestaltung.groesse ? undefined : String(n) }); this.zeige(); };
    this.dom = h('div', { class: 'formatleiste', role: 'toolbar', 'aria-label': 'Format', onmousedown: (e: Event) => { if (!(e.target as Element).closest('input')) e.preventDefault(); } },
      g(wahl(this.vorlage, 'Formatvorlage', 'vorlage', (e) => menue(e, [...(Object.keys(ABSATZ) as B.Absatz[]).map((y) => ({ text: ABSATZ[y], gewaehlt: B.absatzArt(this.v()) === y, kuerzel: { text: '⌥⌘0', chapter: '⌥⌘1', section: '⌥⌘2', subsection: '⌥⌘3', subsubsection: '' }[y], an: () => B.setzeAbsatz(this.v(), y) })), '-', { text: 'Vorlagen anpassen …', zeichen: 'gestaltung', an: () => tu('gestaltung') }]))),
      g(wahl(this.schrift, 'Schriftart', 'schrift', (e) => schriftwahl(e, aktuellerStil(this.v()).schrift ?? a.kopf.gestaltung.schrift, (n) => { formatiere(this.v(), { schrift: n === a.kopf.gestaltung.schrift ? undefined : schriftName(n) }); this.zeige(); })),
        wahl(this.groesse, 'Schriftgröße in Punkt', 'groesse', (e) => menue(e, GROESSEN.map((n) => ({ text: String(n).replace('.', ','), gewaehlt: pt() === n, an: () => setzePt(n) })))),
        k(h('span', { class: 'z-auf' }, 'A'), 'Größer', () => setzePt(GROESSEN.find((n) => n > pt()) ?? 48)), k(h('span', { class: 'z-ab' }, 'A'), 'Kleiner', () => setzePt(GROESSEN.findLast((n) => n < pt()) ?? 8))),
      g(f('fett', 'F', 'Fett (⌘B)'), f('kursiv', 'K', 'Kursiv (⌘I)'), f('unter', 'U', 'Unterstrichen (⌘U)'), f('durch', 'S', 'Durchgestrichen'), f('hoch', 'x²', 'Hochgestellt'), f('tief', 'x₂', 'Tiefgestellt')),
      g(k(h('span', { class: 'mitstrich' }, 'A', this.farbe), 'Textfarbe', (e) => farbwahl(e, aktuellerStil(this.v()).farbe ?? '', FARBEN, 'Automatisch', (c) => { formatiere(this.v(), { farbe: c || undefined }); this.zeige(); })),
        k(h('span', { class: 'mitstrich' }, icon('marker', 17), this.marker), 'Markieren', (e) => farbwahl(e, aktuellerStil(this.v()).marker ?? '', HELL, 'Keine Markierung', (c) => { formatiere(this.v(), { marker: c || undefined }); this.zeige(); })),
        k(icon('radierer', 18), 'Formatierung löschen', () => { formatiere(this.v(), OHNE); this.zeige(); })),
      g(x('flushleft', 'aus-links', 'Linksbündig', () => setzeAusrichtung(this.v(), 'flushleft')), x('center', 'aus-mitte', 'Zentriert', () => setzeAusrichtung(this.v(), 'center')), x('flushright', 'aus-rechts', 'Rechtsbündig', () => setzeAusrichtung(this.v(), 'flushright')), x('block', 'aus-block', 'Standard des Dokuments', () => setzeAusrichtung(this.v()))),
      g(x('itemize', 'liste', 'Aufzählung', () => B.schalteListe(this.v(), 'itemize')), x('enumerate', 'nummern', 'Nummerierung', () => B.schalteListe(this.v(), 'enumerate')), k(icon('ausrueck', 18), 'Einzug aufheben', () => schalteEinzug(this.v(), false)), k(icon('einzug', 18), 'Einrücken', () => schalteEinzug(this.v(), true)),
        k(icon('zeilenabstand', 18), 'Zeilenabstand', (e) => { const jetzt = Number(abstandAn(this.v()) ?? 0) / 0.958; menue(e, [{ text: `Wie im Dokument (${String(a.kopf.gestaltung.zeile).replace('.', ',')})`, gewaehlt: !jetzt, an: () => setzeAbstand(this.v()) }, '-', ...[1, 1.15, 1.5, 2, 2.5].map((n) => ({ text: String(n).replace('.', ','), gewaehlt: Math.abs(jetzt - n) < 0.02, an: () => setzeAbstand(this.v(), n) }))]); })),
      h('button', { type: 'button', class: 'fk text', title: 'Schrift, Ränder und Überschriften des ganzen Dokuments', onclick: () => tu('gestaltung') }, icon('gestaltung', 17), 'Gestaltung'));
    document.addEventListener('selectionchange', () => { if (aktiveZelle()) this.zeige(); });
  }
  zeige() {
    const v = this.v(), s = aktuellerStil(v), g = this.a.kopf.gestaltung, zelle = !!aktiveZelle();
    const rechnung = !zelle && !!B.blockAn(v), art = B.absatzArt(v);
    const stufe = { chapter: 0, section: 1, subsection: 2 }[art as string];
    this.dom.classList.toggle('stumm', rechnung);
    this.vorlage.textContent = zelle ? 'Tabelle' : rechnung ? 'Rechnung' : ABSATZ[art];
    this.schrift.textContent = s.schrift ?? ((art !== 'text' && g.schriftUeber) || g.schrift).replace(' Roman', (x) => (g.schrift === 'Latin Modern Roman' ? '' : x));
    this.groesse.textContent = String(s.groesse ?? (stufe === undefined || zelle ? g.groesse : g.ueber[stufe].groesse)).replace('.', ',');
    this.farbe.style.background = `#${s.farbe ?? '000000'}`;
    this.farbe.classList.toggle('auto', !s.farbe);
    this.marker.style.background = s.marker ? `#${s.marker}` : 'transparent';
    for (const [w, e] of this.formate) e.setAttribute('aria-pressed', String(!!s[w]));
    const a = ausrichtungAn(v), li = B.listeAn(v);
    for (const [w, e] of this.aus) e.setAttribute('aria-pressed', String(!zelle && !rechnung && (w === (a ?? 'block') || w === li)));
  }
}
