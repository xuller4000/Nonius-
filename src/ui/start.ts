import { h, icon } from './h';

const wann = (t: number) => {
  const tage = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5);
  return tage <= 0 ? `Heute, ${new Date(t).toLocaleTimeString('de', { hour: '2-digit', minute: '2-digit' })}` : tage === 1 ? 'Gestern' : new Date(t).toLocaleDateString('de', { day: 'numeric', month: 'long', year: 'numeric' });
};
export const LOGO = '<svg viewBox="0 0 120 120" width="104" height="104" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fdfdfe"/><stop offset="1" stop-color="#dfe3ea"/></linearGradient></defs><rect x="6" y="6" width="108" height="108" rx="25" fill="url(#lg)" stroke="#0000001f"/><g stroke="#1d2430" stroke-width="3" stroke-linecap="round"><path d="M22 58V34M34 58V44M46 58V44M58 58V44M70 58V34M82 58V44M94 58V44"/></g><path d="M16 60h88" stroke="#1d2430" stroke-width="2"/><g stroke="#e5484d" stroke-width="3" stroke-linecap="round"><path d="M28 64v20M38.500 64v11M49 64v11M59.500 64v11M70 64v20M80.500 64v11M91 64v11"/></g></svg>';

export async function start(app: HTMLElement) {
  document.body.classList.add('startfenster');
  const { zuletzt, entwuerfe } = await window.nonius.startInfo();
  const logo = h('div', { class: 'logo' });
  logo.innerHTML = LOGO;
  const kachel = (zeichen: string, t: string, u: string, f: () => void) => h('button', { class: 'kachel', type: 'button', onclick: f }, icon(zeichen, 26), h('span', {}, h('b', {}, t), h('small', {}, u)));
  const eintrag = (z: { pfad: string; name: string; ort: string; zeit: number }) => h('button', { class: 'eintrag', type: 'button', onclick: () => void window.nonius.startPfad(z.pfad) }, icon('text', 22), h('span', {}, h('b', {}, z.name), h('small', {}, z.ort)), h('time', {}, wann(z.zeit)));
  app.replaceChildren(h('div', { class: 'start' },
    h('section', { class: 'start-links' }, logo, h('h1', {}, 'Nonius'), h('p', {}, 'Schreiben, rechnen, belegen.'),
      kachel('neu', 'Neue Arbeit', 'Leeres Dokument mit Gliederung', () => void window.nonius.startNeu()),
      kachel('ordner', 'Öffnen …', 'Eine gesicherte Arbeit', () => void window.nonius.startOeffnen()),
      kachel('buch', 'Beispiel ansehen', 'Festigkeitsnachweis zum Ausprobieren', () => void window.nonius.startNeu('beispiel'))),
    h('section', { class: 'start-rechts' },
      entwuerfe.length ? [h('h2', {}, 'Noch nicht gesichert'), ...entwuerfe.map(eintrag)] : [],
      h('h2', {}, 'Zuletzt benutzt'), zuletzt.length ? zuletzt.map(eintrag) : h('p', { class: 'nichts' }, 'Hier stehen später deine Arbeiten.'))));
}
