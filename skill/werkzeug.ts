/** Kommandozeile zum Nonius-Skill. Lädt, rechnet, prüft und schreibt mit demselben Code wie die App. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { deflateRawSync } from 'node:zlib';
import { Arbeit, type Kopf } from '../src/arbeit';
import { LEERE_ANGABEN } from '../src/dokument/vorlage';
import { BAUSTEINE, GRUND, SCHRIFTEN } from '../src/dokument/gestaltung';
import { findeBloecke } from '../src/dokument/format';
import { liesTabelle } from '../src/editor/tabelle';
import { messe, messeFlaeche, type Netz } from '../src/modell/messen';
import { type Ergebnis, rechneZeile, Umgebung } from '../src/rechnen/auswerten';
import { wertAnzeige, zahlAnzeige } from '../src/rechnen/satz';
import { findeAbkuerzungen } from '../src/ui/angaben';
import { pruefe } from '../src/ui/pruefen';
import satz from '../electron/satz.cjs';
import { crc32, zeichneModell } from './bild';
import { meldungen } from './h';

class Abbruch extends Error {}
const ab = (t: string): never => { throw new Abbruch(t); };
const sag = (...t: string[]) => console.log(t.join('\n').replace(/[\u00a0\u202f\u2009]/g, ' '));

// ---------- Arbeit laden wie die App ----------
const TEXTDATEI = /\.(tex|bib|json|csv)$/i;
const alle = (w: string, rel = ''): string[] => fs.readdirSync(path.join(w, rel), { withFileTypes: true }).filter((e) => !e.name.startsWith('.')).flatMap((e) => { const r = path.posix.join(rel, e.name); return e.isDirectory() ? alle(w, r) : [r]; });
const innen = (w: string, rel: string) => { const p = path.resolve(w, rel); if (!p.startsWith(path.resolve(w) + path.sep)) ab(`${rel} liegt außerhalb der Arbeit.`); return p; };
const schreib = (p: string, d: string | Uint8Array) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, d); };
/** Neue Rechnungen dürfen roh dastehen. Mit % davor, aber noch ohne gesetzten Teil, würde Nonius das % für Prozent halten. */
const roheBloecke = (t: string) => t.replace(/\r\n/g, '\n').replace(/^%<rechnung>[ \t]*\n([\s\S]*?)^%<\/rechnung>/gm, (g, i: string) => (/^%<satz /m.test(i) || !i.split('\n').slice(0, -1).every((z) => !z.trim() || /^%( |$)/.test(z)) ? g : `%<rechnung>\n${i.replace(/^% ?/gm, '')}%</rechnung>`));

async function lade(ordner: string) {
  const w = path.resolve(ordner);
  if (!fs.existsSync(path.join(w, 'nonius.json'))) ab(`${ordner} ist keine Nonius-Arbeit, nonius.json fehlt. Neu anlegen mit: neu ${ordner}`);
  let roh: Partial<Kopf> = {};
  try { roh = JSON.parse(fs.readFileSync(path.join(w, 'nonius.json'), 'utf8')) as Partial<Kopf>; } catch (e) { ab(`nonius.json ist kein gültiges JSON: ${(e as Error).message}`); }
  const dateien = alle(w), texte = Object.fromEntries(dateien.filter((f) => TEXTDATEI.test(f)).map((f) => { const t = fs.readFileSync(path.join(w, f), 'utf8'); return [f, f.startsWith('kapitel/') ? roheBloecke(t) : t]; }));
  (globalThis as unknown as { window: unknown }).window = { nonius: {
    lade: async () => ({ texte, dateien, titel: path.basename(w, '.nonius'), entwurf: false }),
    schreibe: async (d: Record<string, string>) => { for (const [k, v] of Object.entries(d)) schreib(innen(w, k), v); },
    schreibeBinaer: async (k: string, d: Uint8Array) => schreib(innen(w, k), d),
    lies: async (k: string) => new Uint8Array(fs.readFileSync(innen(w, k))),
    loesche: async (k: string) => fs.rmSync(innen(w, k), { force: true }), geaendert: async () => undefined, vorschlag: async () => undefined,
  } };
  const { arbeit, vonHand } = await Arbeit.lade();
  return { a: arbeit, w, roh, vonHand, fehlend: (roh.kapitel ?? []).filter((k) => !texte[`kapitel/${k.datei}`]).map((k) => k.datei) };
}
type Geladen = Awaited<ReturnType<typeof lade>>;

const ohneBeschreibung = (e: Ergebnis) => { const t = e.quelltext.trim(), b = ` "${e.zeile?.beschreibung ?? ''}"`, i = t.lastIndexOf(b); return i < 0 ? t : t.slice(0, i) + t.slice(i + b.length); };
/** Ergebnis einer Rechenzeile. Matrizen mit allen Einträgen, damit man sie nachprüfen kann */
function wertZeile(e: Ergebnis): string {
  const w = e.wert, hinweis = e.warnungen.length ? `   Hinweis: ${e.warnungen.join(' ')}` : '';
  if (e.fehler) return `FEHLER: ${e.fehler}`;
  if (e.typ === 'funktion') return `Funktion${hinweis}`;
  if (e.typ === 'diagramm') return `Diagramm, ${e.kurven!.length} ${e.kurven!.length === 1 ? 'Kurve' : 'Kurven'}${hinweis}`;
  if (w?.art === 'matrix') return `[${Array.from({ length: w.z }, (_, i) => w.w.slice(i * w.s, (i + 1) * w.s).map((x) => zahlAnzeige((x - e.einheit!.versatz) / e.einheit!.faktor, 5).replace(/(,\d*?)0+(?=$|·)/, '$1').replace(/,(?=$|·)/, '')).join('; ')).slice(0, 12).join(' | ')}${w.z > 12 ? ' | …' : ''}] ${wertAnzeige(w, e.einheit)}${hinweis}`;
  return (w ? wertAnzeige(w, e.einheit) : '') + hinweis;
}

// ---------- Prüfen ----------
interface Fund { ernst: 'fehler' | 'warnung'; text: string; ort?: string }
const nah = (x: string, aus: string[]) => aus.find((y) => y.toLowerCase() === x.toLowerCase()) ?? aus.find((y) => y.toLowerCase().includes(x.toLowerCase()) || x.toLowerCase().includes(y.toLowerCase()));
function pruefeKopf(roh: Partial<Kopf>, fehlend: string[]): Fund[] {
  const f: Fund[] = [], fehler = (text: string) => f.push({ ernst: 'fehler', text, ort: 'nonius.json' });
  const gleich = (was: string, da: Record<string, unknown> | undefined, soll: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(da ?? {})) {
      if (!(k in soll)) { if (was === 'gestaltung' && ['kopf', 'kopfText', 'seitenzahl'].includes(k)) continue; const n = nah(k, Object.keys(soll)); fehler(`${was}.${k} kennt Nonius nicht${n ? `, gemeint ist wohl ${n}` : ''}`); }
      else if (typeof v !== typeof soll[k] || Array.isArray(v) !== Array.isArray(soll[k])) fehler(`${was}.${k} braucht ${Array.isArray(soll[k]) ? 'eine Liste' : { string: 'Text', number: 'eine Zahl', boolean: 'true oder false' }[typeof soll[k] as 'string'] ?? typeof soll[k]}`);
      else if (Array.isArray(v) && (soll[k] as unknown[]).length === 3 && v.length !== 3) fehler(`${was}.${k} braucht genau drei Einträge`);
    }
  };
  gleich('angaben', roh.angaben as never, LEERE_ANGABEN as never);
  gleich('gestaltung', roh.gestaltung as never, GRUND as never);
  const wahl = (was: string, v: unknown, aus: string[]) => { if (v !== undefined && !aus.includes(v as string)) fehler(`${was} ist „${String(v)}“, möglich sind: ${aus.join(', ')}`); };
  const a = roh.angaben as Partial<Kopf['angaben']> | undefined, g = roh.gestaltung as Partial<Kopf['gestaltung']> | undefined;
  wahl('angaben.zitierstil', a?.zitierstil, ['numerisch', 'autorjahr', 'kuerzel', 'fussnote']); wahl('angaben.zitatKlammer', a?.zitatKlammer, ['rund', 'eckig']); wahl('angaben.sortierung', a?.sortierung, ['zitat', 'name', 'jahr']);
  wahl('gestaltung.absatz', g?.absatz, ['abstand', 'einzug']); wahl('gestaltung.ersteSeite', g?.ersteSeite, ['fuss', 'voll', 'leer']); wahl('gestaltung.vorspannZahlen', g?.vorspannZahlen, ['Roman', 'roman', 'arabic', 'keine']);
  wahl('gestaltung.zaehlung', g?.zaehlung, ['kapitel', 'durch']); wahl('gestaltung.beschriftungTrenner', g?.beschriftungTrenner, ['colon', 'period', 'space']);
  for (const z of ['kopfzeile', 'fusszeile'] as const) for (const t of Array.isArray(g?.[z]) ? g[z] : []) for (const m of String(t).matchAll(/\{([^{}]*)\}/g)) if (!(m[1] in BAUSTEINE)) fehler(`gestaltung.${z}: den Baustein {${m[1]}} gibt es nicht. Vorhanden: ${Object.keys(BAUSTEINE).join(', ')}`);
  for (const s of [g?.schrift, g?.schriftUeber]) if (s && !SCHRIFTEN.some((x) => x.name === s)) f.push({ ernst: 'warnung', text: `Schrift „${s}“ hat keinen eigenen Ersatz in LaTeX. Sicher sind: ${SCHRIFTEN.map((x) => x.name).join(', ')}`, ort: 'nonius.json' });
  for (const k of roh.kapitel ?? []) wahl(`kapitel ${k.datei}: teil`, k.teil, ['vorspann', 'haupt', 'anhang']);
  for (const d of fehlend) fehler(`kapitel/${d} steht in der Kapitelliste, die Datei fehlt aber`);
  return f;
}
const BEKANNT = new Set(['figure', 'table', 'tabular', 'equation', 'align', 'gather', 'itemize', 'enumerate', 'quote', 'center', 'flushleft', 'flushright', 'spacing', 'equation*', 'align*', 'gather*']);
function pruefeText({ a }: Geladen): Fund[] {
  const f: Fund[] = [];
  a.kopf.kapitel.forEach((k, i) => {
    const t = a.textVon(i), ort = (pos: number) => `kapitel/${k.datei}, „${t.slice(pos, pos + 45).split('\n')[0]}“`;
    const sag = (ernst: Fund['ernst'], text: string, pos: number) => f.push({ ernst, text, ort: ort(pos) });
    const kopf = /\\(chapter|addchap)\*?\{/.exec(t);
    if (!kopf) sag('warnung', 'Das Kapitel hat keine Überschrift. Jede Datei beginnt mit \\chapter{…}, im Vorspann mit \\addchap{…}', 0);
    else if (kopf[1] === 'chapter' && k.teil === 'vorspann') sag('warnung', 'Im Vorspann steht \\addchap statt \\chapter, sonst bekommt die Kurzfassung eine Nummer', kopf.index);
    if ((t.match(/^\\(chapter|addchap)\*?\{/gm) ?? []).length > 1) sag('warnung', 'Mehrere Kapitel in einer Datei. Nonius führt je Datei ein Kapitel in der Seitenleiste', 0);
    for (const m of t.matchAll(/^.*\\(chapter|addchap|section|subsection|subsubsection)\*?\{.*$/gm)) if (!/^\\\w+\*?\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}\s*$/.test(m[0])) sag('warnung', 'Eine Überschrift steht allein in ihrer Zeile', m.index);
    const offen = (t.match(/^%<rechnung>/gm) ?? []).length, da = findeBloecke(t).length;
    if (offen !== da) sag('fehler', `${offen - da} Rechnung nicht lesbar. Aufbau: %<rechnung> allein, je Zeile eine Rechnung, %</rechnung> allein`, t.search(/^%<rechnung>/m));
    // Alles, was kein Fließtext ist, durch Leerzeichen ersetzen, damit die Stellen stimmen
    const leer = (s: string) => s.replace(/[^\n]/g, ' ');
    const ohneRechnung = t.replace(/^%<rechnung>\n[\s\S]*?^%<\/rechnung>/gm, leer);
    for (const m of ohneRechnung.matchAll(/\\begin\{([^}]+)\}/g)) if (!BEKANNT.has(m[1])) sag('warnung', `Die Umgebung ${m[1]} zeigt Nonius nur als Quelltext`, m.index);
    const stapel: { n: string; p: number }[] = [];
    for (const m of ohneRechnung.matchAll(/\\(begin|end)\{([^}]+)\}/g)) { if (m[1] === 'begin') stapel.push({ n: m[2], p: m.index }); else if (stapel.at(-1)?.n === m[2]) stapel.pop(); else sag('fehler', `\\end{${m[2]}} ohne passendes \\begin`, m.index); }
    for (const s of stapel) sag('fehler', `\\begin{${s.n}} wird nicht geschlossen`, s.p);
    for (const m of ohneRechnung.matchAll(/^\\begin\{table\}[\s\S]*?^\\end\{table\}/gm)) if (!liesTabelle(m[0])) sag('warnung', 'Diese Tabelle zeigt Nonius nur als Quelltext. Bearbeitbar sind Tabellen nach dem Muster in references/text.md', m.index);
    for (const m of ohneRechnung.matchAll(/^\\begin\{figure\}[\s\S]*?^\\end\{figure\}/gm)) if ((m[0].match(/\\includegraphics/g) ?? []).length !== 1 || !/\\includegraphics\[width=[\d.]+\\(line|text)width\]\{bilder\//.test(m[0])) sag('warnung', 'Dieses Bild zeigt Nonius nur als Quelltext. Muster: \\includegraphics[width=0.70\\linewidth]{bilder/…}', m.index);
    const text = ohneRechnung.replace(/\\begin\{(equation|align|gather|tabular)\*?\}[\s\S]*?\\end\{\1\*?\}|\\\[[\s\S]*?\\\]|(?<!\\)\$(?:[^$\\\n]|\\.)*(?<!\\)\$|(?<!\\)%.*$/gm, leer)
      .replace(/\\(?:label|(?:auto|eq|page|name)?ref|(?:text)?cite|wert|includegraphics|input|begin|end|schrift|groesse|markiert|textcolor|href)\*?(?:\[[^\]]*\])*\{[^{}]*\}/g, leer);
    for (const m of text.matchAll(/(?<!\\)[_^&#$]/g)) sag('fehler', `„${m[0]}“ im Text muss \\${m[0]}${m[0] === '^' ? '{}' : ''} heißen oder in $…$ stehen`, m.index);
    for (const m of ohneRechnung.matchAll(/[\p{L}\d](?: |~)?(?<!\\)%(?!<)[^\n]*/gu)) if (/\d(?: |~)?%/.test(m[0])) sag('fehler', 'Prozent im Text als \\% schreiben, sonst verschwindet der Rest der Zeile', m.index);
    for (const m of text.matchAll(/(^|\s)"[^"\n]+"/g)) sag('warnung', 'Gerade Anführungszeichen. Im Text „so“ schreiben', m.index);
    for (const m of text.matchAll(/^(?![\\%\s])(.{50,}[^.!?:;\s}])\n(?![\\%\s])(?=\S)/gm)) sag('warnung', 'Der Absatz ist auf mehrere Zeilen verteilt. In Nonius ist ein Absatz eine Zeile, sonst sieht er im Editor zerhackt aus', m.index);
  });
  return f;
}
function bericht(g: Geladen, mitWerten: boolean): number {
  const { a } = g;
  if (mitWerten) {
    const zeilen: string[] = [];
    a.kopf.kapitel.forEach((k, i) => a.stand.bloecke[i].forEach((b) => b.zeilen.forEach(({ ergebnis: e }) => {
      if (e.typ === 'leer') return;
      const w = wertZeile(e);
      zeilen.push(`  ${k.datei}  ${ohneBeschreibung(e)}   →  ${w}`);
    })));
    sag(`Rechnungen (${zeilen.length} Zeilen)`, ...(zeilen.length ? zeilen : ['  keine']), '');
    sag('Verweisziele', ...a.ziele.map((z) => `  ${z.marke}  ${z.art} ${z.nr} ${z.titel}`), '');
  }
  const funde: Fund[] = [...pruefeKopf(g.roh, g.fehlend), ...pruefeText(g),
    ...g.vonHand.map((n): Fund => ({ ernst: 'warnung', text: 'Der gesetzte Teil einer Rechnung wurde von Hand geändert. Nonius behält den Text und blendet die Rechnung aus. Geändert wird immer die Rechenzeile, nie das LaTeX darunter', ort: `kapitel/${n}` })),
    ...pruefe(a).map((b): Fund => ({ ernst: b.ernst, text: b.text, ort: b.kapitel !== undefined ? `kapitel/${a.kopf.kapitel[b.kapitel].datei}` : undefined })),
    ...meldungen.map((text): Fund => ({ ernst: 'fehler', text }))];
  const abk = findeAbkuerzungen(a.texte.values()).filter((x) => !a.kopf.angaben.abkuerzungen.some((y) => y.kurz === x.kurz));
  if (abk.length) funde.push({ ernst: 'warnung', text: `Nicht im Abkürzungsverzeichnis: ${abk.map((x) => `${x.kurz} (${x.lang})`).join(', ')}`, ort: 'nonius.json' });
  if (a.kopf.angaben.logo && !a.dateien.has(`bilder/${a.kopf.angaben.logo}`)) funde.push({ ernst: 'fehler', text: `Das Logo bilder/${a.kopf.angaben.logo} fehlt`, ort: 'nonius.json' });
  for (const [k, q] of Object.entries(a.kopf.quellen)) if (q.pdf && !a.dateien.has(`quellen/${q.pdf}`)) funde.push({ ernst: 'fehler', text: `quellen/${q.pdf} zur Quelle ${k} fehlt`, ort: 'nonius.json' });
  const n = funde.filter((x) => x.ernst === 'fehler').length;
  for (const e of ['fehler', 'warnung'] as const) { const x = funde.filter((y) => y.ernst === e); if (x.length) sag(e === 'fehler' ? `Fehler (${x.length}), müssen weg` : `Hinweise (${x.length})`, ...new Set(x.map((y) => `  ${y.text}${y.ort ? `  [${y.ort}]` : ''}`)), ''); }
  sag(n ? `${n} Fehler offen.` : 'Keine Fehler.');
  return n ? 1 : 0;
}

// ---------- STEP ----------
type Occt = Record<string, (d: Uint8Array, o: object) => { success: boolean; meshes: { name: string; color?: [number, number, number]; attributes: { position: { array: number[] }; normal?: { array: number[] } }; index: { array: number[] }; brep_faces?: { first: number; last: number; color?: [number, number, number] | null }[] }[] }>;
let occt: Occt | undefined;
async function liesStep(name: string, daten: Uint8Array, fein: boolean): Promise<Netz[]> {
  if (!occt) { const o = path.join(__dirname, 'occt'); const log = console.log; occt = await (createRequire(__filename)(path.join(o, 'occt-import-js.cjs')) as (x: object) => Promise<Occt>)({ locateFile: (n: string) => path.join(o, n), print: () => undefined, printErr: () => undefined }); console.log = log; }
  const art = /\.(igs|iges)$/i.test(name) ? 'ReadIgesFile' : /\.brep$/i.test(name) ? 'ReadBrepFile' : 'ReadStepFile';
  const r = occt[art](daten, { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: fein ? 0.0001 : 0.0008, angularDeflection: fein ? 0.04 : 0.16 });
  if (!r.success || !r.meshes.length) ab(`${name} enthält kein lesbares 3D-Modell.`);
  return r.meshes.map((m) => ({ name: m.name, farbe: m.color, punkte: new Float64Array(m.attributes.position.array), normalen: m.attributes.normal ? new Float32Array(m.attributes.normal.array) : null, dreiecke: new Uint32Array(m.index.array), flaechen: (m.brep_faces ?? []).map((f) => ({ von: f.first, bis: f.last, farbe: f.color })) }));
}
const BLICKE: Record<string, number[]> = { iso: [1, -1, 0.8], vorne: [0, -1, 0], hinten: [0, 1, 0], rechts: [1, 0, 0], links: [-1, 0, 0], oben: [0, 0, 1], unten: [0, 0, -1] };
/** Bohrung oder Welle: Zeigen die Normalen zueinander, ist die Fläche hohl */
function hohl(n: Netz, von: number, bis: number): boolean | undefined {
  if (!n.normalen) return undefined;
  let s = 0;
  const a = n.dreiecke[von * 3];
  for (let t = von * 3; t < (bis + 1) * 3; t++) { const b = n.dreiecke[t]; for (let k = 0; k < 3; k++) s += (n.punkte[b * 3 + k] - n.punkte[a * 3 + k]) * (n.normalen[b * 3 + k] - n.normalen[a * 3 + k]); }
  return s < 0;
}
const komma = (x: number) => String(Number(x.toPrecision(6))).replace('.', ',');
async function step(ordner: string | undefined, datei: string, o: Optionen) {
  if (!fs.existsSync(datei)) ab(`${datei} gibt es nicht.`);
  const daten = new Uint8Array(fs.readFileSync(datei)), basis = path.basename(datei), stamm = o.name ?? basis.replace(/\.[^.]+$/, '');
  const grob = await liesStep(basis, daten, false), fein = await liesStep(basis, daten, true), v0 = messe(grob), v = messe(fein);
  const { geschlossen, ...messwerte } = v, genau = Math.max(Math.abs(v.volumen - v0.volumen) / v.volumen, Math.abs(v.oberfläche - v0.oberfläche) / v.oberfläche) / 8;
  sag(`Modell „${stamm}“`, `  Hülle ${['länge', 'breite', 'höhe'].map((k) => komma(messwerte[k as 'länge'])).join(' × ')} mm (x × y × z), ${fein.length} ${fein.length === 1 ? 'Körper' : 'Körper oder Teile'}`,
    `  Volumen ${geschlossen ? `${zahlAnzeige(v.volumen, 5)} mm³` : 'nicht bestimmbar, das Modell ist nicht geschlossen'}, Oberfläche ${zahlAnzeige(v.oberfläche, 5)} mm², Netzfehler höchstens etwa ${String(Number((genau * 100).toPrecision(1))).replace(".", ",")} %`);
  const zyl = new Map<string, number>();
  for (const n of fein) for (const f of n.flaechen) { const m = messeFlaeche(n, f.von, f.bis); if (m.art === 'zylinder') { const h = hohl(n, f.von, f.bis), k = `${h === undefined ? 'Zylinder' : h ? 'innen (Bohrung oder Innenradius)' : 'außen (Welle, Zapfen oder Außenradius)'} d = ${komma(Number(m.durchmesser!.toPrecision(5)))} mm`; zyl.set(k, (zyl.get(k) ?? 0) + 1); } }
  if (zyl.size) sag('  Zylinderflächen, eine Bohrung kann aus zwei Hälften bestehen:', ...[...zyl].slice(0, 30).map(([k, z]) => `    ${z}× ${k}`));
  if (!ordner) return;
  const { a } = await lade(ordner);
  const masse = { messwerte, geschlossen, genau }, da = a.kopf.modelle.find((x) => x.name === stamm);
  const m = da ?? { name: stamm, datei: '', ansichten: [], ...masse } as Kopf['modelle'][number];
  const alt = m.datei;
  Object.assign(m, masse, { datei: await a.legeAb('modelle', basis, daten) });
  if (da) { if (alt && alt !== m.datei) await window.nonius.loesche(`modelle/${alt}`); } else a.kopf.modelle.push(m);
  if (o.dichte) m.dichte = Number(o.dichte.replace(',', '.'));
  for (const s of m.ansichten) await a.legeAb('bilder', s.bild, zeichneModell(grob, s), true);
  const neu: string[] = [];
  for (const b of (o.ansicht ?? (da ? '' : 'iso')).split(',').map((x) => x.trim()).filter(Boolean)) {
    if (!BLICKE[b]) ab(`Die Ansicht „${b}“ gibt es nicht. Möglich: ${Object.keys(BLICKE).join(', ')}`);
    const l = Math.hypot(...BLICKE[b]), kamera = BLICKE[b].map((x) => x / l), hoch = Math.abs(kamera[2]) > 0.99 ? [0, Math.sign(kamera[2]), 0] : [0, 0, 1];
    if (m.ansichten.some((s) => s.kamera.every((x, i) => Math.abs(x - kamera[i]) < 1e-6) && s.zoom === 1)) continue;
    const bild = await a.legeAb('bilder', `${stamm}${b === 'iso' ? '' : `-${b}`}.png`, zeichneModell(grob, { kamera, hoch, zoom: 1 }));
    m.ansichten.push({ bild, kamera, hoch, zoom: 1 }); neu.push(bild);
  }
  a.rechne(); await a.sichere();
  sag('', da ? `In der Arbeit ersetzt, ${m.ansichten.length} Bilder und alle Messwerte aktualisiert.` : 'In die Arbeit übernommen.', '', 'Rechenzeilen dazu:',
    ...(geschlossen ? [`  V := modell("${stamm}"; "volumen") = mm^3 "Volumen ${stamm}"`, `  m := modell("${stamm}"; "volumen")·${m.dichte ?? 7850} kg/m^3 = ${v.volumen * 1e-9 * (m.dichte ?? 7850) < 1 ? 'g' : 'kg'} "Masse ${stamm}"`] : []),
    `  l := modell("${stamm}"; "länge") = mm "Länge ${stamm}"     ebenso "breite", "höhe", "oberfläche"`);
  for (const b of neu) sag('', `\\begin{figure}[htbp]`, '\\centering', `\\includegraphics[width=0.70\\linewidth]{bilder/${b}}`, `\\caption{${stamm}}`, `\\label{abb:${b.replace(/\.png$/, '')}}`, '\\end{figure}');
}

// ---------- PDF, Quellen, Packen ----------
async function pdf(ordner: string, ziel?: string): Promise<number> {
  const g = await lade(ordner);
  await g.a.sichere();
  const bau = fs.mkdtempSync(path.join(os.tmpdir(), 'nonius-satz-')), tex = process.env.NONIUS_TEX ?? path.join(__dirname, 'kein-tex');
  if (!satz.werkzeug(tex)) { sag('Hier ist kein LaTeX installiert. Die Arbeit ist trotzdem vollständig, Nonius setzt das PDF auf dem Mac mit eigenem LaTeX.'); return 2; }
  const r = await satz.setze(g.w, bau, tex, bau, {});
  if (!r.ok) {
    sag('Das PDF ließ sich nicht setzen:', ...r.fehler.map((f: { datei: string; zeile: number; text: string }) => { const q = f.datei.startsWith('kapitel/') ? fs.readFileSync(path.join(g.w, f.datei), 'utf8').split('\n')[f.zeile - 1] : ''; return `  ${f.datei}:${f.zeile} ${f.text}${q ? `\n    ${q.slice(0, 160)}` : ''}`; }), `Protokoll: ${path.join(bau, 'arbeit.log')}`);
    return 1;
  }
  g.a.kopf.gemerkt.satz = { toc: r.toc, marken: r.marken };
  await g.a.sichere();
  const aus = path.resolve(ziel ?? path.join(path.dirname(g.w), `${path.basename(g.w, '.nonius')}.pdf`));
  schreib(aus, r.pdf!);
  const log = fs.readFileSync(path.join(bau, 'arbeit.log'), 'latin1'), breit = [...log.matchAll(/Overfull \\hbox \(([\d.]+)pt too wide\)[^\n]*/g)].filter((m) => Number(m[1]) > 5);
  sag(`PDF: ${aus}, ${/Output written on [^(]*\((\d+) page/.exec(log)?.[1] ?? '?'} Seiten`);
  if (breit.length) sag(`${breit.length} Stellen ragen über den Rand, die breiteste um ${Math.round(Math.max(...breit.map((m) => Number(m[1]))) * 0.35)} mm.`);
  const tot = new Set([...log.matchAll(/(Reference|Citation) [`']([^']+)' .*undefined/g)].map((m) => m[2]));
  if (tot.size) sag(`Offene Verweise im PDF: ${[...tot].join(', ')}`);
  fs.rmSync(bau, { recursive: true, force: true });
  return 0;
}
async function quelle(ordner: string, schluessel: string, datei: string, o: Optionen) {
  const { a } = await lade(ordner);
  if (!a.quellen.some((q) => q.schluessel === schluessel)) ab(`${schluessel} steht nicht in literatur.bib.`);
  if (!fs.existsSync(datei)) ab(`${datei} gibt es nicht.`);
  const alt = a.kopf.quellen[schluessel];
  if (alt?.pdf) await window.nonius.loesche(`quellen/${alt.pdf}`);
  const versatz = o.versatz !== undefined ? Number(o.versatz) : alt?.versatz;
  a.kopf.quellen[schluessel] = { ...alt, pdf: await a.legeAb('quellen', path.basename(datei), new Uint8Array(fs.readFileSync(datei))), ...(versatz !== undefined ? { versatz } : {}) };
  await a.sichere();
  sag(`quellen/${a.kopf.quellen[schluessel].pdf} gehört jetzt zu ${schluessel}.`);
}
async function beleg(ordner: string, schluessel: string, seite: string, text: string) {
  const { a, w } = await lade(ordner), n = Number(seite), q = a.kopf.quellen[schluessel];
  if (!q?.pdf) ab(`Zu ${schluessel} liegt kein PDF in der Arbeit. Erst: quelle ${ordner} ${schluessel} datei.pdf`);
  if (!Number.isInteger(n) || n < 1) ab('Die Seite ist die Seitennummer in der PDF-Datei, ab 1 gezählt.');
  const r = spawnSync('pdftotext', ['-f', seite, '-l', seite, path.join(w, 'quellen', q!.pdf!), '-'], { encoding: 'utf8' }), eng = (s: string) => s.toLowerCase().replace(/[\s\u00ad-]/g, '');
  if (r.error) sag('Nicht nachgeprüft: pdftotext fehlt hier.');
  else if (!eng(r.stdout).includes(eng(text))) ab(`Auf PDF-Seite ${n} steht dieser Text nicht wörtlich. Ein Beleg muss Zeichen für Zeichen aus dem PDF stammen.`);
  if (!a.belege.some((b) => b.schluessel === schluessel && b.seite === n && b.text === text)) a.belege.push({ id: crypto.randomUUID().slice(0, 8), schluessel, seite: n, text: text.slice(0, 600) });
  await a.sichere();
  sag(`Belegstelle gemerkt. Zitat dazu: \\cite[S.~${n - (q!.versatz ?? 0)}]{${schluessel}}`);
}
async function packe(ordner: string, ziel?: string) {
  const g = await lade(ordner); await g.a.sichere();
  const name = `${path.basename(g.w, '.nonius')}.nonius`, teile: Buffer[] = [], kopf: Buffer[] = [];
  let p = 0;
  for (const f of alle(g.w)) {
    const d = fs.readFileSync(path.join(g.w, f)), n = Buffer.from(`${name}/${f}`.normalize('NFC')), klein = deflateRawSync(d, { level: 9 }), gut = klein.length < d.length, k = Buffer.alloc(30), z = Buffer.alloc(46);
    k.writeUInt32LE(0x04034b50, 0); k.writeUInt16LE(20, 4); k.writeUInt16LE(0x800, 6); k.writeUInt16LE(gut ? 8 : 0, 8); k.writeUInt16LE(0x21, 12); k.writeUInt32LE(crc32(d), 14); k.writeUInt32LE((gut ? klein : d).length, 18); k.writeUInt32LE(d.length, 22); k.writeUInt16LE(n.length, 26);
    z.writeUInt32LE(0x02014b50, 0); z.writeUInt16LE(0x314, 4); k.copy(z, 6, 4, 30); z.writeUInt32LE((0o100644 << 16) >>> 0, 38); z.writeUInt32LE(p, 42);
    teile.push(k, n, gut ? klein : d); kopf.push(z, n); p += k.length + n.length + (gut ? klein : d).length;
  }
  const c = Buffer.concat(kopf), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(kopf.length / 2, 8); e.writeUInt16LE(kopf.length / 2, 10); e.writeUInt32LE(c.length, 12); e.writeUInt32LE(p, 16);
  const aus = path.resolve(ziel ?? path.join(path.dirname(g.w), `${name}.zip`));
  schreib(aus, Buffer.concat([...teile, c, e]));
  sag(`${aus}, ${(fs.statSync(aus).size / 1e6).toFixed(1)} MB. Entpackt liegt darin ${name}, ein Doppelklick öffnet es in Nonius.`);
}

function rechne(zeilen: string[]): number {
  const u = new Umgebung({}); let schlecht = 0;
  for (const z of zeilen.flatMap((x) => x.split(/\\n|\n/)).filter((x) => x.trim())) {
    const e = rechneZeile(z.trim(), u);
    if (e.fehler) schlecht = 1;
    sag(`${z.trim()}   →  ${wertZeile(e)}`);
  }
  return schlecht;
}

const HILFE = `Werkzeug für Nonius-Arbeiten

  neu <Name.nonius> [--beispiel]            leere Arbeit oder Beispielarbeit anlegen
  bau <Name.nonius>                         durchrechnen, alle erzeugten Dateien schreiben, prüfen
  pruefe <Name.nonius>                      nur prüfen, nichts ändern
  rechne "F := 12 kN" "F/(4 mm^2) = MPa"    Rechenzeilen ausprobieren
  step <Name.nonius> <teil.step> [--name N] [--dichte 7850] [--ansicht iso,vorne]
  messe <teil.step>                         STEP-Datei nur vermessen
  quelle <Name.nonius> <schlüssel> <datei.pdf> [--versatz n]   PDF zu einer Quelle legen
  beleg <Name.nonius> <schlüssel> <PDF-Seite> "wörtlicher Text"
  pdf <Name.nonius> [ziel.pdf]              PDF setzen, wenn LaTeX da ist
  packe <Name.nonius> [ziel.zip]            zum Verschicken packen`;
interface Optionen { name?: string; dichte?: string; ansicht?: string; versatz?: string; beispiel?: string }
async function los(argv: string[]): Promise<number> {
  const o: Record<string, string> = {}, x: string[] = [];
  for (let i = 0; i < argv.length; i++) { const m = /^--([a-z]+)(?:=(.*))?$/.exec(argv[i]); if (!m) x.push(argv[i]); else if (!['name', 'dichte', 'ansicht', 'versatz', 'beispiel'].includes(m[1])) ab(`--${m[1]} kenne ich nicht.\n\n${HILFE}`); else o[m[1]] = m[2] ?? (m[1] === 'beispiel' ? '1' : argv[++i] ?? ab(`Hinter --${m[1]} fehlt der Wert.`)); }
  const [befehl, ...r] = x, braucht = (n: number) => { if (r.length < n) ab(`Es fehlen Angaben.\n\n${HILFE}`); };
  switch (befehl) {
    case 'neu': {
      braucht(1);
      const w = path.resolve(r[0]);
      if (!/\.nonius$/.test(w)) ab('Der Name muss auf .nonius enden.');
      if (fs.existsSync(w) && fs.readdirSync(w).length) ab(`${r[0]} gibt es schon.`);
      schreib(path.join(w, 'nonius.json'), JSON.stringify({ neu: o.beispiel ? 'beispiel' : 'leer' }));
      const { a } = await lade(w); await a.sichere();
      sag(`${w} angelegt: ${a.kopf.kapitel.map((k) => `kapitel/${k.datei}`).join(', ')}, nonius.json, literatur.bib`);
      return 0;
    }
    case 'bau': case 'pruefe': {
      braucht(1);
      const g = await lade(r[0]);
      if (befehl === 'bau') { const k = g.a.kopf; if (!k.gemerkt.kapitel || !g.a.texte.has(k.gemerkt.kapitel)) k.gemerkt.kapitel = (k.kapitel.find((y) => y.teil === 'haupt') ?? k.kapitel[0]).datei; await g.a.sichere(); }
      return bericht(g, true);
    }
    case 'rechne': braucht(1); return rechne(r);
    case 'step': braucht(2); await step(r[0], r[1], o); return 0;
    case 'messe': braucht(1); await step(undefined, r[0], o); return 0;
    case 'quelle': braucht(3); await quelle(r[0], r[1], r[2], o); return 0;
    case 'beleg': braucht(4); await beleg(r[0], r[1], r[2], r[3]); return 0;
    case 'pdf': braucht(1); return pdf(r[0], r[1]);
    case 'packe': braucht(1); await packe(r[0], r[1]); return 0;
    default: sag(HILFE); return befehl ? 1 : 0;
  }
}
los(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e: Error) => { console.error(e instanceof Abbruch ? e.message : e); process.exitCode = 1; });
