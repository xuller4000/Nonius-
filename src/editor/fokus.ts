/** Fokus: Nur der Absatz oder die Rechnung an der Schreibmarke steht in voller Farbe. Schreibmaschine: Die Zeile bleibt in der Mitte. */
import { StateField, type EditorState, type Extension } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import { findeBloecke } from '../dokument/format';

const markiere = (s: EditorState): DecorationSet => {
  const p = s.selection.main.head, b = findeBloecke(s.doc.toString()).find((x) => p >= x.von && p <= x.bis);
  const von = s.doc.lineAt(b?.von ?? p).number, bis = s.doc.lineAt(b?.bis ?? p).number;
  return Decoration.set(Array.from({ length: bis - von + 1 }, (_, i) => Decoration.line({ class: 'im-fokus' }).range(s.doc.line(von + i).from)));
};
export const fokusZeile: Extension = StateField.define<DecorationSet>({ create: markiere, update: (w, tr) => (tr.docChanged || tr.selection ? markiere(tr.state) : w), provide: (f) => EditorView.decorations.from(f) });

export const schreibmaschine: Extension = EditorView.updateListener.of((u) => {
  if (!u.transactions.some((t) => (t.docChanged || t.selection) && ['input', 'delete', 'select', 'undo', 'redo'].some((x) => t.isUserEvent(x)) && !t.isUserEvent('select.pointer'))) return;
  // Nach dem Zeichnen, sonst misst der Editor die alte Zeile
  requestAnimationFrame(() => u.view.dom.isConnected && u.view.dispatch({ effects: EditorView.scrollIntoView(u.view.state.selection.main.head, { y: 'center' }) }));
});
