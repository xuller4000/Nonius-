# Text, Bilder, Tabellen

Alles hier zeigt Nonius im Editor fertig gesetzt und bearbeitbar an. Halte dich an die Form der Muster, auch bei der Aufteilung auf Zeilen.

Inhalt: Überschriften · Zeichenformate · Listen und Absätze · Bilder · Tabellen · Formeln im Text · Verweise, Zitate, Werte · Kleinigkeiten · Gliederung

## Überschriften

`\chapter{…}`, `\section{…}`, `\subsection{…}`, `\subsubsection{…}`, im Vorspann `\addchap{…}`. In der nächsten Zeile die Marke `\label{kap:kurz}`, wenn darauf verwiesen wird. Kurze Marken ohne Umlaute und Leerzeichen.

## Zeichenformate

`\textbf{fett}`, `\textit{kursiv}`, `\uline{unterstrichen}`, `\sout{durchgestrichen}`, `\textsc{Kapitälchen}`, `\texttt{fest}`, `H\textsubscript{2}O`, `m\textsuperscript{2}`, `\textcolor[HTML]{C00000}{rot}`, `\markiert{FFF200}{Textmarker}`, `\groesse{14}{größer}` (Punkt), `\schrift{Arial}{andere Schrift}`.

Das Format beginnt und endet im selben Absatz. Einheitliches Aussehen gehört in die Gestaltung (`einstellungen.md`), nicht in einzelne Stellen.

## Listen und Absätze

```latex
\begin{itemize}
\item Erster Punkt
\item Zweiter Punkt
\end{itemize}
```

Ebenso `enumerate`, verschachtelt bis drei Ebenen. Für Absätze: `quote` (langes Zitat), `center`, `flushleft`, `flushright`, `\begin{spacing}{1.5}`. `\begin` und `\end` stehen allein in der Zeile.

Seitenumbruch `\clearpage`, senkrechter Abstand `\vspace{10mm}`, Zeilenumbruch im Absatz `\\` am Zeilenende.

## Bilder

Datei nach `bilder/`, Name klein, ohne Leerzeichen und Umlaute.

```latex
\begin{figure}[htbp]
\centering
\includegraphics[width=0.70\linewidth]{bilder/pruefstand.png}
\caption{Prüfstand mit eingespanntem Lagerbock}
\label{abb:pruefstand}
\end{figure}
```

Ein Bild je `figure`, Breite als Anteil von `\linewidth`. Fremde Bilder brauchen die Quelle in der Unterschrift: `\caption{Kerbfaktoren \cite[S.~95]{wittel2021}}`. Diagramme aus Rechnungen entstehen im Rechenblock, nicht als Bild.

## Tabellen

```latex
\begin{table}[htbp]
\centering
\caption{Untersuchte Lastfälle}
\label{tab:lastfaelle}
\begin{tabular}{lrr}
\toprule
Lastfall & Kraft in kN & Sicherheit \\
\midrule
Anfahren & 12 & \wert{S_1} \\
Betrieb & 8 & \wert{S_2} \\
\bottomrule
\end{tabular}
\end{table}
```

Spalten nur `l`, `c`, `r`. Jede Zeile hat gleich viele Zellen, leere als `{}`. Kein `\multicolumn`, `\multirow`, `\cline`, `p{…}`; solche Tabellen kann der Nutzer in Nonius nicht mehr anklicken. Zu breite Tabellen aufteilen oder kürzer formulieren. In den Zellen gehen Formate, Formeln, Zitate und `\wert{…}`.

Farbiger Kopf: `\rowcolor[HTML]{DCE6F1}` vor der Kopfzeile. Mit Gitter: Spalten `|l|r|` und `\hline` nach jeder Zeile statt der drei Linien.

## Formeln im Text

Im Satz `$F = m \cdot a$`. Abgesetzt:

```latex
\begin{equation}
\sigma_v = \sqrt{\sigma^2 + 3\tau^2}
\label{gl:gestaltaenderung}
\end{equation}
```

Auch `align` und `gather`, mit Stern ohne Nummer. Nimm das für Herleitungen und Theorie. Sobald Zahlen eingesetzt werden, gehört es in eine Rechnung, weil Nonius dann rechnet und die Einheit prüft. Marken wie `gl:sigma` meiden, wenn eine Rechnung σ berechnet, sonst gibt es sie doppelt.

## Verweise, Zitate, Werte

| | |
|---|---|
| `\autoref{abb:x}` | „Abbildung 2.1“, auch für Kapitel, Tabellen, Gleichungen |
| `\autoref{abb:x} auf Seite~\pageref{abb:x}` | mit Seite |
| `\ref{kap:x}`, `\nameref{kap:x}`, `\eqref{gl:x}` | nur Nummer, Titel, Nummer in Klammern |
| `\cite[S.~12]{key}`, `\cite[vgl.][S.~12]{key}`, `\cite{a,b}` | Beleg vor dem Satzpunkt |
| `\textcite[S.~12]{key}` | „Wittel u. a. [3, S. 12]“ im Satz |
| `\wert{sigma_v}` | Zahl mit Einheit aus der Rechnung, keine Einheit dahinter schreiben |

`\autoref` schreibt das Wort selbst, „Abbildung \autoref{…}“ wäre doppelt. Der Zitierstil steckt in den Einstellungen, der Text bleibt bei jedem Stil gleich.

## Kleinigkeiten

- `\footnote{…}` direkt hinter dem Wort oder Satzzeichen.
- `\href{https://…}{Text}` für Links. `%`, `#`, `&` in der Adresse mit Backslash.
- `\notiz{Prüfer fragen}` für offene Punkte. Steht nicht im fertigen PDF, wird vor der Abgabe gemeldet.
- `z.\,B.`, `d.\,h.`, `S.~12`, `5~mm`: schmales oder festes Leerzeichen, damit nichts auseinanderreißt.
- Abkürzung beim ersten Mal ausschreiben: „Finite-Elemente-Methode (FEM)“. `bau` nennt solche, die noch nicht im Abkürzungsverzeichnis stehen (`angaben.abkuerzungen`).

## Übliche Gliederung

Vorspann: Kurzfassung (halbe Seite, mit den Ergebnissen als `\wert{…}`), bei Bedarf Abstract. Hauptteil: Einleitung mit Ziel und Aufbau, Grundlagen, Konzept oder Methode, Berechnung oder Versuch, Diskussion, Fazit. Anhang: Messwerte, Zeichnungen, lange Rechnungen. Hat die Hochschule eine Vorgabe, gilt die.
