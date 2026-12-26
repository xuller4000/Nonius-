/** Einheiten. Jede Größe wird intern in SI-Basiseinheiten geführt. */

/** Exponenten in der Reihenfolge m, kg, s, A, K, mol, cd */
export type Dim = readonly [number, number, number, number, number, number, number];
export const OHNE: Dim = [0, 0, 0, 0, 0, 0, 0];

export interface Einheit {
  faktor: number;
  dim: Dim;
  /** Nullpunktverschiebung, nur °C */
  versatz?: number;
  /** siunitx-Schreibweise */
  si: string;
  /** Anzeige am Bildschirm */
  zeichen: string;
}

const d = (m = 0, kg = 0, s = 0, A = 0, K = 0, mol = 0, cd = 0): Dim => [m, kg, s, A, K, mol, cd];

const tabelle: Record<string, Einheit> = {};
const neu = (namen: string, faktor: number, dim: Dim, si: string, versatz?: number) => {
  const [erster, ...weitere] = namen.split(' ');
  const e: Einheit = { faktor, dim, si, zeichen: erster, versatz };
  for (const n of [erster, ...weitere]) tabelle[n] = e;
};

const VORSATZ: Record<string, [number, string]> = {
  n: [1e-9, '\\nano'], µ: [1e-6, '\\micro'], m: [1e-3, '\\milli'], k: [1e3, '\\kilo'], M: [1e6, '\\mega'], G: [1e9, '\\giga'],
};
const mitVorsatz = (zeichen: string, vorsaetze: string, faktor: number, dim: Dim, si: string) => {
  neu(zeichen, faktor, dim, si);
  for (const v of vorsaetze) {
    const [f, s] = VORSATZ[v];
    neu(v === 'µ' ? `µ${zeichen} μ${zeichen}` : v + zeichen, faktor * f, dim, s + si);
  }
};

mitVorsatz('m', 'nµmk', 1, d(1), '\\metre');
neu('cm', 1e-2, d(1), '\\centi\\metre');
neu('dm', 1e-1, d(1), '\\deci\\metre');
neu('kg', 1, d(0, 1), '\\kilogram');
neu('g', 1e-3, d(0, 1), '\\gram');
neu('mg', 1e-6, d(0, 1), '\\milli\\gram');
neu('t', 1e3, d(0, 1), '\\tonne');
mitVorsatz('s', 'nµm', 1, d(0, 0, 1), '\\second');
neu('min', 60, d(0, 0, 1), '\\minute');
neu('h', 3600, d(0, 0, 1), '\\hour');
mitVorsatz('A', 'µmk', 1, d(0, 0, 0, 1), '\\ampere');
neu('K', 1, d(0, 0, 0, 0, 1), '\\kelvin');
neu('°C', 1, d(0, 0, 0, 0, 1), '\\degreeCelsius', 273.15);
mitVorsatz('mol', 'mk', 1, d(0, 0, 0, 0, 0, 1), '\\mole');
neu('cd', 1, d(0, 0, 0, 0, 0, 0, 1), '\\candela');
mitVorsatz('N', 'mkM', 1, d(1, 1, -2), '\\newton');
mitVorsatz('Pa', 'kMG', 1, d(-1, 1, -2), '\\pascal');
neu('hPa', 100, d(-1, 1, -2), '\\hecto\\pascal');
neu('bar', 1e5, d(-1, 1, -2), '\\bar');
neu('mbar', 100, d(-1, 1, -2), '\\milli\\bar');
mitVorsatz('J', 'mkMG', 1, d(2, 1, -2), '\\joule');
neu('Wh', 3600, d(2, 1, -2), '\\watt\\hour');
neu('kWh', 3.6e6, d(2, 1, -2), '\\kilo\\watt\\hour');
mitVorsatz('W', 'mkMG', 1, d(2, 1, -3), '\\watt');
mitVorsatz('V', 'µmk', 1, d(2, 1, -3, -1), '\\volt');
mitVorsatz('Ω', 'mkM', 1, d(2, 1, -3, -2), '\\ohm');
mitVorsatz('F', 'nµm', 1, d(-2, -1, 4, 2), '\\farad');
mitVorsatz('H', 'µm', 1, d(2, 1, -2, -2), '\\henry');
mitVorsatz('T', 'µm', 1, d(0, 1, -2, -1), '\\tesla');
neu('Wb', 1, d(2, 1, -2, -1), '\\weber');
neu('C', 1, d(0, 0, 1, 1), '\\coulomb');
neu('Ah', 3600, d(0, 0, 1, 1), '\\ampere\\hour');
mitVorsatz('Hz', 'kMG', 1, d(0, 0, -1), '\\hertz');
neu('l L', 1e-3, d(3), '\\litre');
neu('ml', 1e-6, d(3), '\\milli\\litre');
neu('rad', 1, OHNE, '\\radian');
neu('° deg', Math.PI / 180, OHNE, '\\degree');
neu('%', 0.01, OHNE, '\\percent');

export const EINHEITEN: Readonly<Record<string, Einheit>> = tabelle;
export const istEinheit = (n: string) => Object.hasOwn(tabelle, n);

export const dimMal = (a: Dim, b: Dim, f = 1): Dim => a.map((x, i) => rund(x + f * b[i])) as unknown as Dim;
export const dimHoch = (a: Dim, p: number): Dim => a.map((x) => rund(x * p)) as unknown as Dim;
export const dimGleich = (a: Dim, b: Dim) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
export const dimlos = (a: Dim) => dimGleich(a, OHNE);
const rund = (x: number) => (Math.abs(x - Math.round(x * 12) / 12) < 1e-9 ? Math.round(x * 12) / 12 : x) + 0;

/** Zusammengesetzte Einheit, z. B. N·mm^-2 */
export interface Einheitenausdruck {
  teile: { name: string; hoch: number }[];
  faktor: number;
  dim: Dim;
  versatz: number;
}

export function einheitAus(teile: { name: string; hoch: number }[]): Einheitenausdruck {
  let faktor = 1;
  let dim: Dim = OHNE;
  for (const t of teile) {
    const e = tabelle[t.name];
    faktor *= e.faktor ** t.hoch;
    dim = dimMal(dim, dimHoch(e.dim, t.hoch));
  }
  // Nur eine allein stehende Temperatur hat einen Nullpunkt, °C/min nicht
  const versatz = teile.length === 1 && teile[0].hoch === 1 ? (tabelle[teile[0].name].versatz ?? 0) : 0;
  return { teile, faktor, dim, versatz };
}

/** Übliche Anzeigeeinheit, wenn keine verlangt wurde */
export function vorschlag(dim: Dim, wert: number): Einheitenausdruck {
  const b = Math.abs(wert);
  const e = (...t: [string, number][]) => einheitAus(t.map(([name, hoch]) => ({ name, hoch })));
  const ist = (...x: number[]) => dimGleich(dim, d(...x));
  if (dimlos(dim)) return e();
  if (ist(1)) return b >= 10 ? e(['m', 1]) : e(['mm', 1]);
  if (ist(2)) return b >= 0.1 ? e(['m', 2]) : e(['mm', 2]);
  if (ist(3)) return b >= 0.01 ? e(['m', 3]) : e(['mm', 3]);
  if (ist(4)) return e(['mm', 4]);
  if (ist(0, 1)) return b >= 1 || b === 0 ? e(['kg', 1]) : e(['g', 1]);
  if (ist(1, 1, -2)) return b >= 1e4 ? e(['kN', 1]) : e(['N', 1]);
  if (ist(-1, 1, -2)) return b >= 1e4 || b === 0 ? e(['MPa', 1]) : e(['Pa', 1]);
  if (ist(2, 1, -2)) return e(['N', 1], ['m', 1]);
  if (ist(0, 1, -2)) return e(['N', 1], ['mm', -1]);
  if (ist(2, 1, -3)) return b >= 1e4 ? e(['kW', 1]) : e(['W', 1]);
  if (ist(-3, 1)) return e(['kg', 1], ['m', -3]);
  if (ist(2, 1, -3, -1)) return e(['V', 1]);
  if (ist(2, 1, -3, -2)) return e(['Ω', 1]);
  const basis = ['m', 'kg', 's', 'A', 'K', 'mol', 'cd'];
  const teile = basis.map((name, i) => ({ name, hoch: dim[i] })).filter((t) => t.hoch !== 0);
  teile.sort((a, z) => Math.sign(z.hoch) - Math.sign(a.hoch));
  return einheitAus(teile);
}

export const einheitText = (u: Einheitenausdruck): string => {
  const f = (t: { name: string; hoch: number }, h: number) => tabelle[t.name].zeichen + (h === 1 ? '' : hochgestellt(h));
  const oben = u.teile.filter((t) => t.hoch > 0).map((t) => f(t, t.hoch));
  const unten = u.teile.filter((t) => t.hoch < 0);
  if (!unten.length) return oben.join('·');
  const nenner = unten.map((t) => f(t, -t.hoch)).join('·');
  return (oben.join('·') || '1') + '/' + (unten.length > 1 ? `(${nenner})` : nenner);
};

export const hochgestellt = (n: number) =>
  String(n).replace(/[0-9.-]/g, (c) => ({ '-': '⁻', '.': '˙' })[c] ?? '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c]);

/** siunitx: \mega\pascal, \newton\per\milli\metre\squared */
export const einheitSiunitx = (u: Einheitenausdruck): string =>
  u.teile
    .map((t) => {
      const h = Math.abs(t.hoch);
      const pot = h === 1 ? '' : h === 2 ? '\\squared' : h === 3 ? '\\cubed' : `\\tothe{${h}}`;
      return (t.hoch < 0 ? '\\per' : '') + tabelle[t.name].si + pot;
    })
    .join('');

/** Für KaTeX, das siunitx nicht kennt */
export const einheitKatex = (u: Einheitenausdruck): string => {
  const f = (t: { name: string; hoch: number }, h: number) => {
    const z = tabelle[t.name].zeichen.replace('%', '\\%').replace('°', '{}^{\\circ}').replace('µ', '\\text{µ}').replace('Ω', '\\Omega ');
    return `\\mathrm{${z}}` + (h === 1 ? '' : `^{${h}}`);
  };
  const oben = u.teile.filter((t) => t.hoch > 0).map((t) => f(t, t.hoch)).join('\\,');
  const unten = u.teile.filter((t) => t.hoch < 0).map((t) => f(t, -t.hoch));
  if (!unten.length) return oben;
  return `${oben || '1'}/${unten.length > 1 ? `(${unten.join('\\,')})` : unten[0]}`;
};
