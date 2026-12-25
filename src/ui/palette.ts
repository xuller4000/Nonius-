/** Suchfeld mit Trefferliste, für Zitate, Verweise, Werte und ⌘K */
import { h, icon } from './h';

export interface Treffer { titel: string; neben?: string; zeichen?: string; gruppe?: string; html?: Node; an: () => void }

export function palette(o: { platz: string; leer: string; suche: (q: string) => Treffer[]; bei?: { x: number; y: number; oben: number }; zu?: () => void; start?: string }) {
  document.querySelector('.palette-huelle')?.remove();
  let treffer: Treffer[] = [];
  let wahl = 0;
  const eingabe = h('input', { type: 'text', placeholder: o.platz, 'aria-label': o.platz, spellcheck: 'false' });
  const liste = h('div', { class: 'palette-liste', role: 'listbox' });
  const p = h('div', { class: 'palette' }, h('div', { class: 'palette-kopf' }, icon('suche', 18), eingabe), liste);
  const huelle = h('div', { class: `palette-huelle ${o.bei ? 'am-text' : ''}`, onmousedown: (e: Event) => { if (e.target === huelle) zu(); } }, p);
  let fertig = false;
  const zu = (gewaehlt = false) => { if (fertig) return; fertig = true; huelle.remove(); if (!gewaehlt) o.zu?.(); };
  const nimm = (t?: Treffer) => { if (!t) return; zu(true); t.an(); };
  const markiere = () => liste.querySelectorAll('.treffer').forEach((e, i) => { e.setAttribute('aria-selected', String(i === wahl)); if (i === wahl) e.scrollIntoView({ block: 'nearest' }); });
  const zeige = () => {
    treffer = o.suche(eingabe.value.trim());
    wahl = 0;
    let gruppe: string | undefined;
    liste.replaceChildren(...(treffer.length ? treffer.flatMap((t, i) => {
      const e = h('div', { class: 'treffer', role: 'option', onmousemove: () => { if (wahl !== i) { wahl = i; markiere(); } }, onmousedown: (ev: Event) => { ev.preventDefault(); nimm(t); } },
        t.zeichen ? icon(t.zeichen, 18) : undefined, h('div', {}, t.html ?? h('b', {}, t.titel), t.neben ? h('small', {}, t.neben) : undefined));
      const kopf = t.gruppe && t.gruppe !== gruppe ? h('div', { class: 'gruppe' }, t.gruppe) : undefined;
      gruppe = t.gruppe;
      return kopf ? [kopf, e] : [e];
    }) : [h('div', { class: 'nichts' }, o.leer)]));
    markiere();
  };
  eingabe.addEventListener('input', zeige);
  eingabe.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') wahl = Math.min(wahl + 1, treffer.length - 1);
    else if (e.key === 'ArrowUp') wahl = Math.max(wahl - 1, 0);
    else if (e.key === 'Enter') { e.preventDefault(); nimm(treffer[wahl]); return; }
    else if (e.key === 'Escape' || (e.key === 'Backspace' && !eingabe.value && o.bei)) { e.preventDefault(); zu(); return; }
    else return;
    e.preventDefault();
    markiere();
  });
  eingabe.addEventListener('blur', () => setTimeout(() => zu(), 120));
  document.body.append(huelle);
  eingabe.value = o.start ?? '';
  zeige();
  if (o.bei) {
    const b = p.getBoundingClientRect();
    p.style.left = `${Math.max(12, Math.min(o.bei.x - 14, innerWidth - b.width - 12))}px`;
    if (o.bei.y + 380 > innerHeight && o.bei.oben > innerHeight / 2) p.style.bottom = `${innerHeight - o.bei.oben + 8}px`; else p.style.top = `${o.bei.y + 8}px`;
  }
  eingabe.focus();
}
/** Alle Wörter der Suche müssen vorkommen */
export const passt = (q: string, ...felder: (string | undefined)[]) => {
  const t = felder.filter(Boolean).join(' ').toLowerCase();
  return q.toLowerCase().split(/\s+/).every((w) => t.includes(w));
};
