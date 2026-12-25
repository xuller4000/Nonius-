/**
 * Zeichenformate als Modell. Eine Zeile wird in Zeichen mit Stil zerlegt, geändert und wieder als LaTeX geschrieben.
 * So bleiben Klammern immer paarig, egal wie sich fett, Farbe und Schrift überschneiden.
 */
export interface Stil { schrift?: string; groesse?: string; farbe?: string; marker?: string; fett?: true; kursiv?: true; kapit?: true; mono?: true; unter?: true; durch?: true; hoch?: true; tief?: true }
export type Eigenschaft = keyof Stil;
export interface Zeichen { t: string; stil: Stil; von: number; bis: number }
export interface Huelle { was: Eigenschaft; wert: string | true; von: number; innenVon: number; innenBis: number; bis: number }

/** Reihenfolge von außen nach innen. Striche und Marker liegen innen, weil LaTeX sonst darin keine Zeile umbricht. */
const FOLGE: Eigenschaft[] = ['schrift', 'groesse', 'farbe', 'fett', 'kursiv', 'kapit', 'mono', 'marker', 'unter', 'durch', 'hoch', 'tief'];
const EINFACH: Record<string, Eigenschaft> = { textbf: 'fett', textit: 'kursiv', emph: 'kursiv', textsc: 'kapit', texttt: 'mono', uline: 'unter', underline: 'unter', sout: 'durch', textsuperscript: 'hoch', textsubscript: 'tief' };
const MIT_WERT: Record<string, Eigenschaft> = { 'textcolor[HTML]': 'farbe', markiert: 'marker', groesse: 'groesse', schrift: 'schrift' };
export const BEFEHL: Record<Eigenschaft, string> = { fett: 'textbf', kursiv: 'textit', kapit: 'textsc', mono: 'texttt', unter: 'uline', durch: 'sout', hoch: 'textsuperscript', tief: 'textsubscript', farbe: 'textcolor[HTML]', marker: 'markiert', groesse: 'groesse', schrift: 'schrift' };

/** Stelle der schließenden Klammer zur öffnenden an i, sonst -1 */
export function klammerZu(s: string, i: number): number {
  const auf = s[i], zu = auf === '[' ? ']' : '}';
  let n = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '\\') j++;
    else if (s[j] === auf) n++;
    else if (s[j] === zu && --n === 0) return j;
  }
  return -1;
}

export function lies(s: string, kommentar = true): { zeichen: Zeichen[]; huellen: Huelle[] } {
  const zeichen: Zeichen[] = [], huellen: Huelle[] = [];
  const geh = (i: number, ende: number, stil: Stil) => {
    while (i < ende) {
      let bis = i + 1;
      if (s[i] === '\\') {
        const m = /^\\([a-zA-Z]+\*?)/.exec(s.slice(i, ende));
        if (!m) bis = Math.min(i + (s.startsWith('\\^{}', i) ? 4 : 2), ende);
        else {
          bis = i + m[0].length;
          const name = m[1] === 'textcolor' && s.startsWith('[HTML]', bis) ? 'textcolor[HTML]' : m[1];
          const was = EINFACH[name] ?? MIT_WERT[name];
          if (was) {
            let p = i + 1 + name.length, wert: string | true = true;
            if (MIT_WERT[name] && s[p] === '{') { const e = klammerZu(s, p); wert = e > 0 ? s.slice(p + 1, e) : ''; p = e > 0 ? e + 1 : ende; }
            const zu = s[p] === '{' ? klammerZu(s, p) : -1;
            if (zu > 0 && zu < ende && wert) {
              huellen.push({ was, wert, von: i, innenVon: p + 1, innenBis: zu, bis: zu + 1 });
              geh(p + 1, zu, { ...stil, ...(was === 'hoch' ? { tief: undefined } : was === 'tief' ? { hoch: undefined } : {}), [was]: wert });
              i = zu + 1;
              continue;
            }
          }
          // Unbekannter Befehl: mit allen Angaben ein einziges Zeichen
          while (bis < ende && (s[bis] === '{' || s[bis] === '[')) { const e = klammerZu(s, bis); if (e < 0 || e >= ende) break; bis = e + 1; }
        }
      } else if (s[i] === '$') { let e = i + 1; while (e < ende && s[e] !== '$') e += s[e] === '\\' ? 2 : 1; if (e < ende) bis = e + 1; }
      else if (s[i] === '{') { const e = klammerZu(s, i); if (e > 0 && e < ende) bis = e + 1; }
      else if (s[i] === '%' && kommentar) bis = ende;
      else { const c = s.codePointAt(i)!; bis = i + (c > 0xffff ? 2 : 1); while (bis < ende && /[\u0300-\u036f\u200d\ufe0f]/.test(s[bis])) bis++; }
      zeichen.push({ t: s.slice(i, bis), stil, von: i, bis });
      i = bis;
    }
  };
  geh(0, s.length, {});
  return { zeichen, huellen };
}

/** Schreibt zurück und trägt in von/bis die neuen Stellen ein */
export function schreib(z: Zeichen[]): { text: string; zeichen: Zeichen[] } {
  let text = '';
  const aus: Zeichen[] = [];
  const geh = (l: Zeichen[], tiefe: number) => {
    if (tiefe === FOLGE.length) { for (const x of l) { aus.push({ ...x, von: text.length, bis: text.length + x.t.length }); text += x.t; } return; }
    const was = FOLGE[tiefe];
    for (let i = 0; i < l.length;) {
      let j = i;
      while (j < l.length && l[j].stil[was] === l[i].stil[was]) j++;
      const w = l[i].stil[was];
      if (w) { text += `\\${BEFEHL[was]}${w === true ? '' : `{${w}}`}{`; geh(l.slice(i, j), tiefe + 1); text += '}'; } else geh(l.slice(i, j), tiefe + 1);
      i = j;
    }
  };
  geh(z, 0);
  return { text, zeichen: aus };
}

/** Anzahl der Zeichen vor einer Stelle */
export const vorn = (z: Zeichen[], p: number) => { let n = 0; while (n < z.length && z[n].bis <= p) n++; return n; };
const hinten = (z: Zeichen[], p: number) => { let n = 0; while (n < z.length && z[n].von < p) n++; return n; };
const neu = (s: Stil, p: Partial<Stil>): Stil => Object.fromEntries(Object.entries({ ...s, ...p }).filter(([, v]) => v)) as Stil;

export function stilAn(s: string, p: number): Stil {
  let st: Stil = {};
  for (const h of lies(s).huellen) if (h.innenVon <= p && p <= h.innenBis) st = neu(st, { [h.was]: h.wert });
  return st;
}
/** Gemeinsamer Stil eines Bereichs: nur, was überall gleich ist */
export function stilVon(s: string, von: number, bis: number): Stil | undefined {
  const z = lies(s).zeichen;
  const t = z.slice(vorn(z, von), hinten(z, bis)).filter((x) => x.t.trim());
  if (!t.length) return undefined;
  return neu(Object.fromEntries(FOLGE.filter((f) => t.every((x) => x.stil[f] === t[0].stil[f])).map((f) => [f, t[0].stil[f]])) as Stil, {});
}
export function wende(s: string, von: number, bis: number, p: Partial<Stil>): { text: string; von: number; bis: number } {
  const z = lies(s).zeichen;
  const a = vorn(z, von), b = Math.max(a, hinten(z, bis));
  if (a === b) {
    // Kein Zeichen gewählt: ab hier gilt der neue Stil beim Tippen
    const mitte: Zeichen = { t: '', stil: neu(stilAn(s, von), p), von: 0, bis: 0 };
    const r = schreib([...z.slice(0, a), mitte, ...z.slice(a)]);
    return { text: r.text, von: r.zeichen[a].von, bis: r.zeichen[a].von };
  }
  const r = schreib(z.map((x, i) => (i >= a && i < b ? { ...x, stil: neu(x.stil, p) } : x)));
  return { text: r.text, von: r.zeichen[a].von, bis: r.zeichen[b - 1].bis };
}
/** Schneidet [von, bis) aus, auch über Formatgrenzen hinweg */
export function teile(s: string, von: number, bis = von): { links: Zeichen[]; mitte: Zeichen[]; rechts: Zeichen[] } {
  const z = lies(s).zeichen;
  const a = vorn(z, von), b = Math.max(a, von === bis ? a : hinten(z, bis));
  return { links: z.slice(0, a), mitte: z.slice(a, b), rechts: z.slice(b) };
}
export const paarig = (s: string) => { let n = 0; for (let i = 0; i < s.length; i++) { if (s[i] === '\\') i++; else if (s[i] === '{') n++; else if (s[i] === '}' && --n < 0) return false; } return n === 0; };
export const hatFormat = (s: string) => /\\(text(bf|it|sc|tt|color|superscript|subscript)|emph|uline|underline|sout|markiert|groesse|schrift)\b/.test(s);

/** Bereich einer Zeile, in dem Zeichenformate gelten: ohne Überschriftbefehl und Listenpunkt */
export function kern(z: string): [number, number] {
  const u = /^\\(?:chapter|addchap|section|subsection|subsubsection)\*?\{/.exec(z);
  if (u) { const e = klammerZu(z, u[0].length - 1); if (e > 0) return [u[0].length, e]; }
  const i = /^\s*\\item\s?/.exec(z);
  const e = /\s*\\\\\s*$/.exec(z);
  return [i ? i[0].length : 0, e ? e.index : z.length];
}
/** Was am Ende zu lesen ist, ohne LaTeX */
export const klartext = (s: string) => lies(s).zeichen.map((x) => x.t.replace(/^\\([%&_#$])$/, '$1').replace(/^~$/, ' ').replace(/^\\\^\{\}$/, '^').replace(/^\\[a-zA-Z]+.*$/, '')).join('');

export const css = (s: Stil, grund: number): string => [
  s.fett && 'font-weight:700', s.kursiv && 'font-style:italic', s.kapit && 'font-variant:small-caps', s.mono && 'font-family:ui-monospace,Menlo,monospace',
  s.schrift && `font-family:${familie(s.schrift)}`, s.groesse && `font-size:${(Number(s.groesse) / grund).toFixed(3)}em`, s.farbe && `color:#${s.farbe}`, s.marker && `background:#${s.marker};color:${s.farbe ? `#${s.farbe}` : '#1d1d1f'}`,
  (s.unter || s.durch) && `text-decoration:${[s.unter && 'underline', s.durch && 'line-through'].filter(Boolean).join(' ')}`,
  s.hoch && 'vertical-align:super;font-size:.72em;line-height:0', s.tief && 'vertical-align:sub;font-size:.72em;line-height:0',
].filter(Boolean).join(';');
import { familie } from '../dokument/gestaltung';
