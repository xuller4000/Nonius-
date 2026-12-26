# Nonius

Ein Schreibprogramm für Abschlussarbeiten auf dem Mac. Oben ruhiger Text wie in Word, darunter sauberes LaTeX, dazwischen ein Rechenkern mit Einheiten. Kostenlos, ohne Konto, alles liegt auf dem eigenen Rechner.

## Installieren

Unter [Releases](../../releases) die Datei `Nonius-….dmg` laden, öffnen und Nonius in den Ordner „Programme“ ziehen. Das Programm läuft auf Macs mit Apple-Chip.

Nonius ist nicht bei Apple beglaubigt, denn das kostet 99 Dollar im Jahr. Beim ersten Start meldet macOS deshalb, dass es die App nicht prüfen kann. Dann „Fertig“ klicken, **Systemeinstellungen > Datenschutz & Sicherheit** öffnen, nach unten scrollen und bei Nonius **Dennoch öffnen** wählen. Das ist nur einmal nötig.

LaTeX muss nicht installiert sein. Nonius bringt Tectonic samt Paketen mit und setzt auch ohne Internet. Erst wenn du in `layout.tex` ein weiteres Paket einträgst, wird es einmalig nachgeladen.

## Was drin ist

**Schreiben und Formatieren.** Die Formatleiste kennt Formatvorlagen, Schriftart und Größe, Textfarbe und Markierung, Ausrichtung, Listen und Zeilenabstand. Geschrieben wird auf A4-Blättern mit denselben Rändern wie im PDF, umschaltbar auf fortlaufenden Text. Alle Kapitel liegen untereinander, du scrollst wie in Word durch die ganze Arbeit; Titelseite, Verzeichnisse und Literatur erscheinen nach dem ersten PDF als fertige Seiten dazwischen. Unter „Gestaltung“ stellst du Schriften, Überschriften, Seitenränder, Kopf- und Fußzeile für die ganze Arbeit ein und siehst die Seite dabei. Inhalts-, Abbildungs- und Tabellenverzeichnis entstehen von selbst, ein Klick auf einen Eintrag springt in den Text.

Text aus Word, Pages oder dem Browser bringt beim Einsetzen Überschriften, Listen, Tabellen, Links und Farben mit. Schrift und Größe kommen aus der eigenen Arbeit.

**Kopf- und Fußzeile.** Doppelklick auf den Seitenrand öffnet sie. Oben und unten gibt es je drei Felder für eigenen Text und Bausteine wie Seitenzahl, Kapitel, Titel oder Name. Seitenzahlen im Vorspann laufen auf Wunsch römisch.

**Quellen und Verweise.** Zitiert wird mit Nummern, Kürzeln, Autor und Jahr oder als Fußnote. Ein Klick auf ein Zitat oder einen Verweis ändert Seite und Form. Abkürzungen findet Nonius im Text und baut daraus das Verzeichnis.

**In Ruhe schreiben.** Fokus blendet alles außer dem aktuellen Absatz ab, „Schreibmaschine“ hält die Zeile in der Mitte. Notizen an dich selbst stehen im Text, aber nicht im PDF. Dazu Suchen und Ersetzen über alle Kapitel, ein Wortziel und die Tage bis zur Abgabe.

**Rechnen.** `F := 12 kN` legt eine Größe an, `σ := F/A = MPa` rechnet und zeigt Formel, eingesetzte Zahlen und Ergebnis. Einheiten werden geprüft. Werte lassen sich im Text einsetzen und ändern sich mit, wenn sich die Eingabe ändert. Es gibt Matrizen, Gleichungslöser, Ableitung, Integral, Nachweise mit „erfüllt“ und Diagramme.

**Belegen.** Ein PDF ins Fenster ziehen, die Stelle markieren, „Zitieren“ klicken. Das Zitat kennt danach seine Stelle, ein Klick darauf öffnet das PDF genau dort. Mit `@` durchsuchst du im Text alle Quellen, auch den Inhalt der PDFs. Angaben zu Büchern und Aufsätzen holt Nonius über DOI oder ISBN; dabei geht nur diese Nummer ins Netz.

**STEP-Dateien.** Bauteil importieren, drehen, Flächen und Bohrungen messen, die Masse mit einem Werkstoff ausrechnen. Ansichten werden als Bild in die Arbeit gesetzt, Maße als Rechenwert. Kommt eine neue Fassung des Bauteils, zieht beides nach.

**Prüfen.** Vor der Abgabe zeigt eine Liste, was noch fehlt: offene Verweise, unvollständige Quellen, nicht erfüllte Nachweise, leere Kapitel.

## Dateien

Eine Arbeit ist ein Dokument mit der Endung `.nonius`. Darin liegen gewöhnliche Dateien: `arbeit.tex`, die Kapitel, Bilder, `literatur.bib`. Über „Als LaTeX exportieren“ entsteht daraus ein ZIP, das sich auch in Overleaf öffnen lässt. Nonius sichert laufend und behält ältere Fassungen.

## Mit Claude schreiben

Unter `skill/` liegt ein Skill, mit dem Claude Arbeiten für Nonius anlegt und ändert: Kapitel, Rechnungen, Diagramme, Tabellen, Literatur und STEP-Modelle samt Bild. Er enthält Rechenkern und Prüfliste des Programms als Kommandozeile, Claude rechnet also mit demselben Code nach. `npm run skill` legt `release/nonius.skill` an, das man in Claude unter den eigenen Skills hochlädt.

## Selbst bauen

```
npm install
npm run dev          # Programm starten
npm test             # Rechenkern, Dateiformat, echter LaTeX-Satz
npm run e2e          # bedient das Programm wie ein Mensch (braucht playwright-core)
./paket/tex.sh       # auf dem Mac: LaTeX zum Mitgeben holen
npm run skill        # Skill für Claude in release/
npm run mac          # .dmg in release/
```

Wie alles zusammenhängt, steht in [SPEZIFIKATION.md](SPEZIFIKATION.md).

## Fremde Bestandteile

Tectonic (MIT), Electron (MIT), CodeMirror (MIT), KaTeX (MIT), three.js (MIT), PDF.js (Apache 2.0) und occt-import-js mit Open CASCADE (LGPL 2.1). Die Lizenztexte zu Open CASCADE liegen im Programm unter `dist/occt`.
