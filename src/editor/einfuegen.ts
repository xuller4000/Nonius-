/** Eingefügtes aus Word, Pages, Webseiten oder PDF wird zu LaTeX. Schriftart und Größe kommen aus der eigenen Arbeit. */
import { schreib, type Stil, type Zeichen } from './zeichen';
import { schreibTabelle } from './tabelle';

/** Sonderzeichen entschärfen, damit fremder Text in LaTeX genau so aussieht */
export const maskiere = (t: string) => t.replace(/[\\%&#_${}^~]/g, (c) => ({ '\\': '\\textbackslash{}', '^': '\\^{}', '~': '\\textasciitilde{}' })[c] ?? `\\${c}`);
/** Sieht der Text schon nach LaTeX oder einer Rechnung aus? Dann bleibt er unverändert. */
export const istLatex = (t: string) => /\\[a-zA-Z]{2,}|\\[%&_#$]|\$[^$\n]*[\\^_{=][^$\n]*\$|%<\/?rechnung>/.test(t);

/** Zeile, die am rechten Rand umbrochen wurde, statt einen Absatz zu beenden */
const laeuftWeiter = (z: string, n: string) => !/[.!?:;]$/.test(z) && (/^\p{Ll}/u.test(n) || (z.length >= 45 && z.length <= 130) || /(^|\s)(der|die|das|den|dem|des|ein|eine|einer|eines|einem|einen|und|oder|in|im|mit|von|vom|zu|zum|zur|für|auf|aus|bei|nach|als|wie|ist|sind|the|a|of|and|to|with)$/i.test(z));

export function ausText(t: string): string {
  const zeilen = t.replace(/\r\n?/g, '\n').replace(/\t/g, ' ').split('\n').map((z) => z.trim());
  const aus: string[] = [''];
  let zuvor = '';
  for (const z of zeilen) {
    const vor = aus[aus.length - 1];
    if (!z) { if (vor) aus.push(''); zuvor = ''; continue; }
    // Aus einem PDF kommen Zeilen, keine Absätze: Satz läuft klein weiter, also verbinden
    if (vor && laeuftWeiter(zuvor, z)) aus[aus.length - 1] = /\p{Ll}-$/u.test(vor) && !/^(und|oder|bzw)\b/.test(z) ? vor.slice(0, -1) + z : `${vor} ${z}`;
    else if (vor) aus.push(z);
    else aus[aus.length - 1] = z;
    zuvor = z;
  }
  return aus.filter(Boolean).map(maskiere).join('\n\n');
}

const farbe = (c: string): string | undefined => {
  if (!c || /transparent|inherit|initial|auto|windowtext|currentcolor/i.test(c)) return undefined;
  const k = document.createElement('canvas').getContext('2d')!;
  k.fillStyle = '#000001'; k.fillStyle = c;
  const m = /^#([\da-f]{6})$/i.exec(k.fillStyle);
  return m && m[1] !== '000001' ? m[1].toUpperCase() : undefined;
};
const hellDunkel = (f: string) => [0, 2, 4].reduce((a, i) => a + parseInt(f.slice(i, i + 2), 16), 0) / 765;

function stilVon(e: HTMLElement, s: Stil): Stil {
  const n = { ...s }, t = e.tagName, c = e.style;
  if (/^(B|STRONG)$/.test(t)) n.fett = true;
  if (/^(I|EM)$/.test(t)) n.kursiv = true;
  if (/^(U|INS)$/.test(t)) n.unter = true;
  if (/^(S|STRIKE|DEL)$/.test(t)) n.durch = true;
  if (t === 'SUP') { n.hoch = true; delete n.tief; }
  if (t === 'SUB') { n.tief = true; delete n.hoch; }
  if (/^(CODE|TT|KBD)$/.test(t)) n.mono = true;
  if (/^(bold|[6-9]00)$/.test(c.fontWeight)) n.fett = true; else if (/^(normal|[34]00)$/.test(c.fontWeight)) delete n.fett;
  if (/italic|oblique/.test(c.fontStyle)) n.kursiv = true; else if (c.fontStyle === 'normal') delete n.kursiv;
  const strich = `${c.textDecoration} ${c.textDecorationLine}`;
  if (t !== 'A' && /underline/.test(strich)) n.unter = true;
  if (/line-through/.test(strich)) n.durch = true;
  if (c.verticalAlign === 'super') n.hoch = true; else if (c.verticalAlign === 'sub') n.tief = true;
  const f = farbe(c.color || e.getAttribute('color') || '');
  // Fast schwarz oder weiß ist keine gewollte Farbe
  if (f) { if (hellDunkel(f) > 0.2 && hellDunkel(f) < 0.93 && t !== 'A') n.farbe = f; else delete n.farbe; }
  const m = farbe(c.backgroundColor);
  if (m && /^(SPAN|MARK|FONT)$/.test(t)) { if (hellDunkel(m) < 0.96) n.marker = m; else delete n.marker; } else if (t === 'MARK') n.marker = 'FFF200';
  return n;
}

const BLOCK = /^(P|DIV|H[1-6]|UL|OL|LI|TABLE|BLOCKQUOTE|PRE|SECTION|ARTICLE|HEADER|FOOTER|MAIN|HR|DL|DT|DD|FIGURE|BODY)$/;
interface Teil { art: 'absatz' | 'punkt' | 'fertig'; text: string; ebene: number; ueber?: number; nummer?: boolean }

export function ausHtml(html: string, freieMarke: (m: string) => string): string {
  const d = new DOMParser().parseFromString(html, 'text/html');
  const teile: Teil[] = [];
  const marken: string[] = [];
  const marke = () => { let m = freieMarke('tab:tabelle'); for (let i = 2; marken.includes(m); i++) m = freieMarke(`tab:tabelle-${i}`); marken.push(m); return m; };
  let zeile: Zeichen[] = [];
  const sammle = (n: Node, s: Stil, in1: Zeichen[]) => {
    for (const k of n.childNodes) {
      if (k.nodeType === 3) {
        for (const c of (k.nodeValue ?? '').replace(/[ \t\r\n]+/g, ' ').replace(/[\u200b\ufeff\u00ad]/g, '')) {
          if (c === ' ' && (!in1.length || in1[in1.length - 1].t === ' ')) continue;
          in1.push({ t: c === '\u00a0' ? '~' : maskiere(c), stil: c === ' ' || c === '\u00a0' ? { ...s, marker: s.marker } : s, von: 0, bis: 0 });
        }
      } else if (k instanceof Element || k.nodeType === 1) {
        const e = k as HTMLElement;
        if (/^(STYLE|SCRIPT|HEAD|META|TITLE|IMG|SVG|O:P)$/i.test(e.tagName) || /mso-list:\s*ignore/i.test(e.getAttribute('style') ?? '')) continue;
        if (e.tagName === 'BR') { if (in1.length) in1.push({ t: ' ', stil: {}, von: 0, bis: 0 }); continue; }
        if (e.tagName === 'A' && /^https?:/.test(e.getAttribute('href') ?? '') && e.textContent?.trim()) {
          const innen: Zeichen[] = []; sammle(e, {}, innen);
          in1.push({ t: `\\href{${e.getAttribute('href')!.replace(/[\\{}\s]/g, encodeURIComponent).replace(/[%#&]/g, '\\$&')}}{${schreib(innen).text.trim()}}`, stil: s, von: 0, bis: 0 });
        } else sammle(e, stilVon(e, s), in1);
      }
    }
  };
  const fertig = (x: Omit<Teil, 'text'>) => {
    while (zeile.length && /^[ ~]$/.test(zeile[zeile.length - 1].t)) zeile.pop();
    while (zeile.length && /^[ ~]$/.test(zeile[0].t)) zeile.shift();
    if (zeile.length) teile.push({ ...x, text: schreib(x.ueber ? zeile.map((z) => ({ ...z, stil: { ...z.stil, fett: undefined, farbe: undefined, unter: undefined } })) : zeile).text });
    zeile = [];
  };
  const geh = (n: Element, s: Stil, liste: { ebene: number; nummer: boolean } | undefined) => {
    for (const k of [...n.childNodes]) {
      const e = k as HTMLElement;
      if (k.nodeType !== 1 || !BLOCK.test(e.tagName)) {
        // Hülle ohne eigene Bedeutung, etwa <b> um ganze Absätze bei Google Docs
        if (k.nodeType === 1 && [...e.querySelectorAll('*')].some((x) => BLOCK.test(x.tagName))) { fertig(liste ? { art: 'punkt', ...liste } : { art: 'absatz', ebene: 0 }); geh(e, /docs-internal/.test(e.id) ? s : stilVon(e, s), liste); }
        else { const h = d.createElement('span'); h.append(k.cloneNode(true)); sammle(h, s, zeile); }
        continue;
      }
      const jetzt = liste ? { art: 'punkt' as const, ...liste } : { art: 'absatz' as const, ebene: 0 };
      if (!(liste && e.tagName === 'P' && !zeile.length)) fertig(jetzt);
      if (e.tagName === 'TABLE') {
        const reihen = [...e.querySelectorAll('tr')].filter((r) => r.closest('table') === e).map((r) => [...r.children].map((c) => { const z: Zeichen[] = []; sammle(c, {}, z); return schreib(z).text.trim().replace(/ {2,}/g, ' '); }));
        const breite = Math.max(0, ...reihen.map((r) => r.length));
        if (breite) {
          const alle = reihen.map((r) => [...r, ...Array<string>(breite - r.length).fill('')]);
          const zahl = (i: number) => alle.length > 1 && alle.slice(1).every((r) => /^[−+-]?\d[\d.,\s]*(\\%)?$/.test(r[i]));
          teile.push({ art: 'fertig', ebene: 0, text: schreibTabelle({ titel: '', marke: marke(), spalten: alle[0].map((_, i) => (zahl(i) ? 'r' : 'l')), zeilen: alle, kopf: '\\begin{table}[htbp]', stil: 'linien', farbe: '' }) });
        }
      } else if (/^[UO]L$/.test(e.tagName)) geh(e, s, { ebene: (liste?.ebene ?? 0) + 1, nummer: e.tagName === 'OL' });
      else {
        const u = /^H([1-6])$/.exec(e.tagName), mso = /mso-list:[^;]*level(\d)/i.exec(e.getAttribute('style') ?? '');
        const nummer = mso ? /^\s*\(?([\d]+|[a-z]|[ivx]+)[.)]/i.test(e.textContent ?? '') : false;
        const l = mso && !u ? { ebene: Math.min(3, Number(mso[1])), nummer } : liste;
        geh(e, u ? {} : stilVon(e, s), l);
        fertig(u ? { art: 'absatz', ebene: 0, ueber: Number(u[1]) } : l ? { art: 'punkt', ...l } : { art: 'absatz', ebene: 0 });
      }
    }
  };
  geh(d.body, {}, undefined);
  fertig({ art: 'absatz', ebene: 0 });

  // Die oberste eingefügte Überschrift wird zum Abschnitt, denn das Kapitel gibt es schon
  const oben = Math.min(...teile.map((t) => t.ueber ?? 9));
  const aus: string[] = [];
  for (let i = 0; i < teile.length;) {
    const t = teile[i];
    if (t.art !== 'punkt') { aus.push(t.ueber ? `\\${['section', 'subsection', 'subsubsection'][Math.min(2, t.ueber - oben)]}{${t.text}}` : t.text); i++; continue; }
    const zeilen: string[] = [], offen: string[] = [];
    for (; i < teile.length && teile[i].art === 'punkt'; i++) {
      const p = teile[i], tiefe = Math.min(p.ebene, offen.length + 1, 3);
      while (offen.length > tiefe) zeilen.push(`\\end{${offen.pop()}}`);
      while (offen.length < tiefe) { offen.push(p.nummer ? 'enumerate' : 'itemize'); zeilen.push(`\\begin{${offen[offen.length - 1]}}`); }
      zeilen.push(`\\item ${p.text}`);
    }
    while (offen.length) zeilen.push(`\\end{${offen.pop()}}`);
    aus.push(zeilen.join('\n'));
  }
  return aus.join('\n\n');
}
