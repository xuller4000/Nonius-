/** Numerik ohne Einheiten */
import { Rechenfehler } from './baum';

export interface Feld { z: number; s: number; w: number[] }

export function malMatrix(a: Feld, b: Feld): Feld {
  if (a.s !== b.z) throw new Rechenfehler(`Matrizen passen nicht zusammen: ${a.z}×${a.s} mal ${b.z}×${b.s}.`);
  const w = new Array<number>(a.z * b.s).fill(0);
  for (let i = 0; i < a.z; i++) for (let k = 0; k < a.s; k++) for (let j = 0; j < b.s; j++) w[i * b.s + j] += a.w[i * a.s + k] * b.w[k * b.s + j];
  return { z: a.z, s: b.s, w };
}

/** LU mit Spaltenpivotierung. Liefert Lösung und Determinante. */
export function loese(a: Feld, b?: Feld): { x: Feld; det: number } {
  const n = a.z;
  if (a.s !== n) throw new Rechenfehler('Dafür muss die Matrix quadratisch sein.');
  if (b && b.z !== n) throw new Rechenfehler('Die rechte Seite hat nicht so viele Zeilen wie die Matrix.');
  const m = a.w.slice();
  const s = b?.s ?? 0;
  const r = b ? b.w.slice() : [];
  const groesse = Math.max(...m.map(Math.abs));
  let det = 1;
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(m[i * n + k]) > Math.abs(m[p * n + k])) p = i;
    if (Math.abs(m[p * n + k]) <= groesse * 1e-13) {
      if (b) throw new Rechenfehler('Das Gleichungssystem ist nicht eindeutig lösbar (Determinante null).');
      return { x: { z: n, s: 0, w: [] }, det: 0 };
    }
    if (p !== k) {
      for (let j = 0; j < n; j++) [m[k * n + j], m[p * n + j]] = [m[p * n + j], m[k * n + j]];
      for (let j = 0; j < s; j++) [r[k * s + j], r[p * s + j]] = [r[p * s + j], r[k * s + j]];
      det = -det;
    }
    det *= m[k * n + k];
    for (let i = k + 1; i < n; i++) {
      const f = m[i * n + k] / m[k * n + k];
      for (let j = k; j < n; j++) m[i * n + j] -= f * m[k * n + j];
      for (let j = 0; j < s; j++) r[i * s + j] -= f * r[k * s + j];
    }
  }
  for (let j = 0; j < s; j++) for (let i = n - 1; i >= 0; i--) {
    let x = r[i * s + j];
    for (let k = i + 1; k < n; k++) x -= m[i * n + k] * r[k * s + j];
    r[i * s + j] = x / m[i * n + i];
  }
  return { x: { z: n, s, w: r }, det };
}

export const einheitsmatrix = (n: number): Feld => ({ z: n, s: n, w: Array.from({ length: n * n }, (_, i) => (i % (n + 1) === 0 ? 1 : 0)) });

/** Eigenwerte einer symmetrischen Matrix nach Jacobi, absteigend. Für Hauptspannungen. */
export function eigenwerte(a: Feld): number[] {
  const n = a.z;
  if (a.s !== n) throw new Rechenfehler('Eigenwerte gibt es nur für quadratische Matrizen.');
  const m = a.w.slice();
  const g = Math.max(...m.map(Math.abs));
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) {
    if (Math.abs(m[i * n + j] - m[j * n + i]) > g * 1e-9) throw new Rechenfehler('Eigenwerte berechne ich nur für symmetrische Matrizen, etwa Spannungstensoren.');
  }
  for (let lauf = 0; lauf < 100; lauf++) {
    let neben = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      const apq = m[p * n + q];
      neben = Math.max(neben, Math.abs(apq));
      if (Math.abs(apq) <= g * 1e-15) continue;
      const th = (m[q * n + q] - m[p * n + p]) / (2 * apq);
      const t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.hypot(th, 1));
      const c = 1 / Math.hypot(t, 1);
      const s = t * c;
      for (let k = 0; k < n; k++) { const x = m[k * n + p], y = m[k * n + q]; m[k * n + p] = c * x - s * y; m[k * n + q] = s * x + c * y; }
      for (let k = 0; k < n; k++) { const x = m[p * n + k], y = m[q * n + k]; m[p * n + k] = c * x - s * y; m[q * n + k] = s * x + c * y; }
    }
    if (neben <= g * 1e-14) break;
  }
  return Array.from({ length: n }, (_, i) => m[i * n + i]).sort((x, y) => y - x);
}

const XK = [0.991455371120812639206854697526329, 0.949107912342758524526189684047851, 0.864864423359769072789712788640926, 0.741531185599394439863864773280788, 0.58608723546769113029414483825873, 0.405845151377397166906606412076961, 0.207784955007898467600689403773245, 0];
const WK = [0.022935322010529224963732008058970, 0.063092092629978553290700663189204, 0.104790010322250183839876322541518, 0.140653259715525918745189590510238, 0.16900472663926790282829543737134, 0.190350578064785409913256402421014, 0.204432940075298892414161999234649, 0.209482141084727828012999174891714];
const WG = [0.129484966168869693270611432679082, 0.27970539148927666790146777142378, 0.381830050505118944950369775488975, 0.417959183673469387755102040816327];

/** Gauß-Kronrod G7K15, halbiert das Intervall mit dem größten Fehler */
export function integral(f: (x: number) => number, a: number, b: number): number {
  const stueck = (u: number, o: number) => {
    const m = (u + o) / 2, h = (o - u) / 2;
    let k = 0, g = 0, betrag = 0;
    for (let i = 0; i < 8; i++) {
      const y = i === 7 ? f(m) : f(m - h * XK[i]) + f(m + h * XK[i]);
      k += WK[i] * y; betrag += WK[i] * Math.abs(y);
      if (i % 2 === 1) g += WG[(i - 1) / 2] * y;
    }
    if (!Number.isFinite(k)) throw new Rechenfehler('Die Funktion ist im Integrationsbereich nicht überall definiert.');
    return { u, o, w: k * h, e: Math.abs((k - g) * h), betrag: betrag * Math.abs(h) };
  };
  if (a === b) return 0;
  const teile = Array.from({ length: 4 }, (_, i) => stueck(a + ((b - a) * i) / 4, a + ((b - a) * (i + 1)) / 4));
  for (let n = 0; n < 2000; n++) {
    const e = teile.reduce((s, t) => s + t.e, 0);
    if (e <= 1e-10 * teile.reduce((s, t) => s + t.betrag, 0)) return teile.reduce((s, t) => s + t.w, 0);
    let i = 0;
    for (let j = 1; j < teile.length; j++) if (teile[j].e > teile[i].e) i = j;
    const t = teile[i], m = (t.u + t.o) / 2;
    teile.splice(i, 1, stueck(t.u, m), stueck(m, t.o));
  }
  throw new Rechenfehler('Das Integral konvergiert nicht. Liegt eine Polstelle im Bereich?');
}

export function nullstelle(f: (x: number) => number, a: number, b: number): { x: number; mehrere: boolean } {
  const n = 400;
  let mehrere = 0;
  let gefunden: number | undefined;
  let max = 0;
  const xs = Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
  const ys = xs.map((x) => { const y = f(x); if (Number.isFinite(y)) max = Math.max(max, Math.abs(y)); return y; });
  if (max === 0) throw new Rechenfehler('Die Funktion ist im ganzen Bereich null.');
  for (let i = 0; i <= n; i++) {
    let x: number | undefined;
    if (ys[i] === 0) x = xs[i];
    else if (i < n && ys[i] * ys[i + 1] < 0) {
      let u = xs[i], o = xs[i + 1], fu = ys[i];
      for (let k = 0; k < 200 && u !== o; k++) {
        const m = (u + o) / 2;
        if (m === u || m === o) break;
        const fm = f(m);
        if (fm === 0) { u = o = m; break; }
        if (fm * fu < 0) o = m; else { u = m; fu = fm; }
      }
      x = (u + o) / 2;
      // Vorzeichenwechsel an einer Polstelle ist keine Nullstelle
      if (Math.abs(f(x)) > Math.max(Math.abs(ys[i]), Math.abs(ys[i + 1]))) x = undefined;
    }
    if (x !== undefined) { mehrere++; gefunden ??= x; }
  }
  if (gefunden === undefined) throw new Rechenfehler('Im angegebenen Bereich gibt es keinen Vorzeichenwechsel und damit keine sichere Nullstelle.');
  return { x: gefunden, mehrere: mehrere > 1 };
}

/** Zentrale Differenzen mit Richardson-Extrapolation (Ridders) */
export function ableitung(f: (x: number) => number, x: number): number {
  let h = Math.max(Math.abs(x) * 0.05, 1e-5);
  const t: number[][] = [];
  let bestes = NaN, fehler = Infinity;
  for (let i = 0; i < 10; i++, h /= 1.6) {
    t[i] = [(f(x + h) - f(x - h)) / (2 * h)];
    let k = 1.6 * 1.6;
    for (let j = 1; j <= i; j++, k *= 1.6 * 1.6) {
      t[i][j] = (t[i][j - 1] * k - t[i - 1][j - 1]) / (k - 1);
      const e = Math.max(Math.abs(t[i][j] - t[i][j - 1]), Math.abs(t[i][j] - t[i - 1][j - 1]));
      if (e <= fehler) { fehler = e; bestes = t[i][j]; }
    }
  }
  if (!Number.isFinite(bestes)) throw new Rechenfehler('An dieser Stelle lässt sich die Funktion nicht ableiten.');
  return bestes;
}

export function interpoliere(xs: number[], ys: number[], x: number): number {
  if (xs.length !== ys.length) throw new Rechenfehler(`interp braucht zwei gleich lange Listen, hier sind es ${xs.length} und ${ys.length} Werte.`);
  if (xs.length < 2) throw new Rechenfehler('interp braucht mindestens zwei Stützstellen.');
  for (let i = 1; i < xs.length; i++) if (xs[i] <= xs[i - 1]) throw new Rechenfehler('Die x-Werte für interp müssen aufsteigend sein.');
  const eps = 1e-12 * Math.max(Math.abs(xs[0]), Math.abs(xs[xs.length - 1]));
  if (x < xs[0] - eps || x > xs[xs.length - 1] + eps) throw new Rechenfehler('Der Wert liegt außerhalb der Tabelle. Über den Rand hinaus wird nicht geschätzt.');
  let i = 1;
  while (i < xs.length - 1 && x > xs[i]) i++;
  return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]);
}
