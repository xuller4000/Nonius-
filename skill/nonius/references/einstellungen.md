# nonius.json

Drei Bereiche gehören dir: `angaben`, `gestaltung`, `kapitel`. `quellen`, `modelle` und `gemerkt` pflegt das Werkzeug oder die App; bestehende Einträge beim Ändern stehen lassen. Fehlende Felder bekommen die Vorgabe. Unbekannte Feldnamen und falsche Werte meldet `bau`.

## kapitel

`[{ "datei": "einleitung.tex", "teil": "haupt" }]`, Reihenfolge wie in der Arbeit. `teil` ist `vorspann`, `haupt` oder `anhang`. Der Anhang bekommt Buchstaben.

## angaben

| Feld | Inhalt |
|---|---|
| `titel`, `untertitel`, `art` | `art` ist „Bachelorarbeit“, sonst frei |
| `autor`, `matrikel`, `studiengang`, `hochschule`, `fakultaet`, `pruefer`, `betreuer`, `firma`, `ort`, `abgabe` | leere Felder fehlen auf der Titelseite. `abgabe` als Text, „15. Juli 2027“ |
| `logo` | Dateiname in `bilder/` |
| `titelMitte` | Titelseite zentriert |
| `zitierstil` | `numerisch` [1] · `kuerzel` [Wit21] · `autorjahr` (Wittel 2021) · `fussnote` |
| `zitatKlammer` | `rund` oder `eckig`, nur bei `autorjahr` |
| `sortierung` | `zitat` (Vorgabe), `name`, `jahr`. Bei allem außer `numerisch` ist `name` üblich |
| `vornamen`, `rueckverweise`, `internetGetrennt` | Vornamen ausschreiben, Seiten im Verzeichnis nennen, Internetquellen getrennt |
| `literaturTitel` | „Literatur“ |
| `abkuerzungen` | `[{ "kurz": "FEM", "lang": "Finite-Elemente-Methode" }]`, sortiert wird von selbst |
| `abbildungen`, `tabellen`, `formelzeichen` | Verzeichnisse an oder aus |
| `sperrvermerk`, `erklaerung` | Seiten an oder aus |
| `erklaerungText` | eigener Wortlaut der Hochschule, Absätze mit `\n`. Leer heißt üblicher Text |
| `hilfsmittel` | verwendete Hilfsmittel, etwa KI-Werkzeuge |

## gestaltung

| Feld | Vorgabe | Möglich |
|---|---|---|
| `schrift` | Latin Modern Roman | Times New Roman, Arial, Helvetica Neue, Calibri, Cambria, Palatino, Georgia, Avenir Next |
| `schriftUeber` | leer, also wie Text | dieselben |
| `groesse`, `zeile` | 11, 1.25 | Punkt, Zeilenabstand (1.5 ist häufig verlangt) |
| `absatz` | `abstand` | `einzug` |
| `blocksatz`, `silben` | true | |
| `links`, `rechts`, `oben`, `unten` | 30, 25, 25, 30 | Ränder in mm |
| `zweiseitig`, `bindung`, `kapitelRechts` | false, 0, false | Doppeldruck, Bindekorrektur in mm, Kapitel rechts beginnen |
| `ueber` | 20, 14, 12 pt fett | genau drei Einträge `{ "groesse": 20, "farbe": "000000", "fett": true, "kursiv": false }` |
| `nummern` | 2 | Tiefe der Nummerierung |
| `verzeichnisTiefe` | 2 | Tiefe im Inhaltsverzeichnis |
| `kopfzeile`, `fusszeile` | Kapitel links, Seite unten rechts | drei Texte: links, Mitte, rechts |
| `kopfLinie`, `fussLinie`, `kopfKursiv`, `kopfGroesse` | true, false, true, 10 | Linien, Schrift |
| `ersteSeite` | `fuss` | erste Kapitelseite: `fuss`, `voll`, `leer` |
| `vorspannZahlen` | `Roman` | `roman`, `arabic`, `keine` |
| `hauptNeu` | true | Hauptteil beginnt bei Seite 1 |
| `zaehlung` | `kapitel` | Abbildung 2.1 oder mit `durch` Abbildung 7 |
| `verweisKurz` | false | Abb. statt Abbildung |
| `linkFarbe` | leer, also schwarz | HEX ohne # |
| `beschriftungKurz`, `beschriftungFett`, `beschriftungKursiv`, `beschriftungLinks`, `beschriftungKlein` | false, true, false, false, true | Bild- und Tabellentitel |
| `beschriftungTrenner` | `colon` | `period`, `space` |
| `fussnotenDurch` | false | Fußnoten durchzählen |
| `notizen` | false | Notizen im PDF zeigen |

Bausteine in Kopf- und Fußzeile: `{Seite}` `{Seiten}` `{Kapitel}` `{Abschnitt}` `{Titel}` `{Name}` `{Art}` `{Hochschule}` `{Unternehmen}` `{Matrikelnummer}` `{Abgabe}` `{Datum}`. Mehrzeilig mit `\n`. Beispiel: `"kopfzeile": ["{Kapitel}", "", "{Name}"], "fusszeile": ["", "Seite {Seite} von {Seiten}", ""]`.

Farben sind sechsstelliges HEX ohne #.

Fertige Kombinationen, wie sie auch die App anbietet:

- **Klassisch**: Vorgaben.
- **Sachlich**: `schrift` Arial, `zeile` 1.5, Überschriften 16/13/11, Seitenzahl unten Mitte.
- **Modern**: `schrift` Palatino, `schriftUeber` Helvetica Neue, Überschriften 22/14/12 in 1F4E79, keine Kopflinie.
- **Traditionell**: Times New Roman 12, `zeile` 1.5, `absatz` einzug, Kapitel oben links, Seitenzahl oben rechts.

Schickt der Nutzer den Leitfaden seiner Hochschule, übersetze ihn in diese Felder und nenne, was sich nicht abbilden lässt.

## Eigene LaTeX-Pakete

`layout.tex` gehört dem Nutzer und wird nie überschrieben. Eigene Befehle dort ans Ende setzen. Nur wenn nötig: Nonius zeigt Unbekanntes im Editor als Quelltext.
