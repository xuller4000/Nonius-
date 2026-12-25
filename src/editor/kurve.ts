/** Zeichnet Diagramme am Bildschirm. Das PDF nutzt pgfplots mit denselben Werten. */
import type { Kurve } from '../rechnen/auswerten';
import { einheitText } from '../rechnen/einheiten';
import { zahlAnzeige } from '../rechnen/satz';

const NS = 'http://www.w3.org/2000/svg';
const s = (n: string, a: Record<string, string | number>, t?: string) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v)); if (t) e.textContent = t; return e; };

function teilung(a: number, b: number, n: number): number[] {
  if (a === b) return [a];
  const roh = (b - a) / n;
  const p = 10 ** Math.floor(Math.log10(roh));
  const schritt = [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= roh * 0.999)!;
  const aus = [];
  for (let x = Math.ceil(a / schritt - 1e-9) * schritt; x <= b + schritt * 1e-9; x += schritt) aus.push(Math.abs(x) < schritt * 1e-9 ? 0 : x);
  return aus;
}
const kurz = (x: number, schritt: number) => (Math.abs(x) >= 1e5 || (x !== 0 && Math.abs(x) < 1e-3) ? zahlAnzeige(x) : x.toFixed(Math.max(0, Math.min(6, -Math.floor(Math.log10(schritt) + 1e-9)))).replace('.', ',').replace(/(,\d*?)0+$/, '$1').replace(/,$/, ''));

export function zeichne(k: Kurve[], B = 600, H = 300): SVGSVGElement {
  const xs = k.flatMap((c) => c.x), ys = k.flatMap((c) => c.y).filter(Number.isFinite);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  let [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  if (y0 === y1) { y0 -= Math.abs(y0) * 0.1 || 1; y1 += Math.abs(y1) * 0.1 || 1; }
  const rand = (y1 - y0) * 0.06; y0 = y0 >= 0 && y0 < (y1 - y0) * 0.35 ? 0 : y0 - rand; y1 += rand;
  const L = 58, R = 16, O = 14, U = 44;
  const X = (x: number) => L + ((x - x0) / (x1 - x0 || 1)) * (B - L - R), Y = (y: number) => H - U - ((y - y0) / (y1 - y0)) * (H - O - U);
  const g = s('svg', { viewBox: `0 0 ${B} ${H}`, class: 'kurve', role: 'img', 'aria-label': `Diagramm ${k[0].yName}` }) as SVGSVGElement;
  const tx = teilung(x0, x1, 7), ty = teilung(y0, y1, 5);
  for (const t of ty) { g.append(s('line', { x1: L, x2: B - R, y1: Y(t), y2: Y(t), class: 'gitter' }), s('text', { x: L - 8, y: Y(t) + 4, 'text-anchor': 'end' }, kurz(t, ty[1] - ty[0] || 1))); }
  for (const t of tx) g.append(s('line', { x1: X(t), x2: X(t), y1: H - U, y2: H - U + 5, class: 'achse' }), s('text', { x: X(t), y: H - U + 19, 'text-anchor': 'middle' }, kurz(t, tx[1] - tx[0] || 1)));
  g.append(s('line', { x1: L, x2: B - R, y1: H - U, y2: H - U, class: 'achse' }));
  const b = (n: string, e: Kurve['xEinheit']) => [n, einheitText(e)].filter(Boolean).join(' in ');
  g.append(s('text', { x: (L + B - R) / 2, y: H - 6, 'text-anchor': 'middle', class: 'titel' }, b(k[0].xName, k[0].xEinheit)));
  g.append(s('text', { x: 13, y: (O + H - U) / 2, 'text-anchor': 'middle', transform: `rotate(-90 13 ${(O + H - U) / 2})`, class: 'titel' }, b(k.length === 1 ? k[0].yName : '', k[0].yEinheit)));
  k.forEach((c, n) => {
    let d = '', auf = true;
    c.x.forEach((x, i) => { if (!Number.isFinite(c.y[i])) { auf = true; return; } d += `${auf ? 'M' : 'L'}${X(x).toFixed(1)} ${Y(c.y[i]).toFixed(1)}`; auf = false; });
    g.append(s('path', { d, class: `linie k${n % 4}` }));
    if (c.punkte) c.x.forEach((x, i) => Number.isFinite(c.y[i]) && g.append(s('circle', { cx: X(x), cy: Y(c.y[i]), r: 3, class: `punkt k${n % 4}` })));
    if (k.length > 1) g.append(s('line', { x1: L + 14, x2: L + 34, y1: O + 10 + n * 17, y2: O + 10 + n * 17, class: `linie k${n % 4}` }), s('text', { x: L + 40, y: O + 14 + n * 17 }, c.yName));
  });
  return g;
}
