/** Hauptdatei und Layout. Beides ist normales LaTeX und läuft auch mit pdfLaTeX auf Overleaf. */
import { texText } from '../rechnen/satz';

export interface Angaben {
  titel: string; untertitel: string; art: string; autor: string; matrikel: string; studiengang: string;
  hochschule: string; fakultaet: string; pruefer: string; betreuer: string; firma: string; ort: string; abgabe: string;
  zitierstil: 'numerisch' | 'autorjahr' | 'kuerzel' | 'fussnote'; zitatKlammer: 'rund' | 'eckig'; sortierung: 'zitat' | 'name' | 'jahr';
  vornamen: boolean; rueckverweise: boolean; internetGetrennt: boolean; literaturTitel: string;
  /** Eigene Fassung der Erklärung, leer heißt die übliche. Hilfsmittel wie KI-Werkzeuge stehen darunter. */
  erklaerungText: string; hilfsmittel: string; logo: string; titelMitte: boolean;
  abkuerzungen: { kurz: string; lang: string }[];
  abbildungen: boolean; tabellen: boolean; formelzeichen: boolean; sperrvermerk: boolean; erklaerung: boolean;
}
export type Teil = 'vorspann' | 'haupt' | 'anhang';
export interface KapitelEintrag { datei: string; teil: Teil }

export const LEERE_ANGABEN: Angaben = {
  titel: '', untertitel: '', art: 'Bachelorarbeit', autor: '', matrikel: '', studiengang: '', hochschule: '', fakultaet: '',
  pruefer: '', betreuer: '', firma: '', ort: '', abgabe: '', zitierstil: 'numerisch', zitatKlammer: 'rund', sortierung: 'zitat', vornamen: false, rueckverweise: false, internetGetrennt: false, literaturTitel: 'Literatur',
  erklaerungText: '', hilfsmittel: '', logo: '', titelMitte: false, abkuerzungen: [],
  abbildungen: true, tabellen: true, formelzeichen: true, sperrvermerk: false, erklaerung: true,
};

const FELDER: [keyof Angaben, string][] = [
  ['titel', 'Titel'], ['untertitel', 'Untertitel'], ['art', 'Art'], ['autor', 'Autor'], ['matrikel', 'Matrikel'], ['studiengang', 'Studiengang'],
  ['hochschule', 'Hochschule'], ['fakultaet', 'Fakultaet'], ['pruefer', 'Pruefer'], ['betreuer', 'Betreuer'], ['firma', 'Firma'], ['ort', 'Ort'], ['abgabe', 'Abgabe'],
];

const block = (name: string, inhalt: string) => `%<${name}>\n${inhalt}\n%</${name}>`;

function angabenTex(a: Angaben): string {
  const lang = (t: string) => t.trim().split(/\n+/).map((z) => texText(z)).join('\\par ');
  return [...FELDER.map(([k, n]) => `\\newcommand{\\Angabe${n}}{${texText(String(a[k]))}}`),
    `\\newcommand{\\AngabeErklaerung}{${lang(a.erklaerungText)}}`, `\\newcommand{\\AngabeHilfsmittel}{${lang(a.hilfsmittel)}}`,
    `\\newcommand{\\AngabeLogo}{${a.logo ? `bilder/${a.logo}` : ''}}`, `\\newcommand{\\AngabeAusrichtung}{${a.titelMitte ? '\\centering' : '\\raggedright'}}`].join('\n');
}
function literaturTex(a: Angaben, normen: Record<string, string>): string {
  // backend=bibtex: steckt in jeder TeX-Verteilung, kein Versionsstreit mit biber
  const art = { numerisch: 'numeric-comp', autorjahr: 'authoryear-comp', kuerzel: 'alphabetic', fussnote: 'authoryear-comp' }[a.zitierstil];
  const sort = { zitat: 'none', name: a.zitierstil === 'kuerzel' ? 'anyt' : 'nyt', jahr: 'ynt' }[a.sortierung];
  const cite = a.zitierstil === 'fussnote'
    // In Tabellen und Bildern gingen Fußnoten verloren, dort steht der Beleg in Klammern
    ? '\\AtBeginDocument{\\let\\cite\\smartcite}\n\\AtBeginEnvironment{tabular}{\\let\\cite\\parencite}\\AtBeginEnvironment{align}{\\let\\cite\\parencite}\\AtBeginEnvironment{figure}{\\let\\cite\\parencite}\\AtBeginEnvironment{table}{\\let\\cite\\parencite}'
    : a.zitierstil !== 'autorjahr' ? '' : a.zitatKlammer === 'rund' ? '\\AtBeginDocument{\\let\\cite\\parencite}'
      : '\\AtBeginDocument{\\let\\NoniusCite\\cite\\RenewDocumentCommand{\\cite}{o o m}{\\mkbibbrackets{\\IfNoValueTF{#1}{\\NoniusCite{#3}}{\\IfNoValueTF{#2}{\\NoniusCite[#1]{#3}}{\\NoniusCite[#1][#2]{#3}}}}}\\let\\parencite\\cite}';
  // Normen haben keinen Autor, im Text steht deshalb ihre Nummer
  const nr = Object.entries(normen);
  const norm = !nr.length || a.zitierstil === 'numerisch' ? '' : `\n${nr.map(([k, v]) => `\\csdef{NoniusNorm@${k}}{${texText(v)}}`).join('\n')}\n${a.zitierstil === 'kuerzel'
    ? '\\DeclareFieldFormat{labelalpha}{\\ifcsdef{NoniusNorm@\\thefield{entrykey}}{\\csuse{NoniusNorm@\\thefield{entrykey}}}{#1}}'
    : '\\renewbibmacro*{cite:label}{\\printtext[bibhyperref]{\\ifcsdef{NoniusNorm@\\thefield{entrykey}}{\\csuse{NoniusNorm@\\thefield{entrykey}}}{\\printfield[citetitle]{labeltitle}}}}'}`;
  return `\\usepackage[backend=bibtex,style=${art},sorting=${sort},maxbibnames=99,maxcitenames=2,mincitenames=1,giveninits=${!a.vornamen}${a.rueckverweise ? ',backref=true' : ''}]{biblatex}\n\\addbibresource{literatur.bib}${norm}${cite ? `\n${cite}` : ''}`;
}
function inhaltTex(a: Angaben, k: KapitelEintrag[]): string {
  const ein = (t: Teil) => k.filter((x) => x.teil === t).map((x) => `\\input{kapitel/${x.datei.replace(/\.tex$/, '')}}`);
  const z: string[] = ['\\VorspannBeginnt', '\\TitelseiteSetzen'];
  if (a.sperrvermerk) z.push('\\SperrvermerkSetzen');
  z.push(...ein('vorspann'), '\\tableofcontents');
  if (a.abbildungen) z.push('\\listoffigures');
  if (a.tabellen) z.push('\\listoftables');
  if (a.formelzeichen) z.push('\\input{formelzeichen}');
  const ak = a.abkuerzungen.filter((x) => x.kurz.trim() && x.lang.trim()).sort((x, y) => x.kurz.localeCompare(y.kurz, 'de'));
  if (ak.length) z.push(`\\addchap{Abkürzungsverzeichnis}\n\\begin{longtable}[l]{@{}l@{\\hspace{10mm}}p{0.7\\linewidth}@{}}\n${ak.map((x) => `${texText(x.kurz.trim())} & ${texText(x.lang.trim())} \\\\`).join('\n')}\n\\end{longtable}`);
  const lt = texText(a.literaturTitel.trim() || 'Literatur');
  z.push('\\HauptteilBeginnt', ...ein('haupt'), a.internetGetrennt
    ? `\\printbibheading[heading=bibintoc,title={${lt}}]\n\\printbibliography[nottype=online,heading=subbibliography,title={Bücher, Artikel, Normen}]\n\\printbibliography[type=online,heading=subbibliography,title={Internetquellen}]`
    : `\\printbibliography[heading=bibintoc,title={${lt}}]`);
  const anhang = ein('anhang');
  if (anhang.length) z.push('\\appendix', ...anhang);
  if (a.erklaerung) z.push('\\ErklaerungSetzen');
  return z.join('\n');
}

export function hauptdatei(a: Angaben, k: KapitelEintrag[], alt?: string, normen: Record<string, string> = {}): string {
  const teile: Record<string, string> = { angaben: angabenTex(a), literatur: literaturTex(a, normen), inhalt: inhaltTex(a, k) };
  if (alt && Object.keys(teile).every((n) => alt.includes(`%<${n}>`) && alt.includes(`%</${n}>`))) {
    // Eigene Ergänzungen außerhalb der Blöcke bleiben erhalten
    return Object.entries(teile).reduce((t, [n, i]) => t.replace(new RegExp(`%<${n}>[\\s\\S]*?%</${n}>`), () => block(n, i)), alt);
  }
  return `% !TeX program = xelatex
\\documentclass[a4paper,listof=totoc,numbers=noenddot,headings=normal]{scrreprt}

${block('angaben', teile.angaben)}

\\input{layout}
\\input{gestaltung}
${block('literatur', teile.literatur)}
\\usepackage[hidelinks,unicode]{hyperref}
\\hypersetup{pdftitle={\\AngabeTitel},pdfauthor={\\AngabeAutor}}
\\input{werte}

\\begin{document}
${block('inhalt', teile.inhalt)}
\\end{document}
`;
}

/** Unverändertes layout.tex aus Fassung 1.0 darf Nonius durch das neue ersetzen */
export const istAltesLayout = (t: string) => { let p = 0; for (let i = 0; i < t.length; i++) p = (Math.imul(p, 31) + t.charCodeAt(i)) >>> 0; return p === 1062274862; };
export const LAYOUT = String.raw`% Pakete und Bausteine. Alles hier darfst du ändern, Nonius fasst die Datei nach dem Anlegen nicht mehr an.
% Schrift, Ränder und Überschriften stehen in gestaltung.tex und kommen aus dem Fenster „Gestaltung“.
\usepackage{iftex}
\ifpdftex
  \usepackage[T1]{fontenc}
  \usepackage[utf8]{inputenc}
\else
  \usepackage[no-math]{fontspec}
\fi
\usepackage[ngerman]{babel}
\usepackage[autostyle=true]{csquotes}
\usepackage[a4paper]{geometry}
\usepackage[table]{xcolor}
\usepackage{setspace}
\usepackage[normalem]{ulem}
\usepackage{microtype}
\usepackage{amsmath,amssymb,mathtools}
\usepackage{siunitx}
\sisetup{locale=DE,per-mode=fraction,inter-unit-product=\ensuremath{{}\cdot{}}}
\usepackage{graphicx}
\usepackage{booktabs,tabularx,longtable,array}
\usepackage[font=small,labelfont=bf,format=plain]{caption}
\usepackage{enumitem}
\setlist{nosep,leftmargin=*}
\usepackage[automark]{scrlayer-scrpage}
\usepackage{pgfplots}
\pgfplotsset{compat=1.17,
  every axis/.append style={width=0.82\linewidth,height=0.5\linewidth,axis lines=left,grid=major,
    grid style={very thin,black!12},tick align=outside,tick style={black!60},enlargelimits=0.04,
    legend style={draw=none,fill=none,at={(0.02,0.98)},anchor=north west},
    /pgf/number format/use comma,/pgf/number format/1000 sep={\,}},
  cycle list={{black},{black!55,dashed},{blue!60!black},{red!65!black,dashdotted}}}
\allowdisplaybreaks
\emergencystretch=1.5em
\RedeclareSectionCommand[beforeskip=0pt,afterskip=1.5\baselineskip]{chapter}

% Griechische Buchstaben und Rechenzeichen direkt im Text
\usepackage{newunicodechar}
\newunicodechar{α}{\ensuremath{\alpha}}
\newunicodechar{β}{\ensuremath{\beta}}
\newunicodechar{γ}{\ensuremath{\gamma}}
\newunicodechar{δ}{\ensuremath{\delta}}
\newunicodechar{ε}{\ensuremath{\varepsilon}}
\newunicodechar{ζ}{\ensuremath{\zeta}}
\newunicodechar{η}{\ensuremath{\eta}}
\newunicodechar{θ}{\ensuremath{\vartheta}}
\newunicodechar{κ}{\ensuremath{\kappa}}
\newunicodechar{λ}{\ensuremath{\lambda}}
\newunicodechar{μ}{\ensuremath{\mu}}
\newunicodechar{ν}{\ensuremath{\nu}}
\newunicodechar{ξ}{\ensuremath{\xi}}
\newunicodechar{π}{\ensuremath{\pi}}
\newunicodechar{ρ}{\ensuremath{\rho}}
\newunicodechar{σ}{\ensuremath{\sigma}}
\newunicodechar{τ}{\ensuremath{\tau}}
\newunicodechar{φ}{\ensuremath{\varphi}}
\newunicodechar{χ}{\ensuremath{\chi}}
\newunicodechar{ψ}{\ensuremath{\psi}}
\newunicodechar{ω}{\ensuremath{\omega}}
\newunicodechar{Γ}{\ensuremath{\Gamma}}
\newunicodechar{Δ}{\ensuremath{\Delta}}
\newunicodechar{Θ}{\ensuremath{\Theta}}
\newunicodechar{Λ}{\ensuremath{\Lambda}}
\newunicodechar{Π}{\ensuremath{\Pi}}
\newunicodechar{Σ}{\ensuremath{\Sigma}}
\newunicodechar{Φ}{\ensuremath{\Phi}}
\newunicodechar{Ψ}{\ensuremath{\Psi}}
\newunicodechar{Ω}{\ensuremath{\Omega}}
\newunicodechar{≤}{\ensuremath{\leq}}
\newunicodechar{≥}{\ensuremath{\geq}}
\newunicodechar{≈}{\ensuremath{\approx}}
\newunicodechar{≠}{\ensuremath{\neq}}
\newunicodechar{→}{\ensuremath{\rightarrow}}
\newunicodechar{∞}{\ensuremath{\infty}}
\newunicodechar{√}{\ensuremath{\surd}}
\newunicodechar{−}{\ensuremath{-}}
\newunicodechar{±}{\ensuremath{\pm}}
\newunicodechar{×}{\ensuremath{\times}}
\newunicodechar{·}{\ensuremath{\cdot}}

% Formate aus der Formatleiste
\DeclareRobustCommand{\groesse}[2]{{\fontsize{#1pt}{\dimexpr 1.2\dimexpr#1pt\relax\relax}\selectfont #2}}
\DeclareRobustCommand{\markiert}[2]{\bgroup\markoverwith{\textcolor[HTML]{#1}{\rule[-0.55ex]{2pt}{2.6ex}}}\ULon{#2}}
\DeclareRobustCommand{\schrift}[2]{{\ifcsname schrift@#1\endcsname\csname schrift@#1\endcsname\fi #2}}
\newcommand{\SchriftLaden}[4]{% Name, Befehl, Ersatz aus TeX, dessen Schnitte
  \IfFontExistsTF{#1}{\newfontfamily{#2}{#1}}{\newfontfamily{#2}{#3}[#4]}%
  \expandafter\let\csname schrift@#1\endcsname#2}
\AtBeginDocument{\pdfstringdefDisableCommands{%
  \def\groesse#1#2{#2}\def\markiert#1#2{#2}\def\schrift#1#2{#2}\let\uline\relax\let\sout\relax}}

% Werte aus Rechnungen: \setzewert legt fest, \wert setzt ein
\makeatletter
\newcommand{\setzewert}[2]{\expandafter\gdef\csname nonius@#1\endcsname{#2}}
\DeclareRobustCommand{\wert}[1]{\ifcsname nonius@#1\endcsname\ensuremath{\csname nonius@#1\endcsname}\else\textbf{?#1?}\fi}
\newcommand{\nonius@zeile}[2]{\if\relax\detokenize\expandafter{#2}\relax\else\textcolor{black!55}{#1} & #2 \\[3pt]\fi}

\newcommand{\TitelseiteSetzen}{%
  \begin{titlepage}
    \setlength{\parskip}{0pt}
    \AngabeAusrichtung
    \if\relax\detokenize\expandafter{\AngabeLogo}\relax\else\includegraphics[height=18mm,width=70mm,keepaspectratio]{\AngabeLogo}\par\vspace{8mm}\fi
    {\large\AngabeHochschule\par}
    \vspace{2pt}{\AngabeFakultaet\par}
    \vspace{45mm}
    {\AngabeArt\par}
    \vspace{6mm}
    {\setstretch{1.1}\LARGE\bfseries\AngabeAusrichtung\AngabeTitel\par}
    \vspace{4mm}
    {\large\AngabeAusrichtung\AngabeUntertitel\par}
    \vfill
    \begin{tabular}{@{}l@{\hspace{8mm}}l@{}}
      \nonius@zeile{Vorgelegt von}{\AngabeAutor}
      \nonius@zeile{Matrikelnummer}{\AngabeMatrikel}
      \nonius@zeile{Studiengang}{\AngabeStudiengang}
      \nonius@zeile{Prüfung}{\AngabePruefer}
      \nonius@zeile{Betreuung}{\AngabeBetreuer}
      \nonius@zeile{Unternehmen}{\AngabeFirma}
      \nonius@zeile{Abgabe}{\AngabeAbgabe}
    \end{tabular}
  \end{titlepage}}
\newcommand{\SperrvermerkSetzen}{%
  \addchap*{Sperrvermerk}
  Diese Arbeit enthält vertrauliche Informationen\if\relax\detokenize\expandafter{\AngabeFirma}\relax\else{} der Firma \AngabeFirma\fi.
  Veröffentlichung, Vervielfältigung und Weitergabe an Dritte sind ohne schriftliche Genehmigung nicht gestattet.
  Ausgenommen sind die mit der Prüfung befassten Personen.
  \clearpage}
\newcommand{\ErklaerungSetzen}{%
  \addchap{Erklärung}
  \if\relax\detokenize\expandafter{\AngabeErklaerung}\relax
  Hiermit erkläre ich, dass ich die vorliegende Arbeit selbstständig verfasst, noch nicht anderweitig für Prüfungszwecke
  vorgelegt, keine anderen als die angegebenen Quellen oder Hilfsmittel benutzt sowie wörtliche und sinngemäße Zitate
  als solche gekennzeichnet habe.
  \else\AngabeErklaerung\fi
  \if\relax\detokenize\expandafter{\AngabeHilfsmittel}\relax\else\par\medskip Verwendete Hilfsmittel: \AngabeHilfsmittel\fi
  \par\vspace{20mm}
  \noindent\begin{tabular}{@{}p{65mm}@{\hspace{10mm}}p{65mm}@{}}
    \hrulefill & \hrulefill \\
    Ort, Datum & \AngabeAutor
  \end{tabular}}
\makeatother
`;
