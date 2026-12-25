/** Formatierbefehle auf dem Editor, Bearbeiten über Formatgrenzen hinweg */
import { EditorState, type ChangeSpec, type Extension, type TransactionSpec } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { AUF, ZU } from '../dokument/format';
import { blockAn } from './befehle';
import { aktiveZelle } from './zelle';
import { hatFormat, kern, lies, paarig, schreib, stilAn, stilVon, teile, vorn, wende, type Eigenschaft, type Stil, type Zeichen } from './zeichen';

const HUELLE = /^\s*\\(begin|end)\{(\w+)\*?\}/;
const EINZEL = /^\s*\\(?:label\{[^}]*\}|clearpage|newpage|noindent|centering|vspace\*?\{[^}]*\})\s*$/;
/** Umgebungen, in denen normaler Text steht */
const TEXT = new Set(['itemize', 'enumerate', 'quote', 'center', 'flushleft', 'flushright', 'spacing']);

/** Ist die Zeile normaler Text, eine Überschrift oder ein Listenpunkt? */
export function istText(s: EditorState, nr: number): boolean {
  const l = s.doc.line(nr);
  if (HUELLE.test(l.text) || EINZEL.test(l.text) || /^\s*%/.test(l.text)) return false;
  const vor = s.sliceDoc(0, l.from);
  if (vor.lastIndexOf(AUF) > vor.lastIndexOf(ZU)) return false;
  for (let i = nr - 1; i > 0; i--) {
    const m = HUELLE.exec(s.doc.line(i).text);
    if (m && !TEXT.has(m[2])) return m[1] === 'end';
    if (/^\\\[/.test(s.doc.line(i).text)) return false;
    if (/^\\\]/.test(s.doc.line(i).text) || /^\\(chapter|section)/.test(s.doc.line(i).text)) return true;
  }
  return true;
}

function bereiche(v: EditorView) {
  const s = v.state, { main } = s.selection, aus: { von: number; bis: number; ab: number; text: string }[] = [];
  for (let n = s.doc.lineAt(main.from).number; n <= s.doc.lineAt(main.to).number; n++) {
    const l = s.doc.line(n);
    if (!istText(s, n)) continue;
    const [a, b] = kern(l.text);
    const text = l.text.slice(a, b), ab = l.from + a;
    aus.push({ ab, text, von: Math.min(text.length, Math.max(0, main.from - ab)), bis: Math.max(0, Math.min(text.length, main.to - ab)) });
  }
  return aus;
}
/** Stil am Cursor oder der gemeinsame Stil der Auswahl */
export function aktuellerStil(v: EditorView): Stil {
  const z = aktiveZelle();
  if (z) return z.nonius.stil();
  const b = bereiche(v);
  if (!b.length) return {};
  if (v.state.selection.main.empty) return stilAn(b[0].text, b[0].von);
  const st = b.map((x) => stilVon(x.text, x.von, x.bis)).filter((x): x is Stil => !!x);
  if (!st.length) return {};
  return Object.fromEntries(Object.entries(st[0]).filter(([k, w]) => st.every((x) => x[k as Eigenschaft] === w))) as Stil;
}
export function formatiere(v: EditorView, p: Partial<Stil>) {
  const zelle = aktiveZelle();
  if (zelle) { zelle.nonius.formatiere(p); return; }
  const { main } = v.state.selection;
  const b = bereiche(v);
  if (!b.length) { v.focus(); return; }
  if (main.empty) {
    // Mitten im Wort gilt das ganze Wort, sonst das, was gleich getippt wird
    const x = b[0], z = lies(x.text).zeichen, i = vorn(z, x.von);
    const wort = (c?: Zeichen) => !!c && /^[\p{L}\d]$/u.test(c.t);
    if (wort(z[i - 1]) && wort(z[i])) {
      let a = i, e = i;
      while (wort(z[a - 1])) a--;
      while (wort(z[e])) e++;
      const r = wende(x.text, z[a].von, z[e - 1].bis, p);
      const neu = lies(r.text).zeichen;
      v.dispatch({ changes: { from: x.ab, to: x.ab + x.text.length, insert: r.text }, selection: { anchor: x.ab + neu[i].von }, userEvent: 'input.format' });
    } else {
      const r = wende(x.text, x.von, x.von, p);
      v.dispatch({ changes: { from: x.ab, to: x.ab + x.text.length, insert: r.text }, selection: { anchor: x.ab + r.von }, userEvent: 'input.format' });
    }
    v.focus();
    return;
  }
  const c: ChangeSpec[] = [];
  let versatz = 0, von = -1, bis = -1;
  for (const x of b) {
    if (x.von >= x.bis) continue;
    const r = wende(x.text, x.von, x.bis, p);
    c.push({ from: x.ab, to: x.ab + x.text.length, insert: r.text });
    if (von < 0) von = x.ab + versatz + r.von;
    bis = x.ab + versatz + r.bis;
    versatz += r.text.length - x.text.length;
  }
  if (von >= 0) v.dispatch({ changes: c, selection: main.anchor <= main.head ? { anchor: von, head: bis } : { anchor: bis, head: von }, userEvent: 'input.format' });
  v.focus();
}
export const schalteFormat = (v: EditorView, was: Eigenschaft) => formatiere(v, { [was]: aktuellerStil(v)[was] ? undefined : true, ...(was === 'hoch' ? { tief: undefined } : was === 'tief' ? { hoch: undefined } : {}) });
export const OHNE: Partial<Stil> = { schrift: undefined, groesse: undefined, farbe: undefined, marker: undefined, fett: undefined, kursiv: undefined, kapit: undefined, mono: undefined, unter: undefined, durch: undefined, hoch: undefined, tief: undefined };

// ---------- Ausrichtung, Einzug, Zeilenabstand ----------
const FAMILIE = { ausrichtung: ['center', 'flushleft', 'flushright'], abstand: ['spacing'], einzug: ['quote'] };
type Familie = keyof typeof FAMILIE;
function huelleUm(v: EditorView, f: Familie) {
  const d = v.state.doc, n0 = d.lineAt(v.state.selection.main.from).number;
  const ist = (i: number, w: string) => { const m = /^\\(begin|end)\{(\w+)\}(\{[^}]*\})?\s*$/.exec(d.line(i).text); return m && m[1] === w && FAMILIE[f].includes(m[2]) ? m : undefined; };
  for (let i = n0; i > 0; i--) {
    if (ist(i, 'end') && i < n0) return undefined;
    const m = ist(i, 'begin');
    if (!m) continue;
    for (let j = i + 1; j <= d.lines; j++) if (ist(j, 'end')) return j >= n0 ? { von: i, bis: j, art: m[2], wert: m[3]?.slice(1, -1) } : undefined;
  }
  return undefined;
}
export const ausrichtungAn = (v: EditorView) => huelleUm(v, 'ausrichtung')?.art;
export const abstandAn = (v: EditorView) => huelleUm(v, 'abstand')?.wert;
/** Setzt die Hülle für die gewählten Absätze und teilt dabei eine vorhandene */
function umhuelle(v: EditorView, f: Familie, art?: string, wert?: string) {
  if (blockAn(v)) return;
  const d = v.state.doc, { main } = v.state.selection;
  let s = d.lineAt(main.from).number, t = d.lineAt(main.to).number;
  const da = huelleUm(v, f);
  if (da) { s = Math.max(s, da.von + 1); t = Math.min(Math.max(t, s), da.bis - 1); }
  const um = (z: string[], a?: string, w?: string) => {
    const l = z.join('\n').replace(/^\n+|\n+$/g, '');
    return !l ? '' : a ? `\\begin{${a}}${w ? `{${w}}` : ''}\n${l}\n\\end{${a}}` : l;
  };
  const zeilen = (a: number, b: number) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => d.line(a + i).text);
  // Die Auswahl darf keine Listen oder Bausteine zerschneiden
  const tiefe = zeilen(s, t).reduce((n, z) => { const m = HUELLE.exec(z); return n + (m ? (m[1] === 'begin' ? 1 : -1) : 0); }, 0);
  if (tiefe) return;
  const mitte = um(zeilen(s, t), art, wert) || (art ? `\\begin{${art}}${wert ? `{${wert}}` : ''}\n\n\\end{${art}}` : '');
  const vor = da ? um(zeilen(da.von + 1, s - 1), da.art, da.wert) : '', nach = da ? um(zeilen(t + 1, da.bis - 1), da.art, da.wert) : '';
  const von = d.line(da ? da.von : s).from, bis = d.line(da ? da.bis : t).to;
  const neu = [vor, mitte, nach].filter((x, i) => x || i === 1).join('\n\n');
  const kopf = (vor ? vor.length + 2 : 0) + (art ? mitte.indexOf('\n') + 1 : 0);
  const anker = von + kopf + Math.max(0, main.head - d.line(s).from);
  v.dispatch({ changes: { from: von, to: bis, insert: neu }, selection: { anchor: Math.min(anker, von + neu.length) }, userEvent: 'input.format', scrollIntoView: true });
  v.focus();
}
export const setzeAusrichtung = (v: EditorView, art?: 'center' | 'flushleft' | 'flushright') => umhuelle(v, 'ausrichtung', ausrichtungAn(v) === art ? undefined : art);
export const setzeAbstand = (v: EditorView, faktor?: number) => umhuelle(v, 'abstand', faktor ? 'spacing' : undefined, faktor ? String(Math.round(faktor * 0.958 * 100) / 100) : undefined);
export const schalteEinzug = (v: EditorView, an: boolean) => umhuelle(v, 'einzug', an ? 'quote' : undefined);

// ---------- Löschen und Umbrechen ----------
const setzeZeichen = (t: string, stil: Stil): Zeichen[] => lies(t).zeichen.map((x) => ({ ...x, stil }));
/** Ersetzt einen Bereich, der Formatklammern zerschneiden würde */
function ersetze(s: EditorState, von: number, bis: number, ein: string): TransactionSpec | undefined {
  const l1 = s.doc.lineAt(von), l2 = s.doc.lineAt(bis);
  if (!istText(s, l1.number) || !istText(s, l2.number)) return undefined;
  const [a1, b1] = kern(l1.text), [a2, b2] = kern(l2.text);
  const p1 = Math.min(b1, Math.max(a1, von - l1.from)) - a1, p2 = Math.min(b2, Math.max(a2, bis - l2.from)) - a2;
  const eins = l1.number === l2.number;
  const k1 = l1.text.slice(a1, b1), k2 = l2.text.slice(a2, b2);
  const t = eins ? teile(k1, p1, p2) : { links: teile(k1, p1).links, rechts: teile(k2, p2).rechts };
  const kopfVon = !eins && von - l1.from < a1 ? l2.text.slice(0, a2) : l1.text.slice(0, a1);
  const fuss = !eins && von - l1.from < a1 ? l2.text.slice(b2) : l1.text.slice(b1);
  if (ein.includes('\n')) {
    const neu = kopfVon + schreib(t.links).text + fuss + ein;
    return { changes: { from: l1.from, to: l2.to, insert: neu + schreib(t.rechts).text }, selection: { anchor: l1.from + neu.length } };
  }
  const st = stilAn(k1, p1);
  const m = ein ? setzeZeichen(ein, st) : [];
  const r = schreib([...t.links, ...(m.length ? m : [{ t: '', stil: t.links.length ? t.links[t.links.length - 1].stil : {}, von: 0, bis: 0 }]), ...t.rechts]);
  const z = r.zeichen[t.links.length + Math.max(1, m.length) - 1];
  return { changes: { from: l1.from, to: l2.to, insert: kopfVon + r.text + fuss }, selection: { anchor: l1.from + kopfVon.length + z.bis } };
}

/** Rücktaste und Entfernen neben einer verborgenen Klammer löschen das sichtbare Zeichen */
export function loescheZeichen(v: EditorView, vorwaerts: boolean): boolean {
  const { main } = v.state.selection;
  if (!main.empty) return false;
  const l = v.state.doc.lineAt(main.head);
  if (!hatFormat(l.text) || !istText(v.state, l.number)) return false;
  const [a, b] = kern(l.text), p = main.head - l.from - a;
  if (p < 0 || p > b - a) return false;
  const text = l.text.slice(a, b), z = lies(text).zeichen, i = vorn(z, p);
  if (vorwaerts ? z[i]?.von === p : i > 0 && z[i - 1].bis === p) { const x = z[vorwaerts ? i : i - 1]; if (x.bis - x.von === 1 && z.filter((y) => y.stil === x.stil).length > 1) return false; }
  if (vorwaerts ? i >= z.length : i === 0) return false;
  const weg = vorwaerts ? i : i - 1, st = z[weg].stil;
  const r = schreib([...z.slice(0, weg), { t: '', stil: st, von: 0, bis: 0 }, ...z.slice(weg + 1)]);
  v.dispatch({ changes: { from: l.from + a, to: l.from + b, insert: r.text }, selection: { anchor: l.from + a + r.zeichen[weg].von }, userEvent: 'delete.backward', scrollIntoView: true });
  return true;
}
/** Neuer Absatz. Eine Leerzeile dazwischen, wie LaTeX sie braucht. */
export function neuerAbsatz(v: EditorView, vorsatz = ''): boolean {
  const { main } = v.state.selection;
  const l = v.state.doc.lineAt(main.from);
  if (!istText(v.state, l.number)) return false;
  if (!l.text.trim() && !vorsatz) { v.dispatch({ changes: { from: main.from, to: main.to, insert: '\n' }, selection: { anchor: main.from + 1 }, scrollIntoView: true, userEvent: 'input' }); return true; }
  const t = ersetze(v.state, main.from, main.to, vorsatz ? `\n${vorsatz}` : '\n\n');
  if (!t) return false;
  v.dispatch({ ...t, scrollIntoView: true, userEvent: 'input' });
  return true;
}
/** Neue Zeile im selben Absatz */
export function zeilenumbruch(v: EditorView): boolean {
  const { main } = v.state.selection;
  if (!istText(v.state, v.state.doc.lineAt(main.from).number) || !v.state.doc.lineAt(main.from).text.trim()) return false;
  const t = ersetze(v.state, main.from, main.to, '\\\\\n');
  if (t) v.dispatch({ ...t, scrollIntoView: true, userEvent: 'input' });
  return !!t;
}
/** Rücktaste am Absatzanfang verbindet mit dem Absatz davor */
export function verbinde(v: EditorView): boolean {
  const { main } = v.state.selection;
  const l = v.state.doc.lineAt(main.head);
  if (!main.empty || main.head !== l.from || l.number < 3 || !istText(v.state, l.number)) return false;
  const leer = v.state.doc.line(l.number - 1), davor = v.state.doc.line(l.number - 2);
  if (leer.text.trim() || !davor.text.trim() || !istText(v.state, davor.number)) return false;
  const [, b] = kern(davor.text);
  const t = l.text.trim() ? ersetze(v.state, davor.from + b, main.head, '') : { changes: { from: leer.from - 1, to: l.to }, selection: { anchor: davor.from + b } };
  if (!t) return false;
  v.dispatch({ ...t, userEvent: 'delete.backward', scrollIntoView: true });
  return true;
}

export const formatschutz: Extension = [
  EditorState.transactionFilter.of((tr) => {
    if (!tr.docChanged || !(tr.isUserEvent('input') || tr.isUserEvent('delete')) || tr.isUserEvent('input.format')) return tr;
    const alle: { von: number; bis: number; ein: string }[] = [];
    tr.changes.iterChanges((von, bis, _a, _b, t) => alle.push({ von, bis, ein: t.toString() }));
    if (alle.length !== 1 || alle[0].von === alle[0].bis) return tr;
    const [{ von, bis, ein }] = alle;
    if (paarig(tr.startState.sliceDoc(von, bis))) return tr;
    const t = ersetze(tr.startState, von, bis, ein);
    return t ? { ...t, userEvent: tr.isUserEvent('delete') ? 'delete.selection' : 'input.type', scrollIntoView: true, filter: false } : tr;
  }),
  // Kopierter Text nimmt vollständige Formate mit
  EditorView.clipboardOutputFilter.of((text, s) => {
    const { from, to } = s.selection.main;
    if (paarig(text)) return text;
    const aus: string[] = [];
    for (let n = s.doc.lineAt(from).number; n <= s.doc.lineAt(to).number; n++) {
      const l = s.doc.line(n), [a, b] = kern(l.text);
      const von = Math.max(0, from - l.from), bis = Math.min(l.text.length, to - l.from);
      const m = schreib(teile(l.text.slice(a, b), Math.max(0, von - a), Math.max(0, Math.min(b, bis) - a)).mitte).text;
      aus.push(von === 0 && bis === l.text.length ? l.text : m);
    }
    return aus.join('\n');
  }),
];
