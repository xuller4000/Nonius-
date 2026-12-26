/** Messwerte aus dem Netz eines STEP-Modells. Längen in mm. */
export interface Netz { name: string; farbe?: [number, number, number] | null; punkte: Float64Array; normalen: Float32Array | null; dreiecke: Uint32Array; flaechen: { von: number; bis: number; farbe?: [number, number, number] | null }[] }

export function messe(netze: Netz[]) {
  let v = 0, a = 0, sx = 0, sy = 0, sz = 0;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  // Bezug auf den Schwerpunkt der Punkte, damit weit vom Ursprung entfernte Bauteile genau bleiben
  const p0 = netze[0]?.punkte.slice(0, 3) ?? [0, 0, 0];
  for (const { punkte: p, dreiecke: d } of netze) {
    for (let i = 0; i < p.length; i++) { const k = i % 3; if (p[i] < min[k]) min[k] = p[i]; if (p[i] > max[k]) max[k] = p[i]; }
    for (let i = 0; i < d.length; i += 3) {
      const [i0, i1, i2] = [d[i] * 3, d[i + 1] * 3, d[i + 2] * 3];
      const ax = p[i0] - p0[0], ay = p[i0 + 1] - p0[1], az = p[i0 + 2] - p0[2];
      const ux = p[i1] - p[i0], uy = p[i1 + 1] - p[i0 + 1], uz = p[i1 + 2] - p[i0 + 2], wx = p[i2] - p[i0], wy = p[i2 + 1] - p[i0 + 1], wz = p[i2 + 2] - p[i0 + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      v += (ax * nx + ay * ny + az * nz) / 6;
      a += Math.hypot(nx, ny, nz) / 2;
      sx += nx / 2; sy += ny / 2; sz += nz / 2;
    }
  }
  // Bei einer geschlossenen Hülle heben sich alle Flächenvektoren auf
  const geschlossen = a > 0 && Math.hypot(sx, sy, sz) < 1e-4 * a;
  return { volumen: Math.abs(v), oberfläche: a, länge: max[0] - min[0], breite: max[1] - min[1], höhe: max[2] - min[2], geschlossen };
}

export type Flaeche = { art: 'eben' | 'zylinder' | 'frei'; inhalt: number; durchmesser?: number; normale?: [number, number, number] };

/** Erkennt ebene Flächen und Zylinder und misst sie */
export function messeFlaeche(n: Netz, von: number, bis: number): Flaeche {
  const { punkte: p, dreiecke: d } = n;
  let inhalt = 0;
  const ns: [number, number, number, number][] = [];
  const ecken = new Set<number>();
  for (let t = von; t <= bis; t++) {
    const [a, b, c] = [d[t * 3], d[t * 3 + 1], d[t * 3 + 2]];
    ecken.add(a).add(b).add(c);
    const u = [0, 1, 2].map((k) => p[b * 3 + k] - p[a * 3 + k]), w = [0, 1, 2].map((k) => p[c * 3 + k] - p[a * 3 + k]);
    const x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...x);
    if (l < 1e-12) continue;
    inhalt += l / 2;
    ns.push([x[0] / l, x[1] / l, x[2] / l, l]);
  }
  if (!ns.length) return { art: 'frei', inhalt };
  const n0 = ns[0];
  if (ns.every((x) => x[0] * n0[0] + x[1] * n0[1] + x[2] * n0[2] > 1 - 1e-6)) return { art: 'eben', inhalt, normale: [n0[0], n0[1], n0[2]] };
  // Zylinderachse: steht senkrecht auf allen Normalen
  let achse: number[] | undefined, best = 0;
  for (const x of ns) { const k = [n0[1] * x[2] - n0[2] * x[1], n0[2] * x[0] - n0[0] * x[2], n0[0] * x[1] - n0[1] * x[0]]; const l = Math.hypot(...k); if (l > best) { best = l; achse = k.map((y) => y / l); } }
  if (!achse || best < 0.02 || !ns.every((x) => Math.abs(x[0] * achse![0] + x[1] * achse![1] + x[2] * achse![2]) < 1e-3)) return { art: 'frei', inhalt };
  // Kreis durch die Punkte in der Ebene quer zur Achse (kleinste Quadrate)
  const h = Math.abs(achse[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const e1 = [achse[1] * h[2] - achse[2] * h[1], achse[2] * h[0] - achse[0] * h[2], achse[0] * h[1] - achse[1] * h[0]];
  const l1 = Math.hypot(...e1); e1.forEach((_, i) => (e1[i] /= l1));
  const e2 = [achse[1] * e1[2] - achse[2] * e1[1], achse[2] * e1[0] - achse[0] * e1[2], achse[0] * e1[1] - achse[1] * e1[0]];
  const q = [...ecken].map((i) => { const r = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]; return [r[0] * e1[0] + r[1] * e1[1] + r[2] * e1[2], r[0] * e2[0] + r[1] * e2[1] + r[2] * e2[2]]; });
  const mx = q.reduce((s, x) => s + x[0], 0) / q.length, my = q.reduce((s, x) => s + x[1], 0) / q.length;
  let uu = 0, uv = 0, vv = 0, uuu = 0, vvv = 0, uvv = 0, vuu = 0;
  for (const [x, y] of q) { const u = x - mx, w = y - my; uu += u * u; uv += u * w; vv += w * w; uuu += u ** 3; vvv += w ** 3; uvv += u * w * w; vuu += w * u * u; }
  const det = uu * vv - uv * uv;
  if (Math.abs(det) < 1e-12) return { art: 'frei', inhalt };
  const cu = ((uuu + uvv) * vv - (vvv + vuu) * uv) / 2 / det, cv = ((vvv + vuu) * uu - (uuu + uvv) * uv) / 2 / det;
  const r = Math.sqrt(cu * cu + cv * cv + (uu + vv) / q.length);
  if (!q.every(([x, y]) => Math.abs(Math.hypot(x - mx - cu, y - my - cv) - r) < 2e-3 * r)) return { art: 'frei', inhalt };
  return { art: 'zylinder', inhalt, durchmesser: 2 * r };
}
