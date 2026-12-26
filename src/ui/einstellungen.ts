/** Einstellungen des Programms. Sie gelten für alle Arbeiten, alles zur einzelnen Arbeit steht in Gestaltung und Angaben. */
import type { Einstellungen } from '../fenster';
import { blatt, h, schalter, segmente } from './h';

export function einstellungsblatt(e: Einstellungen, wenn: (x: Partial<Einstellungen>) => void) {
  const zeile = (name: string, ...n: Node[]) => h('div', { class: 'gest-zeile' }, h('span', {}, name), h('div', {}, ...n));
  const s = (name: string, erklaerung: string, k: 'rechtschreibung' | 'fokus' | 'schreibmaschine' | 'stilles') => h('div', { class: 'einst' }, schalter(name, e[k], (x) => wenn({ [k]: x })), h('small', {}, erklaerung));
  blatt('Einstellungen', [h('div', { class: 'gest-inhalt' },
    zeile('Erscheinungsbild', segmente([['system', 'Wie macOS'], ['light', 'Hell'], ['dark', 'Dunkel']], e.aussehen, (x) => wenn({ aussehen: x }))),
    s('Rechtschreibung prüfen', 'Unbekannte Wörter unterstreichen, Rechtsklick zeigt Vorschläge.', 'rechtschreibung'),
    s('Fokus', 'Nur der Absatz, an dem du schreibst, steht in voller Farbe.', 'fokus'),
    s('Schreibmaschine', 'Die aktuelle Zeile bleibt in der Mitte des Fensters.', 'schreibmaschine'),
    s('Seitenzahlen im Hintergrund auffrischen', 'Setzt das PDF still mit, damit Seitenzahlen auf dem Blatt stimmen.', 'stilles'))],
  [{ text: 'Fertig', art: 'haupt' }]);
}
