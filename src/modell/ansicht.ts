/** 3D-Ansicht für STEP-Modelle */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { messe, messeFlaeche, type Flaeche, type Netz } from './messen';
import type { Ansicht3d } from '../arbeit';

let arbeiter: Worker | undefined;
let id = 0;
export function liesStep(name: string, daten: Uint8Array, fein = false): Promise<Netz[]> {
  arbeiter ??= new Worker(new URL('occt/arbeiter.js', document.baseURI));
  const n = ++id;
  const w = arbeiter;
  return new Promise((ok, nein) => {
    const f = (e: MessageEvent<{ id: number; netze?: Netz[]; fehler?: string }>) => { if (e.data.id !== n) return; w.removeEventListener('message', f); if (e.data.netze?.length) ok(e.data.netze); else nein(new Error('Die Datei enthält kein lesbares 3D-Modell.')); };
    w.addEventListener('message', f);
    w.addEventListener('error', (e) => nein(new Error(e.message)), { once: true });
    w.postMessage({ id: n, name, daten: daten.slice().buffer, fein });
  });
}

/** Misst zweimal, grob und fein. Der Unterschied zeigt, wie genau das Ergebnis ist. */
export async function vermesse(name: string, daten: Uint8Array, grob: Netz[]) {
  const a = messe(grob);
  const viele = grob.reduce((s, n) => s + n.dreiecke.length / 3, 0);
  const fein = viele < 1.5e6 ? messe(await liesStep(name, daten, true)) : a;
  const genau = viele < 1.5e6 ? Math.max(Math.abs(fein.volumen - a.volumen) / fein.volumen, Math.abs(fein.oberfläche - a.oberfläche) / fein.oberfläche) / 8 : 0.005;
  const { geschlossen, ...messwerte } = fein;
  return { messwerte, geschlossen, genau };
}

export const BLICKE: Record<string, [string, number[]]> = {
  iso: ['Schräg', [1, -1, 0.8]], vorne: ['Vorne', [0, -1, 0]], rechts: ['Rechts', [1, 0, 0]], oben: ['Oben', [0, 0, 1]], links: ['Links', [-1, 0, 0]], hinten: ['Hinten', [0, 1, 0]], unten: ['Unten', [0, 0, -1]],
};

export class Ansicht {
  readonly dom: HTMLCanvasElement;
  private gl: THREE.WebGLRenderer;
  private szene = new THREE.Scene();
  private kamera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1e5, 1e5);
  private steuer: OrbitControls;
  private koerper = new THREE.Group();
  private netze: Netz[] = [];
  private flaechen: { netz: number; von: number; bis: number }[] = [];
  private mitte = new THREE.Vector3();
  private radius = 1;
  private wahl?: THREE.Mesh;
  private farben = true;
  beiFlaeche?: (f: Flaeche | undefined) => void;

  constructor(private huelle: HTMLElement) {
    this.gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
    this.gl.setPixelRatio(Math.min(2, devicePixelRatio));
    this.dom = this.gl.domElement;
    huelle.append(this.dom);
    this.kamera.up.set(0, 0, 1);
    this.szene.add(this.koerper, new THREE.HemisphereLight(0xffffff, 0x8d95a3, 2.1));
    const l = new THREE.DirectionalLight(0xffffff, 1.9);
    this.szene.add(l, l.target);
    this.steuer = new OrbitControls(this.kamera, this.dom);
    this.steuer.rotateSpeed = 0.9;
    this.steuer.zoomToCursor = true;
    this.steuer.addEventListener('change', () => { const r = this.kamera.position.clone().sub(this.steuer.target).normalize(); l.position.copy(r).applyAxisAngle(new THREE.Vector3(0, 0, 1), 0.6).add(new THREE.Vector3(0, 0, 0.7)); l.target.position.set(0, 0, 0); this.male(); });
    new ResizeObserver(() => this.passe()).observe(huelle);
    let start = [0, 0];
    this.dom.addEventListener('pointerdown', (e) => (start = [e.clientX, e.clientY]));
    this.dom.addEventListener('pointerup', (e) => { if (e.button === 0 && Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 4) this.treffe(e); });
  }

  zeige(netze: Netz[], blick?: { kamera: number[]; hoch: number[]; zoom: number }) {
    this.koerper.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose(); });
    this.koerper.clear();
    this.wahl = undefined;
    this.flaechen = [];
    this.netze = netze;
    const box = new THREE.Box3();
    const p = new THREE.Vector3();
    for (const n of netze) for (let i = 0; i < n.punkte.length; i += 3) box.expandByPoint(p.set(n.punkte[i], n.punkte[i + 1], n.punkte[i + 2]));
    box.getCenter(this.mitte);
    this.radius = Math.max(1e-6, box.getSize(p).length() / 2);
    netze.forEach((n, ni) => {
      const g = new THREE.BufferGeometry();
      const pos = new Float32Array(n.punkte.length);
      for (let i = 0; i < pos.length; i++) pos[i] = n.punkte[i] - this.mitte.getComponent(i % 3);
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      if (n.normalen) g.setAttribute('normal', new THREE.BufferAttribute(n.normalen, 3));
      g.setIndex(new THREE.BufferAttribute(n.dreiecke, 1));
      if (!n.normalen) g.computeVertexNormals();
      const farbe = this.farben && n.farbe ? new THREE.Color().setRGB(...n.farbe, THREE.SRGBColorSpace) : new THREE.Color(0xb9c0ca);
      // Fast schwarze Teile aufhellen, sonst sind Kanten weder hier noch im Druck zu sehen
      const hell = farbe.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
      if (hell.l < 0.38) farbe.setHSL(hell.h, hell.s, 0.38, THREE.SRGBColorSpace);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: farbe, metalness: 0.12, roughness: 0.62, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
      m.userData.netz = ni;
      this.koerper.add(m, new THREE.LineSegments(kanten(n, pos), new THREE.LineBasicMaterial({ color: 0x20242b })));
      const fl = n.flaechen.length ? n.flaechen : [{ von: 0, bis: n.dreiecke.length / 3 - 1 }];
      fl.forEach((f) => this.flaechen.push({ netz: ni, von: f.von, bis: f.bis }));
    });
    if (blick) this.stelle(blick); else this.blick('iso');
  }
  blick(n: string) {
    const r = new THREE.Vector3(...(BLICKE[n][1] as [number, number, number])).normalize();
    this.kamera.up.set(0, Math.abs(r.z) > 0.99 ? Math.sign(r.z) : 0, Math.abs(r.z) > 0.99 ? 0 : 1);
    this.stelle({ kamera: r.toArray(), hoch: this.kamera.up.toArray(), zoom: 1 });
  }
  private stelle(b: { kamera: number[]; hoch: number[]; zoom: number }) {
    this.steuer.target.set(0, 0, 0);
    this.kamera.up.fromArray(b.hoch);
    this.kamera.position.fromArray(b.kamera).normalize().multiplyScalar(this.radius * 4);
    this.kamera.zoom = b.zoom;
    this.passe();
    this.steuer.update();
    this.steuer.dispatchEvent({ type: 'change' } as never);
  }
  stellung(): Omit<Ansicht3d, 'bild'> {
    return { kamera: this.kamera.position.clone().sub(this.steuer.target).normalize().toArray(), hoch: this.kamera.up.toArray(), zoom: this.kamera.zoom };
  }
  private rahmen(b: number, h: number) {
    const s = this.radius * 1.12;
    const v = b / h;
    this.kamera.left = v > 1 ? -s * v : -s; this.kamera.right = -this.kamera.left;
    this.kamera.top = v > 1 ? s : s / v; this.kamera.bottom = -this.kamera.top;
    this.kamera.near = -this.radius * 20; this.kamera.far = this.radius * 20;
    this.kamera.updateProjectionMatrix();
  }
  private passe() {
    const b = this.huelle.clientWidth, h = this.huelle.clientHeight;
    if (!b || !h) return;
    this.gl.setSize(b, h);
    this.rahmen(b, h);
    this.male();
  }
  male() { this.gl.render(this.szene, this.kamera); }

  private treffe(e: PointerEvent) {
    const r = this.dom.getBoundingClientRect();
    const s = new THREE.Raycaster();
    s.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.kamera);
    const t = s.intersectObjects(this.koerper.children.filter((o) => o instanceof THREE.Mesh && o !== this.wahl), false)[0];
    if (this.wahl) { this.koerper.remove(this.wahl); this.wahl.geometry.dispose(); this.wahl = undefined; }
    const f = t && this.flaechen.find((x) => x.netz === t.object.userData.netz && t.faceIndex! >= x.von && t.faceIndex! <= x.bis);
    if (f && t) {
      const g = (t.object as THREE.Mesh).geometry.clone();
      g.setIndex([...this.netze[f.netz].dreiecke.slice(f.von * 3, (f.bis + 1) * 3)]);
      this.wahl = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x0a84ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }));
      this.koerper.add(this.wahl);
    }
    this.male();
    this.beiFlaeche?.(f ? messeFlaeche(this.netze[f.netz], f.von, f.bis) : undefined);
  }

  /** Bild mit weißem Grund, auf das Modell zugeschnitten */
  async bild(st?: { kamera: number[]; hoch: number[]; zoom: number }): Promise<Uint8Array> {
    const zurueck = { ...this.stellung(), ziel: this.steuer.target.clone() };
    if (st) { this.kamera.up.fromArray(st.hoch); this.kamera.position.fromArray(st.kamera).multiplyScalar(this.radius * 4); this.steuer.target.set(0, 0, 0); this.kamera.lookAt(0, 0, 0); this.kamera.zoom = st.zoom; }
    if (this.wahl) this.wahl.visible = false;
    const pr = this.gl.getPixelRatio();
    const v = Math.max(0.6, Math.min(1.8, this.huelle.clientWidth / (this.huelle.clientHeight || 1) || 1.4));
    const B = 2400, H = Math.round(B / v);
    this.gl.setPixelRatio(1);
    this.gl.setSize(B, H, false);
    this.rahmen(B, H);
    this.male();
    const roh = document.createElement('canvas');
    roh.width = B; roh.height = H;
    const c = roh.getContext('2d', { willReadFrequently: true })!;
    c.drawImage(this.dom, 0, 0);
    const px = c.getImageData(0, 0, B, H).data;
    let x0 = B, x1 = 0, y0 = H, y1 = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < B; x++) if (px[(y * B + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < x0) { x0 = 0; x1 = B; y0 = 0; y1 = H; }
    const rand = 24;
    const aus = document.createElement('canvas');
    aus.width = x1 - x0 + 2 * rand; aus.height = y1 - y0 + 2 * rand;
    const a = aus.getContext('2d')!;
    a.fillStyle = '#fff'; a.fillRect(0, 0, aus.width, aus.height);
    a.drawImage(roh, x0, y0, x1 - x0, y1 - y0, rand, rand, x1 - x0, y1 - y0);
    if (this.wahl) this.wahl.visible = true;
    this.gl.setPixelRatio(pr);
    if (st) { this.steuer.target.copy(zurueck.ziel); this.stelle(zurueck); } else this.passe();
    const blob = await new Promise<Blob | null>((ok) => aus.toBlob(ok, 'image/png'));
    return new Uint8Array(await blob!.arrayBuffer());
  }
}

/** Echte Körperkanten: Ränder der CAD-Flächen statt aller Dreieckskanten */
function kanten(n: Netz, pos: Float32Array): THREE.BufferGeometry {
  const aus: number[] = [];
  const fl = n.flaechen.length ? n.flaechen : [{ von: 0, bis: n.dreiecke.length / 3 - 1 }];
  const N = n.punkte.length / 3;
  for (const f of fl) {
    const zahl = new Map<number, number>();
    for (let t = f.von; t <= f.bis; t++) for (let k = 0; k < 3; k++) {
      const a = n.dreiecke[t * 3 + k], b = n.dreiecke[t * 3 + ((k + 1) % 3)];
      const s = Math.min(a, b) * N + Math.max(a, b);
      zahl.set(s, (zahl.get(s) ?? 0) + 1);
    }
    for (const [s, z] of zahl) if (z === 1) { const a = Math.floor(s / N), b = s % N; aus.push(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2], pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(aus, 3));
  return g;
}
