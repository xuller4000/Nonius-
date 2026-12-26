/** Einfache Tabellen lesen und schreiben. Alles, was darüber hinausgeht, bleibt als LaTeX stehen. */
export type Tabellenstil = 'linien' | 'gitter' | 'streifen' | 'schlicht';
export interface Tabelle { titel: string; marke: string; spalten: string[]; zeilen: string[][]; kopf: string; stil: Tabellenstil; farbe: string }

const STREIFEN = 'F2F4F7';
const rein = (s: string) => s.trim().replace(/^\{\}$/, '').replace(/\\([%&#_])/g, '$1').replace(/~/g, '\u00a0');
/** Formeln $...$ und Befehle in Zellen bleiben, wie sie sind */
const raus = (s: string) => s.trim().split(/((?<!\\)\$[^$]*\$)/).map((t, i) => (i % 2 ? t : t.replace(/(?<!\\)([%&#_$])/g, '\\$1').replace(/\u00a0/g, '~'))).join('').replace(/\n/g, ' ');

export function liesTabelle(t: string): Tabelle | undefined {
  const m = /^(\\begin\{table\}(?:\[[^\]]*\])?)([\s\S]*?)\\begin\{tabular\}\{([lcr@{}|\s]*)\}([\s\S]*?)\\end\{tabular\}([\s\S]*?)\\end\{table\}$/.exec(t);
  if (!m) return undefined;
  const drum = m[2] + m[5];
  if (drum.replace(/\\centering|\\caption\{(?:[^{}]|\{[^{}]*\})*\}|\\label\{[^}]*\}|\s/g, '')) return undefined;
  if (/\\(multicolumn|multirow|cmidrule|cline)/.test(m[4])) return undefined;
  const spalten = m[3].replace(/@\{\}|[\s|]/g, '').split('');
  const farben: string[] = [];
  const zeilen = m[4].replace(/\\(top|mid|bottom)rule|\\hline/g, '').split(/\\\\/).map((z) => z.trim()).filter(Boolean).map((z) => { const f = /^\\rowcolor\[HTML\]\{(\w{6})\}\s*/.exec(z); farben.push(f?.[1] ?? ''); return z.slice(f?.[0].length ?? 0).split(/(?<!\\)&/).map(rein); });
  if (!spalten.length || !zeilen.length || zeilen.some((z) => z.length > spalten.length)) return undefined;
  zeilen.forEach((z) => { while (z.length < spalten.length) z.push(''); });
  const stil: Tabellenstil = m[3].includes('|') ? 'gitter' : farben.slice(1).some(Boolean) ? 'streifen' : /rule|\\hline/.test(m[4]) ? 'linien' : 'schlicht';
  const tab: Tabelle = { titel: /\\caption\{((?:[^{}]|\{[^{}]*\})*)\}/.exec(drum)?.[1] ?? '', marke: /\\label\{([^}]*)\}/.exec(drum)?.[1] ?? '', spalten, zeilen, kopf: m[1], stil, farbe: farben[0] };
  // Eigene Linien oder Farben, die Nonius nicht genauso wieder schriebe: Finger weg
  if (/\\(hline|rowcolor)|\|/.test(m[3] + m[4]) && schreibTabelle(tab).replace(/\s/g, '') !== t.replace(/\s/g, '')) return undefined;
  return tab;
}
export function schreibTabelle(t: Tabelle): string {
  const z = (r: string[], farbe = '') => (farbe ? `\\rowcolor[HTML]{${farbe}} ` : '') + (r.every((x) => !x.trim()) ? r.map(() => '{}') : r.map(raus)).join(' & ') + ' \\\\';
  // Zu farbigen Zeilen passen nur einfache Linien, die von booktabs lassen Lücken
  const fein = t.stil === 'linien' && !t.farbe;
  const [o, m, u] = fein ? ['\\toprule', '\\midrule', '\\bottomrule'] : t.stil === 'schlicht' ? ['', '', ''] : ['\\hline', '\\hline', '\\hline'];
  const rest = t.zeilen.slice(1).map((r, i) => z(r, t.stil === 'streifen' && i % 2 ? STREIFEN : '') + (t.stil === 'gitter' && i < t.zeilen.length - 2 ? ' \\hline' : ''));
  return [t.kopf, '\\centering', `\\caption{${t.titel}}`, ...(t.marke ? [`\\label{${t.marke}}`] : []), `\\begin{tabular}{${t.stil === 'gitter' ? `|${t.spalten.join('|')}|` : t.spalten.join('')}}`,
    o, z(t.zeilen[0], t.farbe), m, ...rest, u, '\\end{tabular}', '\\end{table}'].filter(Boolean).join('\n');
}
