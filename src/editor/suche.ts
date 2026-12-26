/** Fundstellen im Text hervorheben. Gesucht wird, was man sieht: Befehle und Marken zählen nicht. */
import { StateEffect, StateField, type Extension } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';

const TABU = /\\(?:label|(?:auto|eq|page|name)?ref|(?:text)?cite|wert|includegraphics|begin|end|schrift|groesse|markiert|textcolor)\*?(?:\[[^\]]*\])*(?:\{[^{}]*\})?|\\[a-zA-Z]+\*?/g;
export interface Fund { von: number; bis: number }
export function sucheIn(text: string, such: string): Fund[] {
  if (!such.trim()) return [];
  const re = new RegExp([...such.trim()].map((c) => (/\s/.test(c) ? '[ ~]' : /[%&#_$]/.test(c) ? `\\\\?${c === '$' ? '\\$' : c}` : c.replace(/[.*+?^{}()|[\]\\]/g, '\\$&'))).join(''), 'giu');
  const tabu = [...text.matchAll(TABU)].map((m) => [m.index, m.index + m[0].length]);
  return [...text.matchAll(re)].map((m) => ({ von: m.index, bis: m.index + m[0].length })).filter((f) => !tabu.some(([a, b]) => f.von < b && f.bis > a));
}

export const setzeSuche = StateEffect.define<string>();
const treffer = Decoration.mark({ class: 'fundstelle' });
const zeig = (text: string, such: string) => (such ? Decoration.set(sucheIn(text, such).map((f) => treffer.range(f.von, f.bis))) : Decoration.none);
export const fundstellen: Extension = StateField.define<{ such: string; deko: DecorationSet }>({
  create: () => ({ such: '', deko: Decoration.none }),
  update(w, tr) {
    const e = tr.effects.find((x) => x.is(setzeSuche)), such = e ? (e.value as string) : w.such;
    return e || (tr.docChanged && such) ? { such, deko: zeig(tr.state.doc.toString(), such) } : w;
  },
  provide: (f) => EditorView.decorations.from(f, (w) => w.deko),
});
