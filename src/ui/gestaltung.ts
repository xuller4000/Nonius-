/** Gestaltung des ganzen Dokuments mit Vorschau, dazu die Ansicht Inhaltsverzeichnis */
import type { Arbeit } from '../arbeit';
import { BAUSTEINE, familie, GRUND, schriftName, teileZeile, VORLAGEN, type Baustein, type Gestaltung } from '../dokument/gestaltung';
import { klartext } from '../editor/zeichen';
import { schriftwahl } from './formatleiste';
import { aufsatz, blatt, farbwahl, FARBEN, h, icon, knopf, schalter, segmente } from './h';

const komma = (x: number) => String(x).replace('.', ',');

/** Was eine Vorlage ändert. Ränder, Nummern und Verweise bleiben. */
const VORLAGENFELDER = ['schrift', 'schriftUeber', 'groesse', 'zeile', 'absatz', 'blocksatz', 'ueber', 'kopfzeile', 'fusszeile', 'kopfLinie'] as const;
const NAMEN: Partial<Record<Baustein, string>> = { Seite: 'Seitenzahl', Seiten: 'Letzte Seite', Kapitel: 'Kapitelüberschrift', Abschnitt: 'Abschnitt', Titel: 'Titel der Arbeit', Name: 'Dein Name', Art: 'Art der Arbeit', Datum: 'Heutiges Datum' };
export type Werte = Record<Baustein, string>;
export const einsetzen = (t: string, w: Werte) => teileZeile(t).map((x) => (typeof x === 'string' ? x : w[x.b])).join('');
export const heute = () => new Date().toLocaleDateString('de', { day: 'numeric', month: 'long', year: 'numeric' });

export function gestaltungsblatt(a: Arbeit, reiter: 'text' | 'ueber' | 'seite' | 'kopf' | 'bilder' = 'text') {
  let g: Gestaltung = structuredClone(a.kopf.gestaltung);
  const seite = h('div', { class: 'vorschau-seite' });
  const inhalt = h('div', { class: 'gest-inhalt' });
  const zeile = (name: string, ...e: Node[]) => h('div', { class: 'gest-zeile' }, h('span', {}, name), h('div', {}, ...e));
  const zahl = (w: number, einheit: string, min: number, max: number, schritt: number, wenn: (n: number) => void) => {
    const e = h('input', { type: 'text', inputmode: 'decimal' });
    e.value = komma(w);
    const setz = (n: number) => { const x = Math.min(max, Math.max(min, Math.round(n * 100) / 100)); e.value = komma(x); w = x; wenn(x); male(); };
    e.addEventListener('change', () => { const n = Number(e.value.replace(',', '.').replace(/[^\d.]/g, '')); setz(Number.isFinite(n) && n ? n : w); });
    e.addEventListener('keydown', (k) => { if (k.key === 'ArrowUp' || k.key === 'ArrowDown') { k.preventDefault(); setz(w + (k.key === 'ArrowUp' ? schritt : -schritt)); } });
    return h('span', { class: 'zahlfeld' }, h('button', { type: 'button', tabindex: '-1', onclick: () => setz(w - schritt) }, icon('minus', 13)), e, h('small', {}, einheit), h('button', { type: 'button', tabindex: '-1', onclick: () => setz(w + schritt) }, icon('plus', 13)));
  };
  const schrift = (w: string, wenn: (n: string) => void, ohne?: string) => { const b: HTMLElement = h('button', { type: 'button', class: 'knopf schriftknopf', onclick: () => schriftwahl(b, w, (n) => { wenn(schriftName(n)); male(); bau(); }, ohne) }, h('span', { style: w ? `font-family:${familie(w).replace(/"/g, "'")}` : '' }, w || ohne || ''), icon('pfeil', 12)); return b; };
  const farbe = (w: string, wenn: (f: string) => void) => { const b: HTMLElement = h('button', { type: 'button', class: 'farbknopf', title: 'Farbe', style: `--f:#${w}`, onclick: () => farbwahl(b, w, FARBEN, 'Schwarz', (f) => { b.style.setProperty('--f', `#${f || '000000'}`); wenn(f || '000000'); male(); }) }); return b; };
  const an = (t: string, w: boolean, klasse: string, wenn: (x: boolean) => void) => { const b = h('button', { type: 'button', class: `fk rahmen ${klasse}`, 'aria-pressed': String(w), onclick: () => { w = !w; b.setAttribute('aria-pressed', String(w)); wenn(w); male(); } }, t); return b; };
  const sch = (t: string, w: boolean, wenn: (x: boolean) => void) => schalter(t, w, (x) => { wenn(x); male(); });

  /** Ein Feld der Kopf- oder Fußzeile. Der Knopf setzt Bausteine wie die Seitenzahl ein. */
  const kfFeld = (k: 'kopfzeile' | 'fusszeile', i: number, name: string) => {
    const e = h('textarea', { rows: 1, 'aria-label': `${k === 'kopfzeile' ? 'Kopfzeile' : 'Fußzeile'} ${name}`, placeholder: name });
    const neu = () => { g[k][i] = e.value; e.rows = Math.min(4, e.value.split('\n').length); male(); };
    e.value = g[k][i]; e.rows = Math.min(4, e.value.split('\n').length);
    e.addEventListener('input', neu);
    const plus = h('button', { type: 'button', title: 'Baustein einsetzen', onmousedown: (x: Event) => x.preventDefault(), onclick: () => aufsatz(plus, (zu) => h('div', { class: 'bausteine' }, ...(Object.keys(BAUSTEINE) as Baustein[]).map((b) => h('button', { type: 'button', onclick: () => { zu(); e.setRangeText(`{${b}}`, e.selectionStart, e.selectionEnd, 'end'); neu(); e.focus(); } }, h('b', {}, NAMEN[b] ?? b), h('small', {}, einsetzen(`{${b}}`, probe))))) ) }, icon('plus', 13));
    return h('div', { class: 'kf-feld' }, e, plus);
  };
  const an0 = a.kopf.angaben;
  const probe: Werte = { Seite: '12', Seiten: '68', Kapitel: '1  Einleitung', Abschnitt: '1.1  Ausgangslage', Titel: an0.titel || 'Titel der Arbeit', Name: an0.autor || 'Name', Art: an0.art, Hochschule: an0.hochschule || 'Hochschule', Unternehmen: an0.firma || 'Unternehmen', Matrikelnummer: an0.matrikel || 'Matrikelnummer', Abgabe: an0.abgabe || 'Abgabe', Datum: heute() };

  const bau = () => {
    const teile: Record<string, () => Node[]> = {
      text: () => [
        zeile('Schriftart', schrift(g.schrift, (n) => { g.schrift = n; })), zeile('Größe', zahl(g.groesse, 'pt', 8, 16, 0.5, (n) => { g.groesse = n; })),
        zeile('Zeilenabstand', segmente([['1', '1,0'], ['1.15', '1,15'], ['1.25', '1,25'], ['1.5', '1,5'], ['2', '2,0']], String(g.zeile), (x) => { g.zeile = Number(x); male(); })),
        zeile('Absätze', segmente([['abstand', 'Mit Abstand'], ['einzug', 'Erste Zeile einrücken']], g.absatz, (x) => { g.absatz = x; male(); })),
        zeile('Ausrichtung', segmente([['1', 'Blocksatz'], ['0', 'Linksbündig']], g.blocksatz ? '1' : '0', (x) => { g.blocksatz = x === '1'; male(); })),
        sch('Automatische Silbentrennung', g.silben, (x) => { g.silben = x; })],
      ueber: () => [
        zeile('Schriftart', schrift(g.schriftUeber, (n) => { g.schriftUeber = n; }, 'Wie im Text')),
        ...(['Kapitel', 'Abschnitt', 'Unterabschnitt'] as const).map((n, i) => zeile(n, zahl(g.ueber[i].groesse, 'pt', 8, 40, 1, (x) => { g.ueber[i].groesse = x; }), an('F', g.ueber[i].fett, 'z-fett', (x) => { g.ueber[i].fett = x; }), an('K', g.ueber[i].kursiv, 'z-kursiv', (x) => { g.ueber[i].kursiv = x; }), farbe(g.ueber[i].farbe, (f) => { g.ueber[i].farbe = f; }))),
        zeile('Nummern bis', segmente([['0', '1'], ['1', '1.1'], ['2', '1.1.1'], ['3', '1.1.1.1']], String(g.nummern), (x) => { g.nummern = Number(x); male(); }))],
      seite: () => [
        ...([['links', g.zweiseitig ? 'Rand innen' : 'Rand links'], ['rechts', g.zweiseitig ? 'Rand außen' : 'Rand rechts'], ['oben', 'Rand oben'], ['unten', 'Rand unten']] as const).map(([k, n]) => zeile(n, zahl(g[k], 'mm', 10, 60, 1, (x) => { g[k] = x; }))),
        zeile('Zugabe für die Bindung', zahl(g.bindung, 'mm', 0, 30, 1, (x) => { g.bindung = x; })),
        schalter('Doppelseitig drucken', g.zweiseitig, (x) => { g.zweiseitig = x; male(); bau(); }),
        ...(g.zweiseitig ? [schalter('Kapitel beginnen auf einer rechten Seite', g.kapitelRechts, (x) => { g.kapitelRechts = x; })] : [])],
      kopf: () => [
        ...(['kopfzeile', 'fusszeile'] as const).map((k) => h('div', { class: 'kf' }, h('b', {}, k === 'kopfzeile' ? 'Kopfzeile' : 'Fußzeile'), h('div', {}, ...(g.zweiseitig ? ['Innen', 'Mitte', 'Außen'] : ['Links', 'Mitte', 'Rechts']).map((n, i) => kfFeld(k, i, n))))),
        sch('Linie unter der Kopfzeile', g.kopfLinie, (x) => { g.kopfLinie = x; }), sch('Linie über der Fußzeile', g.fussLinie, (x) => { g.fussLinie = x; }),
        zeile('Schrift', zahl(g.kopfGroesse, 'pt', 6, 14, 0.5, (x) => { g.kopfGroesse = x; }), an('K', g.kopfKursiv, 'z-kursiv', (x) => { g.kopfKursiv = x; })),
        zeile('Erste Seite im Kapitel', segmente([['fuss', 'Nur Seitenzahl und Fuß'], ['voll', 'Alles'], ['leer', 'Leer']], g.ersteSeite, (x) => { g.ersteSeite = x; male(); })),
        zeile('Seitenzahlen im Vorspann', segmente([['Roman', 'I, II'], ['roman', 'i, ii'], ['arabic', '1, 2'], ['keine', 'Keine']], g.vorspannZahlen, (x) => { g.vorspannZahlen = x; })),
        schalter('Hauptteil beginnt wieder bei Seite 1', g.hauptNeu, (x) => { g.hauptNeu = x; })],
      bilder: () => [
        zeile('Verweis im Text', segmente([['l', 'Abbildung 2.1'], ['k', 'Abb. 2.1']], g.verweisKurz ? 'k' : 'l', (x) => { g.verweisKurz = x === 'k'; })),
        zeile('Zählung', segmente([['kapitel', 'Je Kapitel (2.1)'], ['durch', 'Durchgehend (5)']], g.zaehlung, (x) => { g.zaehlung = x; male(); })),
        zeile('Links im PDF', segmente([['', 'Schwarz'], ['1F4E79', 'Farbig']], g.linkFarbe ? '1F4E79' : '', (x) => { g.linkFarbe = x; bau(); }), ...(g.linkFarbe ? [farbe(g.linkFarbe, (f) => { g.linkFarbe = f; })] : [])),
        zeile('Beschriftung', segmente([['l', 'Abbildung'], ['k', 'Abb.']], g.beschriftungKurz ? 'k' : 'l', (x) => { g.beschriftungKurz = x === 'k'; male(); }), segmente([['colon', '2.1:'], ['period', '2.1.'], ['space', '2.1']], g.beschriftungTrenner, (x) => { g.beschriftungTrenner = x; male(); })),
        zeile('Nummer und Text', an('F', g.beschriftungFett, 'z-fett', (x) => { g.beschriftungFett = x; }), an('K', g.beschriftungKursiv, 'z-kursiv', (x) => { g.beschriftungKursiv = x; }), segmente([['1', 'Klein'], ['0', 'Wie Text']], g.beschriftungKlein ? '1' : '0', (x) => { g.beschriftungKlein = x === '1'; male(); }), segmente([['0', 'Mittig'], ['1', 'Links']], g.beschriftungLinks ? '1' : '0', (x) => { g.beschriftungLinks = x === '1'; male(); })),
        schalter('Fußnoten durchgehend zählen', g.fussnotenDurch, (x) => { g.fussnotenDurch = x; }),
        schalter('Notizen am Rand mitdrucken', g.notizen, (x) => { g.notizen = x; })],
    };
    inhalt.replaceChildren(...teile[reiter]());
  };
  const male = () => {
    const k = 0.95, pt = (x: number) => `${(x * k * 1.18).toFixed(2)}px`, mm = (x: number) => `${(x * 1.52 * k).toFixed(1)}px`;
    const F = familie(g.schrift), U = familie(g.schriftUeber || g.schrift);
    const ue = (i: number, nr: string, t: string) => h('p', { style: `font-family:${U.replace(/"/g, "'")};font-size:${pt(g.ueber[i].groesse)};color:#${g.ueber[i].farbe};font-weight:${g.ueber[i].fett ? 700 : 400};font-style:${g.ueber[i].kursiv ? 'italic' : 'normal'};margin:${i ? '1em 0 .4em' : '0 0 .8em'};line-height:1.2` }, `${g.nummern >= i ? nr + '  ' : ''}${t}`);
    const p = (t: string, erst = false) => h('p', { style: `margin:0 0 ${g.absatz === 'abstand' ? '.6em' : '0'};text-indent:${g.absatz === 'einzug' && !erst ? '1.2em' : 0};text-align:${g.blocksatz ? 'justify' : 'left'};hyphens:${g.silben ? 'auto' : 'manual'}` }, t);
    seite.style.cssText = `font-family:${F.replace(/"/g, "'")};font-size:${pt(g.groesse)};line-height:${(g.zeile * 1.15).toFixed(2)};padding:${mm(g.oben)} ${mm(g.rechts)} ${mm(g.unten)} ${mm(g.links)}`;
    const kf = (k: 'kopfzeile' | 'fusszeile') => { const linie = k === 'kopfzeile' ? g.kopfLinie : g.fussLinie; return h('div', { class: `vs-kf ${k}`, style: `${k === 'kopfzeile' ? `bottom:calc(100% - ${mm(g.oben - 6)})` : `top:calc(100% - ${mm(g.unten * 0.45)} - 1em)`};left:${mm(g.links)};right:${mm(g.rechts)};font-size:${pt(g.kopfGroesse)};font-style:${g.kopfKursiv ? 'italic' : 'normal'};${linie && g[k].some((t) => t.trim()) ? `border-${k === 'kopfzeile' ? 'bottom' : 'top'}:1px solid #000` : ''}`, title: 'Kopf- und Fußzeile', onclick: () => { reiter = 'kopf'; tabs.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === 3))); bau(); } }, ...g[k].map((t) => h('span', {}, einsetzen(t, probe)))); };
    seite.replaceChildren(
      kf('kopfzeile'),
      ue(0, '1', 'Einleitung'), p('Das Hebelgetriebe überträgt die Handkraft auf den Schlitten. Untersucht wird, wie groß die Sicherheit gegen Fließen im Querschnitt am Lagerbolzen ausfällt.', true), p('Grundlage sind Messungen am Prüfstand und eine Nachrechnung mit den Werkstoffkennwerten.'),
      ue(1, '1.1', 'Ausgangslage'), p('Der Hebel besteht aus Baustahl und wird schwellend belastet. Die Schweißnaht liegt außerhalb der höchsten Spannung.', true), ...(reiter === 'bilder' ? [h('div', { class: 'vs-bild' }), h('p', { style: `margin:.5em 0 1em;text-align:${g.beschriftungLinks ? 'left' : 'center'};font-size:${g.beschriftungKlein ? .9 : 1}em;font-style:${g.beschriftungKursiv ? 'italic' : 'normal'}` }, h('span', { style: `font-style:normal;font-weight:${g.beschriftungFett ? 700 : 400}` }, `${g.beschriftungKurz ? 'Abb.' : 'Abbildung'} ${g.zaehlung === 'durch' ? '1' : '1.1'}${{ colon: ':', period: '.', space: '' }[g.beschriftungTrenner]} `), 'Hebel im Prüfstand')] : []),
      ue(2, '1.1.1', 'Belastung'), p('Die Kraft greift am Ende des Hebels an und bleibt während eines Hubs annähernd gleich.', true), kf('fusszeile'));
  };
  const tabs = segmente([['text', 'Text'], ['ueber', 'Überschriften'], ['seite', 'Seite'], ['kopf', 'Kopf und Fuß'], ['bilder', 'Bilder und Verweise']], reiter, (x) => { reiter = x; bau(); male(); });
  bau();
  male();
  const vorlagen = h('div', { class: 'vorlagen' }, VORLAGEN.map((x) => { const n = { ...structuredClone(GRUND), ...structuredClone(x.g) }; return h('button', { type: 'button', onclick: () => { g = { ...g, ...VORLAGENFELDER.reduce((o, k) => ({ ...o, [k]: structuredClone(n[k]) }), {} as Partial<Gestaltung>) }; bau(); male(); } }, h('b', { style: `font-family:${familie(n.schriftUeber || n.schrift).replace(/"/g, "'")};color:#${n.ueber[0].farbe}` }, 'Aa'), h('small', {}, x.name)); }));
  blatt('Gestaltung', [h('div', { class: 'gestaltung' },
    h('div', {}, vorlagen, tabs, inhalt),
    h('div', { class: 'vorschau-huelle' }, seite))],
  [{ text: 'Abbrechen' }, { text: 'Übernehmen', art: 'haupt', an: () => { (document.activeElement as HTMLElement | null)?.blur(); a.kopf.gestaltung = g; a.gestaltungGeaendert(); } }], true);
}

/** Gestaltung auf den Editor übertragen */
export function gestalteEditor(e: HTMLElement, g: Gestaltung) {
  const s = (n: string, w: string) => e.style.setProperty(n, w);
  s('--text-schrift', familie(g.schrift)); s('--ueber-schrift', familie(g.schriftUeber || g.schrift));
  s('--text-zeile', String(Math.max(1.3, g.zeile * 1.22).toFixed(2))); s('--text-aus', g.blocksatz ? 'justify' : 'left'); e.classList.toggle('einzug', g.absatz === 'einzug'); s('--absatz', g.absatz === 'einzug' ? '0px' : 'calc(var(--text-zeile) * .5em)'); s('--silben', g.silben ? 'auto' : 'manual');
  g.ueber.forEach((u, i) => { s(`--u${i}-groesse`, `${(u.groesse / g.groesse).toFixed(3)}em`); s(`--u${i}-farbe`, u.farbe === '000000' ? 'inherit' : `#${u.farbe}`); s(`--u${i}-dicke`, u.fett ? '700' : '400'); s(`--u${i}-stil`, u.kursiv ? 'italic' : 'normal'); });
}

export class Verzeichnis {
  readonly dom = h('div', { class: 'ansicht verzeichnis' });
  /** Einträge der letzten Übersetzung: Art und Nummer oder Titel → Seite */
  seiten = new Map<string, string>();
  constructor(private a: Arbeit, private geheZu: (k: number, pos: number) => void, private gestaltung: () => void, private abkuerzungen: () => void) {}
  liesSeiten(toc: string) {
    this.seiten.clear();
    for (const z of toc.split('\n')) {
      const m = /^\\contentsline \{(\w+)\}\{(?:\\nonumberline )?(?:\\numberline \{([^}]*)\})?(.*)\}\{([^{}]*)\}\{[^{}]*\}/.exec(z);
      if (m) this.seiten.set(`${/figure|table/.test(m[1]) ? m[1] : 'inhalt'}:${m[2] || klartext(m[3]).trim()}`, m[4]);
    }
    if (this.dom.isConnected) this.zeichne();
  }
  zeichne() {
    const { a } = this, g = a.kopf.gestaltung, n = a.kopf.angaben;
    const zeile = (e: number, nr: string, titel: string, art: string, ziel?: [number, number]) => h('button', { type: 'button', class: `vz e${e}`, onclick: () => ziel && this.geheZu(...ziel) }, nr ? h('i', {}, nr) : undefined, h('span', {}, klartext(titel) || 'Ohne Titel'), h('u'), h('b', {}, this.seiten.get(`${art}:${nr || klartext(titel).trim()}`) ?? ''));
    const liste = (art: 'Abbildung' | 'Tabelle', key: string) => a.ziele.filter((z) => z.art === art).map((z) => zeile(1, z.nr, z.titel, key, [z.kapitel, z.pos]));
    const abb = liste('Abbildung', 'figure'), tab = liste('Tabelle', 'table');
    const titel = (t: string) => h('h2', {}, t);
    const teil = (i: number) => a.kopf.kapitel[i].teil;
    const inh = (f: (t: string) => boolean) => a.gliederung.filter((x) => x.ebene <= g.verzeichnisTiefe && f(teil(x.kapitel))).map((x) => zeile(x.ebene, x.nr, x.titel, 'inhalt', [x.kapitel, x.pos]));
    const setz = (f: () => void) => { f(); a.angabenGeaendert(); this.zeichne(); };
    this.dom.replaceChildren(
      h('div', { class: 'vz-leiste' }, h('span', {}, 'Zeigt'), segmente([['0', 'Kapitel'], ['1', 'bis 1.1'], ['2', 'bis 1.1.1'], ['3', 'alles']], String(g.verzeichnisTiefe), (x) => { g.verzeichnisTiefe = Number(x); a.gestaltungGeaendert(); this.zeichne(); }),
        schalter('Abbildungen', n.abbildungen, (x) => setz(() => { n.abbildungen = x; })), schalter('Tabellen', n.tabellen, (x) => setz(() => { n.tabellen = x; })), schalter('Formelzeichen', n.formelzeichen, (x) => setz(() => { n.formelzeichen = x; })), knopf({ text: 'Abkürzungen …', an: () => this.abkuerzungen() }), knopf({ text: 'Gestaltung …', an: this.gestaltung })),
      h('div', { class: 'vz-blatt' }, titel('Inhaltsverzeichnis'), ...inh((t) => t === 'vorspann'), ...(abb.length && n.abbildungen ? [zeile(0, '', 'Abbildungsverzeichnis', 'inhalt')] : []), ...(tab.length && n.tabellen ? [zeile(0, '', 'Tabellenverzeichnis', 'inhalt')] : []), ...inh((t) => t === 'haupt'), ...(a.quellen.length ? [zeile(0, '', 'Literatur', 'inhalt')] : []), ...inh((t) => t === 'anhang'), ...(n.erklaerung ? [zeile(0, '', 'Erklärung', 'inhalt')] : []),
        ...(abb.length && n.abbildungen ? [titel('Abbildungsverzeichnis'), ...abb] : []), ...(tab.length && n.tabellen ? [titel('Tabellenverzeichnis'), ...tab] : []),
        h('p', { class: 'tipp' }, this.seiten.size ? 'Seitenzahlen vom letzten PDF. Klick auf einen Eintrag springt in den Text.' : 'Das Verzeichnis entsteht von selbst aus deinen Überschriften. Die Seitenzahlen erscheinen, sobald ein PDF erzeugt wurde.')));
  }
}
