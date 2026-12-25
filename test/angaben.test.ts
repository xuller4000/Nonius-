import { describe, expect, it } from 'vitest';
import { ersetze, finde } from '../src/ui/ersetzen';
import { findeAbkuerzungen, tageBis } from '../src/ui/angaben';

describe('Angaben', () => {
  it('findet eingeführte Abkürzungen', () => {
    expect(findeAbkuerzungen(['Mit der Finite-Elemente-Methode (FEM) und dem Computer-Aided Design (CAD) nach Bild (Abb).\nDas Fahrerassistenzsystem (FAS) und noch einmal (FEM).'])).toEqual([
      { kurz: 'FEM', lang: 'Finite-Elemente-Methode' }, { kurz: 'CAD', lang: 'Computer-Aided Design' }, { kurz: 'FAS', lang: 'Fahrerassistenzsystem' }]);
  });
  it('zählt Tage bis zur Abgabe', () => {
    const heute = new Date(2027, 6, 1, 15);
    for (const t of ['15. Juli 2027', '15.07.2027', '15. 7. 2027', '2027-07-15']) expect(tageBis(t, heute), t).toBe(14);
    expect(tageBis('im Sommer', heute)).toBeUndefined();
    expect(tageBis('1. März 2028', new Date(2028, 1, 28))).toBe(2);
  });
});
describe('Ersetzen', () => {
  const t = 'Die Kraft \\label{kap:kraft} wirkt. Kraftfluss.\n%<rechnung>\nF := 3 kN "Kraft"\n%</rechnung>\n\\textbf{Kraft} und \\autoref{kap:kraft}';
  it('lässt Marken, Befehle und Rechnungen in Ruhe', () => {
    expect(finde(t, 'kraft', false, false).length).toBe(3);
    expect(finde(t, 'kraft', true, false).length).toBe(0);
    expect(ersetze(t, finde(t, 'Kraft', true, true), 'Last')).toBe(t.replace('Die Kraft', 'Die Last').replace('{Kraft}', '{Last}'));
    expect(finde(t, 'textbf', false, false)).toEqual([]);
  });
});
