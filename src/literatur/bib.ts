/** BibTeX lesen und schreiben. Unveränderte Einträge bleiben Zeichen für Zeichen erhalten. */
export interface Quelle { schluessel: string; art: string; felder: Record<string, string>; roh?: string }

export const ARTEN: [string, string][] = [
  ['book', 'Buch'], ['article', 'Zeitschriftenartikel'], ['manual', 'Norm oder Richtlinie'], ['inproceedings', 'Tagungsbeitrag'], ['incollection', 'Buchkapitel'],
  ['thesis', 'Abschlussarbeit'], ['techreport', 'Bericht'], ['online', 'Webseite'], ['misc', 'Sonstiges'],
];
export const FELDER: Record<string, [string, string]> = {
  author: ['Autoren', 'Nachname, Vorname and Nachname, Vorname'], editor: ['Herausgeber', ''], title: ['Titel', ''], subtitle: ['Untertitel', ''], organization: ['Herausgeber der Norm', 'DIN, VDI, FKM …'],
  number: ['Nummer', 'DIN EN 10025-2'], date: ['Datum', '2019-10'], journaltitle: ['Zeitschrift', ''], volume: ['Band', ''], issue: ['Heft', ''], pages: ['Seiten', '12--18'],
  booktitle: ['In', 'Titel des Sammelbands'], publisher: ['Verlag', ''], location: ['Ort', ''], edition: ['Auflage', '3'], institution: ['Hochschule oder Institut', ''], type: ['Art', 'Dissertation'],
  isbn: ['ISBN', ''], doi: ['DOI', ''], url: ['Adresse', 'https://'], urldate: ['Abgerufen am', '2026-01-31'],
};
export const FELDER_JE_ART: Record<string, string[]> = {
  book: ['author', 'title', 'subtitle', 'edition', 'publisher', 'location', 'date', 'isbn', 'doi'],
  article: ['author', 'title', 'journaltitle', 'volume', 'number', 'pages', 'date', 'doi'],
  manual: ['number', 'title', 'organization', 'date'], inproceedings: ['author', 'title', 'booktitle', 'publisher', 'pages', 'date', 'doi'],
  incollection: ['author', 'title', 'booktitle', 'editor', 'publisher', 'location', 'pages', 'date', 'doi'],
  thesis: ['author', 'title', 'type', 'institution', 'date', 'url'], techreport: ['author', 'title', 'type', 'institution', 'number', 'date', 'url'],
  online: ['author', 'title', 'organization', 'date', 'url', 'urldate'], misc: ['author', 'title', 'organization', 'date', 'url', 'urldate'],
};
const PFLICHT: Record<string, string[]> = {
  book: ['author', 'title', 'publisher', 'date'], article: ['author', 'title', 'journaltitle', 'date'], manual: ['number', 'title', 'date'], inproceedings: ['author', 'title', 'booktitle', 'date'],
  incollection: ['author', 'title', 'booktitle', 'date'], thesis: ['author', 'title', 'institution', 'date'], techreport: ['author', 'title', 'institution', 'date'], online: ['title', 'url', 'urldate'], misc: ['title'],
};
const ALIAS: Record<string, string> = { year: 'date', journal: 'journaltitle', address: 'location', school: 'institution' };
export const feldWert = (q: Quelle, f: string): string => {
  if (q.felder[f]) return q.felder[f];
  if (f === 'author' && q.felder.editor) return q.felder.editor;
  if (f === 'number' && q.art === 'manual') return /^((?:DIN|EN|ISO|VDI|VDE|IEC|FKM|DVS|ASTM)[\w ./-]*\d[\w-]*)/.exec(q.felder.title ?? '')?.[1] ?? '';
  const a = Object.entries(ALIAS).find(([, z]) => z === f)?.[0];
  return (a && q.felder[a]) || '';
};
/** Kurzbezeichnung der Normen, zum Beispiel DIN EN 10025-2 */
export const normNummern = (q: Quelle[]) => Object.fromEntries(q.filter((x) => x.art === 'manual' && !x.felder.author && feldWert(x, 'number') && !/[{}\\%#]/.test(x.schluessel)).map((x) => [x.schluessel, feldWert(x, 'number')]));
/** Zitate im Text: Klammern vor dem Schlüssel und die Schlüssel */
export const ZITAT = /\\(?:text)?cite((?:\[[^\]]*\])*)\{([^}]*)\}/g;
/** [vgl.][S.~3] in Zusatz davor und Stelle zerlegt */
export const zusatz = (k: string): { vor: string; stelle: string } => { const x = [...k.matchAll(/\[([^\]]*)\]/g)].map((m) => m[1]); return x.length > 1 ? { vor: x[0], stelle: x[1] } : { vor: '', stelle: x[0] ?? '' }; };
export const fehlendeFelder = (q: Quelle) => (PFLICHT[q.art] ?? ['title']).filter((f) => !feldWert(q, f)).map((f) => FELDER[f][0]);

export function liesBib(t: string): Quelle[] {
  const aus: Quelle[] = [];
  const re = /@(\w+)\s*\{\s*([^,\s}]+)\s*,/g;
  for (let m = re.exec(t); m; m = re.exec(t)) {
    if (/^(comment|string|preamble)$/i.test(m[1])) continue;
    let p = re.lastIndex;
    const felder: Record<string, string> = {};
    for (;;) {
      const f = /^[\s,]*([\w-]+)\s*=\s*/.exec(t.slice(p));
      if (!f) break;
      p += f[0].length;
      let w = '';
      if (t[p] === '{' || t[p] === '"') {
        const ende = t[p] === '{' ? '}' : '"';
        let tiefe = 0, i = p + 1;
        for (; i < t.length; i++) {
          if (t[i] === '\\') { i++; continue; }
          if (tiefe === 0 && t[i] === ende) break;
          if (t[i] === '{') tiefe++; else if (t[i] === '}') tiefe--;
        }
        w = t.slice(p + 1, i);
        p = i + 1;
      } else { const x = /^[^,}\s]+/.exec(t.slice(p)); w = x?.[0] ?? ''; p += Math.max(1, w.length); }
      felder[f[1].toLowerCase()] = w.replace(/\s+/g, ' ').trim();
    }
    const zu = t.indexOf('}', p);
    const ende = zu < 0 ? t.length : zu + 1;
    const art = { phdthesis: 'thesis', mastersthesis: 'thesis', conference: 'inproceedings', report: 'techreport' }[m[1].toLowerCase()] ?? m[1].toLowerCase();
    aus.push({ schluessel: m[2], art, felder, roh: t.slice(m.index, ende) });
    re.lastIndex = ende;
  }
  return aus;
}
export const schreibBib = (q: Quelle[]) => q.map((x) => x.roh ?? einBib(x)).join('\n\n') + '\n';
function einBib(q: Quelle): string {
  const felder = { ...q.felder };
  // Normnummer gehört im Verzeichnis vor den Titel
  if (q.art === 'manual' && felder.number) { if (!felder.title?.startsWith(felder.number)) felder.title = `${felder.number}: ${felder.title ?? ''}`; delete felder.number; }
  return `@${q.art}{${q.schluessel},\n${Object.entries(felder).filter(([, v]) => v).map(([k, v]) => `  ${k} = {${v}}`).join(',\n')}\n}`;
}

const tex = (s: string) => s.replace(/\\["'`^~]\{?(\w)\}?/g, '$1').replace(/[{}\\]/g, '').replace(/~/g, ' ').replace(/--/g, '–');
export const nachnamen = (q: Quelle) => (q.felder.author || q.felder.editor || '').split(/\s+and\s+/).filter(Boolean).map((n) => tex(n.includes(',') ? n.split(',')[0] : n.startsWith('{') ? n : n.split(' ').at(-1)!));
export const jahr = (q: Quelle) => /\d{4}/.exec(q.felder.date ?? q.felder.year ?? '')?.[0] ?? '';
export const titel = (q: Quelle) => tex(q.felder.title ?? q.schluessel);
export function kurz(q: Quelle): string {
  if (q.art === 'manual') return feldWert(q, 'number') || titel(q).split(':')[0].slice(0, 30);
  const n = nachnamen(q);
  const wer = n.length > 2 ? `${n[0]} u. a.` : n.join(' und ') || tex(q.felder.organization ?? '') || titel(q).slice(0, 24);
  return [wer, jahr(q)].filter(Boolean).join(' ');
}
export function neuerSchluessel(q: Quelle, vorhanden: Quelle[]): string {
  const roh = q.art === 'manual' ? feldWert(q, 'number') || titel(q) : (nachnamen(q)[0] ?? titel(q).split(' ')[0]) + jahr(q);
  const basis = roh.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 24) || 'quelle';
  let s = basis, i = 0;
  while (vorhanden.some((x) => x.schluessel === s)) s = basis + String.fromCharCode(97 + ++i);
  return s;
}
