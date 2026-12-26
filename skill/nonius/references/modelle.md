# 3D-Modelle

```
step Arbeit.nonius halter.step --name Halter --dichte 2700 --ansicht iso,vorne
```

Liest STEP (`.step`, `.stp`), IGES und BREP. Der Befehl kopiert die Datei nach `modelle/`, trägt Messwerte und Ansichten in `nonius.json` ein und legt die Bilder in `bilder/` ab. In Nonius lässt sich das Modell danach drehen und vermessen. Nichts davon von Hand eintragen, die App erwartet Netzfehler, Kamerarichtung und Dateinamen in genau dieser Form.

`--name` ist der Name in `modell("Halter"; …)`. Kurz halten, er steht in der Formel. `messe teil.step` zeigt alles an, ohne eine Arbeit zu ändern.

**Ansichten**: `iso`, `vorne`, `hinten`, `links`, `rechts`, `oben`, `unten`. Z zeigt nach oben, `vorne` schaut entlang +Y. Sieh dir jedes erzeugte Bild an. Liegt das wichtige Merkmal auf der Rückseite, nimm eine andere Ansicht. Meist reicht eine Raumansicht, dazu eine Seitenansicht, wenn der Text Maße daran erklärt.

**Messwerte**: `"volumen"`, `"oberfläche"`, `"länge"` (x), `"breite"` (y), `"höhe"` (z). Länge, Breite, Höhe sind die Hülle in den Achsen der Datei. Ist das Modell nicht geschlossen, gibt es kein Volumen; dann ist der STEP-Export schuld, nicht Nonius.

```
%<rechnung>
ρ := 2700 kg/m^3 "Dichte Aluminium" @Annahme
V := modell("Halter"; "volumen") = mm^3 "Volumen des Halters"
m := V·ρ = g "Masse des Halters"
%</rechnung>
```

Übliche Dichten in kg/m³: Stahl 7850, Edelstahl 7900, Aluminium 2700, Titan 4430, Grauguss 7200, Messing 8500, PLA 1240, PETG 1270, ABS 1040, PA12 1010. Gedruckte Teile wiegen je nach Füllung weniger; das im Text sagen.

**Zylinder**: Die Ausgabe nennt alle Durchmesser, getrennt nach innen und außen. Bohrungen, Senkungen und Verrundungen sind darin gemischt. Übernimmst du einen Durchmesser in die Rechnung, schreib ihn als Eingangswert mit `@Annahme` und erwähne im Text, dass er aus dem Modell stammt.

**Neuer Stand**: `step` mit gleichem `--name` ersetzt Datei, Messwerte und alle Bilder. Rechnungen und Text ziehen nach dem nächsten `bau` nach.

**Baugruppen** kommen als ein Modell mit Gesamtvolumen. Eine Masse stimmt dann nur, wenn alle Teile dieselbe Dichte haben. Sonst die Teile einzeln einfügen und die Massen addieren.

**Modell selbst bauen**: Fehlt die STEP-Datei, mit build123d oder einem CAD-Skill erzeugen (`export_step(part, "halter.step")`), Maße vorher mit dem Nutzer klären und Volumen aus dem CAD mit der Ausgabe von `step` vergleichen. Beide sollten auf Promille übereinstimmen.
