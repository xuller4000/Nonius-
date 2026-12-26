/** Kleine Helfer zum Bauen der Oberfläche */
type Kind = Node | string | undefined | null | false;
type Eigenschaften = Record<string, unknown>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, eig: Eigenschaften = {}, ...kinder: (Kind | Kind[])[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(eig)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = String(v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'style') e.style.cssText = String(v);
    else if (k in e && k !== 'list' && typeof v !== 'string') (e as unknown as Eigenschaften)[k] = v;
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  e.append(...kinder.flat().filter((k): k is Node | string => k !== undefined && k !== null && k !== false));
  return e;
}

/** Eigene Zeichen im Stil der Mac-Symbole: 20er Raster, runde Enden */
const Z: Record<string, string> = {
  seitenleiste: '<rect x="2.5" y="4" width="15" height="12" rx="2.6"/><path d="M7.5 4v12M4.7 7h.9M4.7 9.4h.9"/>',
  rechnung: '<rect x="4" y="2.5" width="12" height="15" rx="2.6"/><path d="M7 6h6M7.2 10h.1M10 10h.1M12.8 10h.1M7.2 13.6h.1M10 13.6h2.9"/>',
  formel: '<path d="M14.5 4.5H6l4.6 5.5L6 15.5h8.5"/>',
  bild: '<rect x="2.5" y="4" width="15" height="12" rx="2.6"/><circle cx="7" cy="8" r="1.3"/><path d="m3.5 14.5 3.8-3.4 2.4 2 3.4-3.6 3.9 4.2"/>',
  tabelle: '<rect x="2.5" y="4" width="15" height="12" rx="2.6"/><path d="M2.5 8h15M2.5 12h15M8 8v8"/>',
  modell: '<path d="m10 2.6 6.4 3.6v7.6L10 17.4l-6.4-3.6V6.2zM3.8 6.4 10 9.9l6.2-3.5M10 9.9v7.3"/>',
  zitat: '<path d="M8.3 6.2C5.7 7 4.4 8.8 4.4 11.4v2.4h4v-4H6.3M15.9 6.2c-2.6.8-3.9 2.6-3.9 5.2v2.4h4v-4h-2.1"/>',
  verweis: '<path d="M7.6 3.5 6 16.5M14 3.5l-1.6 13M3.8 7.7h13M3.2 12.3h13"/>',
  wert: '<path d="M3.5 7.6h13M3.5 12.4h13"/>',
  liste: '<path d="M7.5 5.5h9M7.5 10h9M7.5 14.5h9M3.8 5.5h.1M3.8 10h.1M3.8 14.5h.1"/>',
  nummern: '<path d="M8.5 5.5h8M8.5 10h8M8.5 14.5h8M3.4 4.4l1.1-.6v3.6M3.2 12.9c.2-.9 2-.9 2 .2 0 .8-2 1.5-2 2.7h2.1"/>',
  pdf: '<path d="M5.5 2.8h6l4 4v8.6a1.9 1.9 0 0 1-1.9 1.9H5.5a1.9 1.9 0 0 1-1.9-1.9V4.7a1.9 1.9 0 0 1 1.9-1.9zM11.3 2.9v4.2h4.1M6.7 10.5h5.8M6.7 13.4h4"/>',
  teilen: '<path d="M10 12V2.8M6.9 5.5 10 2.6l3.1 2.9M6.8 8.4H5.5a1.7 1.7 0 0 0-1.7 1.7v5.4a1.7 1.7 0 0 0 1.7 1.7h9a1.7 1.7 0 0 0 1.7-1.7v-5.4a1.7 1.7 0 0 0-1.7-1.7h-1.3"/>',
  suche: '<circle cx="8.8" cy="8.8" r="5"/><path d="m12.6 12.6 4 4"/>',
  plus: '<path d="M10 4v12M4 10h12"/>',
  minus: '<path d="M4 10h12"/>',
  mehr: '<path d="M4.6 10h.1M10 10h.1M15.4 10h.1" stroke-width="2.4"/>',
  pfeil: '<path d="m5.5 8 4.5 4.5L14.5 8"/>',
  hoch: '<path d="m5.5 12 4.5-4.5 4.5 4.5"/>',
  runter: '<path d="m5.5 8 4.5 4.5L14.5 8"/>',
  rechts: '<path d="m8 5.5 4.5 4.5L8 14.5"/>',
  links: '<path d="M12 5.5 7.5 10l4.5 4.5"/>',
  text: '<path d="M4 5.5h12M4 8.6h12M4 11.7h12M4 14.8h7"/>',
  buch: '<path d="M10 5.3C8.4 4 6 3.6 3 3.8v10.8c3-.2 5.4.2 7 1.6 1.6-1.4 4-1.8 7-1.6V3.8c-3-.2-5.4.2-7 1.5zM10 5.3v10.9"/>',
  haken: '<circle cx="10" cy="10" r="7.2"/><path d="m6.8 10.2 2.3 2.3 4.2-4.8"/>',
  ok: '<path d="m4.5 10.5 3.6 3.6 7.4-8.2"/>',
  zu: '<path d="m5 5 10 10M15 5 5 15"/>',
  warnung: '<path d="M10 3.2 17.3 16H2.7zM10 8v3.8M10 13.9v.1"/>',
  papierkorb: '<path d="M3.8 5.6h12.4M8 5.4V3.5h4v1.9M5.3 5.8l.7 10a1.5 1.5 0 0 0 1.5 1.4h5a1.5 1.5 0 0 0 1.5-1.4l.7-10M8.5 8.8v5M11.5 8.8v5"/>',
  auge: '<path d="M2.5 10S5.2 5 10 5s7.500 5 7.500 5-2.700 5-7.500 5S2.500 10 2.500 10z"/><circle cx="10" cy="10" r="2.200"/>',
  neu: '<path d="M5.500 2.800h6l4 4v8.600a1.900 1.900 0 0 1-1.900 1.900H5.500a1.900 1.900 0 0 1-1.900-1.900V4.700a1.900 1.900 0 0 1 1.900-1.900zM9.500 8.500v5.200M6.900 11.100h5.200"/>',
  ordner: '<path d="M2.700 6.200a1.700 1.700 0 0 1 1.700-1.700h3l1.700 1.900h6.500a1.700 1.700 0 0 1 1.700 1.700v6a1.700 1.700 0 0 1-1.700 1.700H4.400a1.700 1.700 0 0 1-1.700-1.700z"/>',
  info: '<circle cx="10" cy="10" r="7.200"/><path d="M10 9.200v4.300M10 6.500v.1"/>',
  kamera: '<path d="M3 7.500a1.700 1.700 0 0 1 1.700-1.700h1.900l1.200-1.700h4.400l1.200 1.700h1.900A1.700 1.700 0 0 1 17 7.500v6.300a1.700 1.700 0 0 1-1.700 1.700H4.700A1.700 1.700 0 0 1 3 13.800z"/><circle cx="10" cy="10.400" r="2.700"/>',
  drehen: '<path d="M15.800 8.200A6.200 6.200 0 1 0 16 11.700M16.200 4.300v4h-4"/>',
  kapitel: '<path d="M5.500 3h9a1.300 1.300 0 0 1 1.300 1.300V17L10 13.700 4.200 17V4.300A1.300 1.300 0 0 1 5.500 3z"/>',
};
Object.assign(Z, {
  'aus-links': '<path d="M3.5 5h13M3.5 8.300h8M3.5 11.600h13M3.5 14.900h8"/>', 'aus-mitte': '<path d="M3.5 5h13M6 8.300h8M3.5 11.600h13M6 14.900h8"/>', 'aus-rechts': '<path d="M3.5 5h13M8.500 8.300h8M3.5 11.600h13M8.500 14.900h8"/>', 'aus-block': '<path d="M3.5 5h13M3.5 8.300h13M3.5 11.600h13M3.5 14.900h13"/>',
  zeilenabstand: '<path d="M9 5h7.500M9 10h7.500M9 15h7.500M4.500 4v12M2.800 5.700 4.500 4l1.700 1.700M2.800 14.300 4.500 16l1.700-1.700"/>',
  einzug: '<path d="M3.500 4.500h13M9.500 8.200h7M9.500 11.800h7M3.500 15.500h13M3.500 8l2.200 2-2.200 2"/>', ausrueck: '<path d="M3.500 4.500h13M9.500 8.200h7M9.500 11.800h7M3.500 15.500h13M5.700 8l-2.200 2 2.200 2"/>',
  radierer: '<path d="m8.200 15.800-4.300-4.300a1.300 1.300 0 0 1 0-1.900l5.900-5.900a1.300 1.300 0 0 1 1.900 0l4.200 4.200a1.300 1.300 0 0 1 0 1.900l-6 6zM6.900 6.700l6.100 6.100M8.200 15.800h8.300"/>',
  marker: '<path d="m7 11.800 6.700-7.300 2.800 2.600-6.700 7.300-3.500.700zM3.500 17h13"/>', gestaltung: '<path d="M4 16.500c2.600.300 4.600-.500 4.600-2.700a2 2 0 0 0-3.900-.400c-.2 1.200-.3 2.300-.700 3.100zM8.200 11.400l6.300-7.600a1.300 1.300 0 0 1 1.900 1.700l-6.900 7"/>',
  inhalt: '<path d="M3.500 5h7M3.500 8.300h9M5.500 11.600h6M5.500 14.900h7M15.500 5h1M15.500 8.300h1M15.500 11.600h1M15.500 14.900h1"/>', titelseite: '<rect x="4" y="2.500" width="12" height="15" rx="2"/><path d="M7 8h6M8 10.700h4"/>',
  einfuegen: '<rect x="3" y="3" width="14" height="14" rx="4"/><path d="M10 6.800v6.400M6.800 10h6.400"/>',
});
export function icon(name: string, groesse = 20): SVGSVGElement {
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 20 20" width="${groesse}" height="${groesse}" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${Z[name] ?? ''}</svg>`;
  return t.content.firstChild as SVGSVGElement;
}

export const knopf = (o: { text?: string; zeichen?: string; titel?: string; art?: string; an?: () => void; aus?: boolean; id?: string }) =>
  h('button', { class: `knopf ${o.art ?? ''}`, type: 'button', title: o.titel, 'aria-label': o.text ? undefined : o.titel, disabled: o.aus, 'data-id': o.id, onclick: o.an, onmousedown: (e: Event) => e.preventDefault() },
    o.zeichen ? icon(o.zeichen) : undefined, o.text ? h('span', {}, o.text) : undefined);

// ---------- Menü ----------
export interface Menuepunkt { text?: string; zeichen?: string; kuerzel?: string; an?: () => void; gewaehlt?: boolean; rot?: boolean; aus?: boolean; ueber?: string }
let offenesMenue: { zu: () => void } | undefined;
export function menue(an: Element | { x: number; y: number }, punkte: (Menuepunkt | '-')[]) {
  offenesMenue?.zu();
  const vorher = document.activeElement as HTMLElement | null;
  const knoepfe: HTMLButtonElement[] = [];
  const m = h('div', { class: 'menue', role: 'menu' }, punkte.map((p) => {
    if (p === '-') return h('hr');
    if (p.ueber) return h('div', { class: 'menue-ueber' }, p.ueber);
    const b = h('button', { class: p.rot ? 'rot' : '', role: 'menuitem', type: 'button', disabled: p.aus, onclick: () => { zu(); p.an?.(); } },
      h('i', {}, p.gewaehlt ? icon('ok', 14) : undefined), p.zeichen ? icon(p.zeichen, 17) : undefined, h('span', {}, p.text ?? ''), p.kuerzel ? h('kbd', {}, p.kuerzel) : undefined);
    knoepfe.push(b);
    return b;
  }));
  const taste = (e: KeyboardEvent) => {
    const i = knoepfe.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') { zu(); vorher?.focus(); } else if (e.key === 'ArrowDown') knoepfe[(i + 1) % knoepfe.length].focus();
    else if (e.key === 'ArrowUp') knoepfe[(i - 1 + knoepfe.length) % knoepfe.length].focus(); else return;
    e.preventDefault(); e.stopPropagation();
  };
  const ausserhalb = (e: Event) => { if (!m.contains(e.target as Node)) { zu(); if (an instanceof Element && an.contains(e.target as Node)) { e.stopPropagation(); e.preventDefault(); gerade = an; setTimeout(() => (gerade = undefined), 300); } } };
  if (an instanceof Element && gerade === an) { gerade = undefined; return; }
  const zu = () => { m.remove(); document.removeEventListener('mousedown', ausserhalb, true); document.removeEventListener('keydown', taste, true); window.removeEventListener('blur', zu); offenesMenue = undefined; };
  document.body.append(m);
  const r = an instanceof Element ? an.getBoundingClientRect() : new DOMRect(an.x, an.y, 0, 0);
  const b = m.getBoundingClientRect();
  m.style.left = `${Math.max(8, Math.min(r.left, innerWidth - b.width - 8))}px`;
  const unten = r.bottom + 5;
  m.style.top = `${unten + b.height > innerHeight - 8 ? Math.max(8, r.top - b.height - 5) : unten}px`;
  document.addEventListener('mousedown', ausserhalb, true);
  document.addEventListener('keydown', taste, true);
  window.addEventListener('blur', zu);
  offenesMenue = { zu };
}
let gerade: Element | undefined;

// ---------- Aufsatz: kleines Feld an einem Knopf ----------
export function aufsatz(an: Element, bau: (zu: () => void) => Node, oben = false): void {
  const da = document.querySelector<HTMLElement & { an?: Element }>('.aufsatz');
  da?.remove();
  if (da?.an === an) return;
  const weg = (e: Event) => { if (!p.contains(e.target as Node) && !an.contains(e.target as Node)) zu(); };
  const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); zu(); } };
  const zu = () => { p.remove(); document.removeEventListener('mousedown', weg, true); document.removeEventListener('keydown', esc, true); };
  const p: HTMLElement & { an?: Element } = h('div', { class: 'aufsatz', onmousedown: (e: Event) => { if (!(e.target as Element).closest('input')) e.preventDefault(); } }, bau(zu));
  p.an = an;
  (an.closest('dialog') ?? document.body).append(p);
  const r = an.getBoundingClientRect(), b = p.getBoundingClientRect();
  p.style.left = `${Math.max(8, Math.min(r.left + r.width / 2 - b.width / 2, innerWidth - b.width - 8))}px`;
  p.style.top = `${oben || r.bottom + b.height + 14 > innerHeight ? Math.max(8, r.top - b.height - 8) : r.bottom + 7}px`;
  setTimeout(() => { document.addEventListener('mousedown', weg, true); document.addEventListener('keydown', esc, true); });
}
export const FARBEN = '000000 595959 8C8C8C BFBFBF C00000 E5484D F08C00 F2C200 2B8A3E 5CB85C 0B7285 15AABF 1F4E79 2F6FDE 5F3DC4 AE3EC9 7B4B2A D6336C'.split(' ');
export const HELL = 'FFF200 FFE08A FFD8A8 FFC9C9 FCC2D7 E5DBFF D0EBFF B7F0B1 C3FAE8 DCE6F1 E9ECEF D9D9D9'.split(' ');
export function farbwahl(an: Element, aktiv: string, farben: string[], ohne: string, wenn: (f: string) => void) {
  aufsatz(an, (zu) => {
    const nimm = (f: string) => { zu(); wenn(f); };
    const eigen = h('input', { type: 'color' });
    eigen.value = `#${aktiv || '2F6FDE'}`;
    eigen.addEventListener('change', () => nimm(eigen.value.slice(1).toUpperCase()));
    return h('div', { class: 'farbwahl' }, h('div', { class: 'farbfelder' }, farben.map((f) => h('button', { type: 'button', style: `--f:#${f}`, title: `#${f}`, 'aria-pressed': String(f === aktiv), onclick: () => nimm(f) }))),
      h('button', { type: 'button', class: 'zeile', onclick: () => nimm('') }, h('i', { class: 'ohne' }), ohne), h('label', { class: 'zeile' }, eigen, 'Eigene Farbe …'));
  });
}

// ---------- Blatt (Dialog, der aus der Titelleiste kommt) ----------
export function blatt(titel: string, inhalt: Node[], knoepfe: { text: string; art?: string; an?: () => void | boolean | Promise<void | boolean> }[], breit = false): () => void {
  const vorher = document.activeElement as HTMLElement | null;
  const zu = () => { d.classList.add('geht'); setTimeout(() => { d.close(); d.remove(); vorher?.focus(); }, 140); };
  const d = h('dialog', { class: `blatt ${breit ? 'breit' : ''}`, 'aria-label': titel },
    h('form', { method: 'dialog', onsubmit: (e: Event) => { e.preventDefault(); d.querySelector<HTMLButtonElement>('.haupt')?.click(); } },
      h('h2', {}, titel), h('div', { class: 'blatt-inhalt' }, ...inhalt),
      h('footer', {}, knoepfe.map((k) => h('button', { type: 'button', class: `knopf ${k.art ?? ''}`, onclick: async () => { if ((await k.an?.()) !== false) zu(); } }, k.text)))));
  d.addEventListener('cancel', (e) => { e.preventDefault(); zu(); });
  document.body.append(d);
  d.showModal();
  d.querySelector<HTMLElement>('input:not([type=checkbox]),textarea,select')?.focus();
  return zu;
}
export function feld(name: string, wert: string, o: { platz?: string; art?: string; breit?: boolean; an?: (v: string) => void; mehrzeilig?: boolean } = {}) {
  const e = o.mehrzeilig ? h('textarea', { placeholder: o.platz, rows: 3 }) : h('input', { type: o.art ?? 'text', placeholder: o.platz });
  e.value = wert;
  e.addEventListener('input', () => o.an?.(e.value));
  return h('label', { class: `feld ${o.breit ? 'ganz' : ''}` }, h('span', {}, name), e);
}
export function schalter(name: string, an: boolean, wenn: (v: boolean) => void) {
  const e = h('input', { type: 'checkbox', role: 'switch', checked: an });
  e.addEventListener('change', () => wenn(e.checked));
  return h('label', { class: 'schalter' }, h('span', {}, name), e);
}
export function segmente<T extends string>(werte: [T, string][], aktiv: T, wenn: (v: T) => void) {
  const s = h('div', { class: 'segmente', role: 'group' }, werte.map(([v, t]) => h('button', {
    type: 'button', 'aria-pressed': String(v === aktiv), onclick: (e: Event) => {
      s.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
      (e.currentTarget as Element).setAttribute('aria-pressed', 'true');
      wenn(v);
    } }, t)));
  return s;
}

let meldeUhr = 0;
export function melde(text: string, art: 'gut' | 'schlecht' | 'info' = 'info', knopfText?: string, an?: () => void) {
  document.querySelector('.meldung')?.remove();
  clearTimeout(meldeUhr);
  const m = h('div', { class: `meldung ${art}`, role: 'status' }, icon(art === 'gut' ? 'haken' : art === 'schlecht' ? 'warnung' : 'info', 18), h('span', {}, text),
    knopfText ? h('button', { type: 'button', onclick: () => { m.remove(); an?.(); } }, knopfText) : undefined);
  document.body.append(m);
  meldeUhr = window.setTimeout(() => m.remove(), knopfText || art === 'schlecht' ? 8000 : 3500);
}
export const verzoegert = <A extends unknown[]>(f: (...a: A) => void, ms: number) => {
  let u = 0;
  let letzte: A | undefined;
  const g = (...a: A) => { letzte = a; clearTimeout(u); u = window.setTimeout(() => { letzte = undefined; f(...a); }, ms); };
  g.sofort = () => { clearTimeout(u); if (letzte) { const a = letzte; letzte = undefined; f(...a); } };
  return g;
};
