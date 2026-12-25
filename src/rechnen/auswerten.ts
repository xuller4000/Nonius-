/** Wertet Formelbäume mit Einheiten aus. */
import { Rechenfehler, leseZeile, normName, type Anzeige, type Knoten, type Zeile } from './baum';
import { OHNE, dimGleich, dimHoch, dimMal, dimlos, einheitText, vorschlag, type Dim, type Einheitenausdruck } from './einheiten';
import * as N from './zahlen';

export interface Groesse { art: 'zahl'; w: number; dim: Dim }
export interface Matrix { art: 'matrix'; z: number; s: number; w: number[]; dim: Dim }
export interface Wahrheit { art: 'wahr'; w: boolean }
export interface Text { art: 'text'; w: string }
export type Wert = Groesse | Matrix | Wahrheit | Text;

export interface Eintrag {
  wert: Wert;
  einheit?: Einheitenausdruck;
  /** unveränderte Eingabe wie „12“ in 12 kN, damit im Rechengang nichts gerundet wird */
  text?: string;
  beschreibung?: string;
  quelle?: string;
}
export interface Funktion { parameter: string[]; ausdruck: Knoten; umgebung: Umgebung }

export interface Kurve { x: number[]; y: number[]; xEinheit: Einheitenausdruck; yEinheit: Einheitenausdruck; xName: string; yName: string; punkte: boolean }

export interface Umfeld {
  /** Spalten einer CSV-Datei im Projekt */
  csv?: (datei: string) => { kopf: string[]; spalten: number[][] } | undefined;
  /** Messwerte importierter STEP-Modelle in SI */
  modell?: (name: string) => Record<string, { w: number; dim: Dim }> | undefined;
}

export class Umgebung {
  werte = new Map<string, Eintrag>();
  funktionen = new Map<string, Funktion>();
  constructor(readonly umfeld: Umfeld = {}, readonly eltern?: Umgebung) {}
  hole(n: string): Eintrag | undefined { return this.werte.get(n) ?? this.eltern?.hole(n); }
  funktion(n: string): Funktion | undefined { return this.funktionen.get(n) ?? this.eltern?.funktion(n); }
  kennt = (n: string): boolean => this.hole(n) !== undefined;
  /** Stand einfrieren: spätere Neudefinitionen ändern bereits definierte Funktionen nicht */
  kopie(): Umgebung {
    const u = new Umgebung(this.umfeld);
    const alle = (e: Umgebung) => {
      if (e.eltern) alle(e.eltern);
      e.werte.forEach((v, k) => u.werte.set(k, v));
      e.funktionen.forEach((v, k) => u.funktionen.set(k, v));
    };
    alle(this);
    return u;
  }
}

const zahl = (w: number, dim: Dim = OHNE): Groesse => ({ art: 'zahl', w, dim });
const KONSTANTEN: Record<string, Groesse> = {
  π: zahl(Math.PI), e: zahl(Math.E), g: zahl(9.80665, [1, 0, -2, 0, 0, 0, 0]), '∞': zahl(Infinity),
};
export const istKonstante = (n: string) => Object.hasOwn(KONSTANTEN, n);

export const FUNKTIONEN: { name: string; muster: string; hilfe: string }[] = [
  { name: 'wurzel', muster: 'wurzel(§)', hilfe: 'Quadratwurzel, mit zweitem Wert n-te Wurzel' },
  { name: 'sin', muster: 'sin(§)', hilfe: 'Sinus, Winkel in ° oder rad' },
  { name: 'cos', muster: 'cos(§)', hilfe: 'Kosinus' },
  { name: 'tan', muster: 'tan(§)', hilfe: 'Tangens' },
  { name: 'arcsin', muster: 'arcsin(§)', hilfe: 'Umkehrung von sin' },
  { name: 'arccos', muster: 'arccos(§)', hilfe: 'Umkehrung von cos' },
  { name: 'arctan', muster: 'arctan(§)', hilfe: 'Umkehrung von tan, mit zwei Werten vorzeichenrichtig (y; x)' },
  { name: 'exp', muster: 'exp(§)', hilfe: 'e hoch' },
  { name: 'ln', muster: 'ln(§)', hilfe: 'natürlicher Logarithmus' },
  { name: 'log', muster: 'log(§)', hilfe: 'Zehnerlogarithmus' },
  { name: 'min', muster: 'min(§; )', hilfe: 'kleinster Wert' },
  { name: 'max', muster: 'max(§; )', hilfe: 'größter Wert' },
  { name: 'wenn', muster: 'wenn(§; ; )', hilfe: 'Bedingung; dann; sonst' },
  { name: 'runde', muster: 'runde(§; 2)', hilfe: 'auf n Nachkommastellen, bei Größen in der angegebenen Einheit: runde(d; 1 mm)' },
  { name: 'aufrunden', muster: 'aufrunden(§)', hilfe: 'nächstgrößere ganze Zahl oder Vielfaches: aufrunden(d; 5 mm)' },
  { name: 'interp', muster: 'interp(§; ; )', hilfe: 'x-Liste; y-Liste; x. Linear zwischen den Stützstellen' },
  { name: 'integral', muster: 'integral(§; x; ; )', hilfe: 'Ausdruck; Variable; von; bis' },
  { name: 'summe', muster: 'summe(§; i; 1; )', hilfe: 'Ausdruck; Laufvariable; von; bis, oder Summe einer Liste' },
  { name: 'ableitung', muster: 'ableitung(§; x; )', hilfe: 'Ausdruck; Variable; Stelle' },
  { name: 'nullstelle', muster: 'nullstelle(§; x; ; )', hilfe: 'Ausdruck; Variable; von; bis. Auch a == b als Ausdruck' },
  { name: 'loese', muster: 'loese(§; )', hilfe: 'lineares Gleichungssystem A·x = b' },
  { name: 'det', muster: 'det(§)', hilfe: 'Determinante' },
  { name: 'inv', muster: 'inv(§)', hilfe: 'Kehrmatrix' },
  { name: 'transp', muster: 'transp(§)', hilfe: 'Matrix stürzen' },
  { name: 'norm', muster: 'norm(§)', hilfe: 'Länge eines Vektors' },
  { name: 'kreuz', muster: 'kreuz(§; )', hilfe: 'Kreuzprodukt' },
  { name: 'eigenwerte', muster: 'eigenwerte(§)', hilfe: 'Eigenwerte, z. B. Hauptspannungen, absteigend' },
  { name: 'mittel', muster: 'mittel(§)', hilfe: 'Mittelwert einer Liste' },
  { name: 'stabw', muster: 'stabw(§)', hilfe: 'Standardabweichung einer Messreihe (n − 1)' },
  { name: 'anzahl', muster: 'anzahl(§)', hilfe: 'Anzahl der Werte' },
  { name: 'bereich', muster: 'bereich(§; ; 11)', hilfe: 'von; bis; Anzahl. Gleichmäßig verteilte Liste' },
  { name: 'csv', muster: 'csv("§"; 1)', hilfe: 'Datei; Spalte als Nummer oder "Name"' },
  { name: 'modell', muster: 'modell("§"; "volumen")', hilfe: 'Messwert aus einem STEP-Modell' },
];
const ALIAS: Record<string, string> = {
  sqrt: 'wurzel', asin: 'arcsin', acos: 'arccos', atan: 'arctan', if: 'wenn', round: 'runde', ceil: 'aufrunden', lg: 'log',
  löse: 'loese', sum: 'summe', Σ: 'summe', mean: 'mittel',
};
export const EINGEBAUT = new Set([...FUNKTIONEN.map((f) => f.name), 'sinh', 'cosh', 'tanh']);
export const echterName = (n: string) => ALIAS[n] ?? n;

const DIMNAMEN: [Dim, string][] = [
  [[1, 0, 0, 0, 0, 0, 0], 'eine Länge'], [[2, 0, 0, 0, 0, 0, 0], 'eine Fläche'], [[3, 0, 0, 0, 0, 0, 0], 'ein Volumen'],
  [[4, 0, 0, 0, 0, 0, 0], 'ein Flächenträgheitsmoment'], [[0, 1, 0, 0, 0, 0, 0], 'eine Masse'], [[0, 0, 1, 0, 0, 0, 0], 'eine Zeit'],
  [[1, 1, -2, 0, 0, 0, 0], 'eine Kraft'], [[-1, 1, -2, 0, 0, 0, 0], 'eine Spannung oder ein Druck'],
  [[2, 1, -2, 0, 0, 0, 0], 'ein Moment oder eine Energie'], [[2, 1, -3, 0, 0, 0, 0], 'eine Leistung'],
  [[1, 0, -1, 0, 0, 0, 0], 'eine Geschwindigkeit'], [[1, 0, -2, 0, 0, 0, 0], 'eine Beschleunigung'],
  [[0, 0, 0, 0, 1, 0, 0], 'eine Temperatur'], [[0, 0, 0, 1, 0, 0, 0], 'eine Stromstärke'], [[-3, 1, 0, 0, 0, 0, 0], 'eine Dichte'],
  [[0, 1, -2, 0, 0, 0, 0], 'eine Federrate oder Linienlast'],
];
export const dimText = (d: Dim): string => {
  if (dimlos(d)) return 'eine reine Zahl';
  return DIMNAMEN.find(([x]) => dimGleich(x, d))?.[1] ?? `eine Größe in ${einheitText(vorschlag(d, 1))}`;
};

const alsZahl = (w: Wert, wozu: string): Groesse => {
  if (w.art === 'zahl') return w;
  if (w.art === 'matrix' && w.w.length === 1) return zahl(w.w[0], w.dim);
  throw new Rechenfehler(`${wozu} braucht eine einzelne Zahl${w.art === 'matrix' ? ', keine Liste' : ''}.`);
};
const alsReine = (w: Wert, wozu: string): number => {
  const z = alsZahl(w, wozu);
  if (!dimlos(z.dim)) throw new Rechenfehler(`${wozu} braucht eine reine Zahl, das hier ist ${dimText(z.dim)}.`);
  return z.w;
};
const alsMatrix = (w: Wert, wozu: string): Matrix => {
  if (w.art === 'matrix') return w;
  if (w.art === 'zahl') return { art: 'matrix', z: 1, s: 1, w: [w.w], dim: w.dim };
  throw new Rechenfehler(`${wozu} braucht eine Liste oder Matrix.`);
};
const vereinfache = (m: Matrix): Wert => (m.z === 1 && m.s === 1 ? zahl(m.w[0], m.dim) : m);

export class Rechner {
  schritte = 0;
  constructor(public benutzt: Map<string, Eintrag> = new Map()) {}

  wert(k: Knoten, u: Umgebung): Wert {
    if (++this.schritte > 3e6) throw new Rechenfehler('Die Rechnung ist zu groß.');
    switch (k.t) {
      case 'zahl': return k.einheit ? zahl(k.wert * k.einheit.faktor + k.einheit.versatz, k.einheit.dim) : zahl(k.wert);
      case 'text': return { art: 'text', w: k.text };
      case 'name': {
        const e = u.hole(k.name);
        if (e) { this.benutzt.set(k.name, e); return e.wert; }
        if (istKonstante(k.name)) return KONSTANTEN[k.name];
        if (u.funktion(k.name)) throw new Rechenfehler(`${k.name} ist eine Funktion und braucht Klammern.`);
        throw new Rechenfehler(`${k.name} ist weiter oben nicht festgelegt.`);
      }
      case 'minus': return this.skaliere(this.wert(k.a, u), -1);
      case 'nicht': return { art: 'wahr', w: !this.wahr(k.a, u) };
      case 'betrag': return this.betrag(this.wert(k.a, u));
      case 'mitEinheit': {
        const a = this.wert(k.a, u);
        if (a.art !== 'zahl' && a.art !== 'matrix') throw new Rechenfehler('Eine Einheit passt nur hinter Zahlen.');
        if (!dimlos(a.dim)) throw new Rechenfehler('Der Ausdruck hat schon eine Einheit.');
        const f = (x: number) => x * k.einheit.faktor + k.einheit.versatz;
        return a.art === 'zahl' ? zahl(f(a.w), k.einheit.dim) : { ...a, w: a.w.map(f), dim: k.einheit.dim };
      }
      case 'op': return this.op(k.op, this.wert(k.a, u), this.wert(k.b, u));
      case 'vergleich': {
        const a = alsZahl(this.wert(k.a, u), 'Ein Vergleich'), b = alsZahl(this.wert(k.b, u), 'Ein Vergleich');
        this.gleicheDim(a, b, 'vergleichen');
        // Gleitkommarauschen darf einen Nachweis nicht kippen
        const eps = 1e-12 * Math.max(Math.abs(a.w), Math.abs(b.w));
        const gleich = a.w === b.w || Math.abs(a.w - b.w) <= eps;
        const w = { '<': !gleich && a.w < b.w, '<=': gleich || a.w < b.w, '>': !gleich && a.w > b.w, '>=': gleich || a.w > b.w, '==': gleich, '!=': !gleich }[k.op];
        return { art: 'wahr', w };
      }
      case 'logik': return { art: 'wahr', w: k.op === 'und' ? this.wahr(k.a, u) && this.wahr(k.b, u) : this.wahr(k.a, u) || this.wahr(k.b, u) };
      case 'matrix': {
        const werte = k.zeilen.map((z) => z.map((e) => alsZahl(this.wert(e, u), 'Ein Matrixfeld')));
        const alle = werte.flat();
        // Eine blanke Null passt zu jeder Einheit
        const mass = alle.find((g) => !(g.w === 0 && dimlos(g.dim))) ?? alle[0];
        for (const g of alle) if (!dimGleich(g.dim, mass.dim) && !(g.w === 0 && dimlos(g.dim))) {
          throw new Rechenfehler(`In einer Liste oder Matrix müssen alle Werte dieselbe Art haben, hier stehen ${dimText(mass.dim)} und ${dimText(g.dim)}.`);
        }
        return { art: 'matrix', z: werte.length, s: werte[0].length, w: alle.map((g) => g.w), dim: mass.dim };
      }
      case 'index': {
        const m = alsMatrix(this.wert(k.a, u), 'Der Zugriff mit [ ]');
        const i = k.i.map((x) => alsReine(this.wert(x, u), 'Die Nummer in [ ]'));
        if (i.some((x) => !Number.isInteger(x))) throw new Rechenfehler('Die Nummer in [ ] muss ganz sein.');
        const p = i.length === 1 && (m.s === 1 || m.z === 1) ? i[0] - 1 : i.length === 2 && i[0] >= 1 && i[0] <= m.z && i[1] >= 1 && i[1] <= m.s ? (i[0] - 1) * m.s + i[1] - 1 : -1;
        if (p < 0 || p >= m.w.length) throw new Rechenfehler(`Dieses Feld gibt es nicht, die Größe ist ${m.z}×${m.s}. Gezählt wird ab 1.`);
        return zahl(m.w[p], m.dim);
      }
      case 'aufruf': return this.aufruf(echterName(k.name), k, u);
    }
  }

  wahr(k: Knoten, u: Umgebung): boolean {
    const w = this.wert(k, u);
    if (w.art !== 'wahr') throw new Rechenfehler('Hier wird eine Bedingung erwartet, zum Beispiel x > 0.');
    return w.w;
  }
  skaliere(w: Wert, f: number): Wert {
    if (w.art === 'zahl') return zahl(w.w * f, w.dim);
    if (w.art === 'matrix') return { ...w, w: w.w.map((x) => x * f) };
    throw new Rechenfehler('Damit lässt sich nicht rechnen.');
  }
  betrag(w: Wert): Wert {
    if (w.art === 'zahl') return zahl(Math.abs(w.w), w.dim);
    const m = alsMatrix(w, 'Der Betrag');
    if (m.s !== 1 && m.z !== 1) throw new Rechenfehler('Der Betrag geht nur für Zahlen und Vektoren.');
    return zahl(Math.hypot(...m.w), m.dim);
  }
  gleicheDim(a: { dim: Dim }, b: { dim: Dim }, was: string) {
    if (!dimGleich(a.dim, b.dim)) throw new Rechenfehler(`Das lässt sich nicht ${was}: links steht ${dimText(a.dim)}, rechts ${dimText(b.dim)}.`);
  }

  op(op: '+' | '-' | '*' | '/' | '^', a: Wert, b: Wert): Wert {
    if ((a.art !== 'zahl' && a.art !== 'matrix') || (b.art !== 'zahl' && b.art !== 'matrix')) throw new Rechenfehler('Damit lässt sich nicht rechnen.');
    if (op === '^') {
      const p = alsReine(b, 'Die Hochzahl');
      if (a.art === 'matrix') {
        if (a.z === 1 || a.s === 1) throw new Rechenfehler('Einen Vektor kann man nicht potenzieren. Für den Betrag |v| schreiben.');
        if (!Number.isInteger(p) || p < 1 || p > 64) throw new Rechenfehler('Matrizen lassen sich nur mit ganzen Zahlen ab 1 potenzieren, die Kehrmatrix heißt inv(A).');
        let r: Wert = a;
        for (let i = 1; i < p; i++) r = this.op('*', r, a);
        return r;
      }
      if (a.w < 0 && !Number.isInteger(p)) throw new Rechenfehler('Aus einer negativen Zahl gibt es hier keine Wurzel.');
      if (a.w === 0 && p < 0) throw new Rechenfehler('Hier wird durch null geteilt.');
      return zahl(a.w ** p, dimHoch(a.dim, p));
    }
    if (op === '+' || op === '-') {
      this.gleicheDim(a, b, op === '+' ? 'addieren' : 'subtrahieren');
      const v = op === '+' ? 1 : -1;
      if (a.art === 'zahl' && b.art === 'zahl') return zahl(a.w + v * b.w, a.dim);
      if (a.art === 'matrix' && b.art === 'matrix') {
        if (a.z !== b.z || a.s !== b.s) throw new Rechenfehler(`Die Größen passen nicht: ${a.z}×${a.s} und ${b.z}×${b.s}.`);
        return { ...a, w: a.w.map((x, i) => x + v * b.w[i]) };
      }
      throw new Rechenfehler('Zahl und Matrix lassen sich nicht addieren.');
    }
    if (op === '/') {
      if (b.art === 'matrix') throw new Rechenfehler('Durch eine Matrix teilt man mit loese(A; b).');
      if (b.w === 0) throw new Rechenfehler('Hier wird durch null geteilt.');
      const dim = dimMal(a.dim, b.dim, -1);
      return a.art === 'zahl' ? zahl(a.w / b.w, dim) : { ...a, w: a.w.map((x) => x / b.w), dim };
    }
    const dim = dimMal(a.dim, b.dim);
    if (a.art === 'zahl' && b.art === 'zahl') return zahl(a.w * b.w, dim);
    if (a.art === 'zahl') return { ...(b as Matrix), w: (b as Matrix).w.map((x) => x * a.w), dim };
    if (b.art === 'zahl') return { ...a, w: a.w.map((x) => x * b.w), dim };
    // Zwei gleich lange Spaltenvektoren: Skalarprodukt wie in Mathcad
    if (a.s === 1 && b.s === 1 && a.z === b.z) return zahl(a.w.reduce((s, x, i) => s + x * b.w[i], 0), dim);
    return vereinfache({ art: 'matrix', ...N.malMatrix(a, b), dim });
  }

  /** Funktion einer Variablen in SI-Zahlen, für Integral, Ableitung, Nullstelle und Diagramm */
  einzeln(k: Knoten, name: string, dimX: Dim, u: Umgebung): { f: (x: number) => number; dim: () => Dim } {
    let dim: Dim | undefined;
    const innen = new Umgebung(u.umfeld, u);
    const f = (x: number) => {
      innen.werte.set(name, { wert: zahl(x, dimX) });
      const w = alsZahl(this.wert(k, innen), 'Der Ausdruck');
      if (dim && !dimGleich(dim, w.dim) && w.w !== 0) throw new Rechenfehler('Der Ausdruck wechselt innerhalb des Bereichs die Einheit.');
      if (!dim || w.w !== 0) dim = w.dim;
      this.benutzt.delete(name);
      return w.w;
    };
    return { f, dim: () => dim ?? OHNE };
  }

  aufruf(name: string, k: Knoten & { t: 'aufruf' }, u: Umgebung): Wert {
    const eigene = u.funktion(k.name);
    if (eigene) {
      if (k.args.length !== eigene.parameter.length) throw new Rechenfehler(`${k.name} erwartet ${eigene.parameter.length} Werte, angegeben sind ${k.args.length}.`);
      const innen = new Umgebung(u.umfeld, eigene.umgebung);
      eigene.parameter.forEach((p, i) => innen.werte.set(p, { wert: this.wert(k.args[i], u) }));
      const r = new Rechner();
      r.schritte = this.schritte;
      const w = r.wert(eigene.ausdruck, innen);
      this.schritte = r.schritte;
      return w;
    }
    if (!EINGEBAUT.has(name)) throw new Rechenfehler(u.kennt(k.name) ? `Zwischen ${k.name} und der Klammer fehlt ein Malzeichen.` : `Die Funktion ${k.name} kenne ich nicht.`);
    const anzahl = (min: number, max = min) => {
      if (k.args.length < min || k.args.length > max) {
        const f = FUNKTIONEN.find((x) => x.name === name);
        throw new Rechenfehler(`${name} erwartet ${min === max ? min : `${min} bis ${max}`} Angaben, mit Strichpunkt getrennt${f ? ` (${f.hilfe})` : ''}.`);
      }
    };
    const w = (i: number) => this.wert(k.args[i], u);
    const z = (i: number) => alsZahl(w(i), name);
    const rein = (i: number) => alsReine(w(i), name);
    const variable = (i: number) => {
      const v = k.args[i];
      if (v.t !== 'name') throw new Rechenfehler(`Als ${i + 1}. Angabe braucht ${name} den Namen der Variablen.`);
      return v.name;
    };
    const vektor = (m: Matrix) => { if (m.s !== 1 && m.z !== 1) throw new Rechenfehler(`${name} braucht eine Liste, keine Matrix.`); return m; };
    const endlich = (x: number) => { if (!Number.isFinite(x)) throw new Rechenfehler(`${name} ist für diesen Wert nicht definiert.`); return x; };

    switch (name) {
      case 'wurzel': {
        anzahl(1, 2);
        const a = z(0), n = k.args.length > 1 ? rein(1) : 2;
        if (a.w < 0) throw new Rechenfehler('Unter der Wurzel steht ein negativer Wert.');
        return zahl(n === 2 ? Math.sqrt(a.w) : n === 3 ? Math.cbrt(a.w) : a.w ** (1 / n), dimHoch(a.dim, 1 / n));
      }
      case 'sin': case 'cos': case 'tan': case 'sinh': case 'cosh': case 'tanh': case 'exp':
        anzahl(1); return zahl(endlich(Math[name](rein(0))));
      case 'arcsin': anzahl(1); return zahl(endlich(Math.asin(rein(0))));
      case 'arccos': anzahl(1); return zahl(endlich(Math.acos(rein(0))));
      case 'arctan': {
        anzahl(1, 2);
        if (k.args.length === 1) return zahl(Math.atan(rein(0)));
        const a = z(0), b = z(1);
        this.gleicheDim(a, b, 'vergleichen');
        return zahl(Math.atan2(a.w, b.w));
      }
      case 'ln': anzahl(1); return zahl(endlich(Math.log(rein(0))));
      case 'log': anzahl(1); return zahl(endlich(Math.log10(rein(0))));
      case 'min': case 'max': {
        const alle = k.args.map((_, i) => alsMatrix(w(i), name));
        if (!alle.length || (alle.length === 1 && alle[0].w.length < 2)) throw new Rechenfehler(`${name} braucht mindestens zwei Werte, mit Strichpunkt getrennt.`);
        alle.forEach((a) => this.gleicheDim(alle[0], a, 'vergleichen'));
        const werte = alle.flatMap((a) => a.w);
        return zahl(werte.reduce((x, y) => Math[name](x, y)), alle[0].dim);
      }
      case 'wenn': anzahl(3); return this.wahr(k.args[0], u) ? w(1) : w(2);
      case 'runde': case 'aufrunden': {
        anzahl(1, 2);
        const a = z(0);
        const f = name === 'runde' ? Math.round : (x: number) => Math.ceil(x - 1e-9 * Math.max(1, Math.abs(x)));
        const zweite = k.args.length > 1 ? z(1) : undefined;
        if (!dimlos(a.dim) || (name === 'aufrunden' && zweite)) {
          if (!zweite) throw new Rechenfehler(`Worauf soll gerundet werden? Zum Beispiel ${name}(d; 1 mm).`);
          this.gleicheDim(a, zweite, 'runden');
          return zahl(f(a.w / zweite.w) * zweite.w, a.dim);
        }
        const p = 10 ** (zweite ? zweite.w : 0);
        return zahl(f(a.w * p) / p);
      }
      case 'interp': {
        anzahl(3);
        const xs = vektor(alsMatrix(w(0), name)), ys = vektor(alsMatrix(w(1), name)), x = z(2);
        this.gleicheDim(xs, x, 'interpolieren');
        return zahl(N.interpoliere(xs.w, ys.w, x.w), ys.dim);
      }
      case 'integral': {
        anzahl(4);
        const a = z(2), b = z(3);
        this.gleicheDim(a, b, 'als Grenzen verwenden');
        const e = this.einzeln(k.args[0], variable(1), a.dim, u);
        const r = N.integral(e.f, a.w, b.w);
        if (a.w === b.w) e.f(a.w);
        return zahl(r, dimMal(e.dim(), a.dim));
      }
      case 'summe': {
        if (k.args.length === 1) { const m = vektor(alsMatrix(w(0), name)); return zahl(m.w.reduce((x, y) => x + y, 0), m.dim); }
        anzahl(4);
        const a = rein(2), b = rein(3);
        if (!Number.isInteger(a) || !Number.isInteger(b) || b - a > 1e6) throw new Rechenfehler('Die Grenzen der Summe müssen ganze Zahlen sein, höchstens eine Million Summanden.');
        const e = this.einzeln(k.args[0], variable(1), OHNE, u);
        let s = 0;
        for (let i = a; i <= b; i++) s += e.f(i);
        return zahl(s, e.dim());
      }
      case 'ableitung': {
        anzahl(3);
        const x = z(2);
        const e = this.einzeln(k.args[0], variable(1), x.dim, u);
        const r = N.ableitung(e.f, x.w);
        return zahl(r, dimMal(e.dim(), x.dim, -1));
      }
      case 'nullstelle': {
        anzahl(4);
        const a = z(2), b = z(3);
        this.gleicheDim(a, b, 'als Grenzen verwenden');
        let k0 = k.args[0];
        if (k0.t === 'vergleich' && k0.op === '==') k0 = { t: 'op', op: '-', a: k0.a, b: k0.b };
        const roh = this.einzeln(k0, variable(1), a.dim, u).f;
        // Einzelne Polstellen im Bereich sind erlaubt, ein durchgehender Fehler nicht
        let letzter: Rechenfehler | undefined, gut = 0;
        const f = (x: number) => {
          try { const y = roh(x); gut++; return y; } catch (e) { if (!(e instanceof Rechenfehler)) throw e; letzter = e; return NaN; }
        };
        let r: ReturnType<typeof N.nullstelle>;
        try { r = N.nullstelle(f, Math.min(a.w, b.w), Math.max(a.w, b.w)); } catch (e) { throw gut === 0 && letzter ? letzter : e; }
        if (r.mehrere) this.hinweise.push('Im Bereich liegen mehrere Nullstellen, genommen ist die erste.');
        return zahl(r.x, a.dim);
      }
      case 'loese': {
        anzahl(2);
        const A = alsMatrix(w(0), name), b = alsMatrix(w(1), name);
        return vereinfache({ art: 'matrix', ...N.loese(A, b).x, dim: dimMal(b.dim, A.dim, -1) });
      }
      case 'det': { anzahl(1); const A = alsMatrix(w(0), name); return zahl(N.loese(A).det, dimHoch(A.dim, A.z)); }
      case 'inv': { anzahl(1); const A = alsMatrix(w(0), name); return vereinfache({ art: 'matrix', ...N.loese(A, N.einheitsmatrix(A.z)).x, dim: dimHoch(A.dim, -1) }); }
      case 'transp': {
        anzahl(1);
        const A = alsMatrix(w(0), name);
        return { ...A, z: A.s, s: A.z, w: Array.from({ length: A.w.length }, (_, i) => A.w[(i % A.z) * A.s + Math.floor(i / A.z)]) };
      }
      case 'norm': anzahl(1); return this.betrag(w(0));
      case 'kreuz': {
        anzahl(2);
        const a = alsMatrix(w(0), name), b = alsMatrix(w(1), name);
        if (a.w.length !== 3 || b.w.length !== 3) throw new Rechenfehler('Das Kreuzprodukt braucht zwei Vektoren mit drei Einträgen.');
        const [x, y, q] = a.w, [r, s, t] = b.w;
        return { art: 'matrix', z: 3, s: 1, w: [y * t - q * s, q * r - x * t, x * s - y * r], dim: dimMal(a.dim, b.dim) };
      }
      case 'eigenwerte': { anzahl(1); const A = alsMatrix(w(0), name); const e = N.eigenwerte(A); return vereinfache({ art: 'matrix', z: e.length, s: 1, w: e, dim: A.dim }); }
      case 'mittel': { anzahl(1); const m = vektor(alsMatrix(w(0), name)); return zahl(m.w.reduce((x, y) => x + y, 0) / m.w.length, m.dim); }
      case 'stabw': {
        anzahl(1);
        const m = vektor(alsMatrix(w(0), name));
        if (m.w.length < 2) throw new Rechenfehler('Für die Standardabweichung braucht es mindestens zwei Werte.');
        const mw = m.w.reduce((x, y) => x + y, 0) / m.w.length;
        return zahl(Math.sqrt(m.w.reduce((s, x) => s + (x - mw) ** 2, 0) / (m.w.length - 1)), m.dim);
      }
      case 'anzahl': anzahl(1); return zahl(alsMatrix(w(0), name).w.length);
      case 'bereich': {
        anzahl(3);
        const a = z(0), b = z(1), n = rein(2);
        this.gleicheDim(a, b, 'als Bereich verwenden');
        if (!Number.isInteger(n) || n < 2 || n > 1e5) throw new Rechenfehler('Die Anzahl muss eine ganze Zahl ab 2 sein.');
        return { art: 'matrix', z: n, s: 1, w: Array.from({ length: n }, (_, i) => a.w + ((b.w - a.w) * i) / (n - 1)), dim: a.dim };
      }
      case 'csv': {
        anzahl(2);
        const datei = w(0), sp = w(1);
        if (datei.art !== 'text') throw new Rechenfehler('Der Dateiname gehört in Anführungszeichen.');
        const t = u.umfeld.csv?.(datei.w);
        if (!t) throw new Rechenfehler(`Die Datei „${datei.w}“ liegt nicht im Ordner daten der Arbeit.`);
        const i = sp.art === 'text' ? t.kopf.indexOf(sp.w) : alsReine(sp, name) - 1;
        if (!t.spalten[i]) throw new Rechenfehler(`Diese Spalte gibt es nicht. Vorhanden: ${t.kopf.join(', ')}.`);
        return { art: 'matrix', z: t.spalten[i].length, s: 1, w: t.spalten[i], dim: OHNE };
      }
      case 'modell': {
        anzahl(2);
        const n = w(0), was = w(1);
        if (n.art !== 'text' || was.art !== 'text') throw new Rechenfehler('Modell und Messwert gehören in Anführungszeichen.');
        const m = u.umfeld.modell?.(n.w);
        if (!m) throw new Rechenfehler(`Ein Modell „${n.w}“ ist nicht importiert.`);
        if (!m[was.w]) throw new Rechenfehler(`„${was.w}“ gibt es bei diesem Modell nicht. Vorhanden: ${Object.keys(m).join(', ')}.`);
        return zahl(m[was.w].w, m[was.w].dim);
      }
    }
    throw new Rechenfehler(`Die Funktion ${k.name} kenne ich nicht.`);
  }
  hinweise: string[] = [];
}

export type ZeilenTyp = 'leer' | 'groesse' | 'funktion' | 'ausdruck' | 'nachweis' | 'diagramm' | 'fehler';
export interface Ergebnis {
  typ: ZeilenTyp;
  quelltext: string;
  zeile?: Zeile;
  wert?: Wert;
  einheit?: Einheitenausdruck;
  /** Eingabewert statt berechneter Größe */
  eingabe: boolean;
  kurven?: Kurve[];
  benutzt: Map<string, Eintrag>;
  warnungen: string[];
  fehler?: string;
  anzeige: Anzeige;
}

/** reine Eingabe wie 12 kN, −3 MPa oder [1; 2; 3] mm */
const istEingabe = (k: Knoten): boolean =>
  k.t === 'zahl' || k.t === 'text' || (k.t === 'minus' && istEingabe(k.a)) || (k.t === 'mitEinheit' && istEingabe(k.a)) ||
  (k.t === 'matrix' && k.zeilen.every((z) => z.every(istEingabe)));

const literal = (k: Knoten): { text: string; einheit?: Einheitenausdruck } | undefined => {
  if (k.t === 'zahl') return { text: k.text, einheit: k.einheit };
  if (k.t === 'minus') { const l = literal(k.a); return l && { ...l, text: '-' + l.text }; }
  return undefined;
};
const ersteEinheit = (k: Knoten): Einheitenausdruck | undefined => {
  if (k.t === 'zahl' || k.t === 'mitEinheit') return k.einheit;
  if (k.t === 'minus') return ersteEinheit(k.a);
  if (k.t === 'matrix') return k.zeilen.flat().map(ersteEinheit).find(Boolean);
  return undefined;
};

/** Größter Betrag, nach dem sich die Anzeigeeinheit richtet */
const groesste = (w: Groesse | Matrix) => (w.art === 'zahl' ? w.w : Math.max(...w.w.map(Math.abs)));

export function rechneZeile(quelltext: string, u: Umgebung): Ergebnis {
  const e: Ergebnis = { typ: 'leer', quelltext, eingabe: false, benutzt: new Map(), warnungen: [], anzeige: 'ergebnis' };
  try {
    const z = leseZeile(quelltext, u.kennt);
    e.zeile = z;
    e.warnungen = z.warnungen;
    const k = z.ausdruck;
    if (!k) { if (z.name) throw new Rechenfehler('Rechts von := fehlt der Wert.'); return e; }
    const r = new Rechner(e.benutzt);

    if (z.parameter && z.name) {
      if (EINGEBAUT.has(echterName(z.name))) throw new Rechenfehler(`${z.name} gibt es schon als eingebaute Funktion.`);
      u.funktionen.set(z.name, { parameter: z.parameter, ausdruck: k, umgebung: u.kopie() });
      u.werte.delete(z.name);
      e.typ = 'funktion';
      e.anzeige = z.anzeige ?? 'formel';
      return e;
    }
    if (k.t === 'aufruf' && k.name === 'diagramm') {
      e.typ = 'diagramm';
      e.kurven = kurven(k, z, r, u);
      e.anzeige = z.anzeige ?? 'ergebnis';
      return e;
    }
    const w = r.wert(k, u);
    e.warnungen.push(...r.hinweise);
    e.wert = w;
    if (w.art === 'zahl' && Number.isNaN(w.w)) throw new Rechenfehler('Das Ergebnis ist nicht definiert.');
    if (w.art === 'text') throw new Rechenfehler('Ein Text allein ist keine Rechnung.');
    if (w.art === 'wahr') {
      if (z.einheit) throw new Rechenfehler('Ein Nachweis hat keine Einheit.');
      if (z.name) throw new Rechenfehler('Ein Nachweis steht ohne Namen, zum Beispiel S >= 1,5.');
      e.typ = 'nachweis';
      e.anzeige = z.anzeige ?? 'ergebnis';
      return e;
    }
    e.eingabe = istEingabe(k);
    const l = literal(k);
    const alt = k.t === 'name' ? u.hole(k.name) : undefined;
    e.einheit = z.einheit ?? ersteEinheit(istEingabe(k) ? k : { t: 'text', text: '' }) ?? alt?.einheit ?? vorschlag(w.dim, groesste(w));
    if (!dimGleich(e.einheit.dim, w.dim)) {
      throw new Rechenfehler(`Das Ergebnis ist ${dimText(w.dim)} (${einheitText(vorschlag(w.dim, groesste(w))) || 'ohne Einheit'}), verlangt ist ${einheitText(e.einheit)}.`);
    }
    e.typ = z.name ? 'groesse' : 'ausdruck';
    e.anzeige = z.anzeige ?? (e.eingabe ? 'ergebnis' : 'rechengang');
    if (z.name) {
      if (z.name === 'π' || z.name === '∞') throw new Rechenfehler(`${z.name} ist eine feste Konstante.`);
      u.funktionen.delete(z.name);
      u.werte.set(z.name, {
        wert: w, einheit: e.einheit, text: l && !z.einheit ? l.text : undefined, beschreibung: z.beschreibung, quelle: z.quelle,
      });
    }
    return e;
  } catch (f) {
    if (!(f instanceof Rechenfehler) && !(f instanceof RangeError)) throw f;
    e.typ = 'fehler';
    e.fehler = f instanceof Rechenfehler ? f.message : 'Die Funktion ruft sich endlos selbst auf.';
    // Wer auf eine fehlerhafte Größe aufbaut, soll nicht still mit dem alten Wert weiterrechnen
    const n = /^\s*([\p{L}][\p{L}\d_']*)\s*(?:\([^)]*\))?\s*:=/u.exec(quelltext);
    if (n) { u.werte.delete(normName(n[1])); u.funktionen.delete(normName(n[1])); }
    return e;
  }
}

/** diagramm(f(x); x; von; bis)  oder  diagramm(xListe; yListe) */
function kurven(k: Knoten & { t: 'aufruf' }, z: Zeile, r: Rechner, u: Umgebung): Kurve[] {
  const name = (a: Knoten) => (a.t === 'name' ? a.name : a.t === 'aufruf' ? a.name : '');
  const passe = (y: number[], dim: Dim) => {
    const e = z.einheit ?? vorschlag(dim, Math.max(...y.filter(Number.isFinite).map(Math.abs), 0));
    if (!dimGleich(e.dim, dim)) throw new Rechenfehler(`Die y-Werte sind ${dimText(dim)}, verlangt ist ${einheitText(e)}.`);
    return e;
  };
  if (k.args.length === 2) {
    const x = alsMatrix(r.wert(k.args[0], u), 'diagramm'), y = alsMatrix(r.wert(k.args[1], u), 'diagramm');
    if (x.w.length !== y.w.length) throw new Rechenfehler(`Beide Listen müssen gleich lang sein, hier sind es ${x.w.length} und ${y.w.length} Werte.`);
    const xE = (k.args[0].t === 'name' && u.hole(k.args[0].name)?.einheit) || vorschlag(x.dim, groesste(x));
    const yE = z.einheit ? passe(y.w, y.dim) : (k.args[1].t === 'name' && u.hole(k.args[1].name)?.einheit) || passe(y.w, y.dim);
    const teile = (v: number, e: Einheitenausdruck) => (v - e.versatz) / e.faktor;
    return [{ x: x.w.map((v) => teile(v, xE)), y: y.w.map((v) => teile(v, yE)), xEinheit: xE, yEinheit: yE, xName: name(k.args[0]), yName: name(k.args[1]), punkte: x.w.length <= 60 }];
  }
  if (k.args.length < 4) throw new Rechenfehler('diagramm braucht Ausdruck; Variable; von; bis oder zwei Listen.');
  const n = k.args.length;
  const v = k.args[n - 3];
  if (v.t !== 'name') throw new Rechenfehler('Vor den Grenzen steht der Name der Variablen, zum Beispiel diagramm(f(x); x; 0; 10).');
  const a = alsZahl(r.wert(k.args[n - 2], u), 'diagramm'), b = alsZahl(r.wert(k.args[n - 1], u), 'diagramm');
  r.gleicheDim(a, b, 'als Grenzen verwenden');
  const grenze = [k.args[n - 1], k.args[n - 2]].map((g) => (g.t === 'name' ? u.hole(g.name)?.einheit : ersteEinheit(g))).find(Boolean);
  const xE = grenze ?? vorschlag(a.dim, Math.max(Math.abs(a.w), Math.abs(b.w)));
  const roh = k.args.slice(0, n - 3).map((f) => {
    const e = r.einzeln(f, v.name, a.dim, u);
    const x: number[] = [], y: number[] = [];
    for (let i = 0; i <= 160; i++) {
      const xi = a.w + ((b.w - a.w) * i) / 160;
      let yi = NaN;
      try { yi = e.f(xi); } catch (f) { if (i > 0 && i < 160) throw f; /* Randpunkt darf undefiniert sein, z. B. 1/x bei 0 */ }
      x.push((xi - xE.versatz) / xE.faktor); y.push(yi);
    }
    return { x, y, dim: e.dim(), yName: name(f) };
  });
  roh.forEach((c) => r.gleicheDim(roh[0], c, 'in ein Diagramm zeichnen'));
  const yE = passe(roh.flatMap((c) => c.y), roh[0].dim);
  return roh.map((c) => ({ x: c.x, y: c.y.map((y) => (y - yE.versatz) / yE.faktor), xEinheit: xE, yEinheit: yE, xName: v.name, yName: c.yName, punkte: false }));
}
