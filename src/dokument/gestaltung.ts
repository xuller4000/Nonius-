/** Gestaltung des ganzen Dokuments. Ergibt gestaltung.tex und das Aussehen im Editor. */
export interface Ueberschrift { groesse: number; farbe: string; fett: boolean; kursiv: boolean }
export interface Gestaltung {
  schrift: string; schriftUeber: string; groesse: number; zeile: number; absatz: 'abstand' | 'einzug'; blocksatz: boolean; silben: boolean;
  links: number; rechts: number; oben: number; unten: number; zweiseitig: boolean;
  ueber: [Ueberschrift, Ueberschrift, Ueberschrift]; nummern: number;
  /** Links, Mitte, rechts. Bei doppelseitigem Druck innen, Mitte, außen. Bausteine stehen in geschweiften Klammern, siehe BAUSTEINE. */
  kopfzeile: Zeilen; fusszeile: Zeilen; kopfLinie: boolean; fussLinie: boolean; kopfKursiv: boolean; kopfGroesse: number;
  /** Was auf der ersten Seite eines Kapitels steht */
  ersteSeite: 'fuss' | 'voll' | 'leer';
  vorspannZahlen: 'Roman' | 'roman' | 'arabic' | 'keine'; hauptNeu: boolean;
  bindung: number; kapitelRechts: boolean;
  verweisKurz: boolean; zaehlung: 'kapitel' | 'durch'; linkFarbe: string;
  beschriftungKurz: boolean; beschriftungTrenner: 'colon' | 'period' | 'space'; beschriftungFett: boolean; beschriftungKursiv: boolean; beschriftungLinks: boolean; beschriftungKlein: boolean;
  fussnotenDurch: boolean; notizen: boolean;
  verzeichnisTiefe: number;
}
export type Zeilen = [string, string, string];
/** Bausteine für Kopf- und Fußzeile: Name, LaTeX */
export const BAUSTEINE = {
  Seite: '\\pagemark', Seiten: '\\pageref*{LastPage}', Kapitel: '\\leftmark', Abschnitt: '\\rightmark', Titel: '\\AngabeTitel', Name: '\\AngabeAutor',
  Art: '\\AngabeArt', Hochschule: '\\AngabeHochschule', Unternehmen: '\\AngabeFirma', Matrikelnummer: '\\AngabeMatrikel', Abgabe: '\\AngabeAbgabe', Datum: '\\today',
} as const;
export type Baustein = keyof typeof BAUSTEINE;
/** Zerlegt eine Zeile in Text und Bausteine */
export const teileZeile = (t: string): (string | { b: Baustein })[] => t.split(/(\{[^{}]*\})/).filter(Boolean).map((x) => { const n = /^\{(.*)\}$/.exec(x)?.[1]; return n && n in BAUSTEINE ? { b: n as Baustein } : x; });
const u = (groesse: number, farbe = '000000', fett = true, kursiv = false): Ueberschrift => ({ groesse, farbe, fett, kursiv });
export const GRUND: Gestaltung = {
  schrift: 'Latin Modern Roman', schriftUeber: '', groesse: 11, zeile: 1.25, absatz: 'abstand', blocksatz: true, silben: true,
  links: 30, rechts: 25, oben: 25, unten: 30, zweiseitig: false, ueber: [u(20), u(14), u(12)], nummern: 2,
  kopfzeile: ['{Kapitel}', '', ''], fusszeile: ['', '', '{Seite}'], kopfLinie: true, fussLinie: false, kopfKursiv: true, kopfGroesse: 10, ersteSeite: 'fuss', vorspannZahlen: 'Roman', hauptNeu: true,
  bindung: 0, kapitelRechts: false, verweisKurz: false, zaehlung: 'kapitel', linkFarbe: '',
  beschriftungKurz: false, beschriftungTrenner: 'colon', beschriftungFett: true, beschriftungKursiv: false, beschriftungLinks: false, beschriftungKlein: true,
  fussnotenDurch: false, notizen: false, verzeichnisTiefe: 2,
};
/** Gestaltung aus einer Datei: Fehlendes ergänzen, Angaben aus Fassung 1.0 übersetzen */
export function ergaenze(g: Partial<Gestaltung> & { kopf?: string; kopfText?: string; seitenzahl?: string } = {}): Gestaltung {
  const { kopf, kopfText, seitenzahl, ...rest } = g, n = { ...structuredClone(GRUND), ...rest };
  if (kopf && !g.kopfzeile) {
    n.kopfzeile = [{ kapitel: '{Kapitel}', titel: '{Titel}', text: kopfText ?? '' }[kopf] ?? '', '', seitenzahl === 'oben-aussen' ? '{Seite}' : ''];
    n.fusszeile = ['', seitenzahl === 'unten-mitte' ? '{Seite}' : '', seitenzahl === 'unten-aussen' ? '{Seite}' : ''];
  }
  return n;
}
export const VORLAGEN: { name: string; g: Partial<Gestaltung> }[] = [
  { name: 'Klassisch', g: {} },
  { name: 'Sachlich', g: { schrift: 'Arial', groesse: 11, zeile: 1.5, ueber: [u(16), u(13), u(11)], fusszeile: ['', '{Seite}', ''] } },
  { name: 'Modern', g: { schrift: 'Palatino', schriftUeber: 'Helvetica Neue', groesse: 11, zeile: 1.25, ueber: [u(22, '1F4E79'), u(14, '1F4E79'), u(12, '1F4E79')], kopfLinie: false } },
  { name: 'Traditionell', g: { schrift: 'Times New Roman', groesse: 12, zeile: 1.5, absatz: 'einzug', ueber: [u(18), u(14), u(12, '000000', false, true)], kopfzeile: ['{Kapitel}', '', '{Seite}'], fusszeile: ['', '', ''] } },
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
  const kf = kopfFuss(g, texText);
  const rand = (x: number) => `${n(x, 0, 80)}mm`;
  const ueber = (['chapter', 'section', 'subsection'] as const).map((name, i) => {
    const x = g.ueber[i], p = Number(n(x.groesse, 8, 48));
    return `\\setkomafont{${name}}{\\UeberschriftSchrift\\fontsize{${p}pt}{${n(p * 1.2, 1, 99)}pt}\\selectfont${x.fett ? '\\bfseries' : '\\mdseries'}${x.kursiv ? '\\itshape' : ''}\\color[HTML]{${hex(x.farbe)}}}`;
  }).join('\n');
  // Word rechnet den Zeilenabstand von der Schrifthöhe aus (rund 1,15), LaTeX von 1,2. Der Faktor gleicht das an.
  return `% Gestaltung aus Nonius. Wird bei jeder Änderung neu geschrieben; eigene Anpassungen gehören in layout.tex.
\\KOMAoptions{fontsize=${n(g.groesse, 8, 20)}pt,parskip=${g.absatz === 'abstand' ? 'half' : 'false'},twoside=${g.zweiseitig}}
\\geometry{${g.zweiseitig ? 'twoside,inner' : 'left'}=${n(g.links, 5, 80)}mm,${g.zweiseitig ? 'outer' : 'right'}=${n(g.rechts, 5, 80)}mm,top=${n(g.oben, 5, 80)}mm,bottom=${n(g.unten, 5, 80)}mm,bindingoffset=${rand(g.bindung)},headheight=${kf.hoehe}pt,headsep=${rand(Math.min(6, g.oben * 0.3))},footskip=${rand(g.unten * 0.55)},marginparwidth=${rand(g.rechts - 7)},marginparsep=2mm}
\\KOMAoptions{open=${g.zweiseitig && g.kapitelRechts ? 'right' : 'any'}}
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

${kf.tex}

% Seitenzahlen im Vorspann und im Hauptteil
\\newcommand{\\VorspannBeginnt}{\\pagenumbering{${{ Roman: 'Roman', roman: 'roman', arabic: 'arabic', keine: 'gobble' }[g.vorspannZahlen]}}}
\\newcommand{\\HauptteilBeginnt}{\\cleardoublepage${g.hauptNeu ? '\\pagenumbering{arabic}' : g.vorspannZahlen === 'arabic' ? '' : '\\edef\\NoniusSeite{\\number\\value{page}}\\pagenumbering{arabic}\\setcounter{page}{\\NoniusSeite}'}\\setcounter{table}{0}}

% Bilder, Tabellen, Verweise
\\captionsetup{font=${g.beschriftungKlein ? 'small' : 'normalsize'},labelfont={${g.beschriftungFett ? 'bf' : 'md'}},textfont={${g.beschriftungKursiv ? 'it' : 'up'}},labelsep=${{ colon: 'colon', period: 'period', space: 'space' }[g.beschriftungTrenner]},${g.beschriftungLinks ? 'justification=raggedright,singlelinecheck=false' : 'justification=justified,singlelinecheck=true'}}
${g.beschriftungKurz ? '\\addto\\captionsngerman{\\renewcommand{\\figurename}{Abb.}\\renewcommand{\\tablename}{Tab.}}\n' : ''}${g.zaehlung === 'durch' ? '\\counterwithout{figure}{chapter}\\counterwithout{table}{chapter}\\counterwithout{equation}{chapter}\n' : ''}${g.fussnotenDurch ? '\\counterwithout{footnote}{chapter}\n' : ''}${g.verweisKurz ? `\\newcommand{\\NoniusNamen}{\\def\\figureautorefname{Abb.}\\def\\tableautorefname{Tab.}\\def\\equationautorefname{Gl.}\\def\\chapterautorefname{Kap.}\\def\\sectionautorefname{Abschn.}\\def\\subsectionautorefname{Abschn.}\\def\\subsubsectionautorefname{Abschn.}}
\\AddToHook{begindocument/end}{\\addto\\extrasngerman{\\NoniusNamen}\\NoniusNamen}\n` : ''}${g.linkFarbe ? `\\definecolor{NoniusLink}{HTML}{${hex(g.linkFarbe)}}\n\\AtBeginDocument{\\hypersetup{colorlinks=true,linkcolor=NoniusLink,citecolor=NoniusLink,urlcolor=NoniusLink}}\n` : ''}
% Notizen aus dem Text, ${g.notizen ? 'am Rand gedruckt' : 'nicht gedruckt'}
\\DeclareRobustCommand{\\notiz}[1]{${g.notizen ? '\\ifinner\\else\\marginpar{\\raggedright\\normalfont\\scriptsize\\textcolor[HTML]{B35900}{#1}}\\fi' : ''}}
`;
}
function kopfFuss(g: Gestaltung, texText: (s: string) => string) {
  const feld = (t: string, unten: boolean, i: number) => {
    const z = t.trim().split('\n').map((l) => teileZeile(l).map((x) => (typeof x === 'string' ? texText(x) : `${BAUSTEINE[x.b]}{}`)).join(''));
    return z.length < 2 ? z[0] : `\\begin{tabular}[${unten ? 't' : 'b'}]{@{}${'lcr'[i]}@{}}${z.join('\\\\')}\\end{tabular}`;
  };
  const zeilen = Math.max(1, ...g.kopfzeile.map((t) => t.trim().split('\n').length)), gr = Number(n(g.kopfGroesse, 6, 16));
  const setz = (z: Zeilen, unten: boolean) => z.map((t, i) => {
    if (!t.trim()) return '';
    // Mit Stern steht das Feld auch auf der ersten Seite eines Kapitels
    const stern = g.ersteSeite === 'voll' || (g.ersteSeite === 'fuss' && (unten || /\{Seite\}/.test(t)));
    return `\\${'ico'[i]}${unten ? 'foot' : 'head'}${stern ? '*' : ''}{${feld(t, unten, i)}}\n`;
  }).join('');
  const kopfDa = g.kopfzeile.some((t) => t.trim()), fussDa = g.fusszeile.some((t) => t.trim());
  const tex = `${[...g.kopfzeile, ...g.fusszeile].some((t) => t.includes('{Seiten}')) ? '\\usepackage{lastpage}\n' : ''}\\clearpairofpagestyles
\\automark[section]{chapter}
\\setkomafont{pageheadfoot}{\\normalfont\\normalcolor\\fontsize{${gr}pt}{${n(gr * 1.2, 6, 20)}pt}\\selectfont${g.kopfKursiv ? '\\itshape' : ''}}
\\setkomafont{pagenumber}{\\upshape}
\\KOMAoptions{headsepline=${g.kopfLinie && kopfDa ? '0.4pt' : 'false'},plainheadsepline=${g.kopfLinie && kopfDa && g.ersteSeite === 'voll'},footsepline=${g.fussLinie && fussDa ? '0.4pt' : 'false'},plainfootsepline=${g.fussLinie && fussDa && g.ersteSeite !== 'leer'}}
${setz(g.kopfzeile, false)}${setz(g.fusszeile, true)}\\pagestyle{scrheadings}`;
  return { tex, hoehe: n(Math.max(12, zeilen * gr * 1.3 + 2), 12, 200) };
}
/** Schriften, die im Text einzeln benutzt werden */
export const schriftenIn = (texte: Iterable<string>) => [...new Set([...texte].flatMap((t) => [...t.matchAll(/\\schrift\{([^{}]+)\}/g)].map((m) => m[1])))].sort();
