/** Eine geöffnete Arbeit: Texte, Rechenstand, Quellen, Modelle. Sichert sich selbst. */
import { ausDatei, formelzeichenDatei, rechneDokument, werteDatei, zuDatei, type Rechenstand } from './dokument/format';
import { BEISPIEL } from './dokument/beispiel';
import { hauptdatei, LAYOUT, LEERE_ANGABEN, istAltesLayout, type Angaben, type KapitelEintrag, type Teil } from './dokument/vorlage';
import { ergaenze, GRUND, gestaltungTex, schriftenIn, type Gestaltung } from './dokument/gestaltung';
import { liesBib, normNummern, schreibBib, type Quelle } from './literatur/bib';
import type { Umfeld } from './rechnen/auswerten';
import { texText } from './rechnen/satz';
import { asciiName } from './rechnen/baum';
import type { Dim } from './rechnen/einheiten';
import { melde, verzoegert } from './ui/h';

export interface Beleg { id: string; schluessel: string; seite: number; text: string }
export interface Ansicht3d { bild: string; kamera: number[]; hoch: number[]; zoom: number }
export interface Modell {
  name: string; datei: string; messwerte: Record<string, number>; genau: number; geschlossen: boolean; dichte?: number; ansichten: Ansicht3d[];
}
export interface Gemerkt { kapitel?: string; ansicht: 'text' | 'verzeichnis' | 'literatur' | 'modelle' | 'pruefen'; pdf: boolean; seitenleiste: boolean; formatleiste: boolean; seiten: boolean; schrift: number; ziel?: number; tag?: { datum: string; start: number }; satz?: { toc: string; marken: Record<string, string> }; pdfBreite: number; stellen: Record<string, number> }
export interface Kopf {
  version: 1; angaben: Angaben; gestaltung: Gestaltung; kapitel: KapitelEintrag[]; quellen: Record<string, { pdf?: string; versatz?: number }>; modelle: Modell[]; gemerkt: Gemerkt;
}
export interface Ziel { marke: string; art: string; nr: string; titel: string; kapitel: number; pos: number }
export interface Gliederung { ebene: number; titel: string; nr: string; pos: number; kapitel: number }

const MASSE: Record<string, { faktor: number; dim: Dim }> = {
  volumen: { faktor: 1e-9, dim: [3, 0, 0, 0, 0, 0, 0] }, oberfläche: { faktor: 1e-6, dim: [2, 0, 0, 0, 0, 0, 0] },
  länge: { faktor: 1e-3, dim: [1, 0, 0, 0, 0, 0, 0] }, breite: { faktor: 1e-3, dim: [1, 0, 0, 0, 0, 0, 0] }, höhe: { faktor: 1e-3, dim: [1, 0, 0, 0, 0, 0, 0] },
};

type Ereignis = 'stand' | 'kapitel' | 'quellen' | 'modelle' | 'angaben' | 'gestaltung' | 'sicherung';

export class Arbeit {
  kopf!: Kopf;
  texte = new Map<string, string>();
  quellen: Quelle[] = [];
  belege: Beleg[] = [];
  dateien = new Set<string>();
  stand: Rechenstand = { bloecke: [], definitionen: [] };
  ziele: Ziel[] = [];
  gliederung: Gliederung[] = [];
  /** je Kapiteldatei: Zeile in der .tex → Zeile im Editor */
  zeilen = new Map<string, number[]>();
  private hauptAlt?: string;
  private csv = new Map<string, { kopf: string[]; spalten: number[][] }>();
  private aufPlatte = new Map<string, string>();
  private hoerer = new Map<Ereignis, Set<() => void>>();
  private schreibt: Promise<void> = Promise.resolve();
  private bilder = new Map<string, Promise<string>>();
  ungesichert = false;

  bei(e: Ereignis, f: () => void) { if (!this.hoerer.has(e)) this.hoerer.set(e, new Set()); this.hoerer.get(e)!.add(f); }
  private rufe(e: Ereignis) { this.hoerer.get(e)?.forEach((f) => f()); }

  static async lade(): Promise<{ arbeit: Arbeit; titel: string; entwurf: boolean; vonHand: string[] }> {
    const a = new Arbeit();
    const d = await window.nonius.lade();
    a.dateien = new Set(d.dateien);
    const kopf = JSON.parse(d.texte['nonius.json']) as Partial<Kopf> & { neu?: string };
    const vonHand: string[] = [];
    if (kopf.neu) {
      a.vorlage(kopf.neu);
    } else {
      a.kopf = { ...a.leererKopf(), ...kopf, angaben: { ...LEERE_ANGABEN, ...kopf.angaben }, gestaltung: ergaenze(kopf.gestaltung) };
      a.kopf.gemerkt = { ...a.leererKopf().gemerkt, ...kopf.gemerkt };
      for (const [n, t] of Object.entries(d.texte)) {
        if (n.startsWith('kapitel/')) {
          const r = ausDatei(t);
          a.texte.set(n.slice(8), r.text);
          if (r.vonHand) vonHand.push(n.slice(8));
          else a.aufPlatte.set(n, t);
        } else {
          a.aufPlatte.set(n, t);
          if (n.startsWith('daten/')) a.liesCsv(n.slice(6), t);
        }
      }
      a.kopf.kapitel = a.kopf.kapitel.filter((k) => a.texte.has(k.datei));
      // Kapitel, die jemand direkt in den Ordner gelegt hat
      for (const n of a.texte.keys()) if (!a.kopf.kapitel.some((k) => k.datei === n)) a.kopf.kapitel.push({ datei: n, teil: 'haupt' });
      a.quellen = liesBib(d.texte['literatur.bib'] ?? '');
      try { a.belege = JSON.parse(d.texte['belege.json'] ?? '[]') as Beleg[]; } catch { a.belege = []; }
      a.hauptAlt = d.texte['arbeit.tex'];
      if (istAltesLayout(d.texte['layout.tex'] ?? '')) a.aufPlatte.delete('layout.tex');
    }
    if (!a.kopf.kapitel.length) a.neuesKapitelStill('Einleitung', 'haupt');
    a.rechne();
    if (kopf.neu) await a.sichere();
    return { arbeit: a, titel: d.titel, entwurf: d.entwurf, vonHand };
  }

  private leererKopf(): Kopf {
    return { version: 1, angaben: { ...LEERE_ANGABEN }, gestaltung: structuredClone(GRUND), kapitel: [], quellen: {}, modelle: [], gemerkt: { ansicht: 'text', pdf: false, seitenleiste: true, formatleiste: true, seiten: true, schrift: 16, pdfBreite: 0.44, stellen: {} } };
  }
  private vorlage(art: string) {
    this.kopf = this.leererKopf();
    if (art === 'beispiel') {
      this.kopf.angaben = { ...BEISPIEL.angaben };
      for (const k of BEISPIEL.kapitel) { this.texte.set(k.datei, k.text); this.kopf.kapitel.push({ datei: k.datei, teil: k.teil }); }
      this.quellen = liesBib(BEISPIEL.bib);
      this.kopf.gemerkt.kapitel = 'nachweis.tex';
      return;
    }
    this.texte.set('kurzfassung.tex', '\\addchap{Kurzfassung}\n\n');
    this.texte.set('einleitung.tex', '\\chapter{Einleitung}\n\\label{kap:einleitung}\n\n');
    this.kopf.kapitel = [{ datei: 'kurzfassung.tex', teil: 'vorspann' }, { datei: 'einleitung.tex', teil: 'haupt' }];
    this.kopf.gemerkt.kapitel = 'einleitung.tex';
  }

  // ---------- Rechnen und Gliedern ----------
  readonly umfeld: Umfeld = {
    csv: (n) => this.csv.get(n),
    modell: (n) => {
      const m = this.kopf.modelle.find((x) => x.name === n);
      if (!m) return undefined;
      const aus: Record<string, { w: number; dim: Dim }> = {};
      for (const [k, v] of Object.entries(m.messwerte)) if (MASSE[k]) aus[k] = { w: v * MASSE[k].faktor, dim: MASSE[k].dim };
      return aus;
    },
  };
  /** Seite, auf der eine Marke zuletzt gesetzt wurde */
  seiteVon(marke: string) { return this.kopf.gemerkt.satz?.marken[marke]; }
  textVon(i: number) { return this.texte.get(this.kopf.kapitel[i].datei) ?? ''; }
  indexVon(datei: string) { return this.kopf.kapitel.findIndex((k) => k.datei === datei); }

  rechne() {
    const texte = this.kopf.kapitel.map((_, i) => this.textVon(i));
    this.stand = rechneDokument(texte, this.umfeld);
    this.gliedere(texte);
  }
  private gliedere(texte: string[]) {
    const ziele: Ziel[] = [], gl: Gliederung[] = [];
    let kap = 0, anhang = 0;
    const durch = this.kopf.gestaltung.zaehlung === 'durch', lfd = { abb: 0, tab: 0, gleichung: 0 };
    const num = (nr: string, n: number) => (durch ? String(n) : `${nr}.${n}`);
    const marken = new Set<string>();
    texte.forEach((t, k) => {
      const teil = this.kopf.kapitel[k].teil;
      let nr = '', s = 0, u = 0, z = 0, abb = durch ? lfd.abb : 0, tab = durch ? lfd.tab : 0, gleichung = durch ? lfd.gleichung : 0;
      const ohne = teil === 'vorspann';
      let letztes: { art: string; nr: string; titel: string } | undefined;
      const bloecke = this.stand.bloecke[k];
      const re = /^%<rechnung>|\\(chapter|addchap|section|subsection|subsubsection)\*?\{((?:[^{}]|\{[^{}]*\})*)\}|\\begin\{(figure|table|equation|align|gather)\}([\s\S]*?)\\end\{\3\}|\\label\{([^}]*)\}/gm;
      for (let m = re.exec(t); m; m = re.exec(t)) {
        if (m[0] === '%<rechnung>') {
          const b = bloecke.find((x) => x.von === m.index);
          if (!b) continue;
          for (const z of b.zeilen) {
            const e = z.ergebnis;
            if (e.anzeige === 'verborgen') continue;
            if (e.typ === 'diagramm') {
              abb++;
              let i = 1; while (marken.has(`abb:diagramm-${i}`)) i++;
              marken.add(`abb:diagramm-${i}`);
              ziele.push({ marke: `abb:diagramm-${i}`, art: 'Abbildung', nr: num(nr, abb), titel: e.zeile?.beschreibung ?? 'Diagramm', kapitel: k, pos: z.von });
            } else if ((e.typ === 'groesse' && !(e.eingabe && e.wert?.art === 'zahl') && !e.eingabe) || e.typ === 'funktion') {
              gleichung++;
              const marke = `gl:${asciiName(e.zeile!.name!)}`;
              if (!marken.has(marke)) ziele.push({ marke, art: 'Gleichung', nr: num(nr, gleichung), titel: `${e.zeile!.name}${e.zeile!.beschreibung ? `, ${e.zeile!.beschreibung}` : ''}`, kapitel: k, pos: z.von });
              marken.add(marke);
            }
          }
          re.lastIndex = b.bis;
        } else if (m[1]) {
          if (m[1] === 'chapter' || m[1] === 'addchap') {
            if (m[1] === 'chapter' && !ohne) { nr = teil === 'anhang' ? String.fromCharCode(64 + ++anhang) : String(++kap); s = 0; } else nr = '';
            gl.push({ ebene: 0, titel: m[2], nr, pos: m.index, kapitel: k });
          } else {
            const e = { section: 1, subsection: 2, subsubsection: 3 }[m[1]]!;
            if (e === 1) { s++; u = 0; z = 0; } else if (e === 2) { u++; z = 0; } else z++;
            gl.push({ ebene: e, titel: m[2], nr: !nr || e > this.kopf.gestaltung.nummern ? '' : e === 1 ? `${nr}.${s}` : e === 2 ? `${nr}.${s}.${u}` : `${nr}.${s}.${u}.${z}`, pos: m.index, kapitel: k });
          }
          const g = gl[gl.length - 1];
          letztes = { art: g.ebene === 0 ? (teil === 'anhang' ? 'Anhang' : 'Kapitel') : g.ebene === 1 ? 'Abschnitt' : 'Unterabschnitt', nr: g.nr, titel: g.titel };
        } else if (m[3]) {
          const marke = /\\label\{([^}]*)\}/.exec(m[4])?.[1];
          const bild = m[3] === 'figure', ta = m[3] === 'table';
          const n = bild ? ++abb : ta ? ++tab : ++gleichung;
          if (marke) ziele.push({ marke, art: bild ? 'Abbildung' : ta ? 'Tabelle' : 'Gleichung', nr: num(nr, n), titel: /\\caption\{((?:[^{}]|\{[^{}]*\})*)\}/.exec(m[4])?.[1] ?? '', kapitel: k, pos: m.index });
        } else if (m[5] && letztes) ziele.push({ marke: m[5], ...letztes, kapitel: k, pos: m.index });
      }
      Object.assign(lfd, { abb, tab, gleichung });
    });
    this.ziele = ziele;
    this.gliederung = gl;
  }

  // ---------- Ändern ----------
  setzeText(datei: string, text: string) {
    if (this.texte.get(datei) === text) return;
    this.texte.set(datei, text);
    this.rechne();
    this.rufe('stand');
    this.beruehrt();
  }
  neuesKapitelStill(titel: string, teil: Teil): string {
    const basis = titel.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'kapitel';
    let n = basis, i = 1;
    while (this.texte.has(`${n}.tex`)) n = `${basis}-${++i}`;
    this.texte.set(`${n}.tex`, teil === 'vorspann' ? `\\addchap{${titel}}\n\n` : `\\chapter{${titel}}\n\\label{kap:${n}}\n\n`);
    const letzter = this.kopf.kapitel.map((k) => k.teil).lastIndexOf(teil);
    const vor = { vorspann: 0, haupt: this.kopf.kapitel.filter((k) => k.teil === 'vorspann').length, anhang: this.kopf.kapitel.length }[teil];
    this.kopf.kapitel.splice(letzter >= 0 ? letzter + 1 : vor, 0, { datei: `${n}.tex`, teil });
    return `${n}.tex`;
  }
  neuesKapitel(titel: string, teil: Teil): string { const d = this.neuesKapitelStill(titel, teil); this.kapitelGeaendert(); return d; }
  verschiebe(datei: string, vorIndex: number, teil?: Teil) {
    const i = this.indexVon(datei);
    const [k] = this.kopf.kapitel.splice(i, 1);
    if (teil && teil !== k.teil) {
      const t = this.texte.get(datei)!;
      if (teil === 'vorspann') this.texte.set(datei, t.replace('\\chapter{', '\\addchap{')); else if (k.teil === 'vorspann') this.texte.set(datei, t.replace(/\\addchap\*?\{/, '\\chapter{'));
      k.teil = teil;
    }
    this.kopf.kapitel.splice(vorIndex > i ? vorIndex - 1 : vorIndex, 0, k);
    const rang = { vorspann: 0, haupt: 1, anhang: 2 };
    this.kopf.kapitel.sort((a, b) => rang[a.teil] - rang[b.teil]);
    this.kapitelGeaendert();
  }
  async entferneKapitel(datei: string) {
    this.kopf.kapitel = this.kopf.kapitel.filter((k) => k.datei !== datei);
    this.texte.delete(datei);
    this.aufPlatte.delete(`kapitel/${datei}`);
    await this.schreibt;
    await window.nonius.loesche(`kapitel/${datei}`);
    this.kapitelGeaendert();
  }
  private kapitelGeaendert() { this.rechne(); this.rufe('kapitel'); this.rufe('stand'); this.beruehrt(); }
  angabenGeaendert() { this.rufe('angaben'); this.beruehrt(); void window.nonius.vorschlag(this.kopf.angaben.art || 'Arbeit'); }
  gestaltungGeaendert() { this.rechne(); this.rufe('gestaltung'); this.rufe('stand'); this.beruehrt(); }
  quellenGeaendert() { this.rufe('quellen'); this.rufe('stand'); this.beruehrt(); }
  modelleGeaendert() { this.rechne(); this.rufe('modelle'); this.rufe('stand'); this.beruehrt(); }
  /** nur Fensterzustand, zählt nicht als Änderung */
  merke(m: Partial<Gemerkt>) { Object.assign(this.kopf.gemerkt, m); this.spaeterSichern(); }

  private beruehrt() { this.ungesichert = true; this.rufe('sicherung'); void window.nonius.geaendert(); this.spaeterSichern(); }
  private spaeterSichern = verzoegert(() => void this.sichere(), 700);

  // ---------- Sichern ----------
  sichere(): Promise<void> {
    this.schreibt = this.schreibt.then(() => this.schreibeJetzt()).catch((e: Error) => { melde(`Sichern fehlgeschlagen: ${e.message}`, 'schlecht', 'Erneut versuchen', () => void this.sichere()); });
    return this.schreibt;
  }
  private async schreibeJetzt() {
    const neu: Record<string, string> = {};
    const marken = new Set<string>();
    this.kopf.kapitel.forEach((k, i) => {
      const d = zuDatei(this.textVon(i), this.stand.bloecke[i] ?? [], marken);
      neu[`kapitel/${k.datei}`] = d.tex;
      this.zeilen.set(`kapitel/${k.datei}`, d.zeilen);
    });
    neu['werte.tex'] = werteDatei(this.stand);
    neu['formelzeichen.tex'] = formelzeichenDatei(this.stand);
    neu['gestaltung.tex'] = gestaltungTex(this.kopf.gestaltung, texText, schriftenIn(this.texte.values()));
    neu['literatur.bib'] = schreibBib(this.quellen);
    neu['belege.json'] = JSON.stringify(this.belege, null, 1);
    const alles = [...this.texte.values()].join('\n');
    // Leere Verzeichnisse gar nicht erst setzen
    const an = { ...this.kopf.angaben, abbildungen: this.kopf.angaben.abbildungen && (/\\begin\{figure\}/.test(alles) || this.ziele.some((z) => z.art === 'Abbildung')), tabellen: this.kopf.angaben.tabellen && /\\begin\{table\}/.test(alles) };
    neu['arbeit.tex'] = hauptdatei(an, this.kopf.kapitel, this.hauptAlt, normNummern(this.quellen));
    this.hauptAlt = neu['arbeit.tex'];
    if (!this.aufPlatte.has('layout.tex')) neu['layout.tex'] = LAYOUT;
    neu['nonius.json'] = JSON.stringify(this.kopf, null, 1);
    const geaendert = Object.fromEntries(Object.entries(neu).filter(([k, v]) => this.aufPlatte.get(k) !== v));
    if (Object.keys(geaendert).length) {
      await window.nonius.schreibe(geaendert);
      for (const [k, v] of Object.entries(geaendert)) this.aufPlatte.set(k, v);
    }
    this.ungesichert = false;
    this.rufe('sicherung');
  }

  // ---------- Dateien ----------
  private frei(ordner: string, name: string) {
    const [, stamm, endung] = /^(.*?)(\.[^.]*)?$/.exec(name.normalize('NFC').replace(/[^\p{L}\d._-]+/gu, '-').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss'))!;
    let n = `${stamm}${endung ?? ''}`, i = 1;
    while (this.dateien.has(`${ordner}/${n}`)) n = `${stamm}-${++i}${endung ?? ''}`;
    return n;
  }
  async legeAb(ordner: 'bilder' | 'quellen' | 'modelle' | 'daten', name: string, daten: Uint8Array, ersetzen = false): Promise<string> {
    const n = ersetzen ? name : this.frei(ordner, name);
    await window.nonius.schreibeBinaer(`${ordner}/${n}`, daten);
    this.dateien.add(`${ordner}/${n}`);
    this.bilder.delete(n);
    if (ordner === 'daten') { this.liesCsv(n, new TextDecoder().decode(daten)); this.rechne(); this.rufe('stand'); }
    return n;
  }
  /** Adresse eines Bildes für die Anzeige */
  bild(name: string): Promise<string> {
    let p = this.bilder.get(name);
    if (!p) {
      p = window.nonius.lies(`bilder/${name}`).then((b) => URL.createObjectURL(new Blob([b as BlobPart], { type: /\.png$/i.test(name) ? 'image/png' : /\.pdf$/i.test(name) ? 'application/pdf' : 'image/jpeg' })));
      this.bilder.set(name, p);
      p.catch(() => this.bilder.delete(name));
    }
    return p;
  }
  private liesCsv(name: string, t: string) { const r = zerlegeCsv(t); if (r) this.csv.set(name, r); }
}

/** Deutsche und englische CSV-Dateien, mit oder ohne Kopfzeile */
export function zerlegeCsv(t: string): { kopf: string[]; spalten: number[][] } | undefined {
  const zeilen = t.replace(/^\uFEFF/, '').split(/\r?\n/).filter((z) => z.trim() && !z.startsWith('#'));
  if (!zeilen.length) return undefined;
  const probe = zeilen[Math.min(1, zeilen.length - 1)];
  const tr = probe.includes(';') ? ';' : probe.includes('\t') ? '\t' : ',';
  const zahl = (s: string) => (s.trim() === '' ? NaN : Number(tr === ',' ? s : s.trim().replace(/\.(?=\d{3}(\D|$))(?=.*,)/g, '').replace(',', '.')));
  const teile = zeilen.map((z) => z.split(tr).map((x) => x.trim().replace(/^"|"$/g, '')));
  const mitKopf = teile[0].some((x) => Number.isNaN(zahl(x)));
  const n = teile[0].length;
  const kopf = mitKopf ? teile[0] : teile[0].map((_, i) => `Spalte ${i + 1}`);
  const zahlen = teile.slice(mitKopf ? 1 : 0).map((z) => z.map(zahl));
  // Einheitenzeile unter dem Kopf überspringen
  while (zahlen.length && zahlen[0].every(Number.isNaN)) zahlen.shift();
  // Leere Felder nur am Ende abschneiden. Lücken mittendrin bleiben, sonst verrutschen die Spalten gegeneinander.
  return { kopf, spalten: Array.from({ length: n }, (_, i) => { const s = zahlen.map((z) => z[i] ?? NaN); while (s.length && Number.isNaN(s[s.length - 1])) s.pop(); return s; }) };
}
