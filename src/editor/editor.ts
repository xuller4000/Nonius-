/** Der Texteditor */
import { acceptCompletion, autocompletion, closeCompletion, completionKeymap, completionStatus, selectedCompletion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { openSearchPanel, search, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, Prec, type Extension } from '@codemirror/state';
import { drawSelection, EditorView, keymap, placeholder } from '@codemirror/view';
import { AUF, ZU } from '../dokument/format';
import { FUNKTIONEN } from '../rechnen/auswerten';
import { GRIECHISCHE_NAMEN, normName } from '../rechnen/baum';
import { EINHEITEN } from '../rechnen/einheiten';
import { wertAnzeige } from '../rechnen/satz';
import { blockAn, inFormel } from './befehle';
import { ausHtml, ausText, istLatex } from './einfuegen';
import { darstellung, setzeFokus } from './darstellung';
import { formatschutz, istText, loescheZeichen, neuerAbsatz, schalteFormat, verbinde, zeilenumbruch } from './formatieren';
import { fokusZeile, schreibmaschine } from './fokus';
import { neuVermessen, seitenansicht, type Seitenrufe } from './seiten';
import { kontext, neuerStand, type Kontext } from './kontext';

export interface Rufe {
  geaendert: (text: string) => void;
  cursor: (v: EditorView) => void;
  zitat: (v: EditorView, zeichen: boolean) => void;
  verweis: (v: EditorView, zeichen: boolean) => void;
  dateien: (d: File[], v: EditorView) => void;
  freieMarke: (m: string) => string;
}

function vorschlaege(k: Kontext) {
  return (c: CompletionContext): CompletionResult | null => {
    const v = c.view;
    if (!v || !blockAn(v, c.pos)) return null;
    const l = c.state.doc.lineAt(c.pos);
    const davor = l.text.slice(0, c.pos - l.from);
    if ((davor.match(/"/g) ?? []).length % 2) return null;
    const quelle = /@([\p{L}\d]*)$/u.exec(davor);
    if (quelle) return { from: c.pos - quelle[1].length, options: [{ label: 'Annahme', detail: 'eigene Annahme' }, ...k.arbeit.quellen.map((q) => ({ label: q.schluessel, detail: q.felder.title?.slice(0, 40) }))], filter: true };
    const w = /[\p{L}_][\p{L}\d_']*$/u.exec(davor);
    if (!w || (w[0].length < 2 && !c.explicit)) return null;
    const von = c.pos - w[0].length;
    const nachZahl = /[\d)\]]\s*$|=\s*$/.test(davor.slice(0, -w[0].length)) && !/:=\s*$/.test(davor.slice(0, -w[0].length));
    const kap = k.kapitel();
    const namen = new Map<string, string>();
    for (const d of k.arbeit.stand.definitionen) if (d.kapitel < kap || (d.kapitel === kap && d.pos < l.from)) namen.set(d.name, wertAnzeige(d.eintrag.wert, d.eintrag.einheit, d.eintrag.text));
    return {
      from: von, validFor: /^[\p{L}\d_']*$/u,
      options: [
        ...(nachZahl ? Object.values(EINHEITEN).map((e) => ({ label: e.zeichen, type: 'keyword', boost: -1 })) : []),
        ...[...namen].map(([n, w2]) => ({ label: n, detail: w2, type: 'variable', boost: 2 })),
        ...FUNKTIONEN.map((f) => ({ label: f.name, detail: f.hilfe, type: 'function', apply: (v2: EditorView, _: unknown, a: number, b: number) => { const i = f.muster.indexOf('§'); v2.dispatch({ changes: { from: a, to: b, insert: f.muster.replace('§', '') }, selection: { anchor: a + i } }); } })),
        ...Object.entries(GRIECHISCHE_NAMEN).map(([n, z]) => ({ label: n, detail: z, type: 'constant', apply: z, boost: 1 })),
      ],
    };
  };
}

export class Editor {
  readonly view: EditorView;
  private kon = new Compartment();
  private sperre = false;

  constructor(eltern: HTMLElement, k: Kontext, private rufe: Rufe) {
    const enter = (v: EditorView): boolean => {
      const { main } = v.state.selection;
      const l = v.state.doc.lineAt(main.head);
      const b = blockAn(v);
      if (!main.empty) return !b && neuerAbsatz(v);
      if (b) {
        // Leere letzte Zeile: Rechnung verlassen
        if (!l.text.trim() && l.to === b.bis - ZU.length - 1 && b.zeilen.length > 1) {
          const nach = v.state.doc.sliceString(b.bis, b.bis + 2);
          const plus = nach.startsWith('\n\n') || nach === '\n' ? '' : '\n';
          v.dispatch({ changes: [{ from: l.from - 1, to: l.to }, ...(plus ? [{ from: b.bis, insert: plus }] : [])], selection: { anchor: b.bis - (l.to - l.from + 1) + 1 }, scrollIntoView: true });
          return true;
        }
        v.dispatch({ changes: { from: main.head, insert: '\n' }, selection: { anchor: main.head + 1 }, scrollIntoView: true, userEvent: 'input' });
        return true;
      }
      const item = /^(\s*)\\item(\s*)(.*)$/.exec(l.text);
      if (item) {
        if (!item[3].trim()) {
          // Leerer Punkt beendet die Liste
          const n = v.state.doc.line(Math.min(l.number + 1, v.state.doc.lines));
          if (/^\s*\\end\{/.test(n.text)) { v.dispatch({ changes: [{ from: l.from, to: n.from }, { from: n.to, insert: '\n' }], selection: { anchor: n.to - (n.from - l.from) + 1 }, scrollIntoView: true }); return true; }
        }
        return neuerAbsatz(v, `${item[1]}\\item `);
      }
      if (/^\\(chapter|addchap|section|subsection|subsubsection)\*?\{.*\}\s*$/.test(l.text) && main.head >= l.to - 1) {
        v.dispatch({ changes: { from: l.to, insert: '\n\n' }, selection: { anchor: l.to + 2 }, scrollIntoView: true, userEvent: 'input' });
        return true;
      }
      return neuerAbsatz(v);
    };
    const zurueck = (v: EditorView): boolean => {
      const { main } = v.state.selection;
      if (!main.empty) return false;
      const b = blockAn(v);
      const l = v.state.doc.lineAt(main.head);
      if (b && main.head === l.from) {
        if (b.zeilen.length <= 1 && !l.text.trim()) { v.dispatch({ changes: { from: b.von, to: b.bis }, selection: { anchor: b.von } }); return true; }
        if (l.from === b.von + AUF.length + 1) return true; // nicht in die verborgene Kopfzeile hinein
      }
      if (b) return false;
      if (/^\s*\\item\s?$/.test(l.text.slice(0, main.head - l.from)) && /\\begin\{/.test(l.number > 1 ? v.state.doc.line(l.number - 1).text : '')) {
        const n = v.state.doc.line(l.number + 1), p = v.state.doc.line(l.number - 1);
        if (/\\end\{/.test(n.text)) { const t = l.text.replace(/^\s*\\item\s?/, ''); v.dispatch({ changes: { from: p.from, to: n.to, insert: t }, selection: { anchor: p.from } }); return true; }
      }
      const u = /^\\(chapter|addchap|section|subsection|subsubsection)\*?\{/.exec(l.text);
      if (u && main.head === l.from + u[0].length) { const t = l.text.replace(/^\\\w+\*?\{(.*)\}\s*$/, '$1'); v.dispatch({ changes: { from: l.from, to: l.to, insert: t }, selection: { anchor: l.from } }); return true; }
      return loescheZeichen(v, false) || verbinde(v);
    };
    /** Zeichen, die in LaTeX etwas anderes bedeuten oder etwas auslösen */
    const tippe = (v: EditorView, von: number, bis: number, t: string): boolean => {
      const l = v.state.doc.lineAt(von);
      const davor = l.text.slice(0, von - l.from);
      const setze = (s: string, c = s.length) => { v.dispatch({ changes: { from: von, to: bis, insert: s }, selection: { anchor: von + c }, userEvent: 'input.type', scrollIntoView: true }); return true; };
      if (blockAn(v, von)) {
        if (t === '*') return setze('·');
        if (t === '(' ) return false;
        // sigma wird beim Weitertippen zu σ, außer in Text und nach @
        if (/^[^\p{L}\d]$/u.test(t) && !((davor.match(/"/g) ?? []).length % 2) && !/@[^\s|]*$/.test(davor)) {
          const w = /(?<![\p{L}\d_])[\p{L}][\p{L}\d]*(?:_[\p{L}\d]*)*$/u.exec(davor);
          if (w && normName(w[0]) !== w[0]) {
            const n = normName(w[0]);
            const a = von - w[0].length;
            v.dispatch({ changes: { from: a, to: bis, insert: n + t }, selection: { anchor: a + n.length + t.length }, userEvent: 'input.type' });
            return true;
          }
        }
        return false;
      }
      if (inFormel(v)) return false;
      if (davor.endsWith('\\')) return false;
      const wortanfang = !davor || /[\s(\u201e„"]$/.test(davor);
      if (t === '@' && wortanfang) { this.rufe.zitat(v, true); return true; }
      if (t === '#') { this.rufe.verweis(v, true); return true; }
      if (t === '%' || t === '&' || t === '_') return setze(`\\${t}`);
      if (t === '^') return setze('\\^{}');
      if (t === '"') return setze(wortanfang ? '„' : '“');
      if (t === '$') { if (l.text[von - l.from] === '$') return setze('', 1); return setze('$$', 1); }
      return false;
    };
    const eingabe = [
      EditorView.inputHandler.of((v, von, bis, t) => {
        // Neben Bausteinen liest Chromium manchmal den Zeilenumbruch mit, der darf nicht verschwinden
        const { main } = v.state.selection;
        if (main.empty && bis === von + 1 && von === main.head && v.state.sliceDoc(von, bis) === '\n' && !t.includes('\n')) { if (!tippe(v, von, von, t)) v.dispatch({ changes: { from: von, insert: t }, selection: { anchor: von + t.length }, userEvent: 'input.type' }); return true; }
        return tippe(v, von, bis, t);
      }),
      // Einfaches Tippen läuft direkt, ohne Umweg über den Inhalt der Seite
      EditorView.domEventHandlers({ beforeinput: (e, v) => {
        if (e.inputType !== 'insertText' || !e.data || e.isComposing || v.composing || v.state.selection.ranges.length > 1) return false;
        e.preventDefault();
        const { from, to } = v.state.selection.main;
        if (!tippe(v, from, to, e.data)) v.dispatch(v.state.replaceSelection(e.data), { userEvent: 'input.type', scrollIntoView: true });
        return true;
      } }),
    ];

    this.view = new EditorView({
      parent: eltern,
      state: EditorState.create({ doc: '', extensions: [] }),
      dispatchTransactions: (trs, v) => {
        v.update(trs);
        if (trs.some((t) => t.docChanged) && !this.sperre) {
          this.rufe.geaendert(v.state.doc.toString());
          queueMicrotask(() => v.dispatch({ effects: neuerStand.of(null) }));
        }
        if (trs.some((t) => t.docChanged || t.selection)) this.rufe.cursor(v);
      },
    });
    const dateien = (l: DataTransfer | null) => [...(l?.files ?? [])];
    this.erweiterungen = [
      this.kon.of(kontext.of(k)), history(), drawSelection(), search({ top: true }), EditorState.allowMultipleSelections.of(true),
      autocompletion({ override: [vorschlaege(k)], icons: false, defaultKeymap: false }),
      Prec.high(keymap.of([{ key: 'Enter', run: (v) => {
          if (completionStatus(v.state) === 'active') {
            // Schon vollständig getippt: Enter heißt neue Zeile, nicht Vorschlag übernehmen
            const p = v.state.selection.main.head, w = /[\p{L}\d_']+$/u.exec(v.state.doc.lineAt(p).text.slice(0, p - v.state.doc.lineAt(p).from))?.[0];
            if (selectedCompletion(v.state)?.label !== w) return acceptCompletion(v);
            closeCompletion(v);
          }
          return enter(v);
        } }, { key: 'Tab', run: acceptCompletion }, ...completionKeymap.filter((x) => x.key !== 'Enter'), { key: 'Backspace', run: zurueck }, { key: 'Delete', run: (v) => loescheZeichen(v, true) },
        { key: 'Shift-Enter', run: (v) => !blockAn(v) && zeilenumbruch(v) }, { key: 'Mod-u', run: (v) => { if (!blockAn(v)) schalteFormat(v, 'unter'); return true; } }])), formatschutz,
      keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]), eingabe, darstellung, EditorView.lineWrapping,
      EditorView.contentAttributes.of({ lang: 'de', 'aria-label': 'Text' }), placeholder('Schreib los.'),
      EditorState.phrases.of({ Find: 'Suchen', Replace: 'Ersetzen', next: 'Weiter', previous: 'Zurück', all: 'Alle', 'match case': 'Groß/klein', 'by word': 'Ganzes Wort', regexp: 'Muster', replace: 'Ersetzen', 'replace all': 'Alle ersetzen', close: 'Schließen', 'current match': 'Treffer', 'replaced $ matches': '$ ersetzt', 'on line': 'in Zeile' }),
      EditorView.domEventHandlers({
        drop: (e, v) => { const d = dateien(e.dataTransfer); if (!d.length) return false; e.preventDefault(); const p = v.posAtCoords({ x: e.clientX, y: e.clientY }); if (p !== null) v.dispatch({ selection: { anchor: p } }); this.rufe.dateien(d, v); return true; },
        paste: (e, v) => {
          const c = e.clipboardData, d = dateien(c);
          if (!c) return false;
          if (d.length && !c.types.includes('text/plain')) { e.preventDefault(); this.rufe.dateien(d, v); return true; }
          const text = c.getData('text/plain'), html = c.getData('text/html');
          if (blockAn(v) || inFormel(v) || istLatex(text)) return false;
          const tex = (html && ausHtml(html, this.rufe.freieMarke)) || ausText(text);
          if (!tex) return false;
          e.preventDefault();
          if (!v.state.selection.main.empty) v.dispatch(v.state.replaceSelection(''));
          const p = v.state.selection.main.head, l = v.state.doc.lineAt(p);
          if (!tex.includes('\n')) { v.dispatch({ changes: { from: p, insert: tex }, selection: { anchor: p + tex.length }, userEvent: 'input.paste', scrollIntoView: true }); return true; }
          // Mehrere Absätze: in eine leere Zeile direkt, sonst hinter den Absatz. In Listen und Umgebungen als ein Absatz.
          if (!istText(v.state, l.number) || /^\s*\\(item|begin|end)\b/.test(l.text)) { const eins = /\\(begin|section|subsection)/.test(tex) ? ausText(text).replace(/\n+/g, ' ') : tex.replace(/\n+/g, ' '); v.dispatch({ changes: { from: p, insert: eins }, selection: { anchor: p + eins.length }, userEvent: 'input.paste', scrollIntoView: true }); return true; }
          const leer = !l.text.trim(), vor = leer ? '' : '\n\n', von = leer ? l.from : l.to;
          const danach = v.state.doc.sliceString(l.to, l.to + 2), nach = !danach || danach === '\n\n' ? '' : '\n';
          v.dispatch({ changes: { from: von, to: l.to, insert: vor + tex + nach }, selection: { anchor: von + vor.length + tex.length }, userEvent: 'input.paste', scrollIntoView: true });
          return true;
        },
      }),
    ];
  }
  private erweiterungen: Extension;
  private hilfeFach = new Compartment();
  private hilfen: Extension = [];
  /** Fokus und Schreibmaschine */
  stelle(e: { fokus: boolean; schreibmaschine: boolean; rechtschreibung: boolean }) {
    this.hilfen = [e.fokus ? fokusZeile : [], e.schreibmaschine ? schreibmaschine : [], EditorView.contentAttributes.of({ spellcheck: String(e.rechtschreibung) })];
    if (this.hilfeFach.get(this.view.state) !== undefined) this.view.dispatch({ effects: this.hilfeFach.reconfigure(this.hilfen) });
  }
  private seitenFach = new Compartment();
  private seitenTeil: Extension = [];

  /** Schaltet zwischen A4-Blättern und fortlaufendem Text um */
  seiten(rufe: Seitenrufe | undefined, fertig: () => void) {
    this.seitenTeil = rufe ? seitenansicht(rufe, fertig) : [];
    if (this.seitenFach.get(this.view.state) !== undefined) this.view.dispatch({ effects: this.seitenFach.reconfigure(this.seitenTeil) });
  }
  vermesse() { this.view.dispatch({ effects: neuVermessen.of(null) }); }

  zeige(text: string, pos = 0) {
    this.sperre = true;
    this.view.setState(EditorState.create({ doc: text, extensions: [this.erweiterungen, this.seitenFach.of(this.seitenTeil), this.hilfeFach.of(this.hilfen)], selection: { anchor: Math.min(pos, text.length) } }));
    this.sperre = false;
    this.view.dispatch({ effects: setzeFokus.of(this.view.hasFocus) });
    this.rufe.cursor(this.view);
  }
  auffrischen() { this.view.dispatch({ effects: neuerStand.of(null) }); }
  springe(pos: number) {
    this.view.dispatch({ selection: { anchor: Math.min(pos, this.view.state.doc.length) }, effects: EditorView.scrollIntoView(Math.min(pos, this.view.state.doc.length), { y: 'center' }) });
    this.view.focus();
  }
  suche() { openSearchPanel(this.view); }
}
