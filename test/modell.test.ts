import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { messe, messeFlaeche, type Netz } from '../src/modell/messen';

/** Zylinder d = 20, h = 50 mit n Ecken */
function zylinder(n: number): Netz {
  const p: number[] = [], d: number[] = [];
  for (let i = 0; i < n; i++) { const w = (2 * Math.PI * i) / n; p.push(10 * Math.cos(w) + 500, 10 * Math.sin(w), 0, 10 * Math.cos(w) + 500, 10 * Math.sin(w), 50); }
  const u = 2 * n; p.push(500, 0, 0, 500, 0, 50);
  for (let i = 0; i < n; i++) { const a = 2 * i, b = 2 * ((i + 1) % n); d.push(a, b, a + 1, b, b + 1, a + 1); }
  for (let i = 0; i < n; i++) { const a = 2 * i, b = 2 * ((i + 1) % n); d.push(u, b, a); }
  for (let i = 0; i < n; i++) { const a = 2 * i, b = 2 * ((i + 1) % n); d.push(u + 1, a + 1, b + 1); }
  return { name: '', punkte: new Float64Array(p), normalen: null, dreiecke: new Uint32Array(d), flaechen: [{ von: 0, bis: 2 * n - 1 }, { von: 2 * n, bis: 3 * n - 1 }] };
}
describe('STEP-Messwerte', () => {
  it('Zylinder: Volumen, Oberfläche, Durchmesser', () => {
    const z = zylinder(720);
    const m = messe([z]);
    expect(m.geschlossen).toBe(true);
    expect(m.volumen / (Math.PI * 100 * 50)).toBeCloseTo(1, 4);
    expect(m.oberfläche / (2 * Math.PI * 100 + Math.PI * 20 * 50)).toBeCloseTo(1, 4);
    expect(messeFlaeche(z, 0, 1439)).toMatchObject({ art: 'zylinder' });
    expect(messeFlaeche(z, 0, 1439).durchmesser).toBeCloseTo(20, 6);
    expect(messeFlaeche(z, 1440, 2159).art).toBe('eben');
  });
  it('offene Hülle wird erkannt', () => { const z = zylinder(60); z.dreiecke = z.dreiecke.slice(0, 9 * 60); expect(messe([z]).geschlossen).toBe(false); });
  it('liest eine echte STEP-Datei: Würfel 10 × 10 × 10', async () => {
    const r = createRequire(import.meta.url);
    const occt = await r('occt-import-js')();
    const e = occt.ReadStepFile(new Uint8Array(readFileSync('node_modules/occt-import-js/test/testfiles/cube-10x10mm/Cube 10x10.stp')), { linearUnit: 'millimeter' });
    const m = messe(e.meshes.map((x: { attributes: { position: { array: number[] } }; index: { array: number[] } }) => ({ name: '', punkte: new Float64Array(x.attributes.position.array), normalen: null, dreiecke: new Uint32Array(x.index.array), flaechen: [] })));
    expect(m).toMatchObject({ geschlossen: true });
    expect(m.volumen).toBeCloseTo(1000, 6);
    expect(m.oberfläche).toBeCloseTo(600, 6);
  });
});
