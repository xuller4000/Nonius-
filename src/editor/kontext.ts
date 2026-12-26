import { Facet, StateEffect } from '@codemirror/state';
import type { Arbeit } from '../arbeit';
import type { Ergebnis } from '../rechnen/auswerten';

export interface Kontext {
  arbeit: Arbeit;
  kapitel: () => number;
  zitatOeffnen: (schluessel: string, seite?: number) => void;
  springe: (marke: string) => void;
  neuesBild: () => void;
  tu: (befehl: string) => void;
  /** Kleines Blatt mit einem Textfeld */
  frageText: (titel: string, wert: string, platz: string, wenn: (t: string) => void) => void;
}
export const kontext = Facet.define<Kontext, Kontext>({ combine: (w) => w[0] });
/** Rechenstand, Quellen oder Bilder haben sich geändert: neu zeichnen */
export const neuerStand = StateEffect.define<null>();

/** Ergebnisse zum n-ten Block. Passt der Text nicht mehr, ist der Stand veraltet und wird gleich ersetzt. */
export function ergebnisVon(k: Kontext, block: number, zeile: number, text: string): Ergebnis | undefined {
  const e = k.arbeit.stand.bloecke[k.kapitel()]?.[block]?.zeilen[zeile]?.ergebnis;
  return e && e.quelltext === text ? e : undefined;
}
