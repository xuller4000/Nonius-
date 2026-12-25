# Nonius: Aufbau

Stand der Fassung 1.1. Wer etwas ändert, ändert es auch hier.

## Grundsätze

LaTeX ist die Wahrheit. Alles, was im Fenster zu sehen ist, steht als lesbares LaTeX in Dateien, die auch ohne Nonius funktionieren. Der Editor zeigt dieselben Zeichen nur ruhiger an. Rechnungen stehen als Kommentar im Kapitel, darunter ihr gesetztes Ergebnis.

Nichts geht verloren. Jede Änderung wird nach kurzer Pause gesichert, erst in eine Datei daneben und dann getauscht. `.verlauf/` hält ältere Fassungen.

## Dokument

`Name.nonius` ist ein Ordner, den der Finder als eine Datei zeigt.

| Datei | Inhalt | geschrieben von |
|---|---|---|
| `nonius.json` | Angaben, Kapitelfolge, Gestaltung, Modelle, gemerkte Ansicht | Nonius |
| `arbeit.tex` | Hauptdatei, eigene Zeilen darin bleiben erhalten | beide |
| `layout.tex` | Pakete und Befehle, nur einmal angelegt | Mensch |
| `gestaltung.tex` | Ergebnis des Fensters „Gestaltung“ | Nonius |
| `werte.tex`, `formelzeichen.tex` | Werte für `\wert{…}`, Verzeichnis | Nonius |
| `kapitel/*.tex` | der Text | beide |
| `literatur.bib`, `belege.json` | Quellen und markierte Stellen | Nonius |
| `quellen/`, `bilder/`, `modelle/`, `daten/` | Anhänge | Nonius |

## Editor

Ein Absatz ist eine Zeile. Zeichenformate sind ein Modell (`src/editor/zeichen.ts`): Eine Zeile wird in Zeichen mit ihrem Stil zerlegt, geändert und wieder als geklammertes LaTeX geschrieben. So kann keine halbe Klammer entstehen, auch nicht beim Löschen über Formatgrenzen. Reihenfolge von außen nach innen: Schrift, Größe, Farbe, fett, kursiv, Kapitälchen, fest, Marker, unterstrichen, durchgestrichen, hoch, tief.

Eigene Befehle in `layout.tex`: `\groesse{pt}{…}`, `\schrift{Name}{…}`, `\markiert{RRGGBB}{…}`. Fehlt eine Schrift auf einem Rechner, nimmt LaTeX einen freien Ersatz (Arial wird TeX Gyre Heros, Calibri wird Carlito).

### Seiten

`src/editor/seiten.ts` legt den Text auf Blätter. Gemessen wird das gezeichnete Kapitel ohne Seitenwechsel, danach setzt der Editor an jede volle Seite einen Wechsel aus Fuß, Lücke und Kopf. Absätze werden zwischen zwei Zeilen geteilt, nie bleibt eine Zeile allein, Überschriften ziehen mit. Ränder, Schriftgröße und Zeilenabstand sind dieselben wie im PDF. Den genauen Umbruch bestimmt LaTeX, der Bildschirm liegt meist ein bis zwei Zeilen daneben. Seitenzahlen und Seitenverweise kommen aus dem letzten PDF, das Nonius dafür im Hintergrund setzt.

## Kopf, Fuß, Quellen, Verweise

Felder der Kopf- und Fußzeile sind Text mit Bausteinen in geschweiften Klammern (`{Seite}`, `{Kapitel}` …, Liste in `BAUSTEINE`). Alles, was für die ganze Arbeit gilt, steht in `gestaltung.tex` oder in den markierten Blöcken von `arbeit.tex`. Im Text bleibt es bei gewöhnlichen Befehlen: `\cite`, `\textcite`, `\autoref`, `\pageref`. Die Zitierweise ändert deshalb kein Zeichen im Kapitel. `\notiz{…}` erscheint nur auf Wunsch am Rand des PDFs.

## Rechnen

```
%<rechnung>
F := 12 kN "Zugkraft"
σ := F/A = MPa
σ <= 235 MPa
%</rechnung>
```

`:=` legt fest, `=` am Ende wählt die Einheit, Text in Anführungszeichen beschreibt. `| verborgen` blendet eine Zeile im PDF aus. Der Kern (`src/rechnen`) rechnet mit SI-Dimensionen, das Dokument läuft von oben nach unten durch.

## Satz

`electron/satz.cjs` kopiert die Arbeit in einen Arbeitsordner und ruft das mitgelieferte Tectonic, ersatzweise ein vorhandenes XeLaTeX mit BibTeX. Zuerst ohne Netz aus dem mitgelieferten Speicher; nur wenn dort etwas fehlt, darf Tectonic nachladen. SyncTeX verbindet PDF und Text in beide Richtungen.

## STEP

OpenCASCADE als WebAssembly zerlegt die Datei in Flächen und Dreiecke, three.js zeigt sie. Ebenen, Zylinder und Kreise erkennt `src/modell/messen.ts` aus dem Netz. Volumen und Masse gibt es nur bei geschlossenen Körpern.

## Sicherheit

Die Oberfläche läuft ohne Node und ohne freien Netzzugang, sie spricht nur über `electron/preload.cjs` mit dem Hauptprozess. Dieser schreibt nie außerhalb des Dokuments. Ins Netz gehen die Abfrage zu einer DOI oder ISBN und das Nachladen fehlender LaTeX-Pakete.

## Paket

`.github/workflows/mac.yml` baut bei jedem Pull Request auf einem Mac mit Apple-Chip: Tectonic holen, Speicher füllen, Gegenprobe ohne Netz, App packen, `.dmg` öffnen und die App daraus mit den Tests in `test/app` bedienen. Auf `main` landet die `.dmg` als Release.
