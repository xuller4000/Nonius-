/** Setzt Rechnungen als LaTeX, wahlweise für die Datei (siunitx) oder für KaTeX am Bildschirm. */
import { echterName, istKonstante, type Eintrag, type Ergebnis, type Kurve, type Matrix, type Groesse, type Wert } from './auswerten';
import { asciiName, griechischAscii, type Anzeige, type Knoten } from './baum';
import { einheitKatex, einheitSiunitx, einheitText, vorschlag, type Einheitenausdruck } from './einheiten';

export type Ziel = 'datei' | 'schirm';

/** Drei signifikante Stellen, ab 100 ganze Zahlen. Sehr große und kleine Werte mit Zehnerpotenz. */
export function rundeText(x: number, stellen = 3): { m: string; e?: number } {
  if (x === 0 || Math.abs(x) < 1e-300) return { m: '0' };
  if (!Number.isFinite(x)) return { m: x > 0 ? '∞' : '-∞' };
  let p = Math.floor(Math.log10(Math.abs(x)));
  if (Math.abs(Number(x.toPrecision(stellen))) >= 10 ** (p + 1)) p++;
  if (p >= 6 || p < -3) return { m: (x / 10 ** p).toFixed(stellen - 1).replace('.', ','), e: p };
  const n = Math.max(0, stellen - 1 - p);
  let t = x.toFixed(n);
  // 2,00 bleibt 2, wenn der Wert wirklich ganz ist
  if (n > 0 && Math.abs(x - Math.round(x)) < 1e-9 * Math.abs(x)) t = String(Math.round(x));
  return { m: t.replace('.', ',') };
}

const gruppiert = (s: string) => {
  const [g, n] = s.split(',');
  const v = g.replace(/^-/, '');
  const mitLuecke = v.length > 4 ? v.replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f') : v;
  return (g.startsWith('-') ? '−' : '') + mitLuecke + (n ? ',' + n : '');
};
export const zahlAnzeige = (x: number, stellen?: number) => {
  const r = rundeText(x, stellen);
  return r.m.includes('∞') ? r.m : gruppiert(r.m) + (r.e ? `·10${String(r.e).replace(/./g, (c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c]))}` : '');
};
/** Klartext für Sprechblasen, Vorschläge und Text in \wert */
export function wertAnzeige(w: Wert, einheit?: Einheitenausdruck, text?: string): string {
  if (w.art === 'wahr') return w.w ? 'erfüllt' : 'nicht erfüllt';
  if (w.art === 'text') return w.w;
  const u = einheit ?? vorschlag(w.dim, w.art === 'zahl' ? w.w : w.w[0]);
  const e = einheitText(u);
  const f = (x: number) => zahlAnzeige((x - u.versatz) / u.faktor);
  if (w.art === 'zahl') return (text ? gruppiert(text) : f(w.w)) + (e ? (e === '°' ? e : '\u202f' + e) : '');
  return `${w.z}×${w.s}-Matrix` + (e ? ` in ${e}` : '');
}

const einzelneGriechische = /^[α-ωΑ-Ω]$/;
/** Lateinische Großbuchstaben, für die LaTeX keinen eigenen griechischen Befehl hat, kommen hier nicht vor */
const symbol = (s: string, tief = false): string => {
  if (einzelneGriechische.test(s)) return `\\${griechischAscii(s)}`;
  const g = /^([α-ωΑ-Ω])(\d+)$/.exec(s);
  if (g && !tief) return `\\${griechischAscii(g[1])}_{${g[2]}}`;
  if (tief) return /^\d+$/.test(s) ? s : [...s].some((c) => einzelneGriechische.test(c)) ? [...s].map((c) => (einzelneGriechische.test(c) ? `\\${griechischAscii(c)} ` : `\\mathrm{${c}}`)).join('') : `\\mathrm{${s}}`;
  if (s.length === 1) return s;
  const n = /^(\p{L})(\d+)$/u.exec(s);
  if (n) return `${n[1]}_{${n[2]}}`;
  return [...s].some((c) => einzelneGriechische.test(c)) ? [...s].map((c) => symbol(c)).join(' ') : `\\mathit{${s}}`;
};
export function nameTex(n: string): string {
  const strich = n.endsWith("'") ? "'" : '';
  const [kopf, ...tief] = n.replace(/'+$/, '').split('_').filter(Boolean);
  if (!kopf) return n;
  return symbol(kopf) + strich + (tief.length ? `_{${tief.map((t) => symbol(t, true)).join(',')}}` : '');
}

export function zahlTex(text: string, e: number | undefined, u: Einheitenausdruck | undefined, ziel: Ziel): string {
  if (text.includes('∞')) return text.startsWith('-') ? '-\\infty' : '\\infty';
  const hatEinheit = !!u && u.teile.length > 0;
  if (ziel === 'datei') {
    const n = text.replace(',', '.').replace('−', '-') + (e ? `e${e}` : '');
    if (!hatEinheit && /^-?\d{1,4}$/.test(n)) return n;
    return hatEinheit ? `\\qty{${n}}{${einheitSiunitx(u!)}}` : `\\num{${n}}`;
  }
  const wiss = /^(.*?)[eE]([+-]?\d+)$/.exec(text);
  const m = wiss ? wiss[1] : text;
  const p = wiss ? Number(wiss[2]) : e;
  const n = gruppiert(m).replace('−', '-').replace(/\u202f/g, '\\,').replace(',', '{,}').replace('\\{,}', '\\,') + (p ? `\\cdot 10^{${p}}` : '');
  const grad = hatEinheit && u!.teile.length === 1 && u!.teile[0].name === '°';
  return hatEinheit ? `${n}${grad ? '' : '\\,'}${einheitKatex(u!)}` : n;
}

export function wertTex(w: Wert, u: Einheitenausdruck | undefined, ziel: Ziel, text?: string): string {
  if (w.art === 'wahr') return `\\text{${w.w ? 'erfüllt' : 'nicht erfüllt'}}`;
  if (w.art === 'text') return `\\text{${texText(w.w)}}`;
  const e = u ?? vorschlag(w.dim, w.art === 'zahl' ? w.w : Math.max(...w.w.map(Math.abs)));
  if (w.art === 'zahl') {
    if (text !== undefined) return zahlTex(text, undefined, e, ziel);
    const r = rundeText((w.w - e.versatz) / e.faktor);
    return zahlTex(r.m, r.e, e, ziel);
  }
  return matrixTex(w, e, ziel);
}

function matrixTex(w: Matrix, e: Einheitenausdruck, ziel: Ziel): string {
  const f = (x: number) => { const r = rundeText((x - e.versatz) / e.faktor); return zahlTex(r.m, r.e, undefined, ziel); };
  const zeilen = Array.from({ length: w.z }, (_, i) => {
    const z = w.w.slice(i * w.s, (i + 1) * w.s).map(f);
    return z.length > 8 ? [...z.slice(0, 6), '\\cdots', z[z.length - 1]] : z;
  });
  const kurz = zeilen.length > 8 ? [...zeilen.slice(0, 6), zeilen[0].map(() => '\\vdots'), zeilen[zeilen.length - 1]] : zeilen;
  const m = `\\begin{pmatrix}${kurz.map((z) => z.join(' & ')).join(' \\\\ ')}\\end{pmatrix}`;
  if (!e.teile.length) return m;
  return m + (ziel === 'datei' ? `\\,\\unit{${einheitSiunitx(e)}}` : `\\,${einheitKatex(e)}`);
}

export const texText = (s: string) =>
  s.replace(/[\\{}$&#%_^~]/g, (c) => ({ '\\': '\\textbackslash{}', '^': '\\textasciicircum{}', '~': '\\textasciitilde{}' })[c] ?? '\\' + c);

interface Optionen { ziel: Ziel; einsetzen?: Map<string, Eintrag> }

const RANG = { logik: 0, vergleich: 1, summe: 2, produkt: 3, minus: 3, potenz: 5, atom: 6 };
const rang = (k: Knoten, o: Optionen): number => {
  if (k.t === 'logik') return RANG.logik;
  if (k.t === 'vergleich') return RANG.vergleich;
  if (k.t === 'minus') return RANG.summe;
  if (k.t === 'op') return k.op === '+' || k.op === '-' ? RANG.summe : k.op === '^' ? RANG.potenz : RANG.produkt;
  if (k.t === 'zahl' && k.einheit?.teile.length) return RANG.minus;
  if (k.t === 'mitEinheit') return RANG.minus;
  const e = k.t === 'name' ? o.einsetzen?.get(k.name) : undefined;
  if (e && e.wert.art === 'zahl') {
    const x = (e.wert.w - (e.einheit?.versatz ?? 0)) / (e.einheit?.faktor ?? 1);
    if (x < 0) return RANG.summe;
    return e.einheit?.teile.length || rundeText(x).e ? RANG.minus : RANG.atom;
  }
  return RANG.atom;
};

export function formelTex(k: Knoten, o: Optionen): string {
  const f = (x: Knoten) => formelTex(x, o);
  const kl = (x: Knoten, min: number) => (rang(x, o) < min ? `\\left(${f(x)}\\right)` : f(x));
  switch (k.t) {
    case 'zahl': { const w = /^(.*?)[eE]([+-]?\d+)$/.exec(k.text); return zahlTex(w ? w[1] : k.text, w ? +w[2] : undefined, k.einheit, o.ziel); }
    case 'text': return `\\text{${texText(k.text)}}`;
    case 'name': {
      const e = o.einsetzen?.get(k.name);
      return e ? wertTex(e.wert, e.einheit, o.ziel, e.text) : nameTex(k.name);
    }
    case 'minus': return `-${kl(k.a, RANG.produkt)}`;
    case 'nicht': return `\\neg ${kl(k.a, RANG.atom)}`;
    case 'betrag': return `\\left|${f(k.a)}\\right|`;
    case 'mitEinheit': return `${kl(k.a, RANG.produkt)}${o.ziel === 'datei' ? `\\,\\unit{${einheitSiunitx(k.einheit)}}` : `\\,${einheitKatex(k.einheit)}`}`;
    case 'op':
      switch (k.op) {
        case '+': return `${f(k.a)} + ${kl(k.b, k.b.t === 'minus' ? RANG.produkt : RANG.summe)}`;
        case '-': return `${f(k.a)} - ${kl(k.b, RANG.produkt)}`;
        case '*': return `${kl(k.a, RANG.produkt)} \\cdot ${kl(k.b, RANG.produkt)}`;
        case '/': return `\\frac{${f(k.a)}}{${f(k.b)}}`;
        case '^': return `${kl(k.a, k.a.t === 'aufruf' && !eigenesZeichen(k.a) ? RANG.atom + 1 : RANG.atom)}^{${f(k.b)}}`;
      }
    // eslint-disable-next-line no-fallthrough
    case 'vergleich': return `${f(k.a)} ${{ '<': '<', '<=': '\\leq', '>': '>', '>=': '\\geq', '==': '=', '!=': '\\neq' }[k.op]} ${f(k.b)}`;
    case 'logik': return `${kl(k.a, RANG.logik)} ${k.op === 'und' ? '\\land' : '\\lor'} ${kl(k.b, RANG.vergleich)}`;
    case 'index': return `${o.einsetzen && k.a.t === 'name' ? nameTexIndex(k, o) : `{${f(k.a)}}_{${k.i.map(f).join(',')}}`}`;
    case 'matrix': return `\\begin{pmatrix}${k.zeilen.map((z) => z.map(f).join(' & ')).join(' \\\\ ')}\\end{pmatrix}`;
    case 'aufruf': return aufrufTex(k, o);
  }
}
/** Bei v[2] wird im Rechengang nicht der ganze Vektor eingesetzt */
const nameTexIndex = (k: Knoten & { t: 'index' }, o: Optionen) => `{${nameTex((k.a as { name: string }).name)}}_{${k.i.map((i) => formelTex(i, { ziel: o.ziel })).join(',')}}`;
const eigenesZeichen = (k: Knoten & { t: 'aufruf' }) => !['integral', 'summe', 'ableitung', 'wurzel'].includes(echterName(k.name));

function aufrufTex(k: Knoten & { t: 'aufruf' }, o: Optionen): string {
  const f = (x: Knoten) => formelTex(x, o);
  const a = k.args;
  // Laufvariablen bleiben Buchstaben
  const ohne = (v: Knoten): Optionen => {
    if (!o.einsetzen || v.t !== 'name') return o;
    const m = new Map(o.einsetzen);
    m.delete(v.name);
    return { ...o, einsetzen: m };
  };
  const n = echterName(k.name);
  switch (n) {
    case 'wurzel': return a.length > 1 ? `\\sqrt[${f(a[1])}]{${f(a[0])}}` : `\\sqrt{${f(a[0])}}`;
    case 'integral': if (a.length === 4) return `\\int_{${f(a[2])}}^{${f(a[3])}} ${formelTex(a[0], ohne(a[1]))}\\,\\mathrm{d}${formelTex(a[1], ohne(a[1]))}`; break;
    case 'summe': if (a.length === 4) return `\\sum_{${formelTex(a[1], ohne(a[1]))}=${f(a[2])}}^{${f(a[3])}} ${formelTex(a[0], ohne(a[1]))}`; break;
    case 'ableitung': if (a.length === 3) { const v = formelTex(a[1], ohne(a[1])); return `\\left.\\frac{\\mathrm{d}}{\\mathrm{d}${v}}\\left(${formelTex(a[0], ohne(a[1]))}\\right)\\right|_{${v}=${f(a[2])}}`; } break;
    case 'wenn': if (a.length === 3) return `\\begin{cases}${f(a[1])} & \\text{für } ${f(a[0])} \\\\ ${f(a[2])} & \\text{sonst}\\end{cases}`; break;
    case 'inv': return `${a[0].t === 'name' ? f(a[0]) : `\\left(${f(a[0])}\\right)`}^{-1}`;
    case 'transp': return `${a[0].t === 'name' ? f(a[0]) : `\\left(${f(a[0])}\\right)`}^{\\mathsf{T}}`;
    case 'loese': if (a.length === 2) return `${a[0].t === 'name' ? f(a[0]) : `\\left(${f(a[0])}\\right)`}^{-1} \\cdot ${f(a[1])}`; break;
    case 'norm': return `\\left|${f(a[0])}\\right|`;
    case 'kreuz': if (a.length === 2) return `${f(a[0])} \\times ${f(a[1])}`; break;
    case 'nullstelle': if (a.length === 4) { const v = ohne(a[1]); const q = a[0]; return `${formelTex(a[1], v)}\\ \\text{aus}\\ ${q.t === 'vergleich' ? formelTex(q, v) : `${formelTex(q, v)} = 0`}`; } break;
    case 'mittel': if (a[0]?.t === 'name' && !o.einsetzen) return `\\overline{${f(a[0])}}`; break;
  }
  const eingebaut: Record<string, string> = { sin: '\\sin', cos: '\\cos', tan: '\\tan', arcsin: '\\arcsin', arccos: '\\arccos', arctan: '\\arctan', sinh: '\\sinh', cosh: '\\cosh', tanh: '\\tanh', exp: '\\exp', ln: '\\ln', log: '\\lg', min: '\\min', max: '\\max', det: '\\det' };
  const kopf = eingebaut[n] ?? (n !== k.name || ['interp', 'runde', 'aufrunden', 'eigenwerte', 'mittel', 'stabw', 'anzahl', 'bereich', 'csv', 'modell', 'summe'].includes(n) ? `\\operatorname{${n}}` : nameTex(k.name));
  return `${kopf}\\left(${a.map(f).join(';\\,')}\\right)`;
}

/** Lohnt sich ein Rechengang? Nicht bei Matrizen, Listen und reiner Übernahme. */
const einsetzbar = (e: Ergebnis): boolean => {
  const k = e.zeile?.ausdruck;
  if (!k || k.t === 'name' || e.benutzt.size === 0) return false;
  if ([...e.benutzt.values()].some((b) => b.wert.art === 'matrix')) return false;
  const sperre = (x: Knoten): boolean =>
    (x.t === 'aufruf' && (['interp', 'csv', 'modell', 'nullstelle', 'loese', 'wenn'].includes(echterName(x.name)) || x.args.some(sperre))) ||
    ('a' in x && sperre(x.a)) || ('b' in x && sperre(x.b));
  return !sperre(k);
};

/** Teile einer Zeile: linke Seite und die durch = verbundenen Schritte */
export function zeileTex(e: Ergebnis, ziel: Ziel, anzeige: Anzeige = e.anzeige): { links: string; schritte: string[] } | undefined {
  const z = e.zeile;
  const k = z?.ausdruck;
  if (!z || !k || e.typ === 'fehler' || e.typ === 'leer' || e.typ === 'diagramm') return undefined;
  const formel = () => formelTex(k, { ziel });
  if (e.typ === 'funktion') return { links: `${nameTex(z.name!)}(${z.parameter!.map(nameTex).join(';\\,')})`, schritte: [formel()] };
  if (e.typ === 'nachweis') {
    const w = (e.wert as { w: boolean }).w;
    const urteil = ziel === 'datei' ? `\\quad\\text{${w ? '(erfüllt)' : '(\\textbf{nicht erfüllt})'}}` : '';
    return { links: '', schritte: [(anzeige === 'rechengang' && einsetzbar(e) ? `${formel()}\\colon\\quad ${formelTex(k, { ziel, einsetzen: e.benutzt })}` : formel()) + urteil] };
  }
  const l = e.eingabe && e.wert!.art === 'zahl' && !z.einheit ? formel() : wertTex(e.wert!, e.einheit, ziel);
  const nurZahl = e.eingabe;
  const links = z.name ? nameTex(z.name) : nurZahl ? '' : anzeige === 'ergebnis' ? formel() : '';
  if (nurZahl) return { links, schritte: [l] };
  const schritte: string[] = [];
  if (z.name ? anzeige !== 'ergebnis' : true) if (z.name || anzeige !== 'ergebnis') schritte.push(formel());
  if (anzeige === 'rechengang' && einsetzbar(e)) {
    const s = formelTex(k, { ziel, einsetzen: e.benutzt });
    if (s !== schritte[schritte.length - 1] && s !== l) schritte.push(s);
  }
  if (schritte[schritte.length - 1] !== l) schritte.push(l);
  if (!links && schritte.length > 1) return { links: schritte[0], schritte: schritte.slice(1) };
  return { links, schritte };
}

/** Ungefähre Breite im Satz, um lange Rechengänge umzubrechen */
const breite = (t: string): number => {
  const bruch = /\\frac\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}/;
  let s = t;
  for (let m = bruch.exec(s); m; m = bruch.exec(s)) s = s.slice(0, m.index) + 'x'.repeat(Math.ceil(Math.max(breite(m[1]), breite(m[2])) * 0.95)) + s.slice(m.index + m[0].length);
  return s.replace(/\\(kilo|mega|milli|giga|centi|micro)/g, 'x').replace(/\\(squared|cubed|per)/g, 'i').replace(/\\(qty|num|unit|mathrm|mathit|text|left|right|cdot|begin|end|tothe)/g, '').replace(/\\[a-zA-Z]+/g, 'xx').replace(/[{}^_\\\s]/g, '').length;
};

/** Der gesetzte Teil einer Rechnung für die .tex-Datei */
export function blockTex(zeilen: Ergebnis[], marken: Set<string>): string {
  const aus: string[] = [];
  let reihen: string[] = [];
  let eingaben: string[][] = [];
  const schliesse = () => {
    if (reihen.length) aus.push('\\begin{align}\n' + reihen.join(' \\\\[4pt]\n') + '\n\\end{align}');
    if (eingaben.length) {
      aus.push('\\begin{flushleft}\n\\begin{tabular}{@{\\quad}r@{${}={}$}l@{\\qquad}l@{\\qquad}l@{}}\n'
        + eingaben.map((r) => '  ' + r.join(' & ')).join(' \\\\\n') + '\n\\end{tabular}\n\\end{flushleft}');
    }
    reihen = [];
    eingaben = [];
  };
  for (const e of zeilen) {
    if (e.typ === 'fehler') { schliesse(); aus.push(`\\textbf{Fehler in der Rechnung:} ${texText(e.quelltext.trim())}`); continue; }
    if (e.anzeige === 'verborgen') continue;
    if (e.typ === 'diagramm') { schliesse(); aus.push(diagrammTex(e, marken)); continue; }
    const t = zeileTex(e, 'datei');
    if (!t) continue;
    const z = e.zeile!;
    const beleg = z.quelle && z.quelle.toLowerCase() !== 'annahme' ? `\\cite${z.stelle ? `[${texText(z.stelle).replace(/\.\s/g, '.~')}]` : ''}{${z.quelle}}` : z.quelle ? 'Annahme' : '';
    // Eingangswerte als Tabelle: Zeichen, Wert, Bedeutung, Quelle
    if (e.eingabe && z.name && (e.wert as Groesse).art === 'zahl') {
      if (reihen.length) schliesse();
      eingaben.push([`$${t.links}$`, `$${t.schritte[0]}$`, z.beschreibung ? texText(z.beschreibung) : '', beleg]);
      continue;
    }
    if (eingaben.length) schliesse();
    const rest = beleg ? `&& \\text{${beleg}}` : '';
    let label = '\\notag';
    if (!e.eingabe && z.name && e.typ !== 'nachweis') {
      const m = `gl:${asciiName(z.name)}`;
      label = marken.has(m) ? '' : `\\label{${m}}`;
      marken.add(m);
    }
    const [erste, ...weitere] = t.schritte;
    let zeile = t.links ? `  ${t.links} &= ${erste}` : `  & ${erste}`;
    let b = breite(t.links) + breite(erste);
    for (const s of weitere) {
      const n = breite(s);
      if (b + n > 46) { zeile += ` \\notag \\\\\n  &= ${s}`; b = breite(t.links) + n; }
      else { zeile += ` = ${s}`; b += n + 1; }
    }
    reihen.push(`${zeile} ${rest} ${label}`.trimEnd());
  }
  schliesse();
  return aus.join('\n');
}

function achse(name: string, e: Einheitenausdruck): string {
  const n = name ? `$${nameTex(name)}$` : '';
  const u = e.teile.length ? `\\unit{${einheitSiunitx(e)}}` : '';
  return n && u ? `${n} in ${u}` : n || u;
}

function diagrammTex(e: Ergebnis, marken: Set<string>): string {
  const k = e.kurven!;
  const titel = e.zeile!.beschreibung;
  let i = 1;
  while (marken.has(`abb:diagramm-${i}`)) i++;
  marken.add(`abb:diagramm-${i}`);
  const f = (x: number) => (Number.isFinite(x) ? String(Number(x.toPrecision(6))) : 'nan');
  const plots = k.map((c) => `    \\addplot+[${c.punkte ? 'mark size=1.6pt' : 'no marks'}, thick] coordinates {${c.x.map((x, j) => `(${f(x)},${f(c.y[j])})`).join(' ')}};`
    + (k.length > 1 && c.yName ? `\n    \\addlegendentry{$${nameTex(c.yName)}$}` : ''));
  return ['\\begin{figure}[htbp]', '  \\centering', '  \\begin{tikzpicture}',
    `    \\begin{axis}[xlabel={${achse(k[0].xName, k[0].xEinheit)}}, ylabel={${achse(k.length === 1 ? k[0].yName : '', k[0].yEinheit)}}]`,
    ...plots, '    \\end{axis}', '  \\end{tikzpicture}',
    titel ? `  \\caption{${texText(titel)}}\n  \\label{abb:diagramm-${i}}` : `  \\caption{Verlauf${k[0].yName ? ` von $${nameTex(k[0].yName)}$` : ''}}\n  \\label{abb:diagramm-${i}}`, '\\end{figure}'].join('\n');
}

export function wertMakro(name: string, e: Eintrag): string {
  const v = e.wert.art === 'zahl' || e.wert.art === 'matrix' ? wertTex(e.wert as Groesse, e.einheit, 'datei', e.text) : '';
  return `\\setzewert{${asciiName(name)}}{${v}}`;
}
export { istKonstante, type Kurve };
