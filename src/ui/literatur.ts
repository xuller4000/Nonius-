/** Literatur: Quellen links, Angaben und PDF rechts. Kern ist die Belegstelle. */
import type { Arbeit, Beleg } from '../arbeit';
import { ARTEN, FELDER, FELDER_JE_ART, fehlendeFelder, feldWert, jahr, kurz, liesBib, nachnamen, neuerSchluessel, titel, type Quelle } from '../literatur/bib';
import { ausDoi, ausIsbn, findeDoi, findeIsbn, isbnGueltig, sucheTitel } from '../literatur/metadaten';
import { blatt, feld, h, icon, knopf, melde, menue } from './h';
import { PdfAnsicht, seitenTexte } from './pdf';
import { passt } from './palette';

interface Volltext { texte: string[]; etiketten: string[] | null }

export class Literatur {
  readonly dom: HTMLElement;
  private liste = h('div', { class: 'quellen-liste' });
  private rechts = h('div', { class: 'quelle-rechts' });
  private such = h('input', { type: 'search', placeholder: 'Suchen, auch in den PDFs', class: 'suchfeld' });
  private wahl?: string;
  private pdf?: PdfAnsicht;
  private pdfVon?: string;
  volltext = new Map<string, Volltext>();
  /** vom Hauptfenster gesetzt: Zitat in den Text schreiben */
  beiZitat?: (schluessel: string, seite?: number) => void;

  constructor(private a: Arbeit) {
    this.dom = h('div', { class: 'ansicht literatur' },
      h('div', { class: 'spalte' }, h('div', { class: 'spalte-kopf' }, this.such, knopf({ zeichen: 'plus', titel: 'Quelle hinzufügen', an: () => this.neu() })), this.liste), this.rechts);
    this.such.addEventListener('input', () => this.zeichne());
    a.bei('quellen', () => this.zeichne());
    this.zeichne();
    this.leer();
    void this.ladeVolltexte();
  }

  // ---------- Volltext ----------
  private async ladeVolltexte() {
    for (const [s, q] of Object.entries(this.a.kopf.quellen)) if (q.pdf && !this.volltext.has(s)) await this.ladeVolltext(s, q.pdf).catch(() => undefined);
  }
  private async ladeVolltext(s: string, datei: string, daten?: Uint8Array): Promise<Volltext & { titel?: string }> {
    const ablage = `quellen/.text/${datei}.json`;
    if (!daten) {
      try { const v = JSON.parse(new TextDecoder().decode(await window.nonius.lies(ablage))) as Volltext; this.volltext.set(s, v); return v; } catch { /* noch nicht gelesen */ }
    }
    const r = await seitenTexte(daten ?? (await window.nonius.lies(`quellen/${datei}`)));
    const v = { texte: r.texte, etiketten: r.etiketten };
    this.volltext.set(s, v);
    await window.nonius.schreibe({ [ablage]: JSON.stringify(v) });
    return { ...v, titel: r.titel };
  }
  /** Gedruckte Seitenzahl zur PDF-Seite */
  gedruckt(s: string, pdfSeite: number): number {
    const versatz = this.a.kopf.quellen[s]?.versatz;
    if (versatz !== undefined) return pdfSeite - versatz;
    const e = Number(this.volltext.get(s)?.etiketten?.[pdfSeite - 1]);
    return Number.isInteger(e) && e > 0 ? e : pdfSeite;
  }
  private pdfSeite(s: string, gedruckt: number): number {
    const n = this.volltext.get(s)?.texte.length ?? this.pdf?.anzahl ?? 0;
    for (let i = 1; i <= n; i++) if (this.gedruckt(s, i) === gedruckt) return i;
    return Math.max(1, Math.min(gedruckt + (this.a.kopf.quellen[s]?.versatz ?? 0), n || gedruckt));
  }
  fundstellen(q: string, max = 12): { schluessel: string; pdfSeite: number; seite: number; vor: string; treffer: string; nach: string }[] {
    if (q.length < 3) return [];
    const aus = [];
    const re = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'gi');
    for (const [s, v] of this.volltext) {
      let n = 0;
      for (let i = 0; i < v.texte.length && n < 5; i++) {
        re.lastIndex = 0;
        const m = re.exec(v.texte[i]);
        if (!m) continue;
        n++;
        const t = v.texte[i];
        aus.push({ schluessel: s, pdfSeite: i + 1, seite: this.gedruckt(s, i + 1), vor: t.slice(Math.max(0, m.index - 45), m.index), treffer: m[0], nach: t.slice(m.index + m[0].length, m.index + m[0].length + 70) });
        if (aus.length >= max) return aus;
      }
    }
    return aus;
  }

  // ---------- Liste ----------
  private zitiert(s: string) {
    let n = 0;
    for (const t of this.a.texte.values()) { for (const m of t.matchAll(/\\cite(?:\[[^\]]*\])?\{([^}]*)\}/g)) if (m[1].split(',').some((x) => x.trim() === s)) n++; for (const m of t.matchAll(/@([\p{L}\d:._/-]*[\p{L}\d])/gu)) if (m[1] === s) n++; }
    return n;
  }
  zeichne() {
    const q = this.such.value.trim();
    const treffer = this.a.quellen.filter((x) => !q || passt(q, x.schluessel, ...Object.values(x.felder)));
    const stellen = this.fundstellen(q, 30);
    this.liste.replaceChildren(
      ...treffer.sort((x, y) => kurz(x).localeCompare(kurz(y), 'de')).map((x) => {
        const fehlt = fehlendeFelder(x), n = this.zitiert(x.schluessel);
        return h('button', { type: 'button', class: 'quelle', 'aria-current': String(x.schluessel === this.wahl), onclick: () => this.zeige(x.schluessel), oncontextmenu: (e: MouseEvent) => { e.preventDefault(); this.kontext(e, x); } },
          h('b', {}, kurz(x)), h('span', {}, titel(x)),
          h('small', {}, this.a.kopf.quellen[x.schluessel]?.pdf ? icon('pdf', 13) : undefined, n ? `${n}× zitiert` : 'nicht zitiert', fehlt.length ? h('em', {}, ` · ${fehlt.join(', ')} fehlt`) : undefined));
      }),
      ...(stellen.length ? [h('div', { class: 'gruppe' }, 'In den PDFs'), ...stellen.map((s) => h('button', { type: 'button', class: 'quelle stelle', onclick: () => void this.zeigeStelle(s.schluessel, s.pdfSeite, s.treffer) },
        h('b', {}, `${this.name(s.schluessel)}, S. ${s.seite}`), h('span', {}, `… ${s.vor}`, h('mark', {}, s.treffer), `${s.nach} …`)))] : []),
      ...(!treffer.length && !stellen.length ? [h('p', { class: 'nichts' }, this.a.quellen.length ? 'Nichts gefunden.' : 'Noch keine Quellen. Zieh ein PDF hierher oder klick auf +.')] : []));
  }
  private name(s: string) { const q = this.a.quellen.find((x) => x.schluessel === s); return q ? kurz(q) : s; }
  private kontext(e: MouseEvent, q: Quelle) {
    menue({ x: e.clientX, y: e.clientY }, [
      { text: 'Im Text zitieren', zeichen: 'zitat', an: () => this.beiZitat?.(q.schluessel) }, { text: 'Bearbeiten …', an: () => this.bearbeite(q, false) }, '-',
      { text: 'Quelle löschen', zeichen: 'papierkorb', rot: true, an: () => void this.loesche(q) }]);
  }
  private async loesche(q: Quelle) {
    const n = this.zitiert(q.schluessel);
    if ((await window.nonius.frage({ frage: `„${kurz(q)}“ löschen?`, detail: n ? `Die Quelle ist ${n}× zitiert. Diese Zitate zeigen danach ins Leere.` : 'Ein zugehöriges PDF kommt in den Papierkorb.', knoepfe: ['Löschen', 'Abbrechen'] })) !== 0) return;
    const pdf = this.a.kopf.quellen[q.schluessel]?.pdf;
    this.a.quellen = this.a.quellen.filter((x) => x !== q);
    this.a.belege = this.a.belege.filter((b) => b.schluessel !== q.schluessel);
    delete this.a.kopf.quellen[q.schluessel];
    this.volltext.delete(q.schluessel);
    if (pdf) await window.nonius.loesche(`quellen/${pdf}`);
    if (this.wahl === q.schluessel) { this.wahl = undefined; this.leer(); }
    this.a.quellenGeaendert();
  }

  // ---------- Rechte Seite ----------
  private leer() {
    this.pdfVon = undefined;
    this.rechts.replaceChildren(h('div', { class: 'leer-hinweis' }, icon('buch', 46), h('h2', {}, 'Literatur'), h('p', {}, 'Zieh ein PDF ins Fenster. Nonius liest DOI oder ISBN und füllt die Angaben aus.'), h('div', { class: 'reihe' }, knopf({ text: 'Quelle hinzufügen', art: 'haupt', an: () => this.neu() }), knopf({ text: 'PDF wählen …', an: () => void this.waehlePdf() }), knopf({ text: 'BibTeX importieren …', an: () => void this.waehleBib() }))));
  }
  zeige(s: string) { void this.zeigeStelle(s); }
  async zeigeStelle(s: string, pdfSeite?: number, text?: string) {
    const q = this.a.quellen.find((x) => x.schluessel === s);
    if (!q) return;
    this.wahl = s;
    this.zeichne();
    const datei = this.a.kopf.quellen[s]?.pdf;
    const belege = this.a.belege.filter((b) => b.schluessel === s).sort((x, y) => x.seite - y.seite);
    const fehlt = fehlendeFelder(q);
    const kopf = h('header', { class: 'quelle-kopf' },
      h('div', {}, h('h2', {}, titel(q)), h('p', {}, [nachnamen(q).join(', '), q.felder.organization, q.felder.publisher, q.felder.journaltitle, jahr(q)].filter(Boolean).join(' · ')), fehlt.length ? h('p', { class: 'warnt' }, icon('warnung', 14), `Fehlt: ${fehlt.join(', ')}`) : undefined),
      h('div', { class: 'reihe' }, knopf({ text: 'Zitieren', zeichen: 'zitat', art: 'haupt', an: () => this.beiZitat?.(s) }), knopf({ text: 'Bearbeiten', an: () => this.bearbeite(q, false) }),
        q.felder.doi || q.felder.url ? knopf({ zeichen: 'teilen', titel: 'Im Browser öffnen', an: () => void window.nonius.aussen(q.felder.url || `https://doi.org/${q.felder.doi}`) }) : undefined));
    const streifen = belege.length ? h('div', { class: 'belege' }, belege.map((b) => h('button', { type: 'button', title: b.text, onclick: () => void this.zeigeStelle(s, b.seite, b.text) }, h('b', {}, `S. ${this.gedruckt(s, b.seite)}`), b.text.slice(0, 60)))) : undefined;
    if (!datei) {
      this.pdfVon = undefined;
      this.rechts.replaceChildren(kopf, h('div', { class: 'leer-hinweis' }, icon('pdf', 42), h('p', {}, 'Zu dieser Quelle liegt kein PDF vor. Mit PDF merkt sich Nonius die genaue Belegstelle.'), knopf({ text: 'PDF hinzufügen …', an: () => void this.waehlePdf(q) })));
      return;
    }
    if (this.pdfVon !== s) {
      this.pdf = new PdfAnsicht(h('p', {}, 'PDF wird geladen …'), [h('button', { type: 'button', class: 'wort', title: 'Gedruckte Seitenzahl anpassen', onclick: () => this.versatz(s) }, 'Seitenzahl')]);
      this.pdf.beiAuswahl = (t, seite, r) => this.auswahl(s, t, seite, r);
      this.pdfVon = s;
      this.rechts.replaceChildren(kopf, ...(streifen ? [streifen] : []), this.pdf.dom);
      try { await this.pdf.lade(await window.nonius.lies(`quellen/${datei}`)); } catch { melde('Das PDF lässt sich nicht öffnen.', 'schlecht'); return; }
    } else { this.rechts.querySelector('.quelle-kopf')?.replaceWith(kopf); this.rechts.querySelector('.belege')?.remove(); if (streifen) kopf.after(streifen); }
    if (pdfSeite) this.pdf?.hebeHervor(pdfSeite, text ?? '');
  }
  /** Sprung vom Zitat im Text zur Belegstelle */
  oeffneZitat(s: string, seite?: number) {
    const b = this.a.belege.findLast((x) => x.schluessel === s && (!seite || this.gedruckt(s, x.seite) === seite));
    void this.zeigeStelle(s, seite ? (b?.seite ?? this.pdfSeite(s, seite)) : undefined, seite ? b?.text : undefined);
  }
  merkeBeleg(s: string, pdfSeite: number, text: string): Beleg {
    const da = this.a.belege.find((x) => x.schluessel === s && x.seite === pdfSeite && x.text === text);
    if (da) return da;
    const b = { id: crypto.randomUUID().slice(0, 8), schluessel: s, seite: pdfSeite, text: text.slice(0, 600) };
    this.a.belege.push(b);
    this.a.quellenGeaendert();
    return b;
  }
  private auswahl(s: string, text: string, pdfSeite: number, r: DOMRect) {
    document.querySelector('.auswahl-knopf')?.remove();
    const weg = (e: Event) => { if (!b.contains(e.target as Node)) { b.remove(); document.removeEventListener('mousedown', weg, true); } };
    const zu = () => { b.remove(); document.removeEventListener('mousedown', weg, true); getSelection()?.empty(); };
    const b = h('div', { class: 'auswahl-knopf' },
      h('button', { type: 'button', onclick: () => { zu(); this.merkeBeleg(s, pdfSeite, text); this.beiZitat?.(s, this.gedruckt(s, pdfSeite)); } }, icon('zitat', 16), `Zitieren, S. ${this.gedruckt(s, pdfSeite)}`),
      h('button', { type: 'button', onclick: () => { zu(); this.merkeBeleg(s, pdfSeite, text); void this.zeigeStelle(s); melde('Belegstelle gemerkt', 'gut'); } }, 'Merken'));
    document.body.append(b);
    b.style.left = `${Math.max(8, Math.min(r.left + r.width / 2 - b.offsetWidth / 2, innerWidth - b.offsetWidth - 8))}px`;
    b.style.top = `${Math.max(60, r.top - b.offsetHeight - 8)}px`;
    document.addEventListener('mousedown', weg, true);
  }
  private versatz(s: string) {
    const jetzt = Number(this.pdf?.dom.querySelector('.pdf-seite')?.textContent?.split('/')[0]) || 1;
    const f = feld('Gedruckte Seitenzahl auf der sichtbaren Seite', String(this.gedruckt(s, jetzt)), { art: 'number', breit: true });
    blatt('Seitenzahl anpassen', [h('p', {}, `Du siehst gerade Seite ${jetzt} der PDF-Datei. Welche Zahl steht gedruckt darauf? Danach stimmen alle Zitate aus dieser Quelle.`), f], [
      { text: 'Abbrechen' }, { text: 'Übernehmen', art: 'haupt', an: () => { const v = Number(f.querySelector('input')!.value); if (!Number.isInteger(v)) return false; this.a.kopf.quellen[s] = { ...this.a.kopf.quellen[s], versatz: jetzt - v }; this.a.quellenGeaendert(); void this.zeigeStelle(s); return true; } }]);
  }

  // ---------- Anlegen ----------
  neu(start = '') {
    const ein = h('input', { type: 'text', placeholder: 'DOI, ISBN, Link oder Titel', class: 'gross' });
    ein.value = start;
    const aus = h('div', { class: 'treffer-liste' });
    let nr = 0;
    const suche = async () => {
      const t = ein.value.trim();
      if (!t) return false;
      const n = ++nr;
      aus.replaceChildren(h('p', { class: 'nichts' }, 'Suche läuft …'));
      const hole = window.nonius.hole;
      try {
        const doi = findeDoi(t);
        const isbn = isbnGueltig(t.replace(/[-\s]/g, '').toUpperCase()) ? t.replace(/[-\s]/g, '').toUpperCase() : findeIsbn(t);
        let r: Quelle[];
        if (doi) r = [await ausDoi(doi, hole)].filter((x): x is Quelle => !!x);
        else if (isbn) r = [await ausIsbn(isbn, hole)].filter((x): x is Quelle => !!x);
        else if (/^https?:\/\//.test(t)) r = [{ schluessel: '', art: 'online', felder: { url: t, urldate: new Date().toLocaleDateString('sv') } }];
        else r = await sucheTitel(t, hole);
        if (n !== nr) return false;
        if ((doi || isbn || /^https?:/.test(t)) && r[0]) { zu(); this.bearbeite(r[0], true); return false; }
        aus.replaceChildren(...(r.length ? r.map((q) => h('button', { type: 'button', class: 'quelle', onclick: () => { zu(); this.bearbeite(q, true); } }, h('b', {}, kurz(q)), h('span', {}, titel(q)), h('small', {}, [ARTEN.find(([a]) => a === q.art)?.[1], q.felder.journaltitle ?? q.felder.publisher].filter(Boolean).join(' · '))))
          : [h('p', { class: 'nichts' }, 'Nichts gefunden. Leg den Eintrag von Hand an.')]));
      } catch (e) { if (n === nr) aus.replaceChildren(h('p', { class: 'nichts' }, `${/ausgelastet/.test(String(e)) ? 'Der Suchdienst ist gerade ausgelastet, probier es gleich noch einmal.' : 'Keine Verbindung.'} Du kannst den Eintrag auch von Hand anlegen.`)); }
      return false;
    };
    const zu = blatt('Quelle hinzufügen', [ein, aus, h('div', { class: 'reihe' }, h('button', { type: 'button', class: 'knopf', onclick: () => { zu(); void this.waehlePdf(); } }, 'PDF wählen …'), h('button', { type: 'button', class: 'knopf', onclick: () => { zu(); this.bearbeite({ schluessel: '', art: 'manual', felder: {} }, true); } }, 'Norm'), h('button', { type: 'button', class: 'knopf', onclick: () => { zu(); this.bearbeite({ schluessel: '', art: 'book', felder: {} }, true); } }, 'Von Hand'))],
      [{ text: 'Schließen' }, { text: 'Suchen', art: 'haupt', an: suche }]);
    if (start) void suche();
  }
  bearbeite(q: Quelle, neu: boolean, pdf?: { name: string; daten: Uint8Array; volltext?: Volltext }) {
    const f = { ...q.felder };
    for (const [alt, n] of [['year', 'date'], ['journal', 'journaltitle'], ['address', 'location'], ['school', 'institution']]) if (f[alt] && !f[n]) { f[n] = f[alt]; delete f[alt]; }
    let art = q.art;
    const felder = h('div', { class: 'felder' });
    const male = () => felder.replaceChildren(...(FELDER_JE_ART[art] ?? FELDER_JE_ART.misc).map((n) => feld(FELDER[n][0], f[n] ?? (n === 'number' ? feldWert(q, n) : ''), { platz: FELDER[n][1], breit: ['title', 'author', 'url', 'booktitle'].includes(n), an: (v) => { f[n] = v.trim(); } })));
    const wahl = h('select', { onchange: () => { art = wahl.value; male(); } }, ARTEN.map(([v, t]) => h('option', { value: v, selected: v === art }, t)));
    if (!ARTEN.some(([v]) => v === art)) wahl.append(h('option', { value: art, selected: true }, art));
    male();
    blatt(neu ? 'Neue Quelle' : 'Quelle bearbeiten', [h('label', { class: 'feld ganz' }, h('span', {}, 'Art'), wahl), felder], [{ text: 'Abbrechen' }, { text: neu ? 'Hinzufügen' : 'Sichern', art: 'haupt', an: async () => {
      if (!f.title) { melde('Ein Titel muss sein.', 'schlecht'); return false; }
      const n: Quelle = { schluessel: q.schluessel, art, felder: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) };
      if (neu) {
        const da = this.a.quellen.find((x) => (n.felder.doi && x.felder.doi?.toLowerCase() === n.felder.doi.toLowerCase()) || (n.felder.isbn && x.felder.isbn?.replace(/-/g, '') === n.felder.isbn.replace(/-/g, '')));
        if (da && !pdf) { melde(`Diese Quelle ist schon da: ${kurz(da)}`); void this.zeigeStelle(da.schluessel); return true; }
        n.schluessel = neuerSchluessel(n, this.a.quellen);
        this.a.quellen.push(n);
      } else this.a.quellen[this.a.quellen.indexOf(q)] = n;
      if (pdf) await this.haengePdfAn(n, pdf);
      this.a.quellenGeaendert();
      if (neu || this.wahl === n.schluessel) { this.pdfVon = undefined; void this.zeigeStelle(n.schluessel); }
      return true;
    } }], true);
  }
  private async haengePdfAn(q: Quelle, pdf: { daten: Uint8Array; volltext?: Volltext }) {
    const name = await this.a.legeAb('quellen', `${kurz(q)} ${titel(q)}`.slice(0, 70).replace(/[./]/g, ' ').trim() + '.pdf', pdf.daten);
    this.a.kopf.quellen[q.schluessel] = { ...this.a.kopf.quellen[q.schluessel], pdf: name };
    await this.ladeVolltext(q.schluessel, name, pdf.daten).catch(() => melde('Der Text dieses PDFs lässt sich nicht lesen, die Volltextsuche findet darin nichts.'));
  }
  private async waehlePdf(q?: Quelle) { for (const d of await window.nonius.waehle('pdf')) await this.nimmPdf(d.name, d.daten, q); }
  private async waehleBib() { for (const d of await window.nonius.waehle('bib')) this.nimmBib(new TextDecoder().decode(d.daten)); }
  nimmBib(t: string) {
    const neu = liesBib(t).filter((x) => !this.a.quellen.some((y) => y.schluessel === x.schluessel));
    this.a.quellen.push(...neu);
    this.a.quellenGeaendert();
    melde(`${neu.length} ${neu.length === 1 ? 'Quelle' : 'Quellen'} übernommen`, 'gut');
  }
  async nimmPdf(name: string, daten: Uint8Array, q?: Quelle) {
    if (q) { await this.haengePdfAn(q, { daten }); this.a.quellenGeaendert(); this.pdfVon = undefined; void this.zeigeStelle(q.schluessel); return; }
    melde('PDF wird gelesen …');
    let v: Awaited<ReturnType<typeof seitenTexte>>;
    try { v = await seitenTexte(daten); } catch { melde('Diese PDF-Datei lässt sich nicht lesen.', 'schlecht'); return; }
    const vorn = v.texte.slice(0, 5).join(' ');
    const doi = findeDoi(vorn), isbn = findeIsbn(vorn);
    let r: Quelle | undefined;
    if (doi) r = await ausDoi(doi, window.nonius.hole).catch(() => undefined);
    if (!r && isbn) r = await ausIsbn(isbn, window.nonius.hole).catch(() => undefined);
    const norm = /\b((?:DIN|VDI|VDE|FKM|ISO|EN|DVS)(?:[ /-](?:EN|ISO|IEC|VDE))*[ -]?\d{2,5}(?:-\d+)?)\b/.exec(`${name.replace(/[_]/g, ' ')} ${v.texte[0].slice(0, 400)}`)?.[1];
    // Unsichere Angaben nur als Vorschlag im Formular, nie ungefragt übernehmen
    r ??= norm ? { schluessel: '', art: 'manual', felder: { number: norm, title: v.titel } } : { schluessel: '', art: 'misc', felder: { title: v.titel || name.replace(/\.pdf$/i, ''), ...(doi ? { doi } : {}), ...(isbn ? { isbn } : {}) } };
    document.querySelector('.meldung')?.remove();
    this.bearbeite(r, true, { name, daten, volltext: v });
  }
}
