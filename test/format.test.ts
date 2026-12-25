import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { execFile, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { ausDatei, formelzeichenDatei, rechneDokument, werteDatei, wertAn, zuDatei } from '../src/dokument/format';
import { setze as satz } from '../electron/satz.cjs';
import { hauptdatei, LAYOUT, LEERE_ANGABEN } from '../src/dokument/vorlage';
import { ergaenze, GRUND, gestaltungTex, SCHRIFTEN, schriftenIn, VORLAGEN, type Gestaltung } from '../src/dokument/gestaltung';
import { liesBib, normNummern } from '../src/literatur/bib';
import { texText } from '../src/rechnen/satz';
import { BEISPIEL } from '../src/dokument/beispiel';

const T = 'Vorher.\n\n%<rechnung>\nF := 12 kN "Kraft"\nA := 4 mm^2\n\nσ := F/A = MPa\n%</rechnung>\n\nNachher \\wert{sigma}.\n';

describe('Dateiformat', () => {
  const s = rechneDokument([T], {});
  const d = zuDatei(T, s.bloecke[0], new Set());
  it('kommt unverändert zurück', () => {
    expect(ausDatei(d.tex)).toEqual({ text: T, vonHand: 0 });
    const zweites = zuDatei(ausDatei(d.tex).text, s.bloecke[0], new Set());
    expect(zweites.tex).toBe(d.tex);
  });
  it('ordnet Dateizeilen dem Editor zu', () => {
    const tex = d.tex.split('\n'), ed = T.split('\n');
    expect(d.zeilen.length).toBe(tex.length);
    const n = tex.findIndex((z) => z.startsWith('Nachher'));
    expect(ed[d.zeilen[n] - 1]).toContain('Nachher');
  });
  it('erkennt Handänderungen und behält beides', () => {
    const r = ausDatei(d.tex.replace('\\begin{align}', '% Hand\n\\begin{align}'));
    expect(r.vonHand).toBe(1);
    expect(r.text).toContain('% Hand');
    expect(r.text).toContain('σ := F/A = MPa | verborgen');
  });
  it('nimmt den Wert, der an der Stelle gilt', () => {
    const t = '%<rechnung>\na := 1\n%</rechnung>\n%<rechnung>\na := 2\n%</rechnung>\n';
    const r = rechneDokument([t], {});
    expect((wertAn(r, 'a', 0, 30)!.eintrag.wert as { w: number }).w).toBe(1);
    expect((wertAn(r, 'a', 0, 999)!.eintrag.wert as { w: number }).w).toBe(2);
  });
  it('eigene Zeilen in der Hauptdatei überleben', () => {
    const h = hauptdatei(LEERE_ANGABEN, []).replace('\\begin{document}', '\\usepackage{meins}\n\\begin{document}');
    expect(hauptdatei({ ...LEERE_ANGABEN, titel: 'A $& B' }, [{ datei: 'x.tex', teil: 'haupt' }], h)).toMatch(/A \\\$\\& B[\s\S]*meins[\s\S]*kapitel\/x/);
  });
});

// NONIUS_TEX zeigt auf den Ordner mit dem mitgelieferten Tectonic, NONIUS_TEXDATEN auf dessen Speicher
const TEX = process.env.NONIUS_TEX;
const xelatex = !!TEX || !spawnSync('xelatex', ['--version']).error;
const lauf = promisify(execFile);
async function setze(kapitel: { datei: string; text: string; teil: 'vorspann' | 'haupt' | 'anhang' }[], g: Gestaltung, angaben = BEISPIEL.angaben, programm = 'xelatex') {
  const o = mkdtempSync(join(process.env.NONIUS_AUS ?? tmpdir(), 'nonius-'));
  mkdirSync(join(o, 'kapitel'), { recursive: true });
  const s = rechneDokument(kapitel.map((k) => k.text), {});
  expect(s.bloecke.flat().flatMap((b) => b.zeilen).filter((z) => z.ergebnis.fehler).map((z) => z.ergebnis.quelltext + ': ' + z.ergebnis.fehler)).toEqual([]);
  const marken = new Set<string>();
  kapitel.forEach((k, i) => writeFileSync(join(o, 'kapitel', k.datei), zuDatei(k.text, s.bloecke[i], marken).tex));
  writeFileSync(join(o, 'arbeit.tex'), hauptdatei(angaben, kapitel, undefined, normNummern(liesBib(BEISPIEL.bib))));
  writeFileSync(join(o, 'layout.tex'), LAYOUT);
  writeFileSync(join(o, 'gestaltung.tex'), gestaltungTex(g, texText, schriftenIn(kapitel.map((k) => k.text))));
  writeFileSync(join(o, 'literatur.bib'), BEISPIEL.bib);
  writeFileSync(join(o, 'werte.tex'), werteDatei(s));
  writeFileSync(join(o, 'formelzeichen.tex'), formelzeichenDatei(s));
  if (TEX) {
    const r = await satz(o, join(o, 'bau'), TEX, process.env.NONIUS_TEXDATEN ?? tmpdir(), {});
    if (!r.ok) throw new Error(r.log.slice(-3000));
    expect(r.stellen.length).toBeGreaterThan(0);
    expect(readFileSync(join(o, 'bau', 'arbeit.log'), 'utf8')).not.toMatch(/(Reference|Citation) .* undefined|Missing character/);
    return '';
  }
  const tex = () => lauf(programm, ['-interaction=nonstopmode', '-halt-on-error', '-file-line-error', 'arbeit.tex'], { cwd: o, encoding: 'utf8', maxBuffer: 1e8 });
  try { await tex(); await lauf('bibtex', ['arbeit'], { cwd: o }); await tex(); await tex(); } catch (e) { throw new Error(String((e as { stdout: string }).stdout).slice(-2500)); }
  expect(existsSync(join(o, 'arbeit.pdf'))).toBe(true);
  const log = readFileSync(join(o, 'arbeit.log'), 'utf8');
  expect(log).not.toMatch(/(Reference|Citation) .* undefined|Missing character/);
  expect((log.match(/Overfull \\hbox \((\d+)/g) ?? []).filter((x) => Number(/\d+/.exec(x)![0]) > 3)).toEqual([]);
  return log;
}
const FORMATE = String.raw`\chapter{Mit \textcolor[HTML]{C00000}{Farbe} und \groesse{26}{Größe}}
\label{kap:formate}

Normal, \textbf{fett}, \textit{kursiv}, \uline{unterstrichen über eine längere Strecke, damit der Umbruch am Zeilenende sicher vorkommt, mit Beleg \cite{wittel2021} darin}, \sout{durchgestrichen}, H\textsubscript{2}O, m\textsuperscript{2}, \textsc{Kapitälchen}, \markiert{FFF200}{markierter Text mit Umlauten äöüß über das Zeilenende hinaus, damit auch hier umbrochen wird}, \textbf{\markiert{B7F0B1}{fett und }\markiert{B7F0B1}{\uline{unterstrichen}}\markiert{B7F0B1}{ markiert}}, \groesse{18}{größer}, \schrift{Arial}{in Arial}, \schrift{Times New Roman}{\textit{in Times}}.

\begin{center}
Zentriert

\textbf{Zweiter Absatz}
\end{center}
\begin{flushright}
Rechts
\end{flushright}
\begin{spacing}{1.92}
Ein Absatz mit doppeltem Zeilenabstand, der über mehr als eine Zeile läuft, damit man den Abstand zwischen den Zeilen auch wirklich sehen kann.
\end{spacing}
Mit σ ≤ 235 und µ, Ω, m², 5 \% \^{} \& \_, „Zitat“ bei ±2 °C.

Vorn\\
Neue Zeile\footnote{Eine Fußnote.} und ein \href{https://example.org/a?b=1&c=2#d}{Link}.

\vspace{10mm}

\begin{table}[htbp]
\centering
\caption{Farbig}
\label{tab:a}
\begin{tabular}{|l|r|}
\hline
\rowcolor[HTML]{DCE6F1} \textbf{Kopf} & Wert \\ \hline
a & \cellcolor[HTML]{FFF200}2 \\ \hline
\end{tabular}
\end{table}

\clearpage

Nächste Seite, siehe \autoref{tab:a}.
`;
describe.skipIf(!xelatex)('echter Satz', () => {
  it.concurrent('das Beispiel wird ohne Fehler und offene Verweise gesetzt', async () => { await setze(BEISPIEL.kapitel, GRUND); }, 180000);
  it.concurrent.each(VORLAGEN.slice(1))('Formate mit Vorlage $name', async ({ g, name }) => { await setze([{ datei: 'f.tex', teil: 'haupt', text: FORMATE }], { ...GRUND, ...g, ...(name === 'Modern' ? { blocksatz: false, silben: false, zweiseitig: true, kopf: 'text' as const, kopfText: '50 % & mehr' } : {}) }); }, 180000);
  // Lädt alles, was die Formatleiste und die Titelseite brauchen können, einmal in den Speicher
  it.concurrent('alle Ersatzschriften, Formelgrößen und Zitierweisen', async () => {
    const text = '\\chapter{Schriften}\n\\label{kap:s}\n\nBeleg \\cite[S.~3]{wittel2021}.\n\n'
      + [...new Set(SCHRIFTEN.map((s) => s.ersatz))].map((e) => (/^(lm|texgyre)/.test(e) ? ['regular', 'bold', 'italic', 'bolditalic'].map((x) => `${e}${x}.otf`) : ['Regular', 'Bold', 'Italic', 'BoldItalic'].map((x) => `${e}${x}.ttf`)).map((d) => `{\\fontspec{${d}}Schrift}`).join(' ')).join('\n\n')
      + '\n\n\\begin{flushleft}\n' + [6, 8, 9, 10, 12, 14, 17, 20, 25].map((p) => `\\groesse{${p}}{Text \\textbf{fett} \\textit{kursiv \\textbf{beides}} \\textsc{Kapital} \\texttt{fest}} \\groesse{${p}}{$a_{b_c}^{2}\\sum\\int\\sqrt{x}\\,\\mathbf{A}\\,\\mathbb{R}\\,\\mathcal{L}\\,\\Delta$}`).join('\n\n') + '\n\\end{flushleft}\n';
    for (const z of ['numerisch', 'autorjahr', 'kuerzel', 'fussnote'] as const) await setze([{ datei: 's.tex', teil: 'haupt', text }], GRUND, { ...BEISPIEL.angaben, zitierstil: z });
  }, 300000);
  const VIEL: Partial<Gestaltung> = {
    kopfzeile: ['{Hochschule}\n{Unternehmen}', '', '{Kapitel}'], fusszeile: ['{Name}, {Titel}', '', 'Seite {Seite} von {Seiten}'], fussLinie: true, ersteSeite: 'voll', vorspannZahlen: 'roman', hauptNeu: false,
    zweiseitig: true, bindung: 5, kapitelRechts: true, verweisKurz: true, zaehlung: 'durch', linkFarbe: '1F4E79', beschriftungKurz: true, beschriftungTrenner: 'period', beschriftungKursiv: true, beschriftungLinks: true, fussnotenDurch: true, notizen: true,
  };
  const ANGABEN = { ...BEISPIEL.angaben, rueckverweise: true, internetGetrennt: true, literaturTitel: 'Quellen & Normen', erklaerungText: 'Erster Absatz.\nZweiter Absatz mit 100 %.', hilfsmittel: 'DeepL für Übersetzungen', titelMitte: true, abkuerzungen: [{ kurz: 'FEM', lang: 'Finite-Elemente-Methode' }, { kurz: 'CAD', lang: 'Computer-Aided Design' }] };
  const VERWEISE = '\\chapter{Verweise}\n\\label{kap:v}\n\n\\section{Eins}\n\\label{kap:eins}\n\nText\\notiz{Hier noch 3 \\% prüfen} mit \\cite[vgl.][S.~3]{wittel2021}, \\textcite[S.~5]{wittel2021} und \\cite{wittel2021}. Siehe \\autoref{kap:v} auf Seite~\\pageref{kap:v}, \\nameref{kap:eins}, \\ref{kap:eins}.\n';
  it.concurrent.each([['fussnote', 'rund', 'name'], ['autorjahr', 'eckig', 'jahr'], ['autorjahr', 'rund', 'name'], ['kuerzel', 'rund', 'name'], ['numerisch', 'rund', 'zitat']] as const)('Kopf, Fuß, Quellen und Verweise mit %s, %s, %s', async (zitierstil, zitatKlammer, sortierung) => {
    await setze([...BEISPIEL.kapitel, { datei: 'v.tex', teil: 'anhang', text: VERWEISE }], { ...GRUND, ...VIEL }, { ...ANGABEN, zitierstil, zitatKlammer, sortierung });
  }, 180000);
  it('übersetzt die Kopfzeile aus Fassung 1.0', () => {
    const { kopfzeile: _k, fusszeile: _f, ...alt } = GRUND;
    expect(ergaenze({ ...alt, kopf: 'text', kopfText: 'Entwurf', seitenzahl: 'unten-mitte' })).toMatchObject({ kopfzeile: ['Entwurf', '', ''], fusszeile: ['', '{Seite}', ''] });
  });
});
