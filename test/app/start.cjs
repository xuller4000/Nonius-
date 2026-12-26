// Gemeinsamer Start für die App-Tests: eigene Daten, eigenes Fenster
let pw;
try { pw = require('playwright'); } catch { pw = require('playwright-core'); }
const { _electron } = pw;
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const wurzel = path.join(__dirname, '..', '..');
exports.starte = async (daten = fs.mkdtempSync(path.join(os.tmpdir(), 'nonius-app-'))) => {
  const app = await _electron.launch({ colorScheme: process.env.NONIUS_DUNKEL ? 'dark' : 'light', executablePath: process.env.NONIUS_APP ?? path.join(wurzel, 'node_modules/electron/dist/electron'), args: [...(process.platform === 'linux' ? ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []), ...(process.env.NONIUS_APP ? [] : [wurzel])], env: { ...process.env, NONIUS_DATEN: daten } });
  const fehler = [];
  const horch = (s) => { s.on('pageerror', (e) => fehler.push(e.message + '\n' + (e.stack ?? '').split('\n').slice(1, 4).join('\n'))); s.on('console', (m) => { if (m.type() === 'error') fehler.push(m.text()); }); };
  app.on('window', async (w) => { horch(w); const c = await w.context().newCDPSession(w).catch(() => undefined); await c?.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {}); });
  const start = await app.firstWindow();
  horch(start);
  return { app, start, fehler, daten, prozess: app.process() };
};
exports.naechstes = (app, f) => Promise.all([app.waitForEvent('window'), f()]).then(([w]) => w);

const S = process.env.NONIUS_BILDER;
/** Öffnet ein Fenster und gibt handliche Helfer dazu */
exports.arbeit = async (x, wahl) => {
  await x.start.waitForSelector('.kachel');
  return exports.helfer(await exports.naechstes(x.app, () => x.start.click(`text=${wahl}`).catch((e) => {
    // Das Startfenster schließt sich mit dem Klick, manchmal vor seiner Quittung. Ob er gewirkt hat, zeigt das neue Fenster.
    if (!/has been closed/.test(e.message)) throw e;
  })));
};
exports.helfer = async (w) => {
  await w.waitForFunction(() => !!window.__nonius?.ed);
  w.text = () => w.evaluate(() => window.__nonius.ed.view.state.doc.toString());
  w.tu = (b) => w.evaluate((x) => window.__nonius.tu(x), b);
  w.t = (s) => w.keyboard.type(s, { delay: 3 });
  const TASTE = process.platform === 'darwin' ? { 'Control+z': 'Meta+z', 'Control+End': 'Meta+ArrowDown', 'Control+Shift+ArrowLeft': 'Alt+Shift+ArrowLeft' } : {};
  w.p = async (...k) => { for (const x of k) await w.keyboard.press(TASTE[x] ?? x); };
  w.foto = async (n) => { if (S) { await w.waitForTimeout(350); await w.screenshot({ path: path.join(S, `${n}.png`) }); } };
  return w;
};
exports.waehlt = (app, ...pfade) => app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: p }); }, pfade);
exports.speichert = (app, pfad) => app.evaluate(({ dialog, shell }, p) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: p }); shell.showItemInFolder = () => {}; }, pfad);
exports.antwortet = (app, n) => app.evaluate(({ dialog }, r) => { dialog.showMessageBox = async () => ({ response: r }); }, n);
exports.ende = async ({ app, prozess }) => {
  if (prozess.exitCode !== null) return;
  await Promise.race([app.evaluate((e) => { setTimeout(() => e.app.exit(0), 50); }).catch(() => {}), new Promise((r) => setTimeout(r, 2000))]);
  prozess.kill('SIGKILL');
};
/** Beendet wie mit ⌘Q und wartet, bis der Prozess wirklich weg ist */
exports.beende = async ({ app, prozess }) => {
  let uhr;
  const aus = new Promise((r, f) => { prozess.once('exit', r); uhr = setTimeout(() => f(new Error('Nonius läuft nach dem Beenden weiter')), 15000); });
  await app.evaluate((e) => { setTimeout(() => e.app.quit(), 10); });
  await aus;
  clearTimeout(uhr);
};
