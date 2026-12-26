/** Zeichnet ein STEP-Netz ohne Grafikkarte als PNG: dieselbe Blickrichtung und derselbe Ausschnitt wie in der App. */
import { deflateSync } from 'node:zlib';
import type { Netz } from '../src/modell/messen';

type V = [number, number, number];
const kreuz = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mal = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const eins = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function png(b: number, h: number, rgb: Uint8Array): Buffer {
  const roh = Buffer.alloc(h * (b * 3 + 1));
  for (let y = 0; y < h; y++) roh.set(rgb.subarray(y * b * 3, (y + 1) * b * 3), y * (b * 3 + 1) + 1);
  const stueck = (art: string, d: Buffer) => { const x = Buffer.concat([Buffer.from(art), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(x)); return Buffer.concat([l, x, c]); };
  const kopf = Buffer.alloc(13); kopf.writeUInt32BE(b, 0); kopf.writeUInt32BE(h, 4); kopf.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), stueck('IHDR', kopf), stueck('IDAT', deflateSync(roh, { level: 9 })), stueck('IEND', Buffer.alloc(0))]);
}

export function zeichneModell(netze: Netz[], blick: { kamera: number[]; hoch: number[]; zoom: number }): Buffer {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const n of netze) for (let i = 0; i < n.punkte.length; i++) { const k = i % 3, p = n.punkte[i]; if (p < min[k]) min[k] = p; if (p > max[k]) max[k] = p; }
  const mitte = min.map((x, i) => (x + max[i]) / 2), radius = Math.max(1e-6, Math.hypot(...min.map((x, i) => max[i] - x)) / 2);
  const vor = eins(blick.kamera as V), rechts = eins(kreuz(blick.hoch as V, vor)), oben = kreuz(vor, rechts);
  // Vierfach überabgetastet, damit Kanten glatt werden
  const S = 2, N = 1700 * S, f = (N / (2 * radius * 1.12)) * blick.zoom;
  const tiefe = new Float32Array(N * N).fill(-Infinity), farbe = new Uint8Array(N * N * 3).fill(255);
  const licht = eins([vor[0] * 0.8 + rechts[0] * 0.45 + oben[0] * 0.55, vor[1] * 0.8 + rechts[1] * 0.45 + oben[1] * 0.55, vor[2] * 0.8 + rechts[2] * 0.45 + oben[2] * 0.55]);
  const setz = (i: number, c: ArrayLike<number>) => { farbe[i * 3] = c[0]; farbe[i * 3 + 1] = c[1]; farbe[i * 3 + 2] = c[2]; };
  const kanten: [V, V][] = [];
  for (const n of netze) {
    const N3 = n.punkte.length / 3, q = new Float64Array(n.punkte.length);
    for (let i = 0; i < N3; i++) {
      const r: V = [n.punkte[i * 3] - mitte[0], n.punkte[i * 3 + 1] - mitte[1], n.punkte[i * 3 + 2] - mitte[2]];
      q[i * 3] = N / 2 + mal(r, rechts) * f; q[i * 3 + 1] = N / 2 - mal(r, oben) * f; q[i * 3 + 2] = mal(r, vor);
    }
    const grund = (n.farbe ?? [0.725, 0.753, 0.792]).map((x) => x * 255), hell = Math.max(...grund);
    // Fast schwarze Teile aufhellen, sonst sind im Druck keine Kanten zu sehen
    const c0 = hell < 97 ? grund.map((x) => x + 97 - hell) : grund;
    for (let t = 0; t < n.dreiecke.length; t += 3) {
      const e = [n.dreiecke[t], n.dreiecke[t + 1], n.dreiecke[t + 2]];
      const [a, b, c] = e.map((i): V => [q[i * 3], q[i * 3 + 1], q[i * 3 + 2]]);
      const fl = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (Math.abs(fl) < 1e-9) continue;
      const P = e.map((i): V => [n.punkte[i * 3], n.punkte[i * 3 + 1], n.punkte[i * 3 + 2]]);
      const eben = eins(kreuz([P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]]));
      const ton = e.map((i) => { let x: V = n.normalen ? [n.normalen[i * 3], n.normalen[i * 3 + 1], n.normalen[i * 3 + 2]] : eben; if (mal(x, vor) < 0) x = [-x[0], -x[1], -x[2]]; return Math.min(1.12, 0.6 + 0.52 * Math.max(0, mal(x, licht)) + 0.06 * x[2]); });
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(N - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
      const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(N - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const u = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / fl, v = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / fl, w = 1 - u - v;
        if (u < -1e-9 || v < -1e-9 || w < -1e-9) continue;
        const z = u * a[2] + v * b[2] + w * c[2], i = y * N + x;
        if (z <= tiefe[i]) continue;
        tiefe[i] = z;
        const h = u * ton[0] + v * ton[1] + w * ton[2];
        setz(i, c0.map((k) => Math.min(255, k * h)));
      }
    }
    for (const g of n.flaechen.length ? n.flaechen : [{ von: 0, bis: n.dreiecke.length / 3 - 1 }]) {
      const zahl = new Map<number, number>();
      for (let t = g.von; t <= g.bis; t++) for (let k = 0; k < 3; k++) { const i = n.dreiecke[t * 3 + k], j = n.dreiecke[t * 3 + ((k + 1) % 3)], s = Math.min(i, j) * N3 + Math.max(i, j); zahl.set(s, (zahl.get(s) ?? 0) + 1); }
      for (const [s, z] of zahl) if (z === 1) { const i = Math.floor(s / N3) * 3, j = (s % N3) * 3; kanten.push([[q[i], q[i + 1], q[i + 2]], [q[j], q[j + 1], q[j + 2]]]); }
    }
  }
  const spiel = radius * 0.006, dick = 1.5 * S;
  for (const [a, b] of kanten) {
    const l = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
    for (let s = 0; s <= l; s++) {
      const x = a[0] + ((b[0] - a[0]) * s) / l, y = a[1] + ((b[1] - a[1]) * s) / l, z = a[2] + ((b[2] - a[2]) * s) / l;
      for (let yy = Math.ceil(y - dick); yy <= y + dick; yy++) for (let xx = Math.ceil(x - dick); xx <= x + dick; xx++) {
        if (xx < 0 || yy < 0 || xx >= N || yy >= N || (xx - x) ** 2 + (yy - y) ** 2 > dick * dick) continue;
        const i = yy * N + xx;
        if (z + spiel >= tiefe[i]) setz(i, [32, 36, 43]);
      }
    }
  }
  let x0 = N, x1 = 0, y0 = N, y1 = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 3; if (farbe[i] + farbe[i + 1] + farbe[i + 2] < 765) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  if (x1 < x0) return png(1, 1, new Uint8Array([255, 255, 255]));
  const rand = 18, B = Math.ceil((x1 - x0 + 1) / S) + 2 * rand, H = Math.ceil((y1 - y0 + 1) / S) + 2 * rand, aus = new Uint8Array(B * H * 3).fill(255);
  for (let y = 0; y < H - 2 * rand; y++) for (let x = 0; x < B - 2 * rand; x++) for (let k = 0; k < 3; k++) {
    let s = 0;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const yy = y0 + y * S + j, xx = x0 + x * S + i; s += yy < N && xx < N ? farbe[(yy * N + xx) * 3 + k] : 255; }
    aus[((y + rand) * B + x + rand) * 3 + k] = s / (S * S);
  }
  return png(B, H, aus);
}
