/** Gestaltung des ganzen Dokuments. Ergibt gestaltung.tex und das Aussehen im Editor. */
export interface Ueberschrift { groesse: number; farbe: string; fett: boolean; kursiv: boolean }
export interface Gestaltung {
  schrift: string; schriftUeber: string; groesse: number; zeile: number; absatz: 'abstand' | 'einzug'; blocksatz: boolean; silben: boolean;
  links: number; rechts: number; oben: number; unten: number; zweiseitig: boolean;
  ueber: [Ueberschrift, Ueberschrift, Ueberschrift]; nummern: number;
  kopf: 'kapitel' | 'titel' | 'text' | 'keine'; kopfText: string; kopfLinie: boolean; seitenzahl: 'unten-aussen' | 'unten-mitte' | 'oben-aussen' | 'keine';
  verzeichnisTiefe: number;
}
const u = (groesse: number, farbe = '000000', fett = true, kursiv = false): Ueberschrift => ({ groesse, farbe, fett, kursiv });
export const GRUND: Gestaltung = {
  schrift: 'Latin Modern Roman', schriftUeber: '', groesse: 11, zeile: 1.25, absatz: 'abstand', blocksatz: true, silben: true,
  links: 30, rechts: 25, oben: 25, unten: 30, zweiseitig: false, ueber: [u(20), u(14), u(12)], nummern: 2,
  kopf: 'kapitel', kopfText: '', kopfLinie: true, seitenzahl: 'unten-aussen', verzeichnisTiefe: 2,
};
export const VORLAGEN: { name: string; g: Partial<Gestaltung> }[] = [
  { name: 'Klassisch', g: {} },
  { name: 'Sachlich', g: { schrift: 'Arial', groesse: 11, zeile: 1.5, ueber: [u(16), u(13), u(11)], seitenzahl: 'unten-mitte' } },
  { name: 'Modern', g: { schrift: 'Palatino', schriftUeber: 'Helvetica Neue', groesse: 11, zeile: 1.25, ueber: [u(22, '1F4E79'), u(14, '1F4E79'), u(12, '1F4E79')], kopfLinie: false } },
  { name: 'Traditionell', g: { schrift: 'Times New Roman', groesse: 12, zeile: 1.5, absatz: 'einzug', ueber: [u(18), u(14), u(12, '000000', false, true)], seitenzahl: 'oben-aussen' } },
];

/** Schriften mit freiem Ersatz aus TeX, falls die Schrift auf einem Rechner fehlt (etwa in Overleaf) */
export interface Schrift { name: string; ersatz: string; paket?: string; css: string }
const S = 'serif', O = 'sans-serif';
export const SCHRIFTEN: Schrift[] = [
  { name: 'Latin Modern Roman', ersatz: 'lmroman10-', paket: 'lmodern', css: `"Latin Modern Roman","LM Roman 10","KaTeX_Main",${S}` },
  { name: 'Times New Roman', ersatz: 'texgyretermes-', paket: 'tgtermes', css: `"Times New Roman","TeX Gyre Termes","Liberation Serif",Times,${S}` },
  { name: 'Arial', ersatz: 'texgyreheros-', paket: 'tgheros', css: `Arial,"TeX Gyre Heros","Liberation Sans",Helvetica,${O}` },
  { name: 'Helvetica Neue', ersatz: 'texgyreheros-', paket: 'tgheros', css: `"Helvetica Neue",Helvetica,"TeX Gyre Heros","Liberation Sans",Arial,${O}` },
  { name: 'Calibri', ersatz: 'Carlito-', paket: 'carlito', css: `Calibri,Carlito,${O}` },
  { name: 'Cambria', ersatz: 'Caladea-', paket: 'caladea', css: `Cambria,Caladea,${S}` },
  { name: 'Palatino', ersatz: 'texgyrepagella-', paket: 'tgpagella', css: `Palatino,"TeX Gyre Pagella","Palatino Linotype",${S}` },
  { name: 'Georgia', ersatz: 'texgyrebonum-', paket: 'tgbonum', css: `Georgia,"TeX Gyre Bonum",${S}` },
  { name: 'Avenir Next', ersatz: 'texgyreadventor-', paket: 'tgadventor', css: `"Avenir Next","TeX Gyre Adventor",${O}` },
];
export const schriftVon = (n: string): Schrift => SCHRIFTEN.find((s) => s.name === n) ?? { name: n, ersatz: 'texgyreheros-', paket: 'tgheros', css: `"${n.replace(/["\\]/g, '')}",${O}` };
export const familie = (n: string) => schriftVon(n).css;

/** Nur Namen, die in LaTeX ungefährlich sind */
export const schriftName = (n: string) => n.replace(/[^\p{L}\d .,'()+-]/gu, '').trim();
const stil = (e: string) => (e === 'lmroman10-' || e.startsWith('texgyre') ? 'Extension=.otf,UprightFont=*regular,BoldFont=*bold,ItalicFont=*italic,BoldItalicFont=*bolditalic' : 'Extension=.ttf,UprightFont=*Regular,BoldFont=*Bold,ItalicFont=*Italic,BoldItalicFont=*BoldItalic');
const hex = (f: string) => (/^[\dA-F]{6}$/i.test(f) ? f.toUpperCase() : '000000');
const n = (x: number, min: number, max: number) => String(Math.round(Math.min(max, Math.max(min, Number(x) || min)) * 100) / 100);

export function gestaltungTex(g: Gestaltung, texText: (s: string) => string, benutzt: string[] = []): string {
  const alle = [...new Set([g.schrift, g.schriftUeber, ...benutzt].map(schriftName).filter(Boolean))];
  const id = new Map(alle.map((s, i) => [s, `nonius${String.fromCharCode(65 + (i % 26))}${i > 25 ? i : ''}`.replace(/\d/g, (d) => String.fromCharCode(97 + +d))]));
  const lade = alle.map((s) => { const e = schriftVon(s).ersatz; return `  \\SchriftLaden{${s}}{\\${id.get(s)}}{${e}}{${stil(e)}}`; }).join('\n');
  const kopf = { kapitel: '\\headmark', titel: '\\AngabeTitel', text: texText(g.kopfText), keine: '' }[g.kopf];
  const zahl = { 'unten-aussen': '\\ofoot*{\\pagemark}', 'unten-mitte': '\\cfoot*{\\pagemark}', 'oben-aussen': '\\ohead*{\\pagemark}', keine: '' }[g.seitenzahl];
  const ueber = (['chapter', 'section', 'subsection'] as const).map((name, i) => {
    const x = g.ueber[i], p = Number(n(x.groesse, 8, 48));
    return `\\setkomafont{${name}}{\\UeberschriftSchrift\\fontsize{${p}pt}{${n(p * 1.2, 1, 99)}pt}\\selectfont${x.fett ? '\\bfseries' : '\\mdseries'}${x.kursiv ? '\\itshape' : ''}\\color[HTML]{${hex(x.farbe)}}}`;
  }).join('\n');
  // Word rechnet den Zeilenabstand von der Schrifthöhe aus (rund 1,15), LaTeX von 1,2. Der Faktor gleicht das an.
  return `% Gestaltung aus Nonius. Wird bei jeder Änderung neu geschrieben; eigene Anpassungen gehören in layout.tex.
\\KOMAoptions{fontsize=${n(g.groesse, 8, 20)}pt,parskip=${g.absatz === 'abstand' ? 'half' : 'false'},twoside=${g.zweiseitig}}
\\geometry{${g.zweiseitig ? 'twoside,inner' : 'left'}=${n(g.links, 5, 80)}mm,${g.zweiseitig ? 'outer' : 'right'}=${n(g.rechts, 5, 80)}mm,top=${n(g.oben, 5, 80)}mm,bottom=${n(g.unten, 5, 80)}mm}
\\setstretch{${n(g.zeile * 0.958, 0.7, 3)}}
\\ifpdftex
  \\usepackage{${schriftVon(g.schrift).paket ?? 'lmodern'}}
${/sans-serif$/.test(familie(g.schrift)) ? '  \\renewcommand{\\familydefault}{\\sfdefault}\n' : ''}  \\newcommand{\\UeberschriftSchrift}{\\normalfont}
\\else
${lade}
${g.schrift === GRUND.schrift ? '' : `  \\IfFontExistsTF{${schriftName(g.schrift)}}{\\setmainfont{${schriftName(g.schrift)}}}{\\setmainfont{${schriftVon(schriftName(g.schrift)).ersatz}}[${stil(schriftVon(schriftName(g.schrift)).ersatz)}]}\n`}  \\newcommand{\\UeberschriftSchrift}{\\normalfont${g.schriftUeber ? `\\${id.get(schriftName(g.schriftUeber))}` : ''}}
\\fi
${g.blocksatz ? '' : `\\usepackage{ragged2e}\n\\setlength{\\RaggedRightParindent}{${g.absatz === 'abstand' ? '0pt' : '1em'}}\n\\AtBeginDocument{\\RaggedRight}\n`}${g.silben ? '' : '\\AtBeginDocument{\\hyphenpenalty=10000\\exhyphenpenalty=10000\\emergencystretch=3em}\n'}
\\setkomafont{disposition}{\\normalcolor}
${ueber}
\\setkomafont{subsubsection}{\\UeberschriftSchrift\\bfseries}
\\setkomafont{chapterentry}{\\normalfont\\bfseries}
\\setcounter{secnumdepth}{${n(g.nummern, 0, 3)}}
\\setcounter{tocdepth}{${n(g.verzeichnisTiefe, 0, 3)}}

\\clearpairofpagestyles
\\KOMAoptions{headsepline=${g.kopfLinie && (g.kopf !== 'keine' || g.seitenzahl === 'oben-aussen') ? '0.4pt' : 'false'}}
\\ihead{${kopf}}
${zahl}
\\pagestyle{scrheadings}
`;
}
/** Schriften, die im Text einzeln benutzt werden */
export const schriftenIn = (texte: Iterable<string>) => [...new Set([...texte].flatMap((t) => [...t.matchAll(/\\schrift\{([^{}]+)\}/g)].map((m) => m[1])))].sort();
