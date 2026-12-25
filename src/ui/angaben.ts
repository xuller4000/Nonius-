/** Alles, was zur Arbeit gehört und nicht im Text steht: Titelseite, Bestandteile, Quellen, Abkürzungen, Erklärung */
import type { Arbeit } from '../arbeit';
import type { Angaben } from '../dokument/vorlage';
import { klartext } from '../editor/zeichen';
import { blatt, feld, h, icon, knopf, schalter, segmente } from './h';

/** Findet Abkürzungen, die im Text eingeführt werden, etwa „Finite-Elemente-Methode (FEM)“ */
export function findeAbkuerzungen(texte: Iterable<string>): { kurz: string; lang: string }[] {
  const aus = new Map<string, string>();
  for (const roh of texte) for (const z of roh.replace(/%<rechnung>[\s\S]*?%<\/rechnung>/g, '').split('\n')) {
    const t = klartext(z);
    for (const m of t.matchAll(/((?:[\p{L}\d-]+ ){0,5}[\p{L}\d-]+) \(([\p{Lu}][\p{L}\d-]{1,9})\)/gu)) {
      const kurz = m[2];
      if ((kurz.match(/\p{Lu}/gu) ?? []).length < 2 || aus.has(kurz)) continue;
      // Rückwärts so viele Wörter nehmen, bis der erste Buchstabe passt
      const w = m[1].split(' ');
      let n = w.length - 1;
      while (n >= 0 && w[n][0].toLowerCase() !== kurz[0].toLowerCase()) n--;
      if (n >= 0) aus.set(kurz, w.slice(n).join(' '));
    }
  }
  return [...aus].map(([kurz, lang]) => ({ kurz, lang }));
}

export type Reiter = 'titel' | 'teile' | 'quellen' | 'abk' | 'erkl';
export function angabenblatt(a: Arbeit, reiter: Reiter = 'titel') {
  const n: Angaben = structuredClone(a.kopf.angaben);
  const inhalt = h('div', { class: 'gest-inhalt' });
  const zeile = (name: string, ...e: Node[]) => h('div', { class: 'gest-zeile' }, h('span', {}, name), h('div', {}, ...e));
  const f = (name: string, k: keyof Angaben, platz = '', breit = false, mehrzeilig = false) => feld(name, String(n[k]), { platz, breit, mehrzeilig, an: (v) => { (n[k] as string) = v; } });
  const s = (name: string, k: { [K in keyof Angaben]: Angaben[K] extends boolean ? K : never }[keyof Angaben]) => schalter(name, n[k], (v) => { n[k] = v; });
  const logo = () => zeile('Logo', ...(n.logo ? [h('span', { class: 'neben' }, n.logo), knopf({ text: 'Entfernen', an: () => { n.logo = ''; bau(); } })] : []), knopf({ text: n.logo ? 'Ersetzen …' : 'Bild wählen …', an: async () => {
    const [d] = await window.nonius.waehle('bild');
    if (d) { n.logo = await a.legeAb('bilder', d.name, d.daten); bau(); }
  } }));
  const abk = () => {
    const liste = h('div', { class: 'abk-liste' });
    const vorschlag = findeAbkuerzungen(a.texte.values()).filter((x) => !n.abkuerzungen.some((y) => y.kurz.trim() === x.kurz));
    n.abkuerzungen.forEach((x, i) => {
      const e = (k: 'kurz' | 'lang', platz: string) => { const q = h('input', { type: 'text', placeholder: platz, 'aria-label': platz }); q.value = x[k]; q.addEventListener('input', () => { x[k] = q.value; }); return q; };
      liste.append(e('kurz', 'FEM'), e('lang', 'Finite-Elemente-Methode'), h('button', { type: 'button', title: 'Entfernen', class: 'blank', onclick: () => { n.abkuerzungen.splice(i, 1); bau(); } }, icon('papierkorb', 16)));
    });
    return [liste, h('div', { class: 'abk-fuss' }, knopf({ text: 'Abkürzung', zeichen: 'plus', an: () => { n.abkuerzungen.push({ kurz: '', lang: '' }); bau(); [...liste.parentElement!.querySelectorAll<HTMLElement>('.abk-liste input')].at(-2)?.focus(); } }),
      ...(vorschlag.length ? [knopf({ text: `${vorschlag.length} aus dem Text übernehmen`, zeichen: 'text', an: () => { n.abkuerzungen.push(...vorschlag); bau(); } })] : [])),
    h('p', { class: 'tipp' }, vorschlag.length ? `Gefunden: ${vorschlag.slice(0, 5).map((x) => x.kurz).join(', ')}${vorschlag.length > 5 ? ' …' : ''}` : 'Führst du im Text eine Abkürzung ein, etwa „Finite-Elemente-Methode (FEM)“, schlägt Nonius sie hier vor. Sortiert wird von selbst.')];
  };
  const bau = () => {
    const teile: Record<Reiter, () => Node[]> = {
      titel: () => [h('div', { class: 'felder' },
        f('Titel', 'titel', '', true), f('Untertitel', 'untertitel', '', true), f('Art der Arbeit', 'art'), f('Abgabe', 'abgabe', '15. Juli 2027'), f('Name', 'autor'), f('Matrikelnummer', 'matrikel'), f('Studiengang', 'studiengang'), f('Fakultät', 'fakultaet'), f('Hochschule', 'hochschule'), f('Unternehmen', 'firma'), f('Prüfer oder Prüferin', 'pruefer'), f('Betreuung', 'betreuer')),
      logo(), zeile('Ausrichtung', segmente([['l', 'Links'], ['m', 'Zentriert']], n.titelMitte ? 'm' : 'l', (x) => { n.titelMitte = x === 'm'; }))],
      teile: () => [s('Abbildungsverzeichnis', 'abbildungen'), s('Tabellenverzeichnis', 'tabellen'), s('Formelzeichen aus den Rechnungen', 'formelzeichen'), s('Sperrvermerk', 'sperrvermerk'), s('Eidesstattliche Erklärung', 'erklaerung')],
      quellen: () => [
        zeile('Zitat im Text', segmente([['numerisch', '[1]'], ['kuerzel', '[Wit21]'], ['autorjahr', 'Wittel 2021'], ['fussnote', 'Fußnote']], n.zitierstil, (v) => { if (v !== n.zitierstil) n.sortierung = v === 'numerisch' ? 'zitat' : 'name'; n.zitierstil = v; bau(); })),
        ...(n.zitierstil === 'autorjahr' ? [zeile('Klammern', segmente([['rund', '(Wittel 2021)'], ['eckig', '[Wittel 2021]']], n.zitatKlammer, (v) => { n.zitatKlammer = v; }))] : []),
        zeile('Reihenfolge', segmente([['zitat', 'Wie zitiert'], ['name', 'Nach Name'], ['jahr', 'Nach Jahr']], n.sortierung, (v) => { n.sortierung = v; })),
        zeile('Überschrift', (() => { const e = h('input', { type: 'text', class: 'lang', placeholder: 'Literatur' }); e.value = n.literaturTitel; e.addEventListener('input', () => { n.literaturTitel = e.value; }); return e; })()),
        s('Vornamen ausschreiben', 'vornamen'), s('Internetquellen getrennt aufführen', 'internetGetrennt'), s('Seiten nennen, auf denen zitiert wird', 'rueckverweise')],
      abk,
      erkl: () => [f('Eigener Wortlaut', 'erklaerungText', 'Leer lassen für den üblichen Text. Viele Hochschulen geben einen eigenen Wortlaut vor, den kannst du hier einsetzen.', true, true), f('Verwendete Hilfsmittel', 'hilfsmittel', 'Zum Beispiel KI-Werkzeuge und wofür du sie benutzt hast', true, true), s('Erklärung in die Arbeit aufnehmen', 'erklaerung')],
    };
    inhalt.replaceChildren(...teile[reiter]());
  };
  bau();
  blatt('Angaben zur Arbeit', [h('div', { class: 'angaben' }, segmente([['titel', 'Titelseite'], ['teile', 'Bestandteile'], ['quellen', 'Quellen'], ['abk', 'Abkürzungen'], ['erkl', 'Erklärung']], reiter, (x) => { reiter = x; bau(); }), inhalt)],
    [{ text: 'Abbrechen' }, { text: 'Übernehmen', art: 'haupt', an: () => { n.abkuerzungen = n.abkuerzungen.filter((x) => x.kurz.trim() || x.lang.trim()); a.kopf.angaben = n; a.angabenGeaendert(); } }], true);
}

const MONATE = ['jan', 'feb', 'mär', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dez'];
/** Tage bis zu einem Datum wie „15. Juli 2027“, „15.07.2027“ oder „2027-07-15“ */
export function tageBis(t: string, von = new Date()): number | undefined {
  let m = /(\d{4})-(\d\d)-(\d\d)/.exec(t), d: Date | undefined;
  if (m) d = new Date(+m[1], +m[2] - 1, +m[3]);
  else if ((m = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/.exec(t))) d = new Date(+m[3], +m[2] - 1, +m[1]);
  else if ((m = /(\d{1,2})\.?\s*([a-zä]{3})[a-z]*\.?\s*(\d{4})/i.exec(t)) && MONATE.includes(m[2].toLowerCase())) d = new Date(+m[3], MONATE.indexOf(m[2].toLowerCase()), +m[1]);
  return d && Math.round((d.getTime() - new Date(von.getFullYear(), von.getMonth(), von.getDate()).getTime()) / 864e5);
}
