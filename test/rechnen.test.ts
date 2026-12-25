import { describe, expect, it } from 'vitest';
import { rechneZeile, Umgebung, type Ergebnis, type Umfeld } from '../src/rechnen/auswerten';
import { blockTex, wertAnzeige, zeileTex } from '../src/rechnen/satz';
import { asciiName } from '../src/rechnen/baum';

const rechne = (t: string, umfeld: Umfeld = {}): Ergebnis[] => {
  const u = new Umgebung(umfeld);
  return t.trim().split('\n').map((z) => rechneZeile(z.trim(), u));
};
/** letztes Ergebnis in der angezeigten Einheit */
const zahl = (t: string, umfeld?: Umfeld): number => {
  const e = rechne(t, umfeld).at(-1)!;
  if (e.fehler) throw new Error(e.fehler);
  if (e.wert?.art !== 'zahl') throw new Error('keine Zahl: ' + JSON.stringify(e.wert));
  return (e.wert.w - e.einheit!.versatz) / e.einheit!.faktor;
};
const fehler = (t: string) => rechne(t).at(-1)!.fehler ?? '';
const anzeige = (t: string) => { const e = rechne(t).at(-1)!; return e.fehler ?? wertAnzeige(e.wert!, e.einheit); };

const BEISPIEL = `
F := 12 kN "Zugkraft"
d := 16 mm "Durchmesser"
T := 85 N·m "Torsionsmoment"
R_e := 355 MPa "Streckgrenze" @din10025 S. 12
A := π·d^2/4 = mm^2
W_p := π·d^3/16 = mm^3
sigma := F/A = MPa
τ := T/W_p = MPa
σ_v := sqrt(σ^2 + 3·τ^2) = MPa
S := R_e/σ_v
S >= 1,5`;

describe('Festigkeitsnachweis aus der Spezifikation', () => {
  const e = rechne(BEISPIEL);
  const w = (i: number) => (e[i].wert as { w: number }).w / (e[i].einheit?.faktor ?? 1);
  it('stimmt mit der Handrechnung überein', () => {
    expect(e.map((x) => x.fehler).filter(Boolean)).toEqual([]);
    expect(w(4)).toBeCloseTo(201.0619, 3);
    expect(w(5)).toBeCloseTo(804.2477, 3);
    expect(w(6)).toBeCloseTo(59.6831, 3);
    expect(w(7)).toBeCloseTo(105.6888, 3);
    expect(w(8)).toBeCloseTo(192.5421, 3);
    expect(w(9)).toBeCloseTo(1.84375, 4);
    expect(e[10]).toMatchObject({ typ: 'nachweis', wert: { w: true } });
  });
  it('merkt sich Beschreibung und Quelle', () => {
    expect(e[3].zeile).toMatchObject({ beschreibung: 'Streckgrenze', quelle: 'din10025', stelle: 'S. 12' });
  });
  it('setzt Formel, Einsetzen und Ergebnis', () => {
    expect(zeileTex(e[6], 'datei')).toEqual({
      links: '\\sigma',
      schritte: ['\\frac{F}{A}', '\\frac{\\qty{12}{\\kilo\\newton}}{\\qty{201}{\\milli\\metre\\squared}}', '\\qty{59.7}{\\mega\\pascal}'],
    });
  });
});

describe('Zahlen und Einheiten', () => {
  it.each([
    ['1,5 + 2', 3.5], ['2^3^2', 512], ['-2^2', -4], ['(-2)^2', 4], ['2(3+4)', 14], ['10 - 3 - 2', 5], ['12/3/2', 2], ['2·-3', -6],
    ['|3 - 5|', 2], ['√16', 4], ['wurzel(27; 3)', 3], ['5²', 25], ['1,2e3', 1200], ['sin(30°)', 0.5], ['log(1000)', 3], ['ln(e)', 1],
    ['50 % · 4', 2], ['max(1; 7; 3)', 7], ['wenn(2 > 1; 10; 20)', 10], ['runde(3,14159; 2)', 3.14], ['aufrunden(4,0000000001)', 4],
    ['arctan(1) = °', 45], ['arctan(1; -1) = °', 135],
  ])('%s', (t, soll) => expect(zahl(t)).toBeCloseTo(soll, 9));

  it.each([
    ['12 kN/m = N/mm', 12], ['1 bar = MPa', 0.1], ['85 N·m = N·mm', 85000], ['85 N m = N·mm', 85000], ['1 kWh = MJ', 3.6],
    ['36 km/h = m/s', 10], ['7850 kg/m^3 · 1000 cm^3 = kg', 7.85], ['20 °C = K', 293.15], ['293,15 K = °C', 20], ['500 J/(kg·K) = J/(g·K)', 0.5],
    ['12 µm/(m·K) = 1/K', 12e-6], ['50 1/s = Hz', 50], ['3000/min · 1 = 1/s', 50], ['5 mm + 1 cm = mm', 15], ['2 kg · g = N', 19.6133],
    ['wurzel(9 mm^2) = mm', 3], ['(3+4) mm = mm', 7], ['9,81 m/s² · 2 s = m/s', 19.62],
  ])('%s', (t, soll) => expect(zahl(t)).toBeCloseTo(soll, 9));

  it('Namen haben nach einer Zahl keinen Vorrang vor Einheiten, sonst schon', () => {
    expect(zahl('A := 2 mm^2\nF := 5 A = A')).toBe(5);
    expect(zahl('A := 2 mm^2\nF := 10 N\nF/A = MPa')).toBe(5);
    expect(zahl('m := 3 kg\n12 kN / m = m/s^2')).toBeCloseTo(4000);
    expect(zahl('d := 4 mm\n2 d = mm')).toBe(8);
    expect(rechne('h := 4 mm\n2 h').at(-1)!.warnungen[0]).toMatch(/Einheit h/);
    expect(rechne('12 kN/m').at(-1)!.warnungen).toEqual([]);
  });
  it('sigma_v und σ_v sind gleich', () => expect(zahl('sigma_v := 3\nσ_v + 1')).toBe(4));
  it('Rundung bei der Anzeige', () => {
    expect(anzeige('59,68310 MPa·1 = MPa')).toBe('59,7\u202fMPa');
    expect(anzeige('9,996·1')).toBe('10,0');
    expect(anzeige('12345,6·1')).toBe('12\u202f346');
    expect(anzeige('0,000012345·1')).toBe('1,23·10⁻⁵');
    expect(anzeige('2·3')).toBe('6');
    expect(anzeige('210000 MPa·1')).toBe('210\u202f000\u202fMPa');
  });
});

describe('Fehler in Klartext', () => {
  it.each([
    ['F := 12 kN\nl := 3 mm\nF/l = MPa', 'Federrate'],
    ['1 mm + 1 N', 'eine Länge, rechts eine Kraft'],
    ['x + 1', 'x ist weiter oben nicht festgelegt'],
    ['1/0', 'durch null'], ['wurzel(-1)', 'negativer Wert'], ['sin(3 mm)', 'reine Zahl'], ['a := ', 'fehlt der Wert'],
    ['max(1,2)', 'mindestens zwei'], ['[1,2,3]', 'Strichpunkt'], ['x = 5', ':='], ['3 + ', 'fehlt noch etwas'], ['(1+2', 'fehlt „)“'],
    ['F := 2 N\nF(3)', 'Malzeichen'], ['bla(3)', 'kenne ich nicht'], ['3 N 4', 'Rechenzeichen'], ['5 mm > 3 N', 'vergleichen'],
    ['f(x) := f(x)\nf(1)', 'kenne ich nicht'], ['3 = Quark', 'keine Einheit'],
  ])('%s', (t, soll) => expect(fehler(t)).toContain(soll));
  it('eine fehlerhafte Zeile löscht den alten Wert', () => expect(fehler('a := 1\na := 1/0\na + 1')).toContain('nicht festgelegt'));
});

describe('Funktionen, Matrizen, Löser', () => {
  it('eigene Funktionen behalten den Stand bei der Definition', () => {
    expect(zahl('E := 2\nf(x; y) := E·x + y\nE := 100\nf(3; 1)')).toBe(7);
  });
  it('Matrix, Index, Produkt', () => {
    expect(zahl('M := [[1; 2]; [3; 4]]\nM[2; 1]')).toBe(3);
    expect(zahl('det([[1; 2]; [3; 4]])')).toBeCloseTo(-2);
    expect(zahl('v := [3; 4] kN\n|v| = kN')).toBeCloseTo(5);
    expect(zahl('[1; 2; 3]·[4; 5; 6]')).toBe(32);
    expect(zahl('K := [[2; 1]; [1; 3]] N/mm\nF := [3; 5] N\nx := loese(K; F)\nx[2] = mm')).toBeCloseTo(1.4);
    expect(zahl('A := [[2; 1]; [1; 3]]\nB := A·inv(A)\nB[1; 1] + B[1; 2]')).toBeCloseTo(1);
    expect(zahl('T := transp([[1; 2; 3]; [4; 5; 6]])\nT[3; 2]')).toBe(6);
    expect(fehler('loese([[1; 2]; [2; 4]]; [1; 1])')).toContain('nicht eindeutig');
    expect(fehler('[1 mm; 2 N]')).toContain('dieselbe Art');
  });
  it('Hauptspannungen', () => {
    // σ1,2 = (80+20)/2 ± √(30² + 40²) = 50 ± 50
    const e = rechne('S := [[80; 40; 0]; [40; 20; 0]; [0; 0; 0]] MPa\ns := eigenwerte(S)').at(-1)!;
    const w = (e.wert as { w: number[] }).w.map((x) => x / 1e6);
    [100, 0, 0].forEach((x, i) => expect(w[i]).toBeCloseTo(x, 6));
  });
  it('Integral, Summe, Ableitung, Nullstelle', () => {
    expect(zahl('integral(x^2; x; 0; 3)')).toBeCloseTo(9, 10);
    expect(zahl('q := 5 N/mm\nintegral(q·x; x; 0 mm; 100 mm) = N·m')).toBeCloseTo(25, 9);
    expect(zahl('integral(1/wurzel(x); x; 0,0001; 1)')).toBeCloseTo(1.98, 8);
    expect(fehler('integral(1/x; x; -1; 1)')).toMatch(/null geteilt|konvergiert|definiert/);
    expect(zahl('summe(1/i^2; i; 1; 1000)')).toBeCloseTo(1.6439345667, 9);
    expect(zahl('ableitung(x^3; x; 2)')).toBeCloseTo(12, 7);
    expect(zahl('ableitung(3 N/mm^2·x^2; x; 4 mm) = N/mm')).toBeCloseTo(24, 6);
    expect(zahl('nullstelle(x^2 - 2; x; 0; 2)')).toBeCloseTo(Math.SQRT2, 12);
    expect(zahl('nullstelle(cos(x) == x; x; 0; 1)')).toBeCloseTo(0.7390851332, 9);
    expect(fehler('nullstelle(x^2 + 1; x; -1; 1)')).toContain('keine sichere Nullstelle');
    expect(fehler('nullstelle(1/(x - 0,3333); x; 0; 1)')).toContain('keine sichere Nullstelle');
  });
  it('Interpolation ohne Schätzen über den Rand', () => {
    expect(zahl('interp([0; 10; 20]; [1; 2; 4]; 15)')).toBe(3);
    expect(fehler('interp([0; 10]; [1; 2]; 11)')).toContain('außerhalb');
  });
  it('CSV und STEP-Messwerte', () => {
    const um: Umfeld = {
      csv: (n) => (n === 'zug.csv' ? { kopf: ['s', 'F'], spalten: [[0, 1], [0, 8]] } : undefined),
      modell: () => ({ volumen: { w: 1e-6, dim: [3, 0, 0, 0, 0, 0, 0] } }),
    };
    expect(zahl('F := csv("zug.csv"; "F")·1 kN\nmax(F) = N', um)).toBe(8000);
    expect(zahl('m := modell("halter"; "volumen")·7850 kg/m^3 = g', um)).toBeCloseTo(7.85);
    expect(rechne('csv("x.csv"; 1)', um)[0].fehler).toContain('daten');
  });
  it('Diagramm', () => {
    const e = rechne('f(x) := 2 N/mm·x\ndiagramm(f(x); x; 0 mm; 10 mm) = N "Federkennlinie"').at(-1)!;
    expect(e.fehler).toBeUndefined();
    expect(e.kurven![0].y.at(-1)).toBeCloseTo(20);
    expect(blockTex([e], new Set())).toContain('\\caption{Federkennlinie}');
  });
});

describe('Satz', () => {
  const s = (t: string, a?: 'formel' | 'ergebnis') => { const r = zeileTex(rechne(t).at(-1)!, 'datei', a)!; return [r.links, ...r.schritte].join(' = '); };
  it('klammert richtig', () => {
    expect(s('a := 2\nb := 3\nc := (a+b)·a', 'formel')).toBe('c = \\left(a + b\\right) \\cdot a = 10');
    expect(s('a := -2\nc := a^2')).toBe('c = a^{2} = \\left(-2\\right)^{2} = 4');
    expect(s('a := 5\nb := 2\nc := 9\nx := c - (a - b)', 'formel')).toContain('c - \\left(a - b\\right)');
  });
  it('Quellen, Marken und Nachweis', () => {
    const t = blockTex(rechne(BEISPIEL), new Set());
    expect(t).toContain('\\cite[S.~12]{din10025}');
    expect(t).toContain('\\label{gl:sigma_v}');
    expect(t).toContain('(erfüllt)');
  });
  it('ASCII-Schlüssel', () => {
    expect(asciiName('σ_v')).toBe('sigma_v');
    expect(asciiName('F_größe')).toBe('F_groesse');
    expect(asciiName('Δl')).toBe('Delta-l');
  });
});
