import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ausDatei, formelzeichenDatei, rechneDokument, werteDatei, wertAn, zuDatei } from '../src/dokument/format';
import { hauptdatei, LAYOUT, LEERE_ANGABEN } from '../src/dokument/vorlage';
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

const xelatex = !spawnSync('xelatex', ['--version']).error;
describe.skipIf(!xelatex)('echter Satz', () => {
  it('das Beispiel wird ohne Fehler und offene Verweise gesetzt', () => {
    const o = process.env.NONIUS_AUS ?? mkdtempSync(join(tmpdir(), 'nonius-'));
    mkdirSync(join(o, 'kapitel'), { recursive: true });
    const { angaben, kapitel, bib } = BEISPIEL;
    const s = rechneDokument(kapitel.map((k) => k.text), {});
    expect(s.bloecke.flat().flatMap((b) => b.zeilen).filter((z) => z.ergebnis.fehler).map((z) => z.ergebnis.quelltext + ': ' + z.ergebnis.fehler)).toEqual([]);
    const marken = new Set<string>();
    kapitel.forEach((k, i) => writeFileSync(join(o, 'kapitel', k.datei), zuDatei(k.text, s.bloecke[i], marken).tex));
    writeFileSync(join(o, 'arbeit.tex'), hauptdatei(angaben, kapitel));
    writeFileSync(join(o, 'layout.tex'), LAYOUT);
    writeFileSync(join(o, 'literatur.bib'), bib);
    writeFileSync(join(o, 'werte.tex'), werteDatei(s));
    writeFileSync(join(o, 'formelzeichen.tex'), formelzeichenDatei(s));
    const tex = () => execFileSync('xelatex', ['-interaction=nonstopmode', '-halt-on-error', '-file-line-error', 'arbeit.tex'], { cwd: o, encoding: 'utf8' });
    try { tex(); execFileSync('bibtex', ['arbeit'], { cwd: o }); tex(); tex(); } catch (e) { throw new Error(String((e as { stdout: string }).stdout).slice(-2500)); }
    const log = readFileSync(join(o, 'arbeit.log'), 'utf8');
    expect(existsSync(join(o, 'arbeit.pdf'))).toBe(true);
    expect(log).not.toMatch(/(Reference|Citation) .* undefined|Missing character/);
    expect(log.match(/Overfull \\hbox \((\d+)/g) ?? []).toEqual([]);
  }, 180000);
});
