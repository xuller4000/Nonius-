import { LEERE_ANGABEN, type Angaben, type Teil } from './vorlage';

export interface Vorgabe { angaben: Angaben; kapitel: { datei: string; teil: Teil; text: string }[]; bib: string }

/** Erfundenes Beispiel zum Ausprobieren. Die Literatur besteht aus bekannten, echten Werken. */
export const BEISPIEL: Vorgabe = {
  angaben: {
    ...LEERE_ANGABEN,
    titel: 'Festigkeitsnachweis eines Zugankers mit Torsionsbelastung',
    untertitel: 'Beispielarbeit zum Ausprobieren von Nonius',
    autor: 'Alex Beispiel', matrikel: '00000000', studiengang: 'Maschinenbau', hochschule: 'Musterhochschule',
  },
  kapitel: [
    { datei: 'kurzfassung.tex', teil: 'vorspann', text: `\\addchap{Kurzfassung}

Ein Zuganker wird auf Zug und Torsion nachgerechnet. Die Vergleichsspannung beträgt \\wert{sigma_v}, die Sicherheit gegen Fließen liegt bei \\wert{S}. Alle Zahlen in diesem Absatz stammen aus der Rechnung in \\autoref{kap:nachweis}. Änderst du dort den Durchmesser, ändern sie sich mit.
` },
    { datei: 'einleitung.tex', teil: 'haupt', text: `\\chapter{Einleitung}
\\label{kap:einleitung}

Zuganker werden selten nur gezogen. Schon beim Anziehen der Mutter kommt ein Torsionsmoment dazu, und genau das wird in der Praxis gern vergessen \\cite{wittel2021}.

\\section{Ziel}

Diese Beispielarbeit zeigt, wie Text, Rechnung und Literatur in Nonius zusammenspielen. Klick in eine Rechnung und ändere einen Wert.

\\begin{itemize}
\\item Knöpfe oben fügen Rechnungen, Bilder, Tabellen und Zitate ein.
\\item Mit @ zitierst du, mit \\# verweist du auf Kapitel, Bilder und Gleichungen.
\\end{itemize}
` },
    { datei: 'nachweis.tex', teil: 'haupt', text: `\\chapter{Festigkeitsnachweis}
\\label{kap:nachweis}

\\section{Belastung und Werkstoff}

Der Anker besteht aus Baustahl. Die Eingangswerte sind:

%<rechnung>
F := 12 kN "Zugkraft"
d := 16 mm "Durchmesser"
T := 85 N·m "Torsionsmoment"
R_e := 355 MPa "Streckgrenze" @din10025
%</rechnung>

\\section{Spannungen}

Querschnitt und Widerstandsmoment folgen aus dem Durchmesser $d$. Daraus ergeben sich Zug- und Schubspannung sowie die Vergleichsspannung nach der Gestaltänderungsenergiehypothese \\cite{wittel2021}.

%<rechnung>
A := π·d^2/4 = mm^2 "Querschnitt"
W_p := π·d^3/16 = mm^3 "polares Widerstandsmoment"
σ := F/A = MPa "Zugspannung"
τ := T/W_p = MPa "Schubspannung"
σ_v := wurzel(σ^2 + 3·τ^2) = MPa "Vergleichsspannung"
S := R_e/σ_v "Sicherheit gegen Fließen"
S >= 1,5
%</rechnung>

Mit \\wert{sigma_v} bleibt der Anker unter der Streckgrenze von \\wert{R_e}.

\\section{Einfluss des Durchmessers}

Wie stark der Durchmesser eingeht, zeigt die Vergleichsspannung als Funktion von $x$.

%<rechnung>
σ_x(x) := wurzel((F/(π·x^2/4))^2 + 3·(T/(π·x^3/16))^2)
d_min := nullstelle(σ_x(x) == R_e/1,5; x; 5 mm; 40 mm) = mm "kleinster zulässiger Durchmesser"
diagramm(σ_x(x); x; 12 mm; 30 mm) = MPa "Vergleichsspannung über dem Durchmesser"
%</rechnung>

Gerade noch zulässig wäre ein Durchmesser von \\wert{d_min}.

\\begin{table}[htbp]
\\centering
\\caption{Untersuchte Lastfälle}
\\label{tab:lastfaelle}
\\begin{tabular}{lll}
\\toprule
Lastfall & Zugkraft & Torsionsmoment \\\\
\\midrule
Montage & 12 kN & 85 Nm \\\\
Betrieb & 12 kN & 0 \\\\
\\bottomrule
\\end{tabular}
\\end{table}

Beide Lastfälle stehen in \\autoref{tab:lastfaelle}.
` },
    { datei: 'fazit.tex', teil: 'haupt', text: `\\chapter{Fazit}
\\label{kap:fazit}

Der Anker hält. Die Sicherheit beträgt \\wert{S} bei einem Durchmesser von \\wert{d}.
` },
  ],
  bib: `@book{wittel2021,
  author = {Wittel, Herbert and Spura, Christian and Jannasch, Dieter},
  title = {Roloff/Matek Maschinenelemente},
  subtitle = {Normung, Berechnung, Gestaltung},
  edition = {25},
  publisher = {Springer Vieweg},
  location = {Wiesbaden},
  year = {2021}
}

@manual{din10025,
  title = {DIN EN 10025-2: Warmgewalzte Erzeugnisse aus Baustählen},
  organization = {Deutsches Institut für Normung},
  date = {2019-10}
}
`,
};
