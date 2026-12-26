/** Suchen in der ganzen Arbeit (⌘F). Die Schreibmarke springt von Fund zu Fund, auch über Kapitel hinweg. */
import type { Arbeit } from '../arbeit';
import { sucheIn } from '../editor/suche';
import { h, icon } from './h';
import type { Rolle } from './rolle';

export class Suchleiste {
  readonly dom: HTMLElement;
  offen = false;
  private feld = h('input', { type: 'search', placeholder: 'In der Arbeit suchen', 'aria-label': 'Suchen' });
  private zahl = h('small', {});
  constructor(private a: Arbeit, private rolle: Rolle, ersetzen: () => void) {
    const k = (zeichen: string, titel: string, an: () => void) => h('button', { type: 'button', title: titel, onclick: an }, icon(zeichen, 16));
    this.dom = h('div', { class: 'suchleiste', role: 'search', hidden: true }, icon('suche', 15), this.feld, this.zahl, k('hoch', 'Voriger Fund (⇧⌘G)', () => this.weiter(-1)), k('runter', 'Nächster Fund (⌘G)', () => this.weiter(1)),
      h('button', { type: 'button', class: 'text', onclick: () => { this.schliesse(); ersetzen(); } }, 'Ersetzen …'), k('zu', 'Schließen (Esc)', () => this.schliesse()));
    this.feld.addEventListener('input', () => { this.rolle.suche(this.feld.value); this.geh(0); });
    this.dom.addEventListener('keydown', (e) => {
      const g = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'g';
      if (g || (e.key === 'Enter' && e.target === this.feld)) { e.preventDefault(); this.weiter(e.shiftKey ? -1 : 1); } else if (e.key === 'Escape') { e.preventDefault(); this.schliesse(); }
    });
  }
  oeffne() {
    const v = this.rolle.view, w = v.state.sliceDoc(v.state.selection.main.from, v.state.selection.main.to);
    if (w && !/[\n\\]/.test(w) && w.length < 80) this.feld.value = w;
    this.offen = true; this.dom.hidden = false; this.dom.style.top = `${this.rolle.dom.offsetTop + 10}px`;
    this.rolle.suche(this.feld.value);
    this.feld.focus(); this.feld.select();
    this.geh(0);
  }
  schliesse() { this.offen = false; this.dom.hidden = true; this.rolle.suche(''); this.rolle.view.focus(); }
  weiter(r: 1 | -1) { this.geh(r); }
  private geh(r: 0 | 1 | -1) {
    const f = this.a.kopf.kapitel.flatMap((k, i) => sucheIn(this.a.textVon(i), this.feld.value).map((x) => ({ ...x, i, d: k.datei })));
    if (!f.length) { this.zahl.textContent = this.feld.value.trim() ? 'Nichts gefunden' : ''; return; }
    const k = this.a.indexVon(this.rolle.datei), { from, to } = this.rolle.view.state.selection.main;
    // Ab der Auswahl weiter, am Ende der Arbeit wieder von vorn
    let n = r < 0 ? f.findLastIndex((x) => x.i < k || (x.i === k && x.von < from)) : f.findIndex((x) => x.i > k || (x.i === k && (r ? x.von >= (to > from ? to : from) : x.von >= from)));
    if (n < 0) n = r < 0 ? f.length - 1 : 0;
    this.zahl.textContent = `${n + 1} von ${f.length}`;
    this.rolle.springe(f[n].d, f[n].von, { bis: f[n].bis, ohneFokus: true });
  }
}
