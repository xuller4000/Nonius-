# Rechnen in Nonius

Inhalt: Zeilenarten · Zahlen und Einheiten · Operatoren · Funktionen · Matrizen · Messdaten · Diagramme · Anzeige im PDF · Namen und Marken · Fehlermeldungen

## Zeilenarten

| Zeile | Bedeutung |
|---|---|
| `F := 12 kN "Zugkraft" @Annahme` | Eingangswert |
| `σ := F/A = MPa "Zugspannung"` | berechnete Größe in der gewünschten Einheit |
| `σ_x(x) := F/(π·x^2/4)` | Funktion, mehrere Argumente mit Semikolon `f(x; y)` |
| `F_1 + F_2 = kN` | nur ausrechnen, ohne Namen |
| `S >= 1,5` | Nachweis, wird als erfüllt oder nicht erfüllt gesetzt. Kein Name, keine Einheit. Auch `S >= 1,5 und σ < R_e` |
| `diagramm(…)` | Kurve oder Messpunkte als Abbildung |
| Leerzeile | trennt Gruppen, die Gleichungen stehen dann abgesetzt |

Reihenfolge hinter dem Ausdruck: `= Einheit`, `"Beschreibung"`, `@Quelle Stelle`, `| Anzeige`. Kommentare im Block gibt es nicht, Erklärungen stehen als Text zwischen zwei Blöcken. Kurze Blöcke mit Text dazwischen lesen sich besser als ein langer.

Die Beschreibung landet im Formelzeichenverzeichnis. Ohne sie fehlt die Größe dort. Quelle ist ein Schlüssel aus `literatur.bib` mit freier Stelle (`@wittel2021 Tab. 3-1`) oder `@Annahme`.

## Zahlen und Einheiten

`12,5` und `12.5` sind gleich, `1.250` ist also 1,25. Zehnerpotenzen `2,1e5`. Tausender ohne Trennzeichen.

Einheit direkt hinter die Zahl, zusammengesetzt ohne Leerzeichen: `85 N·m`, `7850 kg/m^3`, `9,81 m/s^2`, `1500 1/min`, `12e-6 1/K`. Mit Leerzeichen um den Schrägstrich (`12 kN / m`) wäre m eine Variable.

Bekannt sind mit den üblichen Vorsätzen: m dm cm mm µm nm km, kg g mg t, s ms µs min h, A, K °C, mol, cd, N mN kN MN, Pa hPa kPa MPa GPa bar mbar, J mJ kJ MJ GJ Wh kWh, W mW kW MW GW, V Ω F H T Wb C Ah, Hz kHz MHz GHz, l L ml, rad ° deg, %.

N/mm² schreibst du als `MPa` oder `N/mm^2`. Einheiten rechnet Nonius um und prüft sie. Passt die Zieleinheit nicht, ist meist die Formel falsch, nicht die Einheit.

Temperaturen: `T := 20 °C` ist eine absolute Temperatur (293 K). Differenzen in K angeben: `ΔT := 40 K`.
Drehzahl: `n := 1500 1/min`, Leistung in Moment `M := P/(2·π·n) = N·m`.

Angezeigt werden drei gültige Stellen, ab 100 ganze Zahlen. Gerechnet wird mit voller Genauigkeit. Gewollt runden: `d := aufrunden(d_min; 1 mm) = mm`.

## Operatoren

`+ - · * × / ^`, `²` und `³`, `√x`, `|x|`, Klammern, `und`, `oder`, `<= >= < > == !=` (auch ≤ ≥). Konstanten `π`, `e`, `g` (Fallbeschleunigung), `∞`. Diese Namen nicht überschreiben.

## Funktionen

| Aufruf | |
|---|---|
| `wurzel(x)`, `wurzel(x; 3)` | Quadratwurzel, n-te Wurzel |
| `sin cos tan arcsin arccos arctan`, `arctan(y; x)`, `sinh cosh tanh` | Winkel mit Einheit: `sin(30°)`, Ergebnis `arctan(y; x) = °` |
| `exp ln log` | `log` ist zur Basis 10 |
| `min(a; b)`, `max(a; b)` | auch über eine Liste |
| `wenn(bedingung; dann; sonst)` | Fallunterscheidung |
| `runde(x; 2)`, `runde(x; 0,1 mm)`, `aufrunden(d; 5 mm)` | Stellen oder Schrittweite |
| `interp(xListe; yListe; x)` | linear zwischen Tabellenwerten |
| `integral(f(x); x; a; b)` | bestimmtes Integral |
| `ableitung(f(x); x; stelle)` | Ableitung an einer Stelle |
| `summe(i^2; i; 1; 10)`, `summe(liste)` | |
| `nullstelle(f(x) == ziel; x; von; bis)` | löst nach x auf, der Bereich muss die Lösung einschließen |
| `mittel(liste)`, `stabw(liste)`, `anzahl(liste)` | Standardabweichung der Stichprobe |
| `bereich(von; bis; n)` | Liste mit n Schritten, also n + 1 Werten |
| `loese(A; b)` | lineares Gleichungssystem A·x = b |
| `det inv transp norm kreuz eigenwerte` | |
| `csv("datei.csv"; 1)` | Spalte aus `daten/` |
| `modell("Name"; "volumen")` | Messwert eines STEP-Modells, siehe `modelle.md` |

`nullstelle` ist oft besser als eine von Hand umgestellte Formel: Die Funktion bleibt lesbar, und `d_min` wird nachvollziehbar.

## Matrizen und Vektoren

Zeilen in eckigen Klammern, die Einheit dahinter:

```
K := [[2; -1]; [-1; 3]] kN/mm "Steifigkeit" @Annahme
f := [1; 2] kN "Lastvektor" @Annahme
u := loese(K; f) = mm "Verschiebungen"
u_max := max(u) = mm "größte Verschiebung"
R := K·u = kN "Kontrolle"
```

Zugriff ab 1: `u[2]`, `K[1; 2]`. Vektor mal Vektor ist das Skalarprodukt, `kreuz(a; b)` das Kreuzprodukt. Eine Matrix hat eine Einheit für alle Einträge.

## Messdaten

CSV mit Kopfzeile nach `daten/` legen, Trennzeichen Semikolon, Komma oder Tabulator. Spalte über Nummer oder Überschrift, Einheit mit `·1 mm` anhängen und als Zieleinheit wiederholen:

```
s := csv("zugversuch.csv"; "Weg")·1 mm = mm "Weg" @Annahme
F_m := csv("zugversuch.csv"; "Kraft")·1 kN = kN "Kraft" @Annahme
F_max := max(F_m) = kN "Höchstkraft"
c := (s·F_m)/(s·s) = kN/mm "Steifigkeit"
diagramm(s; F_m) = kN "Kraft über dem Weg"
```

Die Zeile für `c` ist die Ausgleichsgerade durch den Ursprung: Vektor mal Vektor ist das Skalarprodukt. Nur den linearen Bereich nehmen, notfalls als eigene CSV.

Herkunft eigener Messungen im Text erklären. Lange Listen mit `| verborgen` aus dem PDF halten.

## Diagramme

`diagramm(σ_x(x); x; 12 mm; 30 mm) = MPa "Titel"` zeichnet eine Funktion, `diagramm(f(x); g(x); x; a; b)` mehrere Kurven mit Legende, `diagramm(xListe; yListe)` Punkte. Die Beschreibung wird zur Bildunterschrift, die Marke ist `abb:diagramm-1`, dann `-2` und so weiter in der Reihenfolge der ganzen Arbeit. Im Text mit `\autoref{abb:diagramm-1}` nennen. Kommt vorn ein Diagramm dazu, verschieben sich die Nummern; `bau` zeigt den Stand unter „Verweisziele“.

Hilfsfunktionen für Diagramme mit sprechenden Namen, etwa `σ_x(x)`, denn der Name steht an der Achse.

## Anzeige im PDF

Am Zeilenende: `| rechengang` Formel, eingesetzte Werte, Ergebnis (Vorgabe bei berechneten Größen), `| formel` Formel und Ergebnis, `| ergebnis` nur das Ergebnis (Vorgabe bei Eingangswerten), `| verborgen` rechnet mit, erscheint aber nicht.

Lange Zwischengrößen verbergen, die entscheidenden Schritte mit Rechengang zeigen.

## Namen und Marken

`σ_v`, `F_1`, `R_p02`, `d_min`, `Δl`, `α`, auch `sigma_v` für σ_v. Alles hinter dem ersten `_` steht tief. Umlaute gehen. Groß und klein ist verschieden.

Im Text und in Marken heißen Größen ohne Sonderzeichen: σ_v → `sigma_v`, Δl → `Delta-l`, σ → `sigma`, F_1 → `F_1`. `bau` druckt jede Marke aus, im Zweifel dort nachsehen. `\wert{sigma_v}` nimmt den letzten Wert vor der Textstelle, sonst den letzten überhaupt; damit funktioniert es auch in der Kurzfassung.

Dieselbe Größe zweimal festlegen ist erlaubt (zwei Lastfälle), aber schwer zu lesen. Besser `F_1` und `F_2`.

## Fehlermeldungen

| Meldung | Ursache |
|---|---|
| „… ist weiter oben nicht festgelegt“ | Tippfehler im Namen, oder die Größe steht in einem späteren Kapitel |
| „… ist keine Einheit, die ich kenne“ | hinter `=` steht die Zieleinheit, für eine Gleichung `==` benutzen |
| Einheiten passen nicht | Formel prüfen, oft fehlt ein Faktor oder eine Länge |
| Hinweis zu Variable und Einheit | `2 m` meint Meter, für die Variable `2·m` |
