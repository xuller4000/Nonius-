---
name: nonius
description: Schreibt und ändert Arbeiten für Nonius, das Mac-Programm für Abschlussarbeiten (Ordner „Name.nonius“ mit LaTeX-Kapiteln, eigenem Rechenkern, STEP-Modellen und Literatur). Immer verwenden, wenn Nonius, eine .nonius-Datei oder ein Ordner mit nonius.json vorkommt, und auch wenn jemand Kapitel, Rechnungen, Festigkeitsnachweise, Diagramme, Tabellen, Quellen oder ein CAD-Modell in die Bachelorarbeit, Masterarbeit oder Studienarbeit bringen will, die in Nonius liegt. Das mitgelieferte Werkzeug rechnet mit dem echten Rechenkern der App nach, vermisst STEP-Dateien samt Bild, findet tote Verweise und fehlende Quellen, setzt das PDF und packt die Datei zum Öffnen auf dem Mac.
---

# Nonius-Arbeiten schreiben

Nonius ist ein Mac-Programm, in dem Text, Rechnung, Bilder, 3D-Modelle und Literatur einer Abschlussarbeit zusammenhängen. Eine Arbeit ist ein Ordner `Name.nonius`. macOS zeigt ihn als eine Datei. Darin liegt normales LaTeX, dazu `nonius.json` mit den Einstellungen.

Der Punkt, um den sich alles dreht: Zahlen stehen nur einmal, in einer Rechnung. Der Text holt sie mit `\wert{…}`, Verweise laufen über Marken, Zitate über Schlüssel. Ändert jemand später den Durchmesser, stimmt die Kurzfassung trotzdem. Eine Arbeit mit abgetippten Ergebnissen sieht am Anfang genauso aus und ist nach der ersten Änderung falsch.

## Das Werkzeug

`scripts/nonius.cjs` (Pfad relativ zu dieser Datei, braucht nur Node ab Version 18) enthält Rechenkern, Dateiformat und Prüfliste der App. Was es meldet, meldet auch Nonius. Rechne deshalb nichts im Kopf nach und schreibe keine erzeugten Dateien von Hand.

```
node scripts/nonius.cjs neu     Arbeit.nonius [--beispiel]
node scripts/nonius.cjs bau     Arbeit.nonius        # rechnen, erzeugte Dateien schreiben, prüfen
node scripts/nonius.cjs pruefe  Arbeit.nonius        # nur prüfen, ändert nichts
node scripts/nonius.cjs rechne  "F := 12 kN" "F/(200 mm^2) = MPa"
node scripts/nonius.cjs step    Arbeit.nonius teil.step --name Halter --dichte 2700 --ansicht iso,vorne
node scripts/nonius.cjs messe   teil.step            # nur vermessen
node scripts/nonius.cjs quelle  Arbeit.nonius schlüssel datei.pdf --versatz 14
node scripts/nonius.cjs beleg   Arbeit.nonius schlüssel PDF-Seite "wörtlicher Text"
node scripts/nonius.cjs pdf     Arbeit.nonius        # nur wenn hier LaTeX installiert ist
node scripts/nonius.cjs packe   Arbeit.nonius        # Arbeit.nonius.zip für den Mac
```

## Ablauf

1. **Bestand ansehen.** Bei einer vorhandenen Arbeit erst eine Kopie sichern, dann `pruefe` laufen lassen und die betroffenen Kapitel lesen. Bekommst du ein ZIP, entpacke es; der Ordner mit `nonius.json` ist die Arbeit. Neu geht es mit `neu`. Mit `--beispiel` entsteht eine vollständige kleine Arbeit zum Abschauen (in einen eigenen Ordner, nicht in die Arbeit des Nutzers).
2. **Klären, was nur der Mensch weiß.** Name, Hochschule, Prüfer, Lasten, Werkstoff und Quellen erfindest du nicht. Fehlt etwas davon, frag kurz nach oder lass die Lücke sichtbar: `\notiz{Prüfer eintragen}` im Text, `@Annahme` hinter einem angenommenen Eingangswert. Beides findet Nonius vor der Abgabe wieder.
3. **Kapitel schreiben** als `kapitel/name.tex` und in `nonius.json` unter `kapitel` eintragen. Muster stehen unten.
4. **Rechnen.** Formeln vorher mit `rechne` ausprobieren, dann in den Rechenblock.
5. **`bau` laufen lassen** und alles lesen: jedes Rechenergebnis mit Augenmaß prüfen (Größenordnung, Einheit), jeden Fehler beheben. Lies danach die Sätze um jedes `\wert{…}` noch einmal: Die Zahl zieht nach, die Aussage nicht. „Liegt unter dem gerechneten Wert“ muss nach jeder Änderung noch stimmen. Hinweise sind Arbeitspunkte. Behebe, was du beheben kannst, und nenne dem Nutzer den Rest.
6. **`pdf`**, falls LaTeX da ist. Danach ein paar Seiten als Bild ansehen (`pdftoppm -r 60 -png`), denn zu breite Tabellen und Formeln sieht man nur dort. Ohne LaTeX entfällt der Schritt, der Nutzer bekommt das PDF in Nonius selbst.
7. **`packe`** und das ZIP übergeben. Auf dem Mac entpacken, Doppelklick, fertig. Der Versionsverlauf der App ist nicht im ZIP, bei einer vorhandenen Arbeit soll der Nutzer sein Original behalten. Liegt der Ordner schon auf dem Rechner des Nutzers, reicht `bau`. Nonius sollte dabei geschlossen sein, sonst überschreiben sich beide.

## Aufbau des Ordners

| Datei | Wer schreibt |
|---|---|
| `nonius.json` | du: Angaben, Gestaltung, Kapitelliste. Felder in `references/einstellungen.md` |
| `kapitel/*.tex` | du: ein Kapitel je Datei |
| `literatur.bib` | du: BibTeX-Einträge mit echten Quellen |
| `daten/*.csv`, `bilder/*` | du: Messwerte und Bilder (PNG, JPG, PDF) |
| `modelle/`, die Modellbilder und `modelle` in `nonius.json` | `step` |
| `quellen/`, `belege.json` | `quelle` und `beleg` |
| `layout.tex` | gehört dem Nutzer, nur für eigene LaTeX-Pakete |
| `arbeit.tex`, `gestaltung.tex`, `werte.tex`, `formelzeichen.tex` | `bau`. Änderungen darin gehen verloren |

Titelseite, Inhalts-, Abbildungs-, Tabellen-, Abkürzungs- und Formelzeichenverzeichnis, Literaturverzeichnis und eidesstattliche Erklärung entstehen von selbst. Schreib sie nie in ein Kapitel.

`nonius.json` darf kurz sein, fehlende Felder ergänzt `bau`:

```json
{
  "angaben": { "titel": "Auslegung eines Lagerbocks", "autor": "", "studiengang": "Maschinenbau", "zitierstil": "numerisch",
    "abkuerzungen": [{ "kurz": "FEM", "lang": "Finite-Elemente-Methode" }] },
  "gestaltung": { "schrift": "Arial", "zeile": 1.5 },
  "kapitel": [
    { "datei": "kurzfassung.tex", "teil": "vorspann" },
    { "datei": "einleitung.tex", "teil": "haupt" },
    { "datei": "messwerte.tex", "teil": "anhang" }
  ]
}
```

## Ein Kapitel

```latex
\chapter{Festigkeitsnachweis}
\label{kap:nachweis}

\section{Belastung}
\label{kap:belastung}

Der Lagerbock trägt eine Zugkraft von \wert{F}. Er besteht aus S355, die Streckgrenze steht in der Norm \cite[S.~27]{dinen100252}.

%<rechnung>
F := 12 kN "Zugkraft" @Annahme
A := 200 mm^2 "Querschnitt" @Annahme
R_e := 355 MPa "Streckgrenze" @dinen100252 S. 27

σ := F/A = MPa "Zugspannung"
S := R_e/σ "Sicherheit gegen Fließen"
S >= 1,5
%</rechnung>

Nach \autoref{gl:sigma} beträgt die Zugspannung \wert{sigma}, die Sicherheit liegt bei \wert{S}.
```

Damit Nonius das Kapitel als Text zeigt und nicht als Quelltext, gelten ein paar Regeln:

- Ein Absatz ist **eine** Zeile, dazwischen eine Leerzeile. Harte Umbrüche mitten im Satz sehen im Editor zerhackt aus.
- Jede Datei beginnt mit `\chapter{…}` und `\label{kap:…}`, im Vorspann (Kurzfassung, Danksagung) mit `\addchap{…}`. Überschriften stehen allein in ihrer Zeile, ohne getippte Nummer.
- `%`, `&`, `#`, `_`, `$` im Text mit Backslash. `5 \%`, sonst ist der Rest der Zeile ein Kommentar.
- Anführungszeichen „so“. Griechische Buchstaben und Zeichen wie ≤, ±, ° gehen direkt.
- Nur die Umgebungen aus `references/text.md` benutzen. Andere funktionieren im PDF, stehen im Editor aber als Quelltext da, und den will der Nutzer nicht sehen.

Verweise: `\autoref{…}` („Abbildung 2.1“), `\eqref{gl:…}` für Gleichungen in Klammern, `auf Seite~\pageref{…}`. Jedes Bild und jede Tabelle wird im Text mindestens einmal genannt. Zitate: `\cite[S.~12]{key}` vor dem Satzpunkt, `\cite[vgl.][S.~12]{key}` sinngemäß, `\textcite[S.~12]{key}` mit dem Namen im Satz.

Bilder, Tabellen, Listen, Zeichenformate, abgesetzte Formeln und Fußnoten mit Mustern zum Kopieren: **`references/text.md`**. Lies es, bevor du das erste Bild oder die erste Tabelle schreibst.

## Rechnungen

Eine Zeile ist `Name := Ausdruck = Zieleinheit "Beschreibung" @Quelle Stelle | Anzeige`. Alles ab der Zieleinheit ist freiwillig.

```
%<rechnung>
d := 16 mm "Durchmesser" @Annahme
A := π·d^2/4 = mm^2 "Querschnitt"
σ_v := wurzel(σ^2 + 3·τ^2) = MPa "Vergleichsspannung"
σ_x(x) := F/(π·x^2/4)
d_min := nullstelle(σ_x(x) == R_e/1,5; x; 5 mm; 40 mm) = mm "Mindestdurchmesser"
diagramm(σ_x(x); x; 12 mm; 30 mm) = MPa "Zugspannung über dem Durchmesser"
S >= 1,5
%</rechnung>
```

Dezimalkomma, Argumente mit Semikolon, Einheit direkt hinter die Zahl. Gerechnet wird durch alle Kapitel von oben nach unten, eine Größe muss also weiter oben stehen als ihre Verwendung. Nonius setzt daraus Formel, eingesetzte Werte, Ergebnis und Gleichungsnummer; dieselbe Formel noch einmal als `equation` zu tippen ist doppelt. Marken entstehen von selbst: `gl:sigma_v` für σ_v, `abb:diagramm-1` für das erste Diagramm. `bau` listet alle auf.

Fallen, die leicht passieren:

- **Eingangswerte brauchen eine Herkunft**: `@schlüssel S. 27` oder `@Annahme`. So sieht der Prüfer, woher die 355 MPa kommen.
- **Der Punkt ist ein Dezimalpunkt.** `1.250 mm` sind 1,25 mm.
- **Buchstabe hinter einer Zahl ist eine Einheit.** `2 m` sind zwei Meter, die Variable m braucht `2·m`.
- **Ein verfehlter Nachweis ist ein Ergebnis.** `bau` führt ihn als Fehler, weil so keine Arbeit abgegeben wird. Dreh nicht an Last, Werkstoff oder geforderter Sicherheit, bis es passt. Prüf die Formel, sonst nenn dem Nutzer Wert und mögliche Abhilfe (`nullstelle` liefert das nötige Maß).
- **Gespeicherte Blöcke** sehen anders aus: `% ` vor jeder Zeile, darunter `%<satz …>` und LaTeX. Ändere darin nur die Zeilen mit `% `, den Teil ab `%<satz` lässt du unberührt, `bau` erneuert ihn. Oder du schreibst den ganzen Block neu in der rohen Form von oben.

Matrizen, Integrale, Gleichungssysteme, Messdaten aus CSV, eigene Funktionen, alle Einheiten und die Anzeigestufen: **`references/rechnen.md`**. Vor der ersten größeren Rechnung lesen.

## 3D-Modelle

`step` kopiert die Datei in die Arbeit, misst Volumen, Oberfläche, Hülle und alle Zylinderdurchmesser, zeichnet die Ansichten und druckt passende Rechenzeilen und Bildblöcke aus, die du nur noch einfügst:

```
m := modell("Halter"; "volumen")·2700 kg/m^3 = g "Masse des Halters"
```

Die Bohrungsdurchmesser aus der Ausgabe helfen beim Rechnen, etwa für Lochleibung. Soll erst ein Modell entstehen, bau es mit einem CAD-Skill oder build123d, exportiere STEP und nimm dann `step`. Tausch, Ansichten, Dichten und Baugruppen: **`references/modelle.md`**.

## Literatur

Erfinde keine Quelle, keine Seitenzahl und kein Zitat. Eine falsche Quelle fällt in der Abschlussarbeit auf den Menschen zurück, der unterschreibt. Bibliografische Daten nimmst du aus dem, was der Nutzer liefert, oder aus einer Suche, die du belegen kannst. Kennst du die Seite nicht, zitiere ohne Seite; Nonius erinnert daran. Eintragsarten, Pflichtfelder, Normen, Schlüssel und PDFs: **`references/literatur.md`**.

## Übergabe

Sag dem Nutzer knapp, was in der Arbeit steht, welche Ergebnisse herauskamen, welche Werte du angenommen hast und was offen ist. Bei Abschlussarbeiten gehört der Einsatz von KI meist in die Erklärung: `angaben.hilfsmittel` ist das Feld dafür. Weise einmal darauf hin, statt es ungefragt auszufüllen.
