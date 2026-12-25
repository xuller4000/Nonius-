/** Zerlegt eine Rechenzeile in einen Formelbaum. */
import { EINHEITEN, einheitAus, istEinheit, type Einheitenausdruck } from './einheiten';

export class Rechenfehler extends Error {}

export type Knoten =
  | { t: 'zahl'; wert: number; text: string; einheit?: Einheitenausdruck }
  | { t: 'text'; text: string }
  | { t: 'name'; name: string }
  | { t: 'minus' | 'nicht'; a: Knoten }
  | { t: 'betrag'; a: Knoten }
  | { t: 'op'; op: '+' | '-' | '*' | '/' | '^'; a: Knoten; b: Knoten }
  | { t: 'mitEinheit'; a: Knoten; einheit: Einheitenausdruck }
  | { t: 'vergleich'; op: '<' | '<=' | '>' | '>=' | '==' | '!='; a: Knoten; b: Knoten }
  | { t: 'logik'; op: 'und' | 'oder'; a: Knoten; b: Knoten }
  | { t: 'aufruf'; name: string; args: Knoten[] }
  | { t: 'index'; a: Knoten; i: Knoten[] }
  | { t: 'matrix'; zeilen: Knoten[][] };

export const ANZEIGEN = ['verborgen', 'ergebnis', 'formel', 'rechengang'] as const;
export type Anzeige = (typeof ANZEIGEN)[number];

export interface Zeile {
  name?: string;
  parameter?: string[];
  ausdruck?: Knoten;
  /** steht ein = hinter dem Ausdruck */
  zeigen: boolean;
  einheit?: Einheitenausdruck;
  beschreibung?: string;
  quelle?: string;
  stelle?: string;
  anzeige?: Anzeige;
  warnungen: string[];
}

const GRIECHISCH: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', my: 'μ', nu: 'ν', ny: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', chi: 'χ',
  psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ',
  Omega: 'Ω',
};
export const GRIECHISCHE_NAMEN: Readonly<Record<string, string>> = GRIECHISCH;
const RUECK = new Map<string, string>();
for (const [k, v] of Object.entries(GRIECHISCH)) if (!RUECK.has(v) || k.length > RUECK.get(v)!.length) RUECK.set(v, k);
RUECK.set('μ', 'mu').set('ν', 'nu').set('ξ', 'xi').set('π', 'pi');

/** sigma_v und σ_v sind dieselbe Größe */
export const normName = (n: string) =>
  n.replace(/µ/g, 'μ').split('_').map((s) => GRIECHISCH[s] ?? s).join('_');

/** Schlüssel für \wert{...}: reines ASCII, damit jeder LaTeX-Compiler damit klarkommt */
export const asciiName = (n: string) =>
  normName(n)
    .replace(/[α-ωΑ-Ω]/g, (c, i, ganz) => {
      const w = RUECK.get(c) ?? 'x';
      return /[A-Za-z]/.test(ganz[i + 1] ?? '') ? w + '-' : w;
    })
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/'/g, '-strich')
    .replace(/[^\w-]/g, 'x');

export const griechischAscii = (c: string) => RUECK.get(c);

interface Marke { art: 'zahl' | 'name' | 'text' | 'zeichen' | 'hoch' | 'ende'; s: string; von: number; bis: number }

const HOCH: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };

function marken(q: string): Marke[] {
  const aus: Marke[] = [];
  const re =
    /\s+|(\d+(?:[.,]\d+)?(?:[eE][+-]?\d+)?)|([°]C?|%|\p{L}[\p{L}\d_']*)|"([^"]*)"|([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)|(:=|<=|>=|==|!=|≤|≥|≠|≔|\.\.|[-+*/^()[\];,|=<>·×−√@])/gu;
  let i = 0;
  while (i < q.length) {
    re.lastIndex = i;
    let m = re.exec(q);
    if (m && m.index !== i) m = null;
    if (!m) throw new Rechenfehler(`Das Zeichen „${q[i]}“ kenne ich in einer Rechnung nicht.`);
    const bis = i + m[0].length;
    if (m[1] !== undefined) aus.push({ art: 'zahl', s: m[1], von: i, bis });
    else if (m[2] !== undefined) aus.push({ art: 'name', s: m[2], von: i, bis });
    else if (m[3] !== undefined) aus.push({ art: 'text', s: m[3], von: i, bis });
    else if (m[4] !== undefined) aus.push({ art: 'hoch', s: [...m[4]].map((c) => HOCH[c]).join(''), von: i, bis });
    else if (m[5] !== undefined) {
      const gleich: Record<string, string> = { '·': '*', '×': '*', '−': '-', '≤': '<=', '≥': '>=', '≠': '!=', '≔': ':=' };
      aus.push({ art: 'zeichen', s: gleich[m[5]] ?? m[5], von: i, bis });
    }
    i = bis;
  }
  aus.push({ art: 'ende', s: '', von: q.length, bis: q.length });
  return aus;
}

class Leser {
  p = 0;
  warnungen: string[] = [];
  constructor(readonly m: Marke[], readonly kennt: (name: string) => boolean) {}

  get jetzt() { return this.m[this.p]; }
  ist(s: string) { return this.jetzt.art === 'zeichen' && this.jetzt.s === s; }
  nimm(s: string) { if (this.ist(s)) { this.p++; return true; } return false; }
  erwarte(s: string) {
    if (!this.nimm(s)) {
      throw new Rechenfehler(this.jetzt.art === 'ende' ? `Am Ende fehlt „${s}“.` : `Hier fehlt „${s}“ vor „${this.jetzt.s}“.`);
    }
  }
  /** Leerraum vor der aktuellen Marke? */
  luecke(p = this.p) { return p > 0 && this.m[p].von > this.m[p - 1].bis; }

  ausdruck(): Knoten {
    let a = this.und();
    while (this.jetzt.art === 'name' && this.jetzt.s === 'oder') { this.p++; a = { t: 'logik', op: 'oder', a, b: this.und() }; }
    return a;
  }
  und(): Knoten {
    let a = this.vergleich();
    while (this.jetzt.art === 'name' && this.jetzt.s === 'und') { this.p++; a = { t: 'logik', op: 'und', a, b: this.vergleich() }; }
    return a;
  }
  vergleich(): Knoten {
    const a = this.summe();
    const o = this.jetzt;
    if (o.art === 'zeichen' && ['<', '<=', '>', '>=', '==', '!='].includes(o.s)) {
      this.p++;
      return { t: 'vergleich', op: o.s as '<', a, b: this.summe() };
    }
    return a;
  }
  summe(): Knoten {
    let a = this.produkt();
    for (;;) {
      if (this.nimm('+')) a = { t: 'op', op: '+', a, b: this.produkt() };
      else if (this.nimm('-')) a = { t: 'op', op: '-', a, b: this.produkt() };
      else return a;
    }
  }
  produkt(): Knoten {
    let a = this.vorzeichen();
    for (;;) {
      if (this.nimm('*')) a = { t: 'op', op: '*', a, b: this.vorzeichen() };
      else if (this.nimm('/')) a = { t: 'op', op: '/', a, b: this.vorzeichen() };
      else return a;
    }
  }
  vorzeichen(): Knoten {
    if (this.nimm('-')) return { t: 'minus', a: this.vorzeichen() };
    if (this.nimm('+')) return this.vorzeichen();
    return this.potenz();
  }
  potenz(): Knoten {
    const a = this.nachsatz();
    if (this.jetzt.art === 'hoch') {
      const s = this.m[this.p++].s;
      return { t: 'op', op: '^', a, b: ganzzahl(s) };
    }
    if (this.nimm('^')) return { t: 'op', op: '^', a, b: this.exponent() };
    return a;
  }
  exponent(): Knoten {
    if (this.nimm('-')) return { t: 'minus', a: this.exponent() };
    return this.potenz();
  }
  nachsatz(): Knoten {
    let a = this.atom();
    for (;;) {
      if (this.ist('[') && !this.luecke() && a.t !== 'zahl') {
        this.p++;
        const i = this.liste(']');
        a = { t: 'index', a, i };
        continue;
      }
      // (a + b) mm oder [1; 2] MPa
      const vor = this.m[this.p - 1];
      if (this.jetzt.art === 'name' && vor.art === 'zeichen' && (vor.s === ')' || vor.s === ']') && istEinheit(this.jetzt.s)) {
        a = { t: 'mitEinheit', a, einheit: this.einheit()! };
        continue;
      }
      return a;
    }
  }
  liste(ende: string): Knoten[] {
    const aus: Knoten[] = [];
    if (this.nimm(ende)) return aus;
    for (;;) {
      aus.push(this.ausdruck());
      if (this.nimm(ende)) return aus;
      if (this.ist(',') && this.m[this.p + 1].art === 'zahl' && !this.luecke(this.p + 1)) {
        throw new Rechenfehler('Mehrere Zahlen bitte mit Strichpunkt trennen, das Komma ist das Dezimalkomma.');
      }
      if (!this.nimm(';') && !this.nimm(',')) this.erwarte(ende);
    }
  }
  atom(): Knoten {
    const k = this.jetzt;
    if (k.art === 'zahl') return this.zahl();
    if (k.art === 'text') { this.p++; return { t: 'text', text: k.s }; }
    if (k.art === 'name') {
      this.p++;
      if (this.ist('(') && !this.luecke()) {
        this.p++;
        return { t: 'aufruf', name: normName(k.s), args: this.liste(')') };
      }
      return { t: 'name', name: normName(k.s) };
    }
    if (this.nimm('(')) { const a = this.ausdruck(); this.erwarte(')'); return a; }
    if (this.nimm('|')) { const a = this.ausdruck(); this.erwarte('|'); return { t: 'betrag', a }; }
    if (this.nimm('√')) return { t: 'aufruf', name: 'wurzel', args: [this.nachsatz()] };
    if (this.nimm('[')) return this.matrix();
    if (k.art === 'ende') throw new Rechenfehler('Hier fehlt noch etwas.');
    throw new Rechenfehler(`„${k.s}“ passt an dieser Stelle nicht.`);
  }
  matrix(): Knoten {
    const el = this.liste(']');
    if (!el.length) throw new Rechenfehler('Die Matrix ist leer.');
    const zeilen = el.map((e) => (e.t === 'matrix' && e.zeilen.length > 0 && e.zeilen.every((z) => z.length === 1) ? e.zeilen.map((z) => z[0]) : [e]));
    if (zeilen.some((z) => z.length !== zeilen[0].length)) throw new Rechenfehler('Alle Zeilen der Matrix müssen gleich lang sein.');
    return { t: 'matrix', zeilen };
  }
  zahl(): Knoten {
    const k = this.m[this.p++];
    const wert = Number(k.s.replace(',', '.'));
    const z: Knoten = { t: 'zahl', wert, text: k.s.replace('.', ',') };
    const n = this.jetzt;
    if (n.art === 'name') {
      if (istEinheit(n.s)) { z.einheit = this.einheit()!; return z; }
      if (n.s === 'und' || n.s === 'oder') return z;
      return { t: 'op', op: '*', a: z, b: this.potenz() };
    }
    // 50 1/s
    if (n.art === 'zahl' && n.s === '1' && this.m[this.p + 1].s === '/' && this.m[this.p + 2].art === 'name' && istEinheit(this.m[this.p + 2].s)) {
      this.p++;
      z.einheit = this.einheit(true)!;
      return z;
    }
    if (this.ist('/') && !this.luecke() && this.m[this.p + 1].art === 'name' && !this.luecke(this.p + 1)
      && istEinheit(this.m[this.p + 1].s) && !this.kennt(normName(this.m[this.p + 1].s))) {
      z.einheit = this.einheit(true)!;
      return z;
    }
    if (this.ist('(')) return { t: 'op', op: '*', a: z, b: this.potenz() };
    return z;
  }

  /** Einheit hinter einer Zahl. Ein Rechenzeichen gehört nur dann zur Einheit, wenn kein Leerraum darum steht. */
  einheit(beginntMitBruch = false, frei = false): Einheitenausdruck | undefined {
    const teile: { name: string; hoch: number }[] = [];
    const eine = (vz: number) => {
      const n = this.m[this.p++];
      if (!frei && this.kennt(normName(n.s))) {
        const z = EINHEITEN[n.s].zeichen;
        this.warnungen.push(`„${n.s}“ steht hier für die Einheit ${z}, nicht für deine Größe ${n.s}. Für die Größe ein Malzeichen mit Leerraum setzen.`);
      }
      teile.push({ name: n.s, hoch: vz * this.einheitHoch() });
    };
    const istE = (p: number) => this.m[p].art === 'name' && istEinheit(this.m[p].s);
    if (beginntMitBruch) { this.p++; eine(-1); }
    else if (istE(this.p)) eine(1);
    else return undefined;
    for (;;) {
      if (istE(this.p) && (frei || !this.kennt(normName(this.jetzt.s)))) { eine(1); continue; }
      const mal = this.ist('*');
      const durch = this.ist('/');
      if (!mal && !durch) break;
      const n = this.p + 1;
      if (!frei && (this.luecke() || this.luecke(n))) break;
      if (istE(n)) { this.p++; eine(durch ? -1 : 1); continue; }
      if (durch && this.m[n].s === '(' && istE(n + 1)) {
        const merke = this.p;
        const laenge = teile.length;
        this.p += 2;
        eine(-1);
        while ((this.ist('*') && istE(this.p + 1)) || istE(this.p)) { this.nimm('*'); eine(-1); }
        if (this.nimm(')')) continue;
        this.p = merke;
        teile.length = laenge;
      }
      break;
    }
    return einheitAus(teile);
  }
  einheitHoch(): number {
    if (this.jetzt.art === 'hoch') return Number(this.m[this.p++].s);
    if (!this.ist('^')) return 1;
    this.p++;
    const kl = this.nimm('(');
    const vz = this.nimm('-') ? -1 : 1;
    if (this.jetzt.art !== 'zahl') throw new Rechenfehler('Hinter ^ fehlt die Hochzahl der Einheit.');
    const w = Number(this.m[this.p++].s.replace(',', '.'));
    if (kl) this.erwarte(')');
    return vz * w;
  }
}

const ganzzahl = (s: string): Knoten =>
  s.startsWith('-') ? { t: 'minus', a: { t: 'zahl', wert: +s.slice(1), text: s.slice(1) } } : { t: 'zahl', wert: +s, text: s };

/** Trennt „| anzeige“ und „@quelle S. 12“ hinten ab, ohne in Texte in Anführungszeichen zu greifen */
function anhang(q: string): { rest: string; anzeige?: Anzeige; quelle?: string; stelle?: string } {
  let rest = q;
  let anzeige: Anzeige | undefined;
  const a = /\|\s*(verborgen|ergebnis|formel|rechengang)\s*$/i.exec(rest);
  if (a) { anzeige = a[1].toLowerCase() as Anzeige; rest = rest.slice(0, a.index); }
  let inText = false;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '"') inText = !inText;
    if (rest[i] === '@' && !inText) {
      const m = /^@([\p{L}\d:._/-]*[\p{L}\d])\s*,?\s*(.*)$/u.exec(rest.slice(i));
      if (!m) throw new Rechenfehler('Hinter @ fehlt die Quelle.');
      return { rest: rest.slice(0, i), anzeige, quelle: m[1], stelle: m[2].trim() || undefined };
    }
  }
  return { rest, anzeige };
}

export function leseZeile(quelltext: string, kennt: (name: string) => boolean = () => false): Zeile {
  const { rest, ...hinten } = anhang(quelltext);
  const m = marken(rest);
  const l = new Leser(m, kennt);
  const z: Zeile = { ...hinten, zeigen: false, warnungen: l.warnungen };
  if (m.length === 1) return z;

  // name := ...  oder  f(x; y) := ...
  const def = m.findIndex((k) => k.art === 'zeichen' && k.s === ':=');
  if (def >= 0) {
    if (m[0].art !== 'name') throw new Rechenfehler('Links von := muss ein Name stehen.');
    z.name = normName(m[0].s);
    l.p = 1;
    if (def > 1) {
      if (!l.nimm('(')) throw new Rechenfehler('Links von := darf nur ein Name stehen, zum Beispiel σ_v oder f(x).');
      z.parameter = [];
      while (!l.nimm(')')) {
        if (l.jetzt.art !== 'name') throw new Rechenfehler('In der Klammer links von := stehen nur Namen.');
        z.parameter.push(normName(l.m[l.p++].s));
        if (!l.nimm(';')) l.nimm(',');
      }
    }
    l.erwarte(':=');
    if (l.jetzt.art === 'ende') throw new Rechenfehler('Rechts von := fehlt der Wert.');
    if (z.parameter) {
      const p = new Set(z.parameter);
      const aussen = l.kennt;
      (l as { kennt: (n: string) => boolean }).kennt = (n) => p.has(n) || aussen(n);
    }
  }
  z.ausdruck = l.ausdruck();
  if (l.nimm('=')) {
    z.zeigen = true;
    if (l.jetzt.art === 'zahl' && l.jetzt.s === '1' && l.m[l.p + 1].s === '/') { l.p++; z.einheit = l.einheit(true, true); }
    else if (l.jetzt.art === 'name') {
      const n = l.jetzt.s;
      z.einheit = l.einheit(false, true);
      if (!z.einheit) throw new Rechenfehler(`„${n}“ ist keine Einheit, die ich kenne. Hinter = steht die gewünschte Einheit.`);
    } else if (l.jetzt.art === 'zahl') {
      throw new Rechenfehler('Zum Festlegen eines Wertes := benutzen. Hinter = steht nur die gewünschte Einheit.');
    }
  }
  if (l.jetzt.art === 'text') z.beschreibung = l.m[l.p++].s;
  if (l.jetzt.art !== 'ende') {
    const n = l.jetzt;
    throw new Rechenfehler(n.art === 'name' || n.art === 'zahl' ? `Vor „${n.s}“ fehlt ein Rechenzeichen.` : `„${n.s}“ passt an dieser Stelle nicht.`);
  }
  return z;
}
