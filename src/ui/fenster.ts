/** Hauptfenster: Titelleiste, Seitenleiste, Text, PDF */
import { redo, undo } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';
import { Arbeit, type Gemerkt } from '../arbeit';
import type { Teil } from '../dokument/vorlage';
import * as B from '../editor/befehle';
import { bilderNeu } from '../editor/darstellung';
import type { Seitenrufe } from '../editor/seiten';
import { formatiere, OHNE, schalteFormat, setzeAusrichtung } from '../editor/formatieren';
import { klartext } from '../editor/zeichen';
import { maskiere } from '../editor/einfuegen';
import type { Kontext } from '../editor/kontext';
import { kurz, titel } from '../literatur/bib';
import { asciiName, griechischAscii } from '../rechnen/baum';
import { wertAnzeige } from '../rechnen/satz';
import type { Einstellungen, SatzErgebnis } from '../fenster';
import { aufsatz, blatt, feld, h, icon, knopf, melde, menue, verzoegert } from './h';
import { Formatleiste } from './formatleiste';
import { angabenblatt, tageBis } from './angaben';
import { einstellungsblatt } from './einstellungen';
import { ersetzenblatt } from './ersetzen';
import { einsetzen, gestalteEditor, gestaltungsblatt, heute, Verzeichnis, type Werte } from './gestaltung';
import { Literatur } from './literatur';
import { Modelle } from './modelle';
import { palette, passt, type Treffer } from './palette';
import { PdfAnsicht } from './pdf';
import { Pruefen, type Befund } from './pruefen';
import { gitterwahl, Rechenleiste } from './rechenleiste';
import { Rolle } from './rolle';
import { Suchleiste } from './suchleiste';

const TEILE: Record<Teil, string> = { vorspann: 'Vorspann', haupt: 'Kapitel', anhang: 'Anhang' };

export async function fenster(app: HTMLElement) {
  const geladen = await Arbeit.lade();
  const a = geladen.arbeit;
  const m = a.kopf.gemerkt;
  let datei = a.kopf.kapitel.some((k) => k.datei === m.kapitel) ? m.kapitel! : a.kopf.kapitel[0].datei;
  const kapitel = () => a.indexVon(datei);

  // ---------- Gerüst ----------
  const titelText = h('b', {}, geladen.titel);
  const zustand = h('small', {}, geladen.entwurf ? 'Noch nicht gesichert' : 'Gesichert');
  const gliederung = h('nav', { class: 'gliederung', 'aria-label': 'Gliederung' });
  const blattDom = h('div', { class: 'schreibblatt' });
  const textAnsicht = h('div', { class: 'ansicht text' }, blattDom);
  const mitte = h('main', {}, textAnsicht);
  const woerter = h('button', { class: 'woerter', type: 'button', title: 'Umfang der Arbeit' });
  const blattwahl = h('div', { class: 'blattwahl segmente', role: 'group', 'aria-label': 'Ansicht des Textes' }, ...(['Seiten', 'Fortlaufend'] as const).map((t, i) => h('button', { type: 'button', title: i ? 'Ohne Seitengrenzen schreiben (⌥⌘L)' : 'Auf A4-Seiten schreiben (⌥⌘L)', onmousedown: (e: Event) => e.preventDefault(), onclick: () => { if (m.seiten !== !i) tu('seiten'); } }, t)));
  const fussleiste = h('div', { class: 'fussleiste' }, blattwahl, woerter);
  const teiler = h('div', { class: 'teiler', role: 'separator', 'aria-orientation': 'vertical' });
  const pdfSpalte = h('section', { class: 'pdf-spalte', 'aria-label': 'PDF' });

  const w = (zeichen: string, text: string, titel: string, b: string) => h('button', { class: 'werkzeug', type: 'button', title: titel, 'data-befehl': b, onmousedown: (e: Event) => e.preventDefault(), onclick: () => tu(b) }, h('span', { class: 'taste' }, icon(zeichen)), h('small', {}, text));
  const pdfKnopf = w('pdf', 'PDF', 'PDF daneben zeigen (⌥⌘P)', 'pdf');
  const leiste = h('header', { class: 'titelleiste' },
    h('div', { class: 'links' }, knopf({ zeichen: 'seitenleiste', titel: 'Seitenleiste ein- und ausblenden', art: 'blank', an: () => tu('seitenleiste') }), h('button', { class: 'dokument', type: 'button', title: 'Angaben zur Arbeit', onclick: () => tu('angaben') }, titelText, zustand)),
    h('div', { class: 'werkzeuge' }, 
      h('div', { class: 'gruppe' }, w('rechnung', 'Rechnung', 'Rechnung einfügen (⌘R)', 'rechnung'), w('formel', 'Formel', 'Formel einfügen', 'formel'), w('wert', 'Wert', 'Berechneten Wert in den Satz setzen', 'wert')),
      h('div', { class: 'gruppe' }, w('bild', 'Bild', 'Bild einfügen', 'bild'), w('tabelle', 'Tabelle', 'Tabelle einfügen (⌘T)', 'tabelle'), w('modell', '3D', 'STEP-Modell importieren', 'modell')),
      h('div', { class: 'gruppe' }, w('zitat', 'Zitat', 'Quelle zitieren (@)', 'zitat'), w('verweis', 'Verweis', 'Auf Bild, Tabelle oder Kapitel verweisen (#)', 'verweis'), w('einfuegen', 'Mehr', 'Fußnote, Link, Umbruch', 'mehr'))),
    h('div', { class: 'rechts' }, h('div', { class: 'gruppe' }, w('suche', 'Suche', 'Befehle, Kapitel und Text finden (⌘K)', 'palette'), pdfKnopf, h('button', { class: 'werkzeug', type: 'button', title: 'Sichern, exportieren, drucken', onclick: (e: Event) => menue((e.currentTarget as Element).querySelector('.taste')!, [
      { text: 'Als PDF exportieren …', zeichen: 'pdf', kuerzel: '⌘E', an: () => tu('export-pdf') }, { text: 'Als LaTeX für Overleaf …', zeichen: 'text', an: () => tu('export-latex') }, { text: 'Drucken über Vorschau …', kuerzel: '⌘P', an: () => tu('drucken') }, '-',
      { text: 'Sichern', kuerzel: '⌘S', an: () => tu('sichern') }, { text: 'Sichern unter …', kuerzel: '⇧⌘S', an: () => tu('sichern-unter') }, { text: 'Frühere Versionen …', an: () => tu('verlauf') }, '-',
      { text: 'Neue Arbeit', zeichen: 'neu', kuerzel: '⌘N', an: () => void window.nonius.befehl('neu') }, { text: 'Öffnen …', zeichen: 'ordner', kuerzel: '⌘O', an: () => void window.nonius.befehl('oeffnen') }]) }, h('span', { class: 'taste' }, icon('teilen')), h('small', {}, 'Export')))));
  leiste.addEventListener('dblclick', (e) => { if (e.target === leiste) void window.nonius.befehl('zoom'); });

  const ansichtKnopf = (id: Gemerkt['ansicht'], zeichen: string, t: string) => h('button', { type: 'button', class: 'nav', 'data-ansicht': id, onclick: () => ansicht(id) }, icon(zeichen, 18), h('span', {}, t), h('em'));
  const anfang = h('div', { class: 'nav-oben' }, h('button', { type: 'button', class: 'nav', onclick: () => tu('angaben') }, icon('titelseite', 18), h('span', {}, 'Titelseite')), ansichtKnopf('verzeichnis', 'inhalt', 'Inhaltsverzeichnis'));
  const seite = h('aside', { class: 'seitenleiste' }, anfang, gliederung, h('div', { class: 'nav-unten' }, ansichtKnopf('literatur', 'buch', 'Literatur'), ansichtKnopf('modelle', 'modell', '3D-Modelle'), ansichtKnopf('pruefen', 'haken', 'Prüfen')));
  const rumpf = h('div', { class: 'rumpf' }, seite, h('div', { class: 'arbeitsflaeche' }, leiste, h('div', { class: 'inhalt' }, mitte, teiler, pdfSpalte)));
  app.replaceChildren(rumpf);

  // ---------- Editor ----------
  const kon: Omit<Kontext, 'kapitel'> = {
    arbeit: a,
    zitatOeffnen: (s, n) => { ansicht('literatur'); literatur().oeffneZitat(s, n); },
    springe: (marke) => {
      const wm = /^wert:(\d+):(\d+)$/.exec(marke);
      const z = wm ? { kapitel: +wm[1], pos: +wm[2] } : a.ziele.find((x) => x.marke === marke);
      if (z) geheZu(z.kapitel, z.pos);
    },
    neuesBild: () => tu('bild'), tu: (b: string) => tu(b),
    frageText: (t: string, wert0: string, platz: string, wenn: (x: string) => void) => { const f = feld(t, wert0, { breit: true, platz }); blatt(t, [f], [{ text: 'Abbrechen' }, { text: 'Übernehmen', art: 'haupt', an: () => { const x = f.querySelector('input')!.value.trim(); setTimeout(() => wenn(x), 160); } }]); },
  };
  const ed = new Rolle(blattDom, a, {
    kontext: kon,
    editor: {
      cursor: (v) => cursor(v),
      zitat: (v, zeichen) => zitat(v, zeichen), verweis: (v, zeichen) => verweis(v, zeichen),
      dateien: (d) => void nimmDateien(d),
      freieMarke: (m) => freieMarke(m),
      suche: (weiter) => { if (weiter && suchleiste.offen) suchleiste.weiter(weiter); else suchleiste.oeffne(); },
    },
    seiten: (d) => seitenrufeVon(d),
    gewechselt: (d) => { datei = d; a.merke({ kapitel: d }); if (bereit) { zeigeSicht(); cursor(ed.view); } },
    sicht: () => { if (bereit) zeigeSicht(); },
    beiblatt: (n) => {
      const erstes = Math.min(...(letzter?.stellen ?? []).map((x) => x.seite)), l = ed.view && letzter ? letzter.stellen.filter((x) => a.kopf.kapitel.some((k) => k.teil === 'haupt' && x.datei === `kapitel/${k.datei}`)).map((x) => x.seite) : [];
      if (n < erstes && n === 1) return { titel: 'Titelseite. Doppelklick ändert die Angaben', an: () => tu('angaben') };
      if (n < Math.max(...l)) return { titel: 'Entsteht von selbst. Doppelklick öffnet die Verzeichnisse', an: () => ansicht('verzeichnis') };
      if (n === pdf.anzahl && a.kopf.angaben.erklaerung) return { titel: 'Erklärung. Doppelklick ändert den Wortlaut', an: () => angabenblatt(a, 'erkl') };
      return { titel: 'Entsteht aus deinen Quellen. Doppelklick öffnet die Literatur', an: () => ansicht('literatur') };
    },
  });
  let bereit = false;
  const suchleiste = new Suchleiste(a, ed, () => tu('ersetzen'));
  const rechenleiste = new Rechenleiste(() => ed.view, (c) => { const n = griechischAscii(c); return n && `\\${n}`; });
  const formatleiste = new Formatleiste(a, () => ed.view, (b) => tu(b));
  textAnsicht.prepend(formatleiste.dom);
  textAnsicht.append(rechenleiste.dom, fussleiste, suchleiste.dom);

  const cursor = (v: EditorView) => {
    const imBlock = !!B.blockAn(v);
    rechenleiste.zeige(imBlock ? 'rechnen' : B.inFormel(v) ? 'latex' : undefined);
    formatleiste.zeige();
    m.stellen[datei] = v.state.selection.main.head;
    merkeStelle();
    zeigeSicht();
  };
  const merkeStelle = verzoegert(() => a.merke({}), 1500);

  /** Kapitel und Seite, die zu sehen sind. Steht die Schreibmarke im Bild, gilt sie. */
  let sichtDatei = datei, sichtPos = 0;
  const zeigeSicht = () => {
    if (m.ansicht !== 'text') return;
    const s = ed.sicht();
    sichtPos = s.pos;
    if (s.datei !== sichtDatei) { sichtDatei = s.datei; zeichneGliederung(); } else markiereGliederung(s.pos);
    seitenText = m.seiten && s.seiten ? `Seite ${s.seite} von ${s.seiten} · ` : '';
    zeigeFuss();
  };
  const oeffneKapitel = (d: string, pos?: number) => {
    if (pos === undefined) ed.zumKapitel(d); else ed.springe(d, pos);
    zeigeSicht();
  };
  const geheZu = (k: number, pos: number) => { ansicht('text'); oeffneKapitel(a.kopf.kapitel[k].datei, pos); };

  // ---------- Ansichten ----------
  let lit: Literatur | undefined, mod: Modelle | undefined, pru: Pruefen | undefined;
  const literatur = () => {
    if (!lit) { lit = new Literatur(a); lit.beiZitat = (s, n) => { ansicht('text'); setzeZitat(s, n); }; }
    return lit;
  };
  const modelle = () => {
    if (!mod) {
      mod = new Modelle(a);
      mod.beiBild = (d, t) => { ansicht('text'); B.fuegeBlockEin(ed.view, B.bildTex(d, t, freieMarke(`abb:${d.replace(/\.\w+$/, '')}`), 0.6)); melde('Bild eingefügt. Eine neue Fassung des Modells aktualisiert es.', 'gut'); };
      mod.beiRechnung = (z) => { ansicht('text'); B.neueRechnung(ed.view, `${z}§`); };
    }
    return mod;
  };
  const verz = new Verzeichnis(a, (k, p) => geheZu(k, p), () => tu('gestaltung'), () => tu('abkuerzungen'));
  function ansicht(x: Gemerkt['ansicht']) {
    m.ansicht = x;
    a.merke({ ansicht: x });
    pru ??= new Pruefen(a, (b: Befund) => { if (b.quelle === '#angaben') tu('angaben'); else if (b.quelle) { ansicht('literatur'); literatur().zeige(b.quelle); } else geheZu(b.kapitel!, b.pos!); });
    const dom = x === 'text' ? textAnsicht : x === 'literatur' ? literatur().dom : x === 'modelle' ? modelle().dom : x === 'verzeichnis' ? verz.dom : pru.dom;
    if (x === 'verzeichnis') verz.zeichne();
    if (x === 'pruefen') pru.zeichne();
    if (mitte.firstElementChild !== dom) mitte.replaceChildren(dom);
    seite.querySelectorAll('[data-ansicht]').forEach((e) => e.setAttribute('aria-current', String((e as HTMLElement).dataset.ansicht === x)));
    rumpf.dataset.ansicht = x;
    if (x === 'text') { ed.view.requestMeasure(); ed.view.focus(); }
    zeichneGliederung();
  }

  // ---------- Gliederung ----------
  let gezogen: string | undefined;
  function zeichneGliederung() {
    const teile = (['vorspann', 'haupt', 'anhang'] as Teil[]).filter((t) => t === 'haupt' || a.kopf.kapitel.some((k) => k.teil === t));
    gliederung.replaceChildren(...teile.flatMap((t) => [
      h('div', { class: 'gl-kopf' }, h('span', {}, TEILE[t]), h('button', { type: 'button', title: t === 'haupt' ? 'Neues Kapitel' : `${TEILE[t]} ergänzen`, onclick: () => neuesKapitel(t) }, icon('plus', 14))),
      ...a.kopf.kapitel.map((k, i) => ({ k, i })).filter(({ k }) => k.teil === t).flatMap(({ k, i }) => {
        const g = a.gliederung.filter((x) => x.kapitel === i);
        const kopf = g.find((x) => x.ebene === 0);
        const an = k.datei === sichtDatei && m.ansicht === 'text';
        const e = h('button', { type: 'button', class: 'gl', draggable: true, 'aria-current': String(an), 'data-datei': k.datei, onclick: () => { ansicht('text'); oeffneKapitel(k.datei); ed.view.focus(); }, oncontextmenu: (ev: MouseEvent) => { ev.preventDefault(); kapitelMenue(ev, i); } }, h('i', {}, kopf?.nr ?? ''), h('span', {}, klartext(kopf?.titel ?? k.datei) || 'Ohne Titel'));
        e.addEventListener('dragstart', (ev) => { gezogen = k.datei; ev.dataTransfer!.effectAllowed = 'move'; ev.dataTransfer!.setData('text/x-nonius', k.datei); });
        e.addEventListener('dragover', (ev) => { if (!gezogen) return; ev.preventDefault(); const r = e.getBoundingClientRect(); e.dataset.ziel = ev.clientY > r.top + r.height / 2 ? 'nach' : 'vor'; });
        e.addEventListener('dragleave', () => delete e.dataset.ziel);
        e.addEventListener('drop', (ev) => { ev.preventDefault(); ev.stopPropagation(); const nach = e.dataset.ziel === 'nach'; if (gezogen && gezogen !== k.datei) a.verschiebe(gezogen, i + (nach ? 1 : 0), k.teil); gezogen = undefined; });
        e.addEventListener('dragend', () => { gezogen = undefined; });
        return [e, ...(an ? g.filter((x) => x.ebene === 1 || x.ebene === 2).map((x) => h('button', { type: 'button', class: `gl unter e${x.ebene}`, 'data-pos': x.pos, onclick: () => geheZu(i, x.pos + a.textVon(i).slice(x.pos).indexOf('{') + 1) }, h('i', {}, x.nr), h('span', {}, klartext(x.titel) || 'Ohne Titel'))) : [])];
      }),
    ]));
    markiereGliederung(sichtPos);
    seite.querySelector('.nav[data-ansicht=literatur] em')!.textContent = String(a.quellen.length || '');
    seite.querySelector('.nav[data-ansicht=modelle] em')!.textContent = String(a.kopf.modelle.length || '');
  }
  function markiereGliederung(pos: number) {
    const u = [...gliederung.querySelectorAll<HTMLElement>('.unter')];
    const akt = u.findLast((x) => Number(x.dataset.pos) <= pos);
    u.forEach((x) => x.classList.toggle('hier', x === akt));
  }
  function neuesKapitel(t: Teil = 'haupt') {
    const f = feld('Titel', '', { breit: true, platz: t === 'haupt' ? 'Stand der Technik' : t === 'anhang' ? 'Messprotokolle' : 'Abstract' });
    blatt(t === 'haupt' ? 'Neues Kapitel' : `${TEILE[t]} ergänzen`, [f], [{ text: 'Abbrechen' }, { text: 'Anlegen', art: 'haupt', an: () => { const n = f.querySelector('input')!.value.trim(); if (!n) return false; const d = a.neuesKapitel(n, t); ansicht('text'); oeffneKapitel(d, a.texte.get(d)!.length); return true; } }]);
  }
  function kapitelMenue(e: MouseEvent, i: number) {
    const k = a.kopf.kapitel[i];
    menue({ x: e.clientX, y: e.clientY }, [
      { text: 'Nach oben', aus: i === 0 || a.kopf.kapitel[i - 1].teil !== k.teil, an: () => a.verschiebe(k.datei, i - 1) }, { text: 'Nach unten', aus: i === a.kopf.kapitel.length - 1 || a.kopf.kapitel[i + 1].teil !== k.teil, an: () => a.verschiebe(k.datei, i + 2) }, '-',
      ...(Object.keys(TEILE) as Teil[]).map((t) => ({ text: `In ${t === 'haupt' ? 'den Hauptteil' : t === 'anhang' ? 'den Anhang' : 'den Vorspann'}`, gewaehlt: k.teil === t, an: () => { if (k.teil !== t) a.verschiebe(k.datei, t === 'vorspann' ? 0 : a.kopf.kapitel.length, t); } })), '-',
      { text: 'Kapitel löschen', zeichen: 'papierkorb', rot: true, aus: a.kopf.kapitel.length < 2, an: async () => {
        if ((await window.nonius.frage({ frage: 'Dieses Kapitel löschen?', detail: 'Der Text kommt in den Papierkorb.', knoepfe: ['Löschen', 'Abbrechen'] })) !== 0) return;
        if (datei === k.datei) { const n = a.kopf.kapitel[i ? i - 1 : 1].datei; oeffneKapitel(n); }
        await a.entferneKapitel(k.datei);
      } }]);
  }

  // ---------- Zitat, Verweis, Wert ----------
  const beimCursor = () => { const c = ed.view.coordsAtPos(ed.view.state.selection.main.head); return c ? { x: c.left, y: c.bottom, oben: c.top } : undefined; };
  function setzeZitat(s: string, seite?: number) {
    const v = ed.view;
    if (B.blockAn(v)) { B.fuegeEin(v, `@${s}${seite ? ` S. ${seite}` : ''}`); return; }
    const p = v.state.selection.main.head;
    const davor = v.state.sliceDoc(Math.max(0, p - 1), p);
    // Zitat gehört vor den Satzpunkt, nicht dahinter
    if (davor === '.') v.dispatch({ selection: { anchor: p - 1 } });
    const d2 = davor === '.' ? v.state.sliceDoc(p - 2, p - 1) : davor;
    B.fuegeEin(v, `${d2 && /\S/.test(d2) && !/[(„]/.test(d2) ? ' ' : ''}\\cite${seite ? `[S.~${seite}]` : ''}{${s}}`);
    if (davor === '.') v.dispatch({ selection: { anchor: v.state.selection.main.head + 1 } });
  }
  function zitat(v: EditorView, zeichen: boolean) {
    const l = literatur();
    palette({
      platz: 'Autor, Titel oder Wort aus einem PDF', leer: a.quellen.length ? 'Nichts gefunden' : 'Noch keine Quellen angelegt', bei: beimCursor(), zu: () => { if (zeichen) B.fuegeEin(v, '@'); else v.focus(); },
      suche: (q) => [
        ...a.quellen.filter((x) => !q || passt(q, x.schluessel, ...Object.values(x.felder))).slice(0, 8).map((x): Treffer => ({ titel: kurz(x), neben: titel(x), zeichen: 'buch', gruppe: 'Quellen', an: () => { setzeZitat(x.schluessel); melde('Zitat ohne Seite. Im PDF markieren setzt die genaue Stelle.', 'info', 'PDF öffnen', () => kon.zitatOeffnen(x.schluessel)); } })),
        ...l.fundstellen(q, 8).map((f): Treffer => ({ titel: '', html: h('span', {}, f.vor.slice(-34).replace(/^\S*\s/, ''), h('mark', {}, f.treffer), f.nach.slice(0, 40)), neben: `${kurz(a.quellen.find((x) => x.schluessel === f.schluessel)!)}, S. ${f.seite}`, zeichen: 'zitat', gruppe: 'Fundstellen in PDFs', an: () => { l.merkeBeleg(f.schluessel, f.pdfSeite, f.treffer); setzeZitat(f.schluessel, f.seite); } })),
        ...(q ? [{ titel: `„${q}“ als neue Quelle suchen …`, zeichen: 'plus', gruppe: 'Neu', an: () => { ansicht('literatur'); l.neu(q); } }] : []),
      ],
    });
  }
  function verweis(v: EditorView, zeichen: boolean) {
    const z = { Abbildung: 'bild', Tabelle: 'tabelle', Gleichung: 'formel' } as Record<string, string>;
    palette({ platz: 'Worauf verweisen?', leer: 'Kein Ziel gefunden', bei: beimCursor(), zu: () => { if (zeichen) B.fuegeEin(v, '\\#'); else v.focus(); },
      suche: (q) => [
        ...a.ziele.map((x): Treffer & { s: string } => ({ titel: `${x.art} ${x.nr}`, neben: klartext(x.titel), zeichen: z[x.art] ?? 'kapitel', s: `${x.art} ${x.nr} ${x.titel}`, an: () => B.fuegeEin(v, `\\autoref{${x.marke}}`) })),
        // Abschnitte ohne Marke bekommen beim Verweisen eine
        ...a.gliederung.filter((g) => g.nr && !a.ziele.some((x) => x.kapitel === g.kapitel && x.nr === g.nr && !z[x.art])).map((g): Treffer & { s: string } => ({ titel: `Abschnitt ${g.nr}`, neben: klartext(g.titel), zeichen: 'kapitel', s: `Abschnitt ${g.nr} ${g.titel}`, an: () => {
          const marke = freieMarke(`kap:${asciiName(g.titel.toLowerCase().replace(/[^\p{L}\d]+/gu, '-')).slice(0, 30)}`);
          const d = a.kopf.kapitel[g.kapitel].datei;
          const t = a.texte.get(d)!;
          const ende = t.indexOf('\n', g.pos) < 0 ? t.length : t.indexOf('\n', g.pos);
          B.fuegeEin(v, `\\autoref{${marke}}`);
          if (d === datei) { const p = v.state.doc.lineAt(g.pos + (g.pos > v.state.selection.main.head ? `\\autoref{${marke}}`.length : 0)).to; v.dispatch({ changes: { from: p, insert: `\n\\label{${marke}}` } }); } else { a.setzeText(d, `${t.slice(0, ende)}\n\\label{${marke}}${t.slice(ende)}`); }
        } })),
      ].filter((x) => !q || passt(q, x.s)) });
  }
  function wert(v: EditorView) {
    const k = kapitel(), p = v.state.selection.main.head;
    palette({ platz: 'Welcher Wert?', leer: 'Noch nichts berechnet', bei: beimCursor(), zu: () => v.focus(), suche: (q) => {
      const l = new Map<string, Treffer>();
      const alle = a.stand.definitionen;
      [...alle.filter((d) => d.kapitel > k || (d.kapitel === k && d.pos > p)), ...alle.filter((d) => d.kapitel < k || (d.kapitel === k && d.pos <= p))].forEach((d) => { if (d.eintrag.wert.art === 'zahl' && (!q || passt(q, d.name, asciiName(d.name), d.eintrag.beschreibung))) { l.delete(d.name); l.set(d.name, { titel: `${d.name} = ${wertAnzeige(d.eintrag.wert, d.eintrag.einheit, d.eintrag.text)}`, neben: d.eintrag.beschreibung, zeichen: 'rechnung', an: () => B.fuegeEin(v, `\\wert{${asciiName(d.name)}}`) }); } });
      return [...l.values()].reverse();
    } });
  }
  const freieMarke = (m0: string) => { let n = m0, i = 1; while (a.ziele.some((z) => z.marke === n)) n = `${m0}-${++i}`; return n; };

  function text1(titel2: string, name: string, wert0: string, wenn: (t: string) => void) {
    const f = feld(name, wert0, { breit: true, mehrzeilig: true });
    blatt(titel2, [f], [{ text: 'Abbrechen' }, { text: 'Einfügen', art: 'haupt', an: () => { const t = f.querySelector('textarea')!.value.trim().replace(/\s*\n\s*/g, ' '); if (!t) return false; setTimeout(() => wenn(/\\|\$/.test(t) ? t : t.replace(/[%&#_]/g, '\\$&')), 160); return true; } }]);
  }
  function link(v: EditorView) {
    const { from, to } = v.state.selection.main;
    let url = '', text = from === to ? '' : klartext(v.state.sliceDoc(from, to));
    blatt('Link einfügen', [feld('Adresse', '', { breit: true, platz: 'https://', an: (x) => { url = x.trim(); } }), feld('Text', text, { breit: true, platz: 'wie die Adresse', an: (x) => { text = x; } })], [{ text: 'Abbrechen' }, { text: 'Einfügen', art: 'haupt', an: () => {
      if (!url) return false;
      if (!/^[a-z]+:/i.test(url)) url = `https://${url}`;
      const e = (t: string) => t.replace(/[%&#_]/g, '\\$&');
      setTimeout(() => { v.dispatch({ changes: { from, to, insert: `\\href{${e(url).replace(/[{}\s]/g, '')}}{${e(text || url)}}` } }); v.focus(); }, 160);
      return true;
    } }]);
  }

  // ---------- Dateien ----------
  async function nimmDateien(ds: Iterable<File | { name: string; daten: Uint8Array }>) {
    for (const d of ds) {
      const daten = 'daten' in d ? d.daten : new Uint8Array(await d.arrayBuffer());
      const n = d.name || 'bild.png';
      if (/\.(png|jpe?g)$/i.test(n)) await fuegeBildEin(n, daten);
      else if (/\.(step|stp|iges|igs|brep)$/i.test(n)) { ansicht('modelle'); await modelle().nimm(n, daten); }
      else if (/\.pdf$/i.test(n)) {
        const w2 = m.ansicht === 'text' ? await window.nonius.frage({ frage: `Was ist „${n}“?`, knoepfe: ['Literaturquelle', 'Bild für den Text', 'Abbrechen'] }) : 0;
        if (w2 === 0) { ansicht('literatur'); await literatur().nimmPdf(n, daten); } else if (w2 === 1) await fuegeBildEin(n, daten);
      } else if (/\.bib$/i.test(n)) { ansicht('literatur'); literatur().nimmBib(new TextDecoder().decode(daten)); }
      else if (/\.(csv|txt)$/i.test(n)) { const x = await a.legeAb('daten', n.replace(/\.txt$/i, '.csv'), daten); ansicht('text'); const s = a.umfeld.csv!(x); if (!s) { melde('In dieser Datei stehen keine Zahlen.', 'schlecht'); continue; } const sauber = (t: string, i: number) => t.replace(/[^\p{L}\d_]+/gu, '_').replace(/^[\d_]+|_+$/g, '') || `s_${i + 1}`; B.neueRechnung(ed.view, `${s.kopf.map((k, i) => `${sauber(k, i)} := csv("${x}"; ${i + 1})`).join('\n')}${s.kopf.length > 1 ? `\ndiagramm(${sauber(s.kopf[0], 0)}; ${sauber(s.kopf[1], 1)})` : ''}§`); melde(`${x} mit ${s.spalten[0].length} Zeilen eingelesen`, 'gut'); }
      else melde(`Mit „${n}“ kann Nonius nichts anfangen.`, 'schlecht');
    }
  }
  async function fuegeBildEin(name: string, daten: Uint8Array) {
    const n = await a.legeAb('bilder', name === 'image.png' ? 'bild.png' : name, daten);
    bilderNeu();
    ansicht('text');
    B.fuegeBlockEin(ed.view, B.bildTex(n, '', freieMarke(`abb:${n.replace(/\.\w+$/, '')}`)));
  }
  // Dateien außerhalb des Textes fallen lassen
  document.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); rumpf.classList.add('ablage'); } });
  document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) rumpf.classList.remove('ablage'); });
  document.addEventListener('drop', (e) => { rumpf.classList.remove('ablage'); if (e.defaultPrevented) return; e.preventDefault(); if (e.dataTransfer?.files.length) void nimmDateien(e.dataTransfer.files); }, false);
  document.addEventListener('drop', () => rumpf.classList.remove('ablage'), true);

  // ---------- PDF ----------
  const pdf = new PdfAnsicht(h('div', {}, icon('pdf', 40), h('p', {}, 'Das PDF entsteht gerade.')));
  const satzStatus = h('div', { class: 'satz-status' });
  pdfSpalte.append(satzStatus, pdf.dom);
  let letzter: SatzErgebnis | undefined, gesetzterStand = -1, fassung = 0, setzt = false;
  pdf.beiDoppelklick = (s, y) => {
    const st = letzter?.stellen.filter((x) => x.seite === s).sort((p, q) => Math.abs(p.y - y) - Math.abs(q.y - y))[0];
    if (!st) return;
    const d = st.datei.replace('kapitel/', '');
    const z = a.zeilen.get(st.datei)?.[st.zeile - 1];
    if (!z || !a.texte.has(d)) return;
    geheZu(a.indexVon(d), zeilenStart(a.texte.get(d)!, z));
  };
  const zeilenStart = (t: string, z: number) => { let p = 0; for (let i = 1; i < z; i++) { const n = t.indexOf('\n', p); if (n < 0) break; p = n + 1; } return p; };
  const zeigeImPdf = () => {
    if (!letzter?.ok) return;
    const l = ed.view.state.doc.lineAt(ed.view.state.selection.main.head).number;
    const zeilen = a.zeilen.get(`kapitel/${datei}`) ?? [];
    const st = letzter.stellen.filter((x) => x.datei === `kapitel/${datei}`).map((x) => ({ x, d: Math.abs((zeilen[x.zeile - 1] ?? 1e9) - l) })).sort((p, q) => p.d - q.d || p.x.seite - q.x.seite || p.x.y - q.x.y)[0];
    if (st) pdf.geheZu(st.x.seite, st.x.y, true);
  };
  async function setze(sofort = false): Promise<boolean> {
    const f = fassung;
    if (!sofort && f === gesetzterStand) return !!letzter?.ok;
    setzt = true;
    satzStatus.replaceChildren(h('i', { class: 'dreher' }), 'PDF wird erzeugt …');
    satzStatus.className = 'satz-status da';
    await a.sichere();
    const r = await window.nonius.setze();
    if (r.abgeloest) return false;
    setzt = false;
    gesetzterStand = f;
    if (r.ok) {
      const erstes = !letzter?.ok;
      letzter = r;
      satzStatus.className = 'satz-status';
      a.merke({ satz: { toc: r.toc ?? '', marken: r.marken ?? {} } });
      verz.liesSeiten(r.toc ?? '');
      ed.auffrischen();
      if (m.seiten) ed.vermesse();
      await pdf.lade(r.pdf);
      if (r.stellen.length) ed.setzePdf(pdf, r.stellen);
      if (erstes) setTimeout(zeigeImPdf, 250);
      return true;
    }
    letzter = letzter ? { ...letzter, fehler: r.fehler } : undefined;
    satzStatus.className = 'satz-status da fehler';
    satzStatus.replaceChildren(h('div', {}, h('b', {}, icon('warnung', 15), 'Das PDF ließ sich nicht erzeugen'), ...r.fehler.slice(0, 4).map((x) => h('button', { type: 'button', onclick: () => { const d = x.datei.replace('kapitel/', ''); if (a.texte.has(d)) geheZu(a.indexVon(d), zeilenStart(a.texte.get(d)!, a.zeilen.get(x.datei)?.[x.zeile - 1] ?? 1)); } }, x.text, a.texte.has(x.datei.replace('kapitel/', '')) ? icon('rechts', 12) : undefined)), h('button', { type: 'button', class: 'mehr', onclick: () => blatt('Protokoll', [h('pre', {}, r.log.slice(-6000))], [{ text: 'Schließen', art: 'haupt' }], true) }, 'Protokoll zeigen')));
    return false;
  }
  /** Hält Seitenzahlen auf dem Blatt aktuell, auch wenn das PDF nicht zu sehen ist */
  const stillSetzen = verzoegert(() => { if (m.seiten && einst.stilles && !setzt) void setze(); }, 2500);
  const spaeterSetzen = verzoegert(() => { if (m.pdf) void setze(); }, 1800);
  function zeigePdf(an: boolean) {
    m.pdf = an;
    a.merke({ pdf: an });
    rumpf.classList.toggle('mit-pdf', an);
    pdfKnopf.setAttribute('aria-pressed', String(an));
    if (an) void setze().then((ok) => ok && setTimeout(zeigeImPdf, 100));
    ed.view.requestMeasure();
  }
  rumpf.style.setProperty('--pdf-breite', `${m.pdfBreite * 100}%`);
  teiler.addEventListener('pointerdown', (e) => {
    teiler.setPointerCapture(e.pointerId);
    const r = teiler.parentElement!.getBoundingClientRect();
    teiler.onpointermove = (x) => { m.pdfBreite = Math.max(0.22, Math.min(0.68, (r.right - x.clientX) / r.width)); rumpf.style.setProperty('--pdf-breite', `${m.pdfBreite * 100}%`); };
    teiler.onpointerup = () => { teiler.onpointermove = teiler.onpointerup = null; a.merke({ pdfBreite: m.pdfBreite }); };
  });

  // ---------- Blätter ----------
  async function verlauf() {
    const v = await window.nonius.verlauf();
    const GRUND: Record<string, string> = { PDF: 'PDF erzeugt', Sichern: 'Gesichert', Schliessen: 'Geschlossen', 'vor dem Zurueckholen': 'Vor dem Zurückholen' };
    const zu = blatt('Frühere Versionen', [v.length ? h('div', { class: 'treffer-liste' }, v.map((n) => { const x = /^(\S+) (\d+)-(\d+)-\d+ \w+ (.*)$/.exec(n); return h('button', { type: 'button', class: 'quelle', onclick: async () => { zu(); if ((await window.nonius.frage({ frage: 'Diese Version zurückholen?', detail: 'Dein jetziger Stand bleibt im Verlauf erhalten.', knoepfe: ['Zurückholen', 'Abbrechen'] })) === 0) { await a.sichere(); await window.nonius.verlaufHole(n); } } }, h('b', {}, x ? `${new Date(x[1]).toLocaleDateString('de', { weekday: 'long', day: 'numeric', month: 'long' })}, ${x[2]}:${x[3]}` : n), h('small', {}, x ? (GRUND[x[4]] ?? x[4]) : '')); })) : h('p', {}, 'Noch keine. Eine Version entsteht beim Sichern, beim Schließen und bei jedem PDF.')], [{ text: 'Schließen', art: 'haupt' }]);
  }
  function hilfe() {
    const z = (t: string, w2: string) => h('div', { class: 'hilfe-zeile' }, h('kbd', {}, t), h('span', {}, w2));
    blatt('Kurzanleitung', [
      h('h3', {}, 'Im Text'), z('@', 'Quelle zitieren, sucht auch in den PDFs'), z('#', 'Auf Kapitel, Bild, Tabelle oder Gleichung verweisen'), z('$', 'Formel im Satz'), z('⇧⌘W', 'Berechneten Wert einsetzen'), z('⌘K', 'Alles finden'), z('⇧↩', 'Neue Zeile im selben Absatz'),
      h('h3', {}, 'In Rechnungen'), z('F := 12 kN', 'Größe festlegen'), z('σ := F/A = MPa', 'Rechnen, hinter = steht die gewünschte Einheit'), z('"Zugkraft"', 'Bedeutung, erscheint im Formelzeichenverzeichnis'), z('@din10025 S. 12', 'Herkunft eines Wertes'), z('S >= 1,5', 'Nachweis'), z('f(x) := …', 'Eigene Funktion'), z('max(a; b)', 'Mehrere Angaben trennt der Strichpunkt'),
      h('p', { class: 'tipp' }, 'Dateien einfach ins Fenster ziehen: Bilder, PDFs, STEP, CSV und BibTeX.')], [{ text: 'Schließen', art: 'haupt' }], true);
  }
  function umfang() {
    const z = (t: string) => t.replace(/\\notiz\{(?:[^{}]|\{[^{}]*\})*\}/g, '').replace(/\\(?:textcolor\[HTML\]|markiert|groesse|schrift|href)\{[^}]*\}/g, '').replace(/%<rechnung>[\s\S]*?%<\/rechnung>/g, ' ').replace(/\\begin\{(figure|table|equation|align|gather)\*?\}[\s\S]*?\\end\{\1\*?\}/g, ' ').replace(/\\(?:(?:text)?cite|autoref|pageref|nameref|ref|eqref|label|wert)(?:\[[^\]]*\])*\{[^}]*\}/g, ' x ').replace(/\\[a-zA-Z]+\*?/g, ' ').replace(/[{}$\\]/g, ' ').match(/[\p{L}\d][\p{L}\d'’.-]*/gu)?.length ?? 0;
    return { alle: a.kopf.kapitel.reduce((s, _, i) => s + z(a.textVon(i)), 0), hier: z(a.texte.get(datei) ?? '') };
  }
  let woerterZahl = '';
  let seitenText = '';
  const zeigeFuss = () => { const t = seitenText + woerterZahl; if (woerter.textContent !== t) woerter.textContent = t; };
  const zeigeUmfang = () => { const n = umfang().alle; woerterZahl = `${n.toLocaleString('de')} Wörter${m.ziel ? ` · ${Math.min(100, Math.floor(n / m.ziel * 100))} %` : ''}`; zeigeFuss(); };

  // ---------- Seitenansicht ----------
  const ROEMISCH: [number, string][] = [[100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  const roemisch = (n: number) => ROEMISCH.reduce((t, [w, z]) => { while (n >= w) { t += z; n -= w; } return t; }, '');
  const ausRoemisch = (t: string) => { let n = 0, r = t.toUpperCase(); for (const [w, z] of ROEMISCH) while (r.startsWith(z)) { n += w; r = r.slice(z.length); } return n; };
  /** Seitenzahl aus dem letzten PDF, sonst nur dort, wo sie sicher ist */
  const seitenzahl = (d: string, n: number) => {
    const i = a.indexVon(d), kap = a.gliederung.find((x) => x.kapitel === i && x.ebene === 0);
    const s = kap && verz.seiten.get(`inhalt:${kap.nr || klartext(kap.titel).trim()}`);
    if (s) return /^\d+$/.test(s) ? String(Number(s) + n - 1) : roemisch(ausRoemisch(s) + n - 1);
    if (a.kopf.kapitel[i]?.teil !== 'haupt' || !a.kopf.gestaltung.hauptNeu) return '';
    const davor = a.kopf.kapitel.slice(0, i).filter((k) => k.teil === 'haupt').map((k) => ed.seitenVon(k.datei));
    return davor.length && (a.kopf.gestaltung.kapitelRechts || davor.includes(undefined)) ? '' : String(davor.reduce<number>((x, y) => x + y!, n));
  };
  const seitenrufeVon = (d: string): Seitenrufe => ({
    mass: () => { const g = a.kopf.gestaltung; return { mm: blattMm, oben: g.oben, unten: g.unten, links: g.links + g.bindung }; },
    bearbeite: () => tu('kopf-fuss'),
    beschriftung: (n, ende) => {
      const g = a.kopf.gestaltung, an = a.kopf.angaben, zahl = seitenzahl(d, n), i = a.indexVon(d), kap = a.gliederung.find((x) => x.kapitel === i && x.ebene === 0);
      const name = (x?: { nr: string; titel: string }) => (x ? `${x.nr ? `${x.nr}  ` : ''}${klartext(x.titel)}` : '');
      const w: Werte = { Seite: zahl || '…', Seiten: a.seiteVon('LastPage') ?? '…', Kapitel: name(kap), Abschnitt: name(a.gliederung.filter((x) => x.kapitel === i && x.ebene === 1 && x.pos < ende).at(-1)), Titel: an.titel, Name: an.autor, Art: an.art, Hochschule: an.hochschule, Unternehmen: an.firma, Matrikelnummer: an.matrikel, Abgabe: an.abgabe, Datum: heute() };
      // Auf geraden Seiten liegt innen rechts
      const gerade = g.zweiseitig && Number(zahl || n) % 2 === 0;
      const teil = (z: string[], fuss: boolean) => { const t = z.map((x) => (n > 1 || g.ersteSeite === 'voll' || (g.ersteSeite === 'fuss' && (fuss || x.includes('{Seite}'))) ? einsetzen(x, w) : '')); return gerade ? t.reverse() : t; };
      const kopf = teil(g.kopfzeile, false), fuss = teil(g.fusszeile, true);
      return { kopf, fuss, kopfLinie: g.kopfLinie && g.kopfzeile.some(Boolean) && (n > 1 || g.ersteSeite === 'voll'), fussLinie: g.fussLinie && g.fusszeile.some(Boolean) && (n > 1 || g.ersteSeite !== 'leer') };
    },
  });
  let blattMm = 3.78;
  /** Blattgröße: so groß wie eingestellt, höchstens so breit wie der Platz */
  const passeBlattAn = () => {
    const g = a.kopf.gestaltung, s = textAnsicht.style;
    if (!m.seiten) { for (const n of ['--schrift', '--text-zeile', '--mm', '--links', '--rechts', '--oben', '--unten']) s.removeProperty(n); return; }
    const breite = textAnsicht.clientWidth;
    if (!breite) return;
    const punkt = 96 / 72.27, k = Math.min(m.schrift / (g.groesse * punkt), (breite - 44) / (210 * 96 / 25.4)), kopfAb = Math.min(6, g.oben * 0.3);
    blattMm = Math.round(96 / 25.4 * k * 1000) / 1000;
    s.setProperty('--schrift', `${(g.groesse * punkt * k).toFixed(3)}px`);
    s.setProperty('--text-zeile', (({ 10: 1.2, 11: 1.242, 12: 1.213 } as Record<number, number>)[g.groesse] ?? 1.2) * g.zeile * 0.958 + '');
    s.setProperty('--mm', `${blattMm}px`);
    for (const n of ['links', 'rechts', 'oben', 'unten'] as const) s.setProperty(`--${n}`, `${(g[n] + (n === 'links' ? g.bindung : 0)) * blattMm}px`);
    s.setProperty('--kopf-groesse', `${(g.kopfGroesse * punkt * k).toFixed(2)}px`); s.setProperty('--kopf-stil', g.kopfKursiv ? 'italic' : 'normal'); s.setProperty('--kopf-abstand', `${kopfAb * blattMm}px`);
  };
  const stelleSeiten = () => {
    textAnsicht.classList.toggle('seiten', m.seiten);
    [...blattwahl.children].forEach((b, i) => b.setAttribute('aria-pressed', String(m.seiten === !i)));
    passeBlattAn();
    ed.seiten(m.seiten);
    if (bereit) zeigeSicht();
  };
  new ResizeObserver(() => { if (m.seiten) ed.beiGroesse(() => { passeBlattAn(); ed.vermesse(); ed.frischeBeiblaetter(); }); }).observe(textAnsicht);
  woerter.addEventListener('click', () => { const u = umfang(); menue(woerter, [{ ueber: 'Umfang' }, { text: `Dieses Kapitel: ${u.hier.toLocaleString('de')} Wörter` }, { text: `Ganze Arbeit: ${u.alle.toLocaleString('de')} Wörter` }, ...(pdf.anzahl ? [{ text: `PDF: ${pdf.anzahl} Seiten` }] : []), { text: `Heute: ${(u.alle - (m.tag?.start ?? u.alle)).toLocaleString('de', { signDisplay: 'exceptZero' })} Wörter` },
    ...(() => { const t = tageBis(a.kopf.angaben.abgabe); return t === undefined ? [] : [{ text: t > 1 ? `Noch ${t} Tage bis zur Abgabe` : t === 1 ? 'Morgen ist Abgabe' : t === 0 ? 'Heute ist Abgabe' : 'Abgabetermin ist vorbei', zeichen: 'verlauf' }]; })(),
    '-', { text: m.ziel ? `Ziel ändern (${m.ziel.toLocaleString('de')} Wörter) …` : 'Ziel festlegen …', an: () => kon.frageText('Wie viele Wörter soll die Arbeit haben?', String(m.ziel ?? ''), '12000', (x) => { const n = Number(x.replace(/\D/g, '')); a.merke({ ziel: n || undefined }); zeigeUmfang(); }) }]); });

  function alles() {
    const befehle: [string, string, string][] = [['Kopf- und Fußzeile …', 'titelseite', 'kopf-fuss'], ['Zitierweise …', 'buch', 'quellenstil'], ['Verweise und Beschriftungen …', 'verweis', 'verweisstil'], ['Abkürzungen …', 'text', 'abkuerzungen'], ['In der ganzen Arbeit ersetzen …', 'suche', 'ersetzen'], ['Notiz an dich …', 'text', 'notiz'], ['Seiten oder fortlaufend', 'titelseite', 'seiten'], ['Einstellungen …', 'gestaltung', 'einstellungen'], ['Rechnung einfügen', 'rechnung', 'rechnung'], ['Formel einfügen', 'formel', 'formel'], ['Bild einfügen …', 'bild', 'bild'], ['Tabelle einfügen', 'tabelle', 'tabelle'], ['STEP-Modell importieren …', 'modell', 'modell'], ['Zitat einfügen …', 'zitat', 'zitat'], ['Verweis einfügen …', 'verweis', 'verweis'], ['Wert einsetzen …', 'wert', 'wert'], ['Neues Kapitel …', 'plus', 'kapitel'], ['Als PDF exportieren …', 'pdf', 'export-pdf'], ['Als LaTeX exportieren …', 'text', 'export-latex'], ['Gestaltung …', 'gestaltung', 'gestaltung'], ['Inhaltsverzeichnis', 'inhalt', 'ansicht-verzeichnis'], ['Fußnote …', 'text', 'fussnote'], ['Link …', 'teilen', 'link'], ['Seitenumbruch', 'text', 'umbruch'], ['Formatierung löschen', 'radierer', 'ohne-format'], ['Angaben zur Arbeit …', 'info', 'angaben'], ['Prüfen vor der Abgabe', 'haken', 'ansicht-pruefen'], ['Frühere Versionen …', 'drehen', 'verlauf'], ['Kurzanleitung', 'info', 'hilfe']];
    palette({ platz: 'Befehl, Kapitel oder Textstelle', leer: 'Nichts gefunden', zu: () => ed.view.focus(), suche: (q) => {
      const t: Treffer[] = befehle.filter(([n]) => !q || passt(q, n)).slice(0, q ? 6 : 40).map(([n, z, b]) => ({ titel: n, zeichen: z, gruppe: 'Befehle', an: () => tu(b) }));
      if (!q) return t;
      const g: Treffer[] = a.gliederung.filter((x) => passt(q, x.titel, x.nr)).slice(0, 8).map((x) => ({ titel: `${x.nr} ${klartext(x.titel)}`.trim(), zeichen: 'kapitel', gruppe: 'Gliederung', an: () => geheZu(x.kapitel, x.pos) }));
      const s: Treffer[] = [];
      if (q.length > 2) a.kopf.kapitel.forEach((_, i) => { const text = a.textVon(i), klein = text.toLowerCase(), such = q.toLowerCase(); for (let p = klein.indexOf(such), n = 0; p >= 0 && n < 4; p = klein.indexOf(such, p + 1), n++) { const l = text.lastIndexOf('\n', p) + 1; s.push({ titel: '', html: h('span', {}, text.slice(Math.max(l, p - 30), p), h('mark', {}, text.slice(p, p + q.length)), text.slice(p + q.length, p + q.length + 50).split('\n')[0]), neben: a.gliederung.find((x) => x.kapitel === i && x.ebene === 0)?.titel, zeichen: 'text', gruppe: 'Im Text', an: () => geheZu(i, p) }); } });
      return [...g, ...t, ...s.slice(0, 12)];
    } });
  }

  // ---------- Befehle ----------
  const imText = (f: (v: EditorView) => void) => { if (m.ansicht !== 'text') ansicht('text'); f(ed.view); };
  function tu(b: string) {
    switch (b) {
      case 'jetzt-sichern': (document.activeElement as HTMLElement | null)?.blur(); void a.sichere().then(() => window.nonius.gesichert()); break;
      case 'sichern': void a.sichere().then(() => window.nonius.befehl('sichern')); break;
      case 'sichern-unter': void a.sichere().then(() => window.nonius.befehl('sichern-unter')); break;
      case 'einstellungen': void window.nonius.einstellungen().then((e) => einstellungsblatt(e, (x) => { Object.assign(e, x); void window.nonius.einstellungen(x); })); break;
      case 'fokus': case 'schreibmaschine': void window.nonius.einstellungen({ [b]: !einst[b] }); break;
      case 'ersetzen': ersetzenblatt(a, maskiere, (k, von, bis) => { ansicht('text'); ed.springe(a.kopf.kapitel[k].datei, von, { bis }); }, (texte) => {
        for (const [d, t] of texte) a.setzeText(d, t);
      }); break;
      case 'angaben': angabenblatt(a); break;
      case 'abkuerzungen': angabenblatt(a, 'abk'); break;
      case 'quellenstil': angabenblatt(a, 'quellen'); break;
      case 'kopf-fuss': gestaltungsblatt(a, 'kopf'); break;
      case 'verweisstil': gestaltungsblatt(a, 'bilder'); break;
      case 'verlauf': void verlauf(); break;
      case 'hilfe': hilfe(); break;
      case 'palette': alles(); break;
      case 'widerrufen': if (document.activeElement?.matches('input,textarea')) document.execCommand('undo'); else undo(ed.view); break;
      case 'wiederholen': if (document.activeElement?.matches('input,textarea')) document.execCommand('redo'); else redo(ed.view); break;
      case 'suchen': imText(() => suchleiste.oeffne()); break;
      case 'fett': imText((v) => { if (!B.blockAn(v)) schalteFormat(v, 'fett'); formatleiste.zeige(); }); break;
      case 'kursiv': imText((v) => { if (!B.blockAn(v)) schalteFormat(v, 'kursiv'); formatleiste.zeige(); }); break;
      case 'unter': case 'durch': case 'hoch': case 'tief': imText((v) => { if (!B.blockAn(v)) schalteFormat(v, b); formatleiste.zeige(); }); break;
      case 'ohne-format': imText((v) => { formatiere(v, OHNE); formatleiste.zeige(); }); break;
      case 'aus-links': imText((v) => setzeAusrichtung(v, 'flushleft')); break;
      case 'aus-mitte': imText((v) => setzeAusrichtung(v, 'center')); break;
      case 'aus-rechts': imText((v) => setzeAusrichtung(v, 'flushright')); break;
      case 'aus-block': imText((v) => setzeAusrichtung(v)); break;
      case 'seiten': m.seiten = !m.seiten; a.merke({}); if (m.ansicht !== 'text') ansicht('text'); stelleSeiten(); break;
      case 'gestaltung': gestaltungsblatt(a); break;
      case 'formatleiste': m.formatleiste = !m.formatleiste; a.merke({}); textAnsicht.classList.toggle('ohne-format', !m.formatleiste); ed.view.requestMeasure(); break;
      case 'mehr': menue(leiste.querySelector('[data-befehl=mehr] .taste')!, [{ text: 'Fußnote', an: () => tu('fussnote') }, { text: 'Link …', an: () => tu('link') }, { text: 'Notiz an dich …', kuerzel: '⌥⌘K', an: () => tu('notiz') }, '-', { text: 'Kopf- und Fußzeile …', an: () => tu('kopf-fuss') }, { text: 'Seitenumbruch', kuerzel: '⇧⌘↩', an: () => tu('umbruch') }, { text: 'Leerraum', an: () => tu('leerraum') }, '-', { text: 'Nummerierte Liste', zeichen: 'nummern', an: () => tu('nummern') }, { text: 'Neues Kapitel …', zeichen: 'kapitel', kuerzel: '⇧⌘N', an: () => tu('kapitel') }]); break;
      case 'fussnote': imText((v) => { if (!B.blockAn(v)) text1('Fußnote', 'Text der Fußnote', '', (t) => B.fuegeEin(v, `\\footnote{${t}}`)); }); break;
      case 'notiz': imText((v) => { if (!B.blockAn(v)) kon.frageText('Notiz', '', 'Nur für dich, steht nicht im PDF', (t) => { if (t) B.fuegeEin(v, `\\notiz{${maskiere(t)}}`); }); }); break;
      case 'link': imText((v) => { if (!B.blockAn(v)) link(v); }); break;
      case 'umbruch': imText((v) => B.fuegeBlockEin(v, '\\clearpage\n\n§')); break;
      case 'leerraum': imText((v) => B.fuegeBlockEin(v, '\\vspace{10mm}\n\n§')); break;
      case 'liste': imText((v) => B.schalteListe(v, 'itemize')); break;
      case 'nummern': imText((v) => B.schalteListe(v, 'enumerate')); break;
      case 'rechnung': imText((v) => B.neueRechnung(v)); break;
      case 'formel': imText((v) => B.neueGleichung(v)); break;
      case 'wert': imText(wert); break;
      case 'zitat': imText((v) => zitat(v, false)); break;
      case 'verweis': imText((v) => verweis(v, false)); break;
      case 'bild': void window.nonius.waehle('bild').then(async (ds) => { for (const d of ds) await fuegeBildEin(d.name, d.daten); }); break;
      case 'modell': ansicht('modelle'); if (!a.kopf.modelle.length) void modelle().waehle(); break;
      case 'tabelle': {
        if (m.ansicht !== 'text') ansicht('text');
        const k = leiste.querySelector('[data-befehl=tabelle]')!;
        aufsatz(k, (zu) => gitterwahl(8, 8, (z, sp) => { zu(); B.neueTabelle(ed.view, z, sp, freieMarke('tab:tabelle')); }));
        break;
      }
      case 'kapitel': neuesKapitel(); break;
      case 'seitenleiste': m.seitenleiste = !m.seitenleiste; a.merke({}); rumpf.classList.toggle('ohne-seite', !m.seitenleiste); break;
      case 'pdf': zeigePdf(!m.pdf); break;
      case 'setzen': if (m.pdf) void setze(true).then((ok) => ok && zeigeImPdf()); else zeigePdf(true); break;
      case 'export-pdf': case 'drucken': void (async () => {
        if (!m.pdf) melde('PDF wird erzeugt …');
        if (!(await setze()) && !(setzt && (await setze(true)))) { if (!m.pdf) zeigePdf(true); return; }
        document.querySelector('.meldung')?.remove();
        if (b === 'drucken') { await window.nonius.vorschau(); return; }
        const n = await window.nonius.exportPdf();
        if (n) melde(`${n} exportiert`, 'gut');
      })(); break;
      case 'export-latex': void a.sichere().then(() => window.nonius.exportLatex()).then((n) => { if (n) melde(`${n} exportiert. In Overleaf „Upload Project“ wählen.`, 'gut'); }).catch((e: Error) => melde(e.message, 'schlecht')); break;
      case 'normal': m.schrift = 16; a.merke({}); schrift(); break;
      case 'groesser': case 'kleiner': m.schrift = Math.max(12, Math.min(26, m.schrift + (b === 'groesser' ? 1 : -1))); a.merke({}); schrift(); break;
      default: {
        const x = /^(ansicht|absatz)-(.+)$/.exec(b);
        if (x?.[1] === 'ansicht') ansicht(x[2] as Gemerkt['ansicht']); else if (x) imText((v) => B.setzeAbsatz(v, x[2] as B.Absatz));
      }
    }
  }
  const schrift = () => ed.beiGroesse(() => { rumpf.style.setProperty('--schrift', `${m.schrift}px`); passeBlattAn(); ed.vermesse(); ed.frischeBeiblaetter(); });
  window.nonius.beiBefehl(tu);
  window.nonius.beiTitel((t) => { titelText.textContent = t.titel; zustand.textContent = t.entwurf ? 'Noch nicht gesichert' : 'Gesichert'; entwurf = t.entwurf; });
  let entwurf = geladen.entwurf;
  document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'k' && !e.shiftKey && !e.altKey) { e.preventDefault(); alles(); } }, true);

  // ---------- Einstellungen ----------
  let einst: Einstellungen = await window.nonius.einstellungen();
  const stelle = (e: Einstellungen) => { einst = e; ed.stelle(e); textAnsicht.classList.toggle('fokus', e.fokus); textAnsicht.classList.toggle('schreibmaschine', e.schreibmaschine); };
  stelle(einst);
  window.nonius.beiEinstellungen(stelle);

  // ---------- Verbinden ----------
  const gl = verzoegert(zeichneGliederung, 150);
  // Andere Kapitel nur dann neu zeichnen, wenn sich dort eine Nummer oder ein Wert ändern kann
  const abdruck = () => JSON.stringify([a.ziele.map((z) => [z.marke, z.nr, z.titel]), a.gliederung.map((g) => [g.nr, g.titel]), a.stand.definitionen.map((d) => [d.name, wertAnzeige(d.eintrag.wert, d.eintrag.einheit, d.eintrag.text)]), a.stand.bloecke.map((b) => b.map((x) => x.zeilen.map((z) => z.ergebnis.fehler ?? '')))]);
  let gedruckt = '';
  const andere = verzoegert(() => { const n = abdruck(); if (n === gedruckt) return; gedruckt = n; ed.auffrischen(datei); }, 200);
  a.bei('stand', () => { fassung++; ed.gleicheAb(); andere(); gl(); umfangSpaeter(); if (m.ansicht === 'pruefen') pru?.zeichne(); if (m.ansicht === 'verzeichnis') verz.zeichne(); spaeterSetzen(); });
  a.bei('kapitel', () => { ed.zeichne(); zeichneGliederung(); ed.auffrischen(); if (m.seiten) ed.vermesse(); });
  a.bei('quellen', () => ed.auffrischen());
  a.bei('modelle', () => { ed.auffrischen(); zeichneGliederung(); });
  a.bei('gestaltung', () => { ed.beiGroesse(() => { gestalteEditor(rumpf, a.kopf.gestaltung); passeBlattAn(); ed.auffrischen(); ed.vermesse(); ed.frischeBeiblaetter(); }); formatleiste.zeige(); });
  a.bei('angaben', () => { fassung++; ed.vermesse(); spaeterSetzen(); });
  a.bei('sicherung', () => { zustand.textContent = entwurf ? 'Noch nicht gesichert' : a.ungesichert ? 'Bearbeitet' : 'Gesichert'; });
  const umfangSpaeter = verzoegert(zeigeUmfang, 400);

  gestalteEditor(rumpf, a.kopf.gestaltung);
  textAnsicht.classList.toggle('ohne-format', !m.formatleiste);
  verz.liesSeiten(m.satz?.toc ?? '');
  ed.zeichne();
  stelleSeiten();
  schrift();
  rumpf.classList.toggle('ohne-seite', !m.seitenleiste);
  bereit = true;
  literatur();
  ansicht(m.ansicht);
  ed.springe(datei, m.stellen[datei] ?? (a.texte.get(datei) ?? '').length, { ohneFokus: m.ansicht !== 'text' });
  cursor(ed.view);
  const heuteKurz = new Date().toLocaleDateString('sv');
  if (m.tag?.datum !== heuteKurz) a.merke({ tag: { datum: heuteKurz, start: umfang().alle } });
  zeigeUmfang();
  stillSetzen();
  if (m.pdf) zeigePdf(true);
  if (geladen.vonHand.length) melde(`In ${geladen.vonHand.join(', ')} wurde ein gesetzter Rechenteil außerhalb von Nonius geändert. Dein Text bleibt stehen, die Rechnung läuft verborgen weiter.`, 'info', 'Verstanden');
  (window as unknown as { __nonius: unknown }).__nonius = { a, ed, tu };
}
