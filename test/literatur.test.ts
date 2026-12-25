import { describe, expect, it } from 'vitest';
import { fehlendeFelder, kurz, liesBib, neuerSchluessel, schreibBib } from '../src/literatur/bib';
import { ausCsl, ausMarc, findeDoi, sucheTitel, findeIsbn, isbnGueltig } from '../src/literatur/metadaten';

describe('BibTeX', () => {
  const t = `@book{wittel, author = {Wittel, Herbert and M{\\"u}ller, A.}, title = "Roloff/Matek {M}aschinenelemente", year = 2021}\n\n@comment{x}\n\n@article{a1,\n  title={B},\n}\n`;
  it('liest geschweifte Klammern, Anführungszeichen und blanke Zahlen', () => {
    const q = liesBib(t);
    expect(q.map((x) => x.schluessel)).toEqual(['wittel', 'a1']);
    expect(q[0].felder).toMatchObject({ title: 'Roloff/Matek {M}aschinenelemente', year: '2021' });
    expect(kurz(q[0])).toBe('Wittel und Muller 2021');
    expect(fehlendeFelder(q[0])).toEqual(['Verlag']);
  });
  it('lässt Unverändertes stehen', () => expect(liesBib(schreibBib(liesBib(t)))[0].roh).toBe(liesBib(t)[0].roh));
  it('Norm', () => {
    const n = { schluessel: '', art: 'manual', felder: { number: 'DIN 743-1', title: 'Tragfähigkeitsberechnung von Wellen und Achsen', date: '2012-12' } };
    expect(neuerSchluessel(n, [])).toBe('din7431');
    const r = liesBib(schreibBib([{ ...n, schluessel: 'din7431' }]))[0];
    expect(r.felder.title).toMatch(/^DIN 743-1: Trag/);
    expect(kurz(r)).toBe('DIN 743-1');
    expect(fehlendeFelder(r)).toEqual([]);
  });
});
describe('Metadaten', () => {
  it('DOI und ISBN aus Fließtext', () => {
    expect(findeDoi('siehe https://doi.org/10.1007/978-3-658-34160-2.')).toBe('10.1007/978-3-658-34160-2');
    expect(findeIsbn('ISBN 978-3-16-148410-0')).toBe('9783161484100');
    expect(findeIsbn('Telefon 0123456789')).toBe(undefined);
    expect(isbnGueltig('080442957X')).toBe(true);
  });
  it('CSL', () => {
    const q = ausCsl({ type: 'article-journal', title: 'A <i>b</i> & c', author: [{ family: 'Neuber', given: 'H.' }], 'container-title': 'J. Appl. Mech.', page: '544-550', volume: '28', issue: '4', issued: { 'date-parts': [[1961, 12]] }, DOI: '10.1/x' });
    expect(q).toEqual({ schluessel: '', art: 'article', felder: { author: 'Neuber, H.', title: 'A b \\& c', journaltitle: 'J. Appl. Mech.', volume: '28', number: '4', pages: '544--550', date: '1961-12', doi: '10.1/x' } });
  });
  it('MARC21', () => {
    const x = '<datafield tag="100" ind1="1"><subfield code="a">Haibach, Erwin</subfield><subfield code="4">aut</subfield></datafield><datafield tag="245"><subfield code="a">Betriebsfestigkeit</subfield><subfield code="b">Verfahren und Daten zur Bauteilberechnung</subfield></datafield><datafield tag="250"><subfield code="a">3., korr. Aufl.</subfield></datafield><datafield tag="264"><subfield code="a">Berlin</subfield><subfield code="b">Springer</subfield><subfield code="c">[2006]</subfield></datafield>';
    expect(ausMarc(x)?.felder).toEqual({ author: 'Haibach, Erwin', title: 'Betriebsfestigkeit', subtitle: 'Verfahren und Daten zur Bauteilberechnung', edition: '3', publisher: 'Springer', location: 'Berlin', date: '2006' });
  });
});

describe('Titelsuche bei Andrang', () => {
  it('fragt noch einmal und gibt dann ehrlich auf', async () => {
    let n = 0;
    const gut = await sucheTitel('x', async () => (++n < 3 ? { status: 429, text: '' } : { status: 200, text: '{"message":{"items":[{"type":"book","title":["Wellen"]}]}}' }), 1);
    expect(gut[0].felder.title).toBe('Wellen');
    await expect(sucheTitel('x', async () => ({ status: 429, text: '' }), 1)).rejects.toThrow('ausgelastet');
  });
});
