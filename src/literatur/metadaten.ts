/** Holt Angaben zu DOI, ISBN oder Titel. Es wird nichts geraten: fehlt etwas, bleibt das Feld leer. */
import type { Quelle } from './bib';

export type Holer = (url: string, accept?: string) => Promise<{ status: number; text: string }>;

/** Crossref erlaubt eine Anfrage je Sekunde. Bei Andrang kurz warten und noch zweimal fragen. */
const geduldig = (hole: Holer, pause = 1300): Holer => async (url, accept) => {
  for (let i = 0; ; i++) {
    const r = await hole(url, accept);
    if (r.status !== 429 && r.status < 500) return r;
    if (i === 2) throw new Error('ausgelastet');
    await new Promise((f) => setTimeout(f, pause * (i + 1)));
  }
};

export const findeDoi = (t: string) => /\b10\.\d{4,9}\/[^\s"<>{}|\\^`[\]]+/.exec(t)?.[0].replace(/[).,;:]+$/, '');
export function findeIsbn(t: string): string | undefined {
  for (const m of t.matchAll(/(?:ISBN(?:-1[03])?:?\s*)?((?:97[89][-\s]?)?(?:\d[-\s]?){9}[\dXx])\b/g)) {
    const z = m[1].replace(/[-\s]/g, '').toUpperCase();
    // Zehnstellige Zahlen gibt es viele, die zählen nur mit dem Wort ISBN davor oder allein stehend
    if (isbnGueltig(z) && (z.length === 13 || /^ISBN/.test(m[0]) || m[0] === t.trim())) return z;
  }
  return undefined;
}
export function isbnGueltig(z: string): boolean {
  if (/^97[89]\d{10}$/.test(z)) return [...z].reduce((s, c, i) => s + +c * (i % 2 ? 3 : 1), 0) % 10 === 0;
  if (/^\d{9}[\dX]$/.test(z)) return [...z].reduce((s, c, i) => s + (c === 'X' ? 10 : +c) * (10 - i), 0) % 11 === 0;
  return false;
}

interface Csl {
  type?: string; title?: string | string[]; subtitle?: string | string[]; author?: { family?: string; given?: string; literal?: string; name?: string }[]; editor?: Csl['author'];
  'container-title'?: string | string[]; publisher?: string; 'publisher-place'?: string; volume?: string; issue?: string; page?: string; DOI?: string; ISBN?: string | string[]; URL?: string; edition?: string | number;
  issued?: { 'date-parts'?: (number | null)[][] };
}
const eins = (x?: string | string[]) => (Array.isArray(x) ? x[0] : x) ?? '';
const sauber = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().replace(/([&%#$_])/g, '\\$1');
const personen = (a?: Csl['author']) => (a ?? []).map((p) => (p.family ? [p.family, p.given].filter(Boolean).join(', ') : `{${p.literal ?? p.name ?? ''}}`)).filter((x) => x !== '{}').join(' and ');

export function ausCsl(c: Csl): Quelle {
  const art = { 'journal-article': 'article', 'article-journal': 'article', book: 'book', monograph: 'book', 'edited-book': 'book', 'book-chapter': 'incollection', chapter: 'incollection', 'proceedings-article': 'inproceedings', 'paper-conference': 'inproceedings', dissertation: 'thesis', thesis: 'thesis', report: 'techreport', standard: 'manual' }[c.type ?? ''] ?? 'misc';
  const d = (c.issued?.['date-parts']?.[0] ?? []).filter((x) => x);
  const f: Record<string, string> = {
    author: personen(c.author), editor: c.author?.length ? '' : personen(c.editor), title: sauber(eins(c.title)), subtitle: sauber(eins(c.subtitle)),
    [art === 'article' ? 'journaltitle' : 'booktitle']: art === 'book' ? '' : sauber(eins(c['container-title'])),
    publisher: art === 'article' ? '' : sauber(c.publisher ?? ''), location: art === 'article' ? '' : sauber(c['publisher-place'] ?? ''), volume: c.volume ?? '', number: c.issue ?? '',
    pages: (c.page ?? '').replace(/\s*[-–]+\s*/, '--'), edition: String(c.edition ?? '').replace(/\D.*$/, ''), date: d.map((x, i) => String(x).padStart(i ? 2 : 4, '0')).slice(0, art === 'article' ? 2 : 1).join('-'),
    isbn: art === 'book' ? eins(c.ISBN) : '', doi: c.DOI ?? '',
  };
  return { schluessel: '', art, felder: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) };
}

export async function ausDoi(doi: string, hole: Holer): Promise<Quelle | undefined> {
  const r = await geduldig(hole)(`https://doi.org/${encodeURI(doi)}`, 'application/vnd.citationstyles.csl+json');
  if (r.status !== 200) return undefined;
  const q = ausCsl(JSON.parse(r.text) as Csl);
  q.felder.doi ??= doi;
  return q.felder.title ? q : undefined;
}

export async function ausIsbn(isbn: string, hole: Holer): Promise<Quelle | undefined> {
  const r = await hole(`https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&maximumRecords=1&recordSchema=MARC21-xml&query=${encodeURIComponent(`isbn=${isbn}`)}`).catch(() => undefined);
  const q = r?.status === 200 ? ausMarc(r.text) : undefined;
  if (q) { q.felder.isbn = isbn; return q; }
  const o = await hole(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&jscmd=data&format=json`).catch(() => undefined);
  if (o?.status !== 200) return undefined;
  const b = (JSON.parse(o.text) as Record<string, { title?: string; subtitle?: string; authors?: { name: string }[]; publishers?: { name: string }[]; publish_date?: string; publish_places?: { name: string }[] }>)[`ISBN:${isbn}`];
  if (!b?.title) return undefined;
  const f = { author: (b.authors ?? []).map((a) => a.name).join(' and '), title: sauber(b.title), subtitle: sauber(b.subtitle ?? ''), publisher: sauber(b.publishers?.[0]?.name ?? ''), location: b.publish_places?.[0]?.name ?? '', date: /\d{4}/.exec(b.publish_date ?? '')?.[0] ?? '', isbn };
  return { schluessel: '', art: 'book', felder: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) };
}

/** MARC21 der Deutschen Nationalbibliothek */
export function ausMarc(xml: string): Quelle | undefined {
  const felder = [...xml.matchAll(/<(?:\w+:)?datafield[^>]*tag="(\d+)"[^>]*>([\s\S]*?)<\/(?:\w+:)?datafield>/g)].map((m) => ({
    nr: m[1], teile: [...m[2].matchAll(/<(?:\w+:)?subfield code="(.)">([\s\S]*?)<\/(?:\w+:)?subfield>/g)].map((s) => [s[1], entziffere(s[2])] as const),
  }));
  const t = (nr: string, c: string) => felder.find((f) => f.nr === nr && f.teile.some(([k]) => k === c))?.teile.find(([k]) => k === c)?.[1] ?? '';
  const titel = t('245', 'a');
  if (!titel) return undefined;
  const rolle = (r: string[]) => felder.filter((f) => ['100', '700'].includes(f.nr) && (f.teile.some(([k, v]) => k === '4' && r.includes(v)) || (r.includes('aut') && f.nr === '100' && !f.teile.some(([k]) => k === '4'))))
    .map((f) => f.teile.find(([k]) => k === 'a')?.[1] ?? '').filter(Boolean).join(' and ');
  const rein = (s: string) => sauber(s.replace(/[\u0098\u009c]/g, '').replace(/\s*[/:;,]$/, ''));
  const verlag = felder.some((f) => f.nr === '264') ? '264' : '260';
  const f = { author: rolle(['aut']), editor: rolle(['aut']) ? '' : rolle(['edt', 'hrsg']), title: rein(titel), subtitle: rein(t('245', 'b')), edition: /\d+/.exec(t('250', 'a'))?.[0] ?? '', publisher: rein(t(verlag, 'b')), location: rein(t(verlag, 'a')), date: /\d{4}/.exec(t(verlag, 'c'))?.[0] ?? '' };
  return { schluessel: '', art: 'book', felder: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) };
}
const entziffere = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, x: string) => String.fromCodePoint(parseInt(x, 16))).replace(/&#(\d+);/g, (_, x: string) => String.fromCodePoint(+x)).replace(/&amp;/g, '&').normalize('NFC');

export async function sucheTitel(t: string, hole: Holer, pause?: number): Promise<Quelle[]> {
  const r = await geduldig(hole, pause)(`https://api.crossref.org/works?rows=6&query.bibliographic=${encodeURIComponent(t)}`);
  if (r.status !== 200) return [];
  const items = (JSON.parse(r.text) as { message: { items: Csl[] } }).message.items;
  return items.map(ausCsl).filter((q) => q.felder.title);
}
