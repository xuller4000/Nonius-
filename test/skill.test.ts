/** Der Skill für Claude benutzt denselben Code wie die App. Hier wird das fertige Werkzeug aufgerufen, wie Claude es tut. */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GRUND } from '../src/dokument/gestaltung';
import { LEERE_ANGABEN } from '../src/dokument/vorlage';
import { FUNKTIONEN } from '../src/rechnen/auswerten';

const ordner = mkdtempSync(join(tmpdir(), 'nonius-skill-')), skill = join(ordner, 'skill');
const ruf = (...a: string[]) => { const r = spawnSync('node', [join(skill, 'scripts/nonius.cjs'), ...a], { cwd: ordner, encoding: 'utf8' }); return { code: r.status, aus: r.stdout + r.stderr }; };
const inhalt = (w: string, rel = ''): Record<string, string> => Object.assign({}, ...readdirSync(join(w, rel), { withFileTypes: true }).map((e) => (e.isDirectory() ? inhalt(w, join(rel, e.name)) : { [join(rel, e.name)]: readFileSync(join(w, rel, e.name), 'latin1') })));
const WUERFEL = 'node_modules/occt-import-js/test/testfiles/cube-10x10mm/Cube 10x10.stp';
const arbeit = (name: string, kapitel: string, mehr: Record<string, string> = {}) => {
  const w = join(ordner, `${name}.nonius`);
  mkdirSync(join(w, 'kapitel'), { recursive: true }); mkdirSync(join(w, 'daten'), { recursive: true });
  const d = { 'nonius.json': JSON.stringify({ kapitel: [{ datei: 'k.tex', teil: 'haupt' }] }), 'kapitel/k.tex': kapitel, ...mehr };
  for (const [k, v] of Object.entries(d)) writeFileSync(join(w, k), v);
  return w;
};
beforeAll(() => { const r = spawnSync('node', ['skill/bau.mjs', skill], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); }, 60000);
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Skill', () => {
  it('legt die Beispielarbeit an und lässt sie danach in Ruhe', () => {
    expect(ruf('neu', 'B.nonius', '--beispiel').code).toBe(0);
    const eins = ruf('bau', 'B.nonius'), vorher = inhalt(join(ordner, 'B.nonius'));
    expect(eins.code).toBe(0); expect(eins.aus).toMatch(/σ_v := .*→ {2}193 MPa/);
    expect(ruf('bau', 'B.nonius').code).toBe(0); expect(ruf('pruefe', 'B.nonius').code).toBe(0);
    expect(inhalt(join(ordner, 'B.nonius'))).toEqual(vorher);
  });
  it('rechnet mit Modell und Messdaten, tauscht das Modell und packt alles', () => {
    copyFileSync(WUERFEL, join(ordner, 'w.stp'));
    const w = arbeit('M', '\\chapter{K}\n\\label{kap:k}\n\nMasse \\wert{m}.\n\n%<rechnung>\nm := modell("Würfel"; "volumen")·7850 kg/m^3 = g "Masse"\nx := csv("a.csv"; "Weg")·1 mm "Weg" @Annahme\nF := csv("a.csv"; 2)·1 kN "Kraft" @Annahme\nc := (x·F)/(x·x) = kN/mm "Steifigkeit"\n%</rechnung>\n', { 'daten/a.csv': 'Weg;Kraft\n0,1;2\n0,2;4\n' });
    expect(ruf('bau', 'M.nonius').code).toBe(1);
    const s = ruf('step', 'M.nonius', 'w.stp', '--name', 'Würfel', '--ansicht', 'iso,oben');
    expect(s.aus).toContain('10 × 10 × 10 mm'); expect(s.aus).toContain('\\includegraphics[width=0.70\\linewidth]{bilder/wuerfel.png}'); expect(s.code).toBe(0);
    const b = ruf('bau', 'M.nonius');
    expect(b.aus).toMatch(/→ {2}7,85 g/); expect(b.aus).toMatch(/→ {2}20 kN\/mm/); expect(b.code).toBe(0);
    ruf('step', 'M.nonius', 'w.stp', '--name', 'Würfel');
    const k = JSON.parse(readFileSync(join(w, 'nonius.json'), 'utf8'));
    expect(k.modelle).toHaveLength(1); expect(k.modelle[0].ansichten).toHaveLength(2); expect(readdirSync(join(w, 'bilder'))).toEqual(['wuerfel-oben.png', 'wuerfel.png']); expect(readdirSync(join(w, 'modelle'))).toHaveLength(1);
    expect(readFileSync(join(w, 'bilder/wuerfel.png')).subarray(1, 4).toString()).toBe('PNG');
    expect(ruf('packe', 'M.nonius').code).toBe(0);
    const z = readFileSync(join(ordner, 'M.nonius.zip')).toString('latin1');
    expect(z).toContain('M.nonius/nonius.json'); expect(z).toContain('M.nonius/modelle/');
  }, 60000);
  it('übernimmt Änderungen an gespeicherten Rechnungen und an Zeilen mit %', () => {
    const w = arbeit('A', '\\chapter{K}\n\\label{kap:k}\n\n%<rechnung>\n% a := 2 mm "Kante" @Annahme\n% A := a^2 = mm^2 "Fläche"\n%</rechnung>\n'), k = join(w, 'kapitel/k.tex');
    expect(ruf('bau', 'A.nonius').aus).toMatch(/→ {2}4 mm²/);
    writeFileSync(k, readFileSync(k, 'utf8').replace('% a := 2 mm', '% a := 3 mm'));
    const r = ruf('bau', 'A.nonius');
    expect(r.aus).toMatch(/→ {2}9 mm²/); expect(r.aus).not.toContain('von Hand'); expect(readFileSync(k, 'utf8')).toContain('\\qty{9}{\\milli\\metre\\squared}');
  });
  it('findet die Fehler, die beim Schreiben von Dateien passieren', () => {
    arbeit('F', '\\chapter{K}\n\\label{kap:k}\n\na_b & c, siehe \\autoref{abb:weg} und \\cite{niemand}, \\wert{fehlt}.\n\nEtwa 5 % mehr.\n\n\\begin{itemize}\n\\item offen\n\n\\begin{table}[htbp]\n\\centering\n\\caption{T}\n\\label{tab:t}\n\\begin{tabular}{ll}\n\\multicolumn{2}{l}{x} \\\\\n\\end{tabular}\n\\end{table}\n\n%<rechnung>\nF := 3 kN\nσ := F/(2 mm) = MPa\n%</rechnung>\n', { 'nonius.json': JSON.stringify({ angaben: { Titel: 'x', zitierstil: 'apa' }, gestaltung: { kopfzeile: ['{Autor}', '', ''], ueber: [] }, kapitel: [{ datei: 'k.tex', teil: 'haupt' }, { datei: 'weg.tex', teil: 'main' }] }) });
    const r = ruf('pruefe', 'F.nonius');
    expect(r.code).toBe(1);
    for (const x of ['angaben.Titel kennt Nonius nicht, gemeint ist wohl titel', 'zitierstil ist „apa“', 'Baustein {Autor}', 'gestaltung.ueber braucht genau drei', 'kapitel/weg.tex steht in der Kapitelliste', 'teil ist „main“', 'Prozent im Text', '„_“ im Text', '„&“ im Text', 'abb:weg', 'niemand', 'fehlt', '\\begin{itemize} wird nicht geschlossen', 'Diese Tabelle zeigt Nonius nur als Quelltext', 'F ohne Herkunft', 'FEHLER']) expect(r.aus).toContain(x);
  });
  it('beschreibt jedes Feld aus nonius.json und rechnet jedes Muster aus der Anleitung', () => {
    const e = readFileSync('skill/nonius/references/einstellungen.md', 'utf8');
    expect([...Object.keys(GRUND), ...Object.keys(LEERE_ANGABEN)].filter((k) => !e.includes(`\`${k}\``))).toEqual([]);
    const t = ['SKILL.md', 'references/rechnen.md'].map((f) => readFileSync(join('skill/nonius', f), 'utf8')).join('\n');
    expect(FUNKTIONEN.filter((f) => !new RegExp(`\\b${f.name}\\b`).test(t)).map((f) => f.name)).toEqual([]);
    const kapitel = /```latex\n([\s\S]*?)```/.exec(t)![1], K = /```\n(K := [\s\S]*?)```/.exec(t)![1];
    arbeit('S', `${kapitel}\n%<rechnung>\n${K}%</rechnung>\n`, { 'literatur.bib': '@manual{dinen100252,\n title = {DIN EN 10025-2: Baustahl},\n date = {2019}\n}\n' });
    const r = ruf('bau', 'S.nonius');
    expect(r.aus).toMatch(/→ {2}60 MPa/); expect(r.code).toBe(0);
  });
});
