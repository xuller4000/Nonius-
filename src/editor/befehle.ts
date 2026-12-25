/** Alles, was die Knöpfe mit dem Text machen */
import { type ChangeSpec } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { AUF, findeBloecke, ZU } from '../dokument/format';

export const blockAn = (v: EditorView, p = v.state.selection.main.head) => findeBloecke(v.state.doc.toString()).find((b) => p >= b.von && p <= b.bis);
export const inFormel = (v: EditorView): boolean => {
  const { head } = v.state.selection.main;
  const t = v.state.doc.toString();
  for (const m of t.matchAll(/^\\begin\{(equation|align|gather)\*?\}[\s\S]*?^\\end\{\1\*?\}|^\\\[[\s\S]*?\\\]$|(?<!\\)\$(?:[^$\\\n]|\\.)*\$/gm)) if (head > m.index && head < m.index + m[0].length) return true;
  return false;
};

const KOPF = /^\\(?:chapter|addchap|section|subsection|subsubsection)\*?\{(.*)\}\s*$/;
export type Absatz = 'text' | 'chapter' | 'section' | 'subsection' | 'subsubsection';
export function absatzArt(v: EditorView): Absatz {
  const m = /^\\(chapter|addchap|section|subsection|subsubsection)\*?\{/.exec(v.state.doc.lineAt(v.state.selection.main.head).text);
  return m ? (m[1] === 'addchap' ? 'chapter' : (m[1] as Absatz)) : 'text';
}
export function setzeAbsatz(v: EditorView, art: Absatz) {
  if (blockAn(v)) return;
  const l = v.state.doc.lineAt(v.state.selection.main.head);
  const kern = KOPF.exec(l.text)?.[1] ?? l.text;
  const neu = art === 'text' ? kern : `\\${art}{${kern}}`;
  v.dispatch({ changes: { from: l.from, to: l.to, insert: neu }, selection: { anchor: l.from + (art === 'text' ? kern.length : neu.length - 1) }, scrollIntoView: true });
  v.focus();
}

/** Fügt einen eigenständigen Absatz ein, mit Leerzeilen darum. § markiert den Cursor. */
export function fuegeBlockEin(v: EditorView, text: string) {
  const { state } = v;
  const b = blockAn(v);
  const l = state.doc.lineAt(b ? b.bis : state.selection.main.head);
  const leer = !b && !l.text.trim();
  const p = leer ? l.from : l.to;
  const davor = leer ? (l.number > 1 && state.doc.line(l.number - 1).text.trim() ? '\n' : '') : '\n\n';
  const danach = l.number < state.doc.lines ? (state.doc.line(l.number + 1).text.trim() ? '\n' : '') : '\n';
  const ganz = davor + text + danach;
  const c = ganz.indexOf('§');
  v.dispatch({ changes: { from: p, to: leer ? l.to : p, insert: ganz.replace('§', '') }, selection: { anchor: p + (c >= 0 ? c : ganz.length) }, scrollIntoView: true, userEvent: 'input' });
  v.focus();
}
export function fuegeEin(v: EditorView, text: string) {
  const { main } = v.state.selection;
  const c = text.indexOf('§');
  const auswahl = v.state.sliceDoc(main.from, main.to);
  const t = text.replace('§', auswahl);
  v.dispatch({ changes: { from: main.from, to: main.to, insert: t }, selection: { anchor: main.from + (c >= 0 ? c + auswahl.length : t.length) }, scrollIntoView: true, userEvent: 'input' });
  v.focus();
}
export const neueRechnung = (v: EditorView, zeilen = '§') => {
  const b = blockAn(v);
  if (b) { const l = v.state.doc.lineAt(v.state.selection.main.head); const p = l.text.startsWith('%<') && l.from === b.von ? l.to : Math.min(l.to, b.bis - ZU.length - 1); v.dispatch({ changes: { from: p, insert: `\n${zeilen.replace('§', '')}` }, selection: { anchor: p + 1 + zeilen.replace('§', '').length } }); v.focus(); return; }
  fuegeBlockEin(v, `${AUF}\n${zeilen}\n${ZU}`);
};
export const neueGleichung = (v: EditorView) => {
  const { main } = v.state.selection;
  const l = v.state.doc.lineAt(main.head);
  // Mitten im Satz eine Formel im Satz, auf leerer Zeile eine abgesetzte
  if (l.text.trim() && !blockAn(v)) fuegeEin(v, '$§$'); else fuegeBlockEin(v, '\\begin{equation}\n§\n\\end{equation}');
};
export function neueTabelle(v: EditorView, zeilen: number, spalten: number, marke: string) {
  const reihe = (f: (j: number) => string) => Array.from({ length: spalten }, (_, j) => f(j)).join(' & ') + ' \\\\';
  fuegeBlockEin(v, ['\\begin{table}[htbp]', '\\centering', '\\caption{}', `\\label{${marke}}`, `\\begin{tabular}{${'l'.repeat(spalten)}}`, '\\toprule', reihe((j) => `Spalte ${j + 1}`), '\\midrule', ...Array.from({ length: zeilen }, () => reihe(() => '{}')), '\\bottomrule', '\\end{tabular}', '\\end{table}'].join('\n') + '\n\n§');
}
export const bildTex = (datei: string, titel: string, marke: string, breite = 0.7) =>
  `\\begin{figure}[htbp]\n\\centering\n\\includegraphics[width=${breite.toFixed(2)}\\linewidth]{bilder/${datei}}\n\\caption{${titel}}\n\\label{${marke}}\n\\end{figure}\n\n§`;

export function schalteListe(v: EditorView, art: 'itemize' | 'enumerate') {
  if (blockAn(v)) return;
  const { state } = v;
  const { main } = state.selection;
  const von = state.doc.lineAt(main.from), bis = state.doc.lineAt(main.to);
  // Steht der Cursor in einer Liste, wird sie aufgelöst oder umgewandelt
  let a = von.number, tiefe = 0;
  for (; a >= 1; a--) { const t = state.doc.line(a).text; if (/\\end\{(itemize|enumerate)\}/.test(t) && a !== von.number) tiefe++; if (/\\begin\{(itemize|enumerate)\}/.test(t)) { if (!tiefe) break; tiefe--; } }
  if (a >= 1) {
    let e = von.number; tiefe = 0;
    for (; e <= state.doc.lines; e++) { const t = state.doc.line(e).text; if (/\\begin\{(itemize|enumerate)\}/.test(t) && e > a) tiefe++; if (/\\end\{(itemize|enumerate)\}/.test(t)) { if (!tiefe) break; tiefe--; } }
    if (e > state.doc.lines) return;
    const la = state.doc.line(a), le = state.doc.line(e);
    if (!la.text.includes(art)) { const alt = art === 'itemize' ? 'enumerate' : 'itemize'; v.dispatch({ changes: [la, le].map((l) => ({ from: l.from, to: l.to, insert: l.text.replace(alt, art) })) }); v.focus(); return; }
    const c: ChangeSpec[] = [{ from: la.from, to: la.to + 1 }, { from: le.from - 1, to: le.to }];
    for (let i = a + 1; i < e; i++) { const l = state.doc.line(i); const m = /^\s*\\item\s?/.exec(l.text); if (m) c.push({ from: l.from, to: l.from + m[0].length }); }
    v.dispatch({ changes: c }); v.focus();
    return;
  }
  const c: ChangeSpec[] = [{ from: von.from, insert: `\\begin{${art}}\n` }];
  for (let i = von.number; i <= bis.number; i++) { const l = state.doc.line(i); if (l.text.trim() || von.number === bis.number) c.push({ from: l.from, insert: '\\item ' }); }
  c.push({ from: bis.to, insert: `\n\\end{${art}}` });
  const satz = state.changes(c);
  v.dispatch({ changes: satz, selection: { anchor: satz.mapPos(main.head, -1) + (main.empty && main.head === von.from ? `\\begin{${art}}\n\\item `.length : 0) }, scrollIntoView: true });
  v.focus();
}

export function listeAn(v: EditorView): string | undefined {
  let tiefe = 0;
  const d = v.state.doc;
  for (let i = d.lineAt(v.state.selection.main.head).number; i > 0; i--) { const m = /\\(begin|end)\{(itemize|enumerate)\}/.exec(d.line(i).text); if (m?.[1] === 'end') tiefe++; else if (m && tiefe-- === 0) return m[2]; }
  return undefined;
}
