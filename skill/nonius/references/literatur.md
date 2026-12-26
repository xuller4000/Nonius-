# Literatur

`literatur.bib` ist normales BibTeX. Felder in geschweiften Klammern, Jahr als `date` (oder `year`).

| Art | Pflichtfelder | dazu sinnvoll |
|---|---|---|
| `book` | author oder editor, title, publisher, date | edition, location, isbn |
| `article` | author, title, journaltitle, date | volume, number, pages, doi |
| `inproceedings`, `incollection` | author, title, booktitle, date | pages, publisher |
| `thesis`, `techreport` | author, title, institution, date | type, number |
| `manual` | title mit Nummer, date | organization. Für Normen und Richtlinien |
| `online` | title, url, urldate | author, date |
| `misc` | title | alles andere |

```bibtex
@book{wittel2021,
  author = {Wittel, Herbert and Spura, Christian and Jannasch, Dieter},
  title = {Roloff/Matek Maschinenelemente},
  publisher = {Springer Vieweg},
  date = {2021},
  edition = {25}
}
@manual{dinen100252,
  title = {DIN EN 10025-2: Warmgewalzte Erzeugnisse aus Baustählen. Teil 2},
  organization = {DIN Deutsches Institut für Normung},
  date = {2019}
}
@online{hersteller,
  title = {Datenblatt Gleitlager},
  organization = {Hersteller GmbH},
  url = {https://example.org/datenblatt.pdf},
  urldate = {2027-03-02}
}
```

Namen als `Nachname, Vorname`, getrennt mit ` and `. Firmen als Autor in doppelte Klammern: `{{Bosch Rexroth AG}}`. Bei Normen steht die Nummer vorn im Titel, dann zitiert Nonius sie mit der Nummer.

Schlüssel: Nachname und Jahr klein (`wittel2021`), Normen als Nummer (`dinen100252`). Vergebene Schlüssel nicht umbenennen, der Text hängt daran.

## Woher die Daten kommen

Aus dem Impressum des PDFs, vom Nutzer, vom Verlag, über die DOI oder ISBN. Auflage und Jahr müssen zum benutzten Exemplar passen, weil die Seitenzahlen daran hängen. Was du nicht belegen kannst, trägst du nicht ein, sondern nennst es dem Nutzer. Werkstoffwerte aus deinem Gedächtnis sind `@Annahme` mit einer Notiz, keine Norm mit erfundener Seite.

Jede Quelle im Verzeichnis wird im Text zitiert, sonst meldet `bau` sie.

## PDF zur Quelle

Hat der Nutzer das PDF, gehört es dazu, dann durchsucht Nonius es und springt vom Zitat auf die Seite:

```
quelle Arbeit.nonius wittel2021 roloff.pdf --versatz 14
```

`versatz` ist PDF-Seite minus gedruckte Seite. Steht auf PDF-Seite 26 die gedruckte 12, ist er 14. Bitte nachsehen, nicht raten.

Belegstellen mit wörtlichem Text:

```
beleg Arbeit.nonius wittel2021 26 "Die Gestaltänderungsenergiehypothese gilt für zähe Werkstoffe"
```

Das Werkzeug vergleicht den Text mit der PDF-Seite und lehnt ab, was dort nicht steht. Danach gibt es das passende Zitat mit der gedruckten Seite aus. Für wörtliche Zitate im Text gilt dasselbe: nur, was du im PDF gelesen hast.
