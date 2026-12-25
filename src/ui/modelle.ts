/** STEP-Modelle ansehen, messen und als Bild oder Messwert in die Arbeit übernehmen */
import type { Arbeit, Modell } from '../arbeit';
import { bilderNeu } from '../editor/darstellung';
import { Ansicht, BLICKE, liesStep, vermesse } from '../modell/ansicht';
import type { Flaeche, Netz } from '../modell/messen';
import { zahlAnzeige } from '../rechnen/satz';
import { h, icon, knopf, melde, menue, segmente } from './h';

const DICHTEN: [string, number][] = [['Stahl', 7850], ['Edelstahl', 7900], ['Aluminium', 2700], ['Titan', 4430], ['Grauguss', 7200], ['Messing', 8500], ['PLA', 1240], ['PETG', 1270], ['ABS', 1040], ['PA12', 1010]];
const EINHEIT: Record<string, string> = { volumen: 'mm³', oberfläche: 'mm²', länge: 'mm', breite: 'mm', höhe: 'mm' };
export const mm = (x: number) => { const r = Math.abs(x - Math.round(x * 1000) / 1000) < 1e-6 * Math.max(1, Math.abs(x)) ? Math.round(x * 1000) / 1000 : Number(x.toPrecision(6)); return String(r).replace('.', ','); };

export class Modelle {
  readonly dom: HTMLElement;
  private liste = h('div', { class: 'quellen-liste' });
  private rechts = h('div', { class: 'modell-rechts' });
  private buehne = h('div', { class: 'buehne' });
  private daten = h('aside', { class: 'modell-daten' });
  private a3d?: Ansicht;
  private netze = new Map<string, Netz[]>();
  private wahl?: string;
  beiBild?: (datei: string, titel: string) => void;
  beiRechnung?: (zeile: string) => void;

  constructor(private a: Arbeit) {
    this.dom = h('div', { class: 'ansicht modelle' }, h('div', { class: 'spalte' }, h('div', { class: 'spalte-kopf' }, h('b', {}, '3D-Modelle'), knopf({ zeichen: 'plus', titel: 'STEP-Datei importieren', an: () => void this.waehle() })), this.liste), this.rechts);
    a.bei('modelle', () => this.zeichne());
    this.zeichne();
    this.leer();
  }
  private leer() {
    this.rechts.replaceChildren(h('div', { class: 'leer-hinweis' }, icon('modell', 46), h('h2', {}, '3D-Modelle'), h('p', {}, 'Importiere eine STEP-Datei. Du kannst sie drehen, messen, als Bild einfügen und mit Volumen oder Durchmesser weiterrechnen.'), knopf({ text: 'STEP-Datei wählen …', art: 'haupt', an: () => void this.waehle() })));
  }
  private zeichne() {
    this.liste.replaceChildren(...this.a.kopf.modelle.map((m) => h('button', { type: 'button', class: 'quelle', 'aria-current': String(m.name === this.wahl), onclick: () => void this.zeige(m.name), oncontextmenu: (e: MouseEvent) => { e.preventDefault(); this.kontext(e, m); } },
      h('b', {}, m.name), h('span', {}, `${['länge', 'breite', 'höhe'].map((k) => zahlAnzeige(m.messwerte[k])).join(' × ')} mm`), h('small', {}, m.ansichten.length ? `${m.ansichten.length} ${m.ansichten.length === 1 ? 'Bild' : 'Bilder'} in der Arbeit` : m.datei))));
  }
  private kontext(e: MouseEvent, m: Modell) {
    menue({ x: e.clientX, y: e.clientY }, [{ text: 'Durch neue Fassung ersetzen …', zeichen: 'drehen', an: () => void this.waehle(m) }, '-', { text: 'Modell löschen', zeichen: 'papierkorb', rot: true, an: () => void this.loesche(m) }]);
  }
  private async loesche(m: Modell) {
    if ((await window.nonius.frage({ frage: `„${m.name}“ löschen?`, detail: 'Eingefügte Bilder bleiben in der Arbeit. Rechnungen, die Messwerte daraus benutzen, zeigen danach einen Fehler.', knoepfe: ['Löschen', 'Abbrechen'] })) !== 0) return;
    this.a.kopf.modelle = this.a.kopf.modelle.filter((x) => x !== m);
    await window.nonius.loesche(`modelle/${m.datei}`);
    if (this.wahl === m.name) { this.wahl = undefined; this.leer(); }
    this.a.modelleGeaendert();
  }
  async waehle(ersetzt?: Modell) { for (const d of (await window.nonius.waehle('step')).slice(0, ersetzt ? 1 : undefined)) await this.nimm(d.name, d.daten, ersetzt); }

  async nimm(name: string, daten: Uint8Array, ersetzt?: Modell) {
    melde(`${name} wird gelesen …`);
    const stamm = name.replace(/\.[^.]+$/, '');
    // Gleicher Name: wahrscheinlich eine neue Fassung aus dem CAD
    const da = ersetzt ?? this.a.kopf.modelle.find((x) => x.name === stamm);
    if (da && !ersetzt && (await window.nonius.frage({ frage: `„${stamm}“ gibt es schon.`, detail: 'Beim Ersetzen werden Messwerte und eingefügte Bilder aktualisiert.', knoepfe: ['Ersetzen', 'Abbrechen'] })) !== 0) return;
    try {
      const netze = await liesStep(name, daten);
      const v = await vermesse(name, daten, netze);
      let m: Modell;
      if (da) {
        const datei = await this.a.legeAb('modelle', name, daten);
        const alt = da.datei;
        Object.assign(da, { datei, ...v });
        m = da;
        await window.nonius.loesche(`modelle/${alt}`);
      } else {
        m = { name: stamm, datei: await this.a.legeAb('modelle', name, daten), ...v, ansichten: [] };
        this.a.kopf.modelle.push(m);
      }
      this.netze.set(m.name, netze);
      this.wahl = undefined;
      await this.zeige(m.name);
      if (da?.ansichten.length) {
        for (const s of da.ansichten) await this.a.legeAb('bilder', s.bild, await this.a3d!.bild(s), true);
        bilderNeu();
        melde(`${m.name} ersetzt, ${da.ansichten.length} ${da.ansichten.length === 1 ? 'Bild' : 'Bilder'} und alle Rechnungen aktualisiert`, 'gut');
      } else melde(`${m.name} importiert`, 'gut');
      this.a.modelleGeaendert();
    } catch (e) { melde((e as Error).message, 'schlecht'); }
  }

  async zeige(name: string) {
    const m = this.a.kopf.modelle.find((x) => x.name === name);
    if (!m) return;
    const neu = this.wahl !== name;
    this.wahl = name;
    this.zeichne();
    const blicke = segmente(Object.entries(BLICKE).slice(0, 4).map(([k, [t]]) => [k, t] as [string, string]), 'iso', (k) => this.a3d?.blick(k));
    this.rechts.replaceChildren(this.buehne, this.daten,
      h('div', { class: 'buehne-leiste' }, blicke, h('button', { type: 'button', class: 'knopf', title: 'Weitere Blickrichtungen', onclick: (e: Event) => menue(e.currentTarget as Element, Object.entries(BLICKE).slice(4).map(([k, [t]]) => ({ text: t, an: () => this.a3d?.blick(k) }))) }, icon('mehr')), knopf({ text: 'Bild einfügen', zeichen: 'kamera', art: 'haupt', an: () => void this.bildEinfuegen() })));
    this.zeigeDaten(m);
    if (!this.a3d) { this.a3d = new Ansicht(this.buehne); this.a3d.beiFlaeche = (f) => { const x = this.a.kopf.modelle.find((y) => y.name === this.wahl); if (x) this.zeigeDaten(x, f); }; }
    if (!neu) return;
    try {
      let n = this.netze.get(name);
      if (!n) { n = await liesStep(m.datei, await window.nonius.lies(`modelle/${m.datei}`)); this.netze.set(name, n); }
      if (this.wahl === name) this.a3d.zeige(n);
    } catch (e) { melde((e as Error).message, 'schlecht'); }
  }
  private zeigeDaten(m: Modell, f?: Flaeche) {
    const zeile = (n: string, w: string, ein?: string) => h('div', { class: 'mess' }, h('span', {}, n), h('b', {}, w), ein ? h('button', { type: 'button', title: 'Als Größe in die Rechnung übernehmen', onclick: () => this.beiRechnung?.(ein) }, icon('rechnung', 15)) : h('i'));
    const s = (was: string) => `modell("${m.name}"; "${was}")`;
    const zeichen: Record<string, string> = { volumen: 'V', oberfläche: 'O', länge: 'l', breite: 'b', höhe: 'h' };
    const e = (was: string) => EINHEIT[was].replace('³', '^3').replace('²', '^2');
    const masse = m.dichte && (m.messwerte.volumen * 1e-9 * m.dichte);
    const gross = (t: string) => t[0].toUpperCase() + t.slice(1);
    this.daten.replaceChildren(
      f ? h('section', { class: 'gewaehlt' }, h('h3', {}, f.art === 'zylinder' ? 'Zylinderfläche' : f.art === 'eben' ? 'Ebene Fläche' : 'Freiformfläche'),
        ...(f.durchmesser ? [zeile('Durchmesser', `${mm(f.durchmesser)} mm`, `d := ${mm(f.durchmesser)} mm "Durchmesser aus ${m.name}"`)] : []),
        zeile('Inhalt', `${zahlAnzeige(f.inhalt, 4)} mm²`, f.art !== 'eben' ? undefined : `A := ${mm(f.inhalt)} mm^2 "Fläche aus ${m.name}"`)) : h('p', { class: 'tipp' }, 'Klick auf eine Fläche, um sie zu messen.'),
      h('section', {}, h('h3', {}, 'Bauteil'), ...Object.entries(m.messwerte).filter(([k]) => m.geschlossen || k !== 'volumen').map(([k, v]) => zeile(gross(k), `${zahlAnzeige(v, 4)} ${EINHEIT[k]}`, `${zeichen[k]} := ${s(k)} = ${e(k)} "${gross(k)} ${m.name}"`)),
        m.geschlossen ? h('p', { class: 'tipp' }, m.genau < 1e-6 ? 'Nur ebene Flächen, die Werte sind exakt.' : `Aus dem Netz berechnet, Abweichung höchstens etwa ${(m.genau * 100).toPrecision(1).replace('.', ',')} %.`) : h('p', { class: 'warnt' }, icon('warnung', 14), 'Das Modell ist nicht geschlossen, deshalb gibt es kein Volumen.')),
      ...(m.geschlossen ? [h('section', {}, h('h3', {}, 'Masse'), h('button', { type: 'button', class: 'knopf breit', onclick: (ev: Event) => menue(ev.currentTarget as Element, DICHTEN.map(([n, d]) => ({ text: n, kuerzel: `${d} kg/m³`, gewaehlt: m.dichte === d, an: () => { m.dichte = d; this.a.modelleGeaendert(); this.zeigeDaten(m); } }))) }, h('span', {}, DICHTEN.find(([, d]) => d === m.dichte)?.[0] ?? 'Werkstoff wählen'), icon('pfeil', 13)),
        ...(masse ? [zeile('Masse', masse < 1 ? `${zahlAnzeige(masse * 1000)} g` : `${zahlAnzeige(masse)} kg`, `m := ${s('volumen')}·${m.dichte} kg/m^3 = ${masse < 1 ? 'g' : 'kg'} "Masse ${m.name}"`)] : []))] : []));
  }
  private async bildEinfuegen() {
    const m = this.a.kopf.modelle.find((x) => x.name === this.wahl);
    if (!m || !this.a3d) return;
    const bild = await this.a.legeAb('bilder', `${m.name}.png`, await this.a3d.bild());
    m.ansichten.push({ bild, ...this.a3d.stellung() });
    this.a.modelleGeaendert();
    this.beiBild?.(bild, m.name);
  }
}
