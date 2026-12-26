/** Übersetzt zwischen der .tex-Datei und dem Text im Editor.
 *
 *  In der Datei steht eine Rechnung als Kommentar plus gesetztem LaTeX darunter,
 *  im Editor nur die Rechnung. Der gesetzte Teil entsteht beim Sichern neu. */
import { rechneZeile, Umgebung, type Eintrag, type Ergebnis, type Umfeld } from '../rechnen/auswerten';
import { asciiName, normName } from '../rechnen/baum';
import { blockTex, wertMakro, nameTex, texText } from '../rechnen/satz';
import { einheitSiunitx } from '../rechnen/einheiten';

export const AUF = '%<rechnung>';
export const ZU = '%</rechnung>';

/** FNV-1a, reicht zum Erkennen von Handänderungen */
export function pruefsumme(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function ausDatei(tex: string): { text: string; vonHand: number } {
  let vonHand = 0;
  const text = tex.replace(/\r\n/g, '\n').replace(
    /^%<rechnung>\n((?:%(?!<).*\n)*)%<satz ([0-9a-f]{8})>\n([\s\S]*?)^%<\/rechnung>/gm,
    (_, zeilen: string, summe: string, satz: string) => {
      let z = zeilen.split('\n').slice(0, -1).map((x) => x.replace(/^% ?/, ''));
      if (pruefsumme(satz) === summe) return [AUF, ...z, ZU].join('\n');
      // Außerhalb geändert: Der Text von Hand bleibt, die Rechnung läuft unsichtbar weiter
      vonHand++;
      z = z.map((x) => (x.trim() ? `${x.replace(/\s*\|\s*(verborgen|ergebnis|formel|rechengang)\s*$/i, '')} | verborgen` : x));
      return `${[AUF, ...z, ZU].join('\n')}\n${satz.replace(/\n$/, '')}`;
    },
  );
  return { text, vonHand };
}

export interface Block { von: number; bis: number; zeilen: { von: number; bis: number; ergebnis: Ergebnis }[] }
export interface Definition { name: string; kapitel: number; pos: number; eintrag: Eintrag }
export interface Rechenstand { bloecke: Block[][]; definitionen: Definition[] }

export function findeBloecke(text: string): { von: number; bis: number; zeilen: { von: number; text: string }[] }[] {
  const aus = [];
  const re = /^%<rechnung>\n((?:(?!%<).*\n)*?)%<\/rechnung>/gm;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    let p = m.index + AUF.length + 1;
    const zeilen = m[1].split('\n').slice(0, -1).map((t) => { const z = { von: p, text: t }; p += t.length + 1; return z; });
    aus.push({ von: m.index, bis: m.index + m[0].length, zeilen });
  }
  return aus;
}

/** Rechnet alle Kapitel von oben nach unten durch */
export function rechneDokument(texte: string[], umfeld: Umfeld): Rechenstand {
  const u = new Umgebung(umfeld);
  const definitionen: Definition[] = [];
  const bloecke = texte.map((t, kapitel) =>
    findeBloecke(t).map((b) => ({
      von: b.von, bis: b.bis,
      zeilen: b.zeilen.map((z) => {
        const ergebnis = rechneZeile(z.text, u);
        const n = ergebnis.zeile?.name;
        if (ergebnis.typ === 'groesse' && n) definitionen.push({ name: n, kapitel, pos: z.von, eintrag: u.hole(n)! });
        return { von: z.von, bis: z.von + z.text.length, ergebnis };
      }),
    })));
  return { bloecke, definitionen };
}

/** Wert, der an einer Textstelle gilt: die letzte Festlegung davor, sonst die letzte überhaupt */
export function wertAn(s: Rechenstand, schluessel: string, kapitel: number, pos: number): Definition | undefined {
  const n = normName(schluessel);
  let davor: Definition | undefined, letzte: Definition | undefined;
  for (const d of s.definitionen) {
    if (d.name !== n && asciiName(d.name) !== schluessel) continue;
    letzte = d;
    if (d.kapitel < kapitel || (d.kapitel === kapitel && d.pos < pos)) davor = d;
  }
  return davor ?? letzte;
}

/** Baut die Datei samt Zeilenzuordnung Datei → Editor für Fehlermeldungen und Sprünge ins PDF */
export function zuDatei(text: string, bloecke: Block[], marken: Set<string>): { tex: string; zeilen: number[] } {
  let tex = '';
  const zeilen: number[] = [];
  let p = 0, editorZeile = 1;
  const roh = (s: string) => {
    for (let i = 0; i < s.length; i++) if (s[i] === '\n') { zeilen.push(editorZeile); editorZeile++; }
    tex += s;
  };
  for (const b of bloecke) {
    roh(text.slice(p, b.von));
    const start = editorZeile;
    const erg = b.zeilen.map((z) => z.ergebnis);
    const werte = new Map<string, string>();
    for (const e of erg) {
      const n = e.zeile?.name;
      if (e.typ === 'groesse' && n && e.wert) werte.set(n, wertMakro(n, { wert: e.wert, einheit: e.einheit, text: textVon(e) }));
    }
    const satz = [...werte.values()].map((w) => w + '%\n').join('') + (blockTex(erg, marken) || '%') + '\n';
    const kommentar = b.zeilen.map((z) => `% ${z.ergebnis.quelltext}\n`).join('');
    const stueck = `${AUF}\n${kommentar}%<satz ${pruefsumme(satz)}>\n${satz}${ZU}`;
    tex += stueck;
    const n = stueck.split('\n').length - 1;
    for (let i = 0; i < n; i++) zeilen.push(start + Math.min(i, b.zeilen.length));
    editorZeile = start + b.zeilen.length + 1;
    p = b.bis;
  }
  roh(text.slice(p));
  zeilen.push(editorZeile);
  return { tex, zeilen };
}

/** Eingaben bleiben im Text so, wie sie getippt wurden */
const textVon = (e: Ergebnis): string | undefined => {
  const k = e.zeile?.ausdruck;
  if (!k || e.zeile?.einheit) return undefined;
  if (k.t === 'zahl') return k.text;
  if (k.t === 'minus' && k.a.t === 'zahl') return '-' + k.a.text;
  return undefined;
};

export function werteDatei(s: Rechenstand): string {
  const letzte = new Map(s.definitionen.map((d) => [d.name, d.eintrag]));
  return '% Von Nonius erzeugt. Änderungen hier gehen beim nächsten Sichern verloren.\n' + [...letzte].map(([n, e]) => wertMakro(n, e)).join('\n') + '\n';
}

export function formelzeichenDatei(s: Rechenstand): string {
  const letzte = new Map<string, Eintrag>();
  for (const d of s.definitionen) if (d.eintrag.beschreibung || !letzte.has(d.name)) letzte.set(d.name, d.eintrag);
  const reihen = [...letzte]
    .filter(([, e]) => e.beschreibung)
    .sort(([a], [b]) => asciiName(a).localeCompare(asciiName(b), 'de', { sensitivity: 'base' }))
    .map(([n, e]) => `$${nameTex(n)}$ & ${e.einheit?.teile.length ? `\\unit{${einheitSiunitx(e.einheit)}}` : '--'} & ${texText(e.beschreibung!)} \\\\`);
  if (!reihen.length) return '% Noch keine Größe mit Beschreibung\n';
  return `\\addchap{Formelzeichen}\n\\begin{longtable}{@{}lll@{}}\n\\toprule\nZeichen & Einheit & Bedeutung \\\\\n\\midrule\n\\endhead\n${reihen.join('\n')}\n\\bottomrule\n\\end{longtable}\n`;
}
