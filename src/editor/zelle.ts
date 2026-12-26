/** Tabellenzelle mit Zeichenformaten */
import { css, lies, schreib, type Stil, type Zeichen } from './zeichen';

export interface Zelle extends HTMLTableCellElement { nonius: { stil: () => Stil; formatiere: (p: Partial<Stil>) => void } }
let letzte: Zelle | undefined;
document.addEventListener('focusin', (e) => {
  const t = e.target as HTMLElement;
  if (t.closest('[data-zelle]')) letzte = t.closest('[data-zelle]') as Zelle; else if (!t.closest('.aufsatz,.formatleiste,.menue')) letzte = undefined;
});
export const aktiveZelle = () => (letzte?.isConnected ? letzte : undefined);

const FARBE = /^\\cellcolor\[HTML\]\{(\w{6})\}\s*/;
export const zellenfarbe = (roh: string) => FARBE.exec(roh)?.[1] ?? '';
export const mitFarbe = (roh: string, f: string) => (f ? `\\cellcolor[HTML]{${f}}` : '') + roh.replace(FARBE, '');

export function fuelle(c: HTMLElement, roh: string, grund: number) {
  const f = zellenfarbe(roh);
  c.style.background = f ? `#${f}` : '';
  c.style.color = f ? '#1d1d1f' : '';
  const teile: { t: string; stil: Stil }[] = [];
  for (const z of lies(roh.replace(FARBE, ''), false).zeichen) { const l = teile.at(-1); if (l && l.stil === z.stil) l.t += z.t; else teile.push({ t: z.t, stil: z.stil }); }
  c.replaceChildren(...teile.map((x) => { if (!Object.keys(x.stil).length) return document.createTextNode(x.t); const e = document.createElement('span'); e.style.cssText = css(x.stil, grund); e.dataset.stil = JSON.stringify(x.stil); e.textContent = x.t; return e; }));
}
const lauf = (c: HTMLElement): Zeichen[] => {
  const aus: Zeichen[] = [];
  const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) { const s = n.parentElement!.closest<HTMLElement>('[data-stil]')?.dataset.stil; const stil = s ? (JSON.parse(s) as Stil) : {}; for (const t of n.data) aus.push({ t, stil, von: 0, bis: 0 }); }
  return aus;
};
export const roh = (c: HTMLElement, alt: string) => mitFarbe(schreib(lauf(c)).text, zellenfarbe(alt));

export function machZelle(c: HTMLTableCellElement, grund: number, hol: () => string, setz: (r: string) => void) {
  c.dataset.zelle = '';
  (c as Zelle).nonius = {
    stil: () => { const l = lauf(c); return l.length ? (Object.fromEntries(Object.entries(l[0].stil).filter(([k, w]) => l.every((x) => x.stil[k as keyof Stil] === w))) as Stil) : {}; },
    formatiere: (p) => {
      const l = lauf(c);
      let a = 0, b = l.length;
      const s = getSelection();
      if (s?.rangeCount && !s.isCollapsed && c.contains(s.anchorNode) && c.contains(s.focusNode)) {
        const r = s.getRangeAt(0), v = r.cloneRange();
        v.selectNodeContents(c); v.setEnd(r.startContainer, r.startOffset);
        a = [...v.toString()].length; b = a + [...r.toString()].length;
      }
      const neu = l.map((x, i) => (i >= a && i < b ? { ...x, stil: Object.fromEntries(Object.entries({ ...x.stil, ...p }).filter(([, w]) => w)) as Stil } : x));
      const t = mitFarbe(schreib(neu).text, zellenfarbe(hol()));
      fuelle(c, t, grund);
      setz(t);
      c.focus();
    },
  };
}
