// Gemeinsamer Start für die App-Tests: eigene Daten, eigenes Fenster
const { _electron } = require('playwright');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const wurzel = path.join(__dirname, '..');
exports.starte = async (daten = fs.mkdtempSync(path.join(os.tmpdir(), 'nonius-app-'))) => {
  const app = await _electron.launch({ executablePath: process.env.NONIUS_APP ?? path.join(wurzel, 'node_modules/electron/dist/electron'), args: [...(process.platform === 'linux' ? ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []), ...(process.env.NONIUS_APP ? [] : [wurzel])], env: { ...process.env, NONIUS_DATEN: daten } });
  const fehler = [];
  const horch = (s) => { s.on('pageerror', (e) => fehler.push(e.message + '\n' + (e.stack ?? '').split('\n').slice(1, 4).join('\n'))); s.on('console', (m) => { if (m.type() === 'error') fehler.push(m.text()); }); };
  app.on('window', horch);
  const start = await app.firstWindow();
  horch(start);
  return { app, start, fehler, daten };
};
exports.naechstes = (app, f) => Promise.all([app.waitForEvent('window'), f()]).then(([w]) => w);
