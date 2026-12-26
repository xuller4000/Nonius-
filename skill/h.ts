/** Ersatz für src/ui/h.ts: Das Werkzeug hat kein Fenster. */
const nichts = () => undefined as never;
export const meldungen: string[] = [];
export const melde = (t: string, art?: string) => { if (art === 'schlecht') meldungen.push(t); };
export const verzoegert = () => () => undefined;
export const [h, icon, knopf, menue, segmente, blatt, feld, schalter, farbwahl] = Array.from({ length: 9 }, () => nichts);
export const HELL: string[] = [];
