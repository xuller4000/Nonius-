export interface SatzErgebnis {
  abgeloest?: boolean; ok: boolean; log: string; toc?: string; marken?: Record<string, string>; pdf?: Uint8Array;
  fehler: { datei: string; zeile: number; text: string }[];
  stellen: { datei: string; zeile: number; seite: number; y: number }[];
}
export interface Einstellungen { aussehen: 'system' | 'light' | 'dark'; rechtschreibung: boolean; fokus: boolean; schreibmaschine: boolean; stilles: boolean }
export interface Nonius {
  einstellungen(x?: Partial<Einstellungen>): Promise<Einstellungen>; beiEinstellungen(f: (e: Einstellungen) => void): void;
  startInfo(): Promise<Record<'zuletzt' | 'entwuerfe', { pfad: string; name: string; ort: string; zeit: number }[]>>;
  startNeu(v?: string): Promise<void>; startOeffnen(): Promise<void>; startPfad(p: string): Promise<void>; akzent(): Promise<string | undefined>;
  lade(): Promise<{ texte: Record<string, string>; dateien: string[]; titel: string; entwurf: boolean }>;
  schreibe(d: Record<string, string>): Promise<void>; schreibeBinaer(rel: string, b: Uint8Array): Promise<void>; lies(rel: string): Promise<Uint8Array>; loesche(rel: string): Promise<void>;
  geaendert(): Promise<void>; vorschlag(n: string): Promise<void>; waehle(art: string): Promise<{ name: string; daten: Uint8Array }[]>;
  setze(): Promise<SatzErgebnis>; exportPdf(): Promise<string | undefined>; exportLatex(): Promise<string | undefined>; vorschau(): Promise<unknown>;
  verlauf(): Promise<string[]>; verlaufHole(n: string): Promise<void>; hole(url: string, accept?: string): Promise<{ status: number; text: string }>; aussen(url: string): Promise<void>;
  frage(o: { frage: string; detail?: string; knoepfe: string[] }): Promise<number>; befehl(b: string): Promise<void>; gesichert(): void;
  beiBefehl(f: (b: string) => void): void; beiTitel(f: (t: { titel: string; entwurf: boolean }) => void): void;
}
declare global { interface Window { nonius: Nonius } }
