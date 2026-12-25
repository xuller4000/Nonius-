// Hauptprozess: Fenster, Dateien, Menü
const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, session, shell, nativeTheme, systemPreferences } = require('electron');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { setze } = require('./satz.cjs');

const MAC = process.platform === 'darwin';
// Eigene Adresse statt file://, sonst laufen Hintergrundprozesse und WebAssembly nicht
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (process.env.NONIUS_DATEN) app.setPath('userData', process.env.NONIUS_DATEN);
app.setName('Nonius');
const daten = () => app.getPath('userData');
const ressourcen = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', 'vendor');
const TEXTDATEI = /\.(tex|bib|json|csv)$/i;

/** Fenster → offenes Dokument */
const offen = new Map();
const doku = (e) => offen.get(e.sender.id);

// ---------- Gedächtnis: zuletzt benutzt, Fenstergröße, Ansicht ----------
const merkDatei = () => path.join(daten(), 'gemerkt.json');
let gemerkt = { zuletzt: [], fenster: undefined, sitzung: [] };
const merke = (x) => {
  Object.assign(gemerkt, x);
  fs.mkdirSync(daten(), { recursive: true });
  fs.writeFileSync(merkDatei(), JSON.stringify(gemerkt, null, 2));
};
const istEntwurf = (p) => p.startsWith(path.join(daten(), 'Entwürfe'));
const alsZuletzt = (p) => {
  if (istEntwurf(p)) return;
  app.addRecentDocument(p);
  merke({ zuletzt: [p, ...gemerkt.zuletzt.filter((x) => x !== p)].slice(0, 12) });
  menue();
};
const sitzungMerken = () => merke({ sitzung: [...offen.values()].map((d) => d.pfad).filter(Boolean) });

// ---------- Dateien ----------
/** Pfad innerhalb der Arbeit, nie außerhalb */
function innen(d, rel) {
  const p = path.resolve(d.pfad, rel);
  if (p !== d.pfad && !p.startsWith(d.pfad + path.sep)) throw new Error('Pfad außerhalb der Arbeit');
  return p;
}
function schreibe(p, inhalt) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  // Erst daneben schreiben, dann tauschen: ein Absturz hinterlässt nie eine halbe Datei
  const t = `${p}.${process.pid}.neu`;
  fs.writeFileSync(t, inhalt);
  fs.renameSync(t, p);
}
function alleDateien(wurzel, rel = '') {
  const aus = [];
  for (const e of fs.readdirSync(path.join(wurzel, rel), { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const r = path.posix.join(rel, e.name);
    if (e.isDirectory()) aus.push(...alleDateien(wurzel, r));
    else aus.push(r);
  }
  return aus;
}
const istArbeit = (p) => fs.existsSync(path.join(p, 'nonius.json'));
const titelVon = (d) => (istEntwurf(d.pfad) ? 'Ohne Titel' : path.basename(d.pfad).replace(/\.nonius$/, ''));

function sichereStand(d, grund) {
  const ordner = path.join(d.pfad, '.verlauf');
  const text = alleDateien(d.pfad).filter((f) => TEXTDATEI.test(f));
  const h = crypto.createHash('md5');
  for (const f of text) if (f !== 'nonius.json') h.update(f).update(fs.readFileSync(path.join(d.pfad, f)));
  const summe = h.digest('hex').slice(0, 8);
  fs.mkdirSync(ordner, { recursive: true });
  const alt = fs.readdirSync(ordner).sort();
  if (alt.at(-1)?.includes(summe)) return;
  const j = new Date();
  const z = (n) => String(n).padStart(2, '0');
  const name = `${j.getFullYear()}-${z(j.getMonth() + 1)}-${z(j.getDate())} ${z(j.getHours())}-${z(j.getMinutes())}-${z(j.getSeconds())} ${summe} ${grund}`;
  for (const f of text) { const p = path.join(ordner, name, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.copyFileSync(path.join(d.pfad, f), p); }
  // Alle Stände der letzten 50, davor einer pro Tag
  const tage = new Set();
  for (const a of fs.readdirSync(ordner).sort().reverse().slice(50)) {
    const tag = a.slice(0, 10);
    if (tage.has(tag)) fs.rmSync(path.join(ordner, a), { recursive: true }); else tage.add(tag);
  }
}

// ---------- Fenster ----------
function fenster(pfad, art = 'arbeit') {
  const da = pfad && [...offen.values()].find((d) => d.pfad === pfad);
  if (da) { da.fenster.show(); da.fenster.focus(); return da.fenster; }
  const start = art === 'start';
  const f = new BrowserWindow({
    width: start ? 860 : gemerkt.fenster?.width ?? 1440, height: start ? 560 : gemerkt.fenster?.height ?? 900,
    minWidth: start ? 860 : 900, minHeight: start ? 560 : 600, resizable: !start,
    titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 19, y: 19 }, frame: MAC ? undefined : false,
    vibrancy: MAC ? 'sidebar' : undefined, visualEffectState: 'followWindow',
    backgroundColor: MAC ? '#00000000' : nativeTheme.shouldUseDarkColors ? '#1e1e1e' : '#f5f5f7', show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true },
  });
  const id = f.webContents.id;
  offen.set(id, { fenster: f, pfad, art, geaendert: false, laeuft: {} });
  try { f.webContents.session.setSpellCheckerLanguages(['de-DE', 'en-US']); } catch { /* macOS wählt selbst */ }
  f.once('ready-to-show', () => f.show());
  f.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  f.webContents.on('will-navigate', (e) => { if (e.url !== f.webContents.getURL()) e.preventDefault(); });
  f.webContents.on('context-menu', (_, p) => {
    const v = p.dictionarySuggestions.map((s) => ({ label: s, click: () => f.webContents.replaceMisspelling(s) }));
    if (p.misspelledWord) v.push({ label: 'Zum Wörterbuch hinzufügen', click: () => f.webContents.session.addWordToSpellCheckerDictionary(p.misspelledWord) }, { type: 'separator' });
    if (p.isEditable) v.push({ role: 'cut', label: 'Ausschneiden' }, { role: 'copy', label: 'Kopieren' }, { role: 'paste', label: 'Einsetzen' });
    else if (p.selectionText) v.push({ role: 'copy', label: 'Kopieren' });
    if (v.length) Menu.buildFromTemplate(v).popup({ window: f });
  });
  let zu = false;
  f.on('close', (e) => {
    const d = offen.get(id);
    if (!start && !zu) { const { width, height } = f.getNormalBounds(); merke({ fenster: { width, height } }); }
    if (zu || start || !d) return;
    e.preventDefault();
    // Offene Eingaben sichern lassen, dann erst schließen
    schliesse(d).then((ja) => { if (ja) { zu = true; f.close(); } });
  });
  f.on('closed', () => { const d = offen.get(id); d?.laeuft.prozess?.kill(); offen.delete(id); if (!beendet) sitzungMerken(); });
  f.loadURL(`app://nonius/index.html?art=${art}&mac=${MAC ? 1 : 0}`);
  if (pfad) { alsZuletzt(pfad); sitzungMerken(); }
  return f;
}

async function schliesse(d) {
  await new Promise((r) => {
    const uhr = setTimeout(r, 4000);
    ipcMain.once(`gesichert-${d.fenster.webContents.id}`, () => { clearTimeout(uhr); r(); });
    d.fenster.webContents.send('befehl', 'jetzt-sichern');
  });
  if (!istEntwurf(d.pfad)) { sichereStand(d, 'Schliessen'); return true; }
  if (!d.geaendert || beendet === 'behalten') return true; // Entwürfe kommen beim nächsten Start wieder
  const { response } = await dialog.showMessageBox(d.fenster, {
    type: 'question', message: 'Möchtest du diese Arbeit behalten?', detail: 'Du kannst sie sichern oder verwerfen.',
    buttons: ['Sichern …', 'Abbrechen', 'Verwerfen'], defaultId: 0, cancelId: 1,
  });
  if (response === 1) { beendet = false; return false; }
  if (response === 0) return sichernUnter(d);
  fs.rmSync(d.pfad, { recursive: true, force: true });
  return true;
}

async function sichernUnter(d) {
  const { filePath, canceled } = await dialog.showSaveDialog(d.fenster, {
    title: 'Sichern unter', buttonLabel: 'Sichern', defaultPath: path.join(app.getPath('documents'), `${titelVon(d) === 'Ohne Titel' ? d.vorschlag || 'Bachelorarbeit' : titelVon(d)}.nonius`),
    filters: [{ name: 'Nonius-Arbeit', extensions: ['nonius'] }],
  });
  if (canceled || !filePath) return false;
  const ziel = /\.nonius$/.test(filePath) ? filePath : `${filePath}.nonius`;
  if (ziel !== d.pfad) {
    if (fs.existsSync(ziel)) {
      // Der Dialog hat das Ersetzen bestätigt, fremde Ordner bleiben trotzdem unangetastet
      if (!istArbeit(ziel)) { dialog.showErrorBox('Sichern nicht möglich', 'Unter diesem Namen liegt etwas, das keine Nonius-Arbeit ist.'); return false; }
      await shell.trashItem(ziel);
    }
    const entwurf = istEntwurf(d.pfad) ? d.pfad : undefined;
    fs.cpSync(d.pfad, ziel, { recursive: true });
    d.pfad = ziel;
    if (entwurf) fs.rmSync(entwurf, { recursive: true, force: true });
  }
  d.geaendert = false;
  alsZuletzt(ziel);
  sitzungMerken();
  titelSetzen(d);
  return true;
}
function titelSetzen(d) {
  d.fenster.setTitle(titelVon(d));
  if (MAC && !istEntwurf(d.pfad)) d.fenster.setRepresentedFilename(d.pfad);
  d.fenster.webContents.send('titel', { titel: titelVon(d), entwurf: istEntwurf(d.pfad) });
}

function neu(vorlage = 'leer') {
  const p = path.join(daten(), 'Entwürfe', `${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}.nonius`);
  fs.mkdirSync(p, { recursive: true });
  // Den Inhalt legt das Fenster an, dort liegen die Vorlagen
  fs.writeFileSync(path.join(p, 'nonius.json'), JSON.stringify({ neu: vorlage }));
  startZu();
  return fenster(p);
}
function startZu() { for (const d of offen.values()) if (d.art === 'start') d.fenster.close(); }
async function oeffnen(von) {
  const r = await dialog.showOpenDialog(...[von, {
    buttonLabel: 'Öffnen', properties: MAC ? ['openFile', 'openDirectory'] : ['openDirectory'], filters: [{ name: 'Nonius-Arbeit', extensions: ['nonius'] }],
  }].filter(Boolean));
  if (!r.canceled) oeffnePfad(r.filePaths[0]);
}
function oeffnePfad(p) {
  p = path.resolve(p);
  if (!fs.existsSync(p) || !istArbeit(p)) {
    merke({ zuletzt: gemerkt.zuletzt.filter((x) => x !== p) }); menue();
    dialog.showErrorBox('Öffnen nicht möglich', fs.existsSync(p) ? `„${path.basename(p)}“ ist keine Nonius-Arbeit.` : `„${path.basename(p)}“ gibt es an dieser Stelle nicht mehr.`);
    return;
  }
  startZu();
  fenster(p);
}

// ---------- Verbindung zum Fenster ----------
const griff = (n, f) => ipcMain.handle(n, (e, ...a) => f(doku(e), ...a));
griff('start:info', () => ({
  zuletzt: gemerkt.zuletzt.filter((p) => fs.existsSync(p)).map((p) => ({ pfad: p, name: path.basename(p).replace(/\.nonius$/, ''), ort: path.dirname(p).replace(app.getPath('home'), '~'), zeit: fs.statSync(path.join(p, 'nonius.json')).mtimeMs })),
  entwuerfe: entwuerfe(),
}));
griff('start:neu', (_, v) => { neu(v); });
griff('start:oeffnen', (d) => oeffnen(d.fenster));
griff('start:pfad', (_, p) => { if (gemerkt.zuletzt.includes(p) || istEntwurf(p)) oeffnePfad(p); });
const EINSTELLUNGEN = { aussehen: 'system', rechtschreibung: true, fokus: false, schreibmaschine: false, stilles: true };
const einstellungen = () => ({ ...EINSTELLUNGEN, ...gemerkt.einstellungen });
const wendeAn = () => {
  const e = einstellungen();
  nativeTheme.themeSource = e.aussehen;
  session.defaultSession.setSpellCheckerEnabled(e.rechtschreibung);
};
griff('einstellungen', (_, x) => {
  if (x) {
    const neu = Object.fromEntries(Object.entries(x).filter(([k, v]) => (k === 'aussehen' ? ['system', 'light', 'dark'].includes(v) : k in EINSTELLUNGEN && typeof v === 'boolean')));
    merke({ einstellungen: { ...einstellungen(), ...neu } });
    wendeAn();
    for (const o of offen.values()) if (!o.fenster.isDestroyed()) o.fenster.webContents.send('einstellungen', einstellungen());
  }
  return einstellungen();
});
griff('akzent', () => (MAC ? `#${systemPreferences.getAccentColor().slice(0, 6)}` : undefined));

griff('lade', (d) => {
  const dateien = alleDateien(d.pfad);
  const texte = {};
  for (const f of dateien) if (TEXTDATEI.test(f)) texte[f] = fs.readFileSync(path.join(d.pfad, f), 'utf8');
  return { texte, dateien, titel: titelVon(d), entwurf: istEntwurf(d.pfad) };
});
griff('schreibe', (d, dateien) => {
  for (const [rel, t] of Object.entries(dateien)) schreibe(innen(d, rel), t);
});
griff('schreibeBinaer', (d, rel, b) => schreibe(innen(d, rel), Buffer.from(b)));
griff('lies', (d, rel) => fs.readFileSync(innen(d, rel)));
griff('loesche', async (d, rel) => { const p = innen(d, rel); if (p !== d.pfad && fs.existsSync(p)) await shell.trashItem(p).catch(() => fs.rmSync(p)); });
griff('geaendert', (d) => { d.geaendert = true; if (MAC && istEntwurf(d.pfad)) d.fenster.setDocumentEdited(true); });
griff('vorschlag', (d, n) => { d.vorschlag = n.replace(/[/:\\?*"<>|]/g, ' ').trim().slice(0, 80); });
griff('waehle', async (d, art) => {
  const f = { bild: ['png', 'jpg', 'jpeg', 'pdf'], step: ['step', 'stp', 'iges', 'igs', 'brep'], pdf: ['pdf'], csv: ['csv', 'txt'], bib: ['bib'] }[art];
  const r = await dialog.showOpenDialog(d.fenster, { buttonLabel: 'Einfügen', properties: ['openFile', 'multiSelections'], filters: [{ name: art.toUpperCase(), extensions: f }] });
  return r.canceled ? [] : r.filePaths.map((p) => ({ name: path.basename(p), daten: fs.readFileSync(p) }));
});
griff('setze', async (d) => {
  // Ein neuer Auftrag löst den laufenden ab
  d.laeuft.prozess?.kill('SIGKILL');
  const nr = (d.laeuft.nr = (d.laeuft.nr ?? 0) + 1);
  if (d.laeuft.fertig) await d.laeuft.fertig.catch(() => {});
  if (nr !== d.laeuft.nr) return { abgeloest: true };
  const bau = path.join(daten(), 'Satz', crypto.createHash('md5').update(d.pfad).digest('hex').slice(0, 12));
  d.laeuft.fertig = setze(d.pfad, bau, ressourcen, daten(), d.laeuft);
  const r = await d.laeuft.fertig;
  d.laeuft.prozess = undefined;
  if (nr !== d.laeuft.nr) return { abgeloest: true };
  if (r.ok) { d.pdf = path.join(bau, 'arbeit.pdf'); try { sichereStand(d, 'PDF'); } catch { /* Verlauf darf den Satz nicht stören */ } }
  return r;
});
griff('exportPdf', async (d) => {
  if (!d.pdf) return undefined;
  const r = await dialog.showSaveDialog(d.fenster, { buttonLabel: 'Exportieren', defaultPath: path.join(app.getPath('documents'), `${titelVon(d) === 'Ohne Titel' ? d.vorschlag || 'Arbeit' : titelVon(d)}.pdf`), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return undefined;
  fs.copyFileSync(d.pdf, r.filePath);
  shell.showItemInFolder(r.filePath);
  return path.basename(r.filePath);
});
griff('exportLatex', async (d) => {
  const r = await dialog.showSaveDialog(d.fenster, { buttonLabel: 'Exportieren', defaultPath: path.join(app.getPath('documents'), `${titelVon(d)} LaTeX.zip`), filters: [{ name: 'ZIP für Overleaf', extensions: ['zip'] }] });
  if (r.canceled || !r.filePath) return undefined;
  fs.rmSync(r.filePath, { force: true });
  const was = ['arbeit.tex', 'layout.tex', 'gestaltung.tex', 'werte.tex', 'formelzeichen.tex', 'literatur.bib', 'kapitel', 'bilder'].filter((n) => fs.existsSync(path.join(d.pfad, n)));
  await new Promise((ok, nein) => execFile('/usr/bin/zip', ['-r', '-X', '-q', r.filePath, ...was], { cwd: d.pfad }, (e) => (e ? nein(e) : ok())));
  shell.showItemInFolder(r.filePath);
  return path.basename(r.filePath);
});
griff('vorschau', (d) => {
  if (!d.pdf) return;
  // Kopie mit lesbarem Namen, damit der Druckauftrag nicht „arbeit“ heißt
  const p = path.join(path.dirname(d.pdf), `${titelVon(d)}.pdf`);
  fs.copyFileSync(d.pdf, p);
  return shell.openPath(p);
});
griff('verlauf', (d) => {
  const o = path.join(d.pfad, '.verlauf');
  return fs.existsSync(o) ? fs.readdirSync(o).sort().reverse() : [];
});
griff('verlaufHole', (d, name) => {
  const o = innen(d, path.join('.verlauf', path.basename(name)));
  if (!fs.existsSync(o)) return;
  sichereStand(d, 'vor dem Zurueckholen');
  for (const f of alleDateien(d.pfad)) if (/^kapitel\/.*\.tex$/.test(f)) fs.rmSync(path.join(d.pfad, f));
  fs.cpSync(o, d.pfad, { recursive: true });
  d.fenster.webContents.reload();
});
const ERLAUBT = new Set(['doi.org', 'api.crossref.org', 'api.datacite.org', 'services.dnb.de', 'openlibrary.org']);
griff('hole', async (_, url, accept) => {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !ERLAUBT.has(u.hostname)) throw new Error('Adresse nicht erlaubt');
  const r = await net.fetch(url, { headers: accept ? { Accept: accept } : {}, signal: AbortSignal.timeout(15000), credentials: 'omit' });
  return { status: r.status, text: await r.text() };
});
griff('aussen', (_, url) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); });
griff('frage', async (d, o) => (await dialog.showMessageBox(d.fenster, { type: 'question', message: o.frage, detail: o.detail, buttons: o.knoepfe, defaultId: 0, cancelId: o.knoepfe.length - 1 })).response);
griff('befehl', async (d, b) => {
  if (b === 'sichern') { if (istEntwurf(d.pfad)) await sichernUnter(d); else sichereStand(d, 'Sichern'); }
  if (b === 'sichern-unter') await sichernUnter(d);
  if (b === 'neu') neu();
  if (b === 'oeffnen') await oeffnen(d.fenster);
  if (b === 'zoom') { if (d.fenster.isMaximized()) d.fenster.unmaximize(); else d.fenster.maximize(); }
});
ipcMain.on('gesichert', (e) => ipcMain.emit(`gesichert-${e.sender.id}`));

// ---------- Menü ----------
const sende = (b) => () => BrowserWindow.getFocusedWindow()?.webContents.send('befehl', b);
function menue() {
  const p = (label, accelerator, b) => ({ label, accelerator, click: sende(b) });
  const t = { type: 'separator' };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(MAC ? [{ label: 'Nonius', submenu: [{ role: 'about', label: 'Über Nonius' }, t, p('Einstellungen …', 'Cmd+,', 'einstellungen'), t, { role: 'services', label: 'Dienste' }, t, { role: 'hide', label: 'Nonius ausblenden' }, { role: 'hideOthers', label: 'Andere ausblenden' }, { role: 'unhide', label: 'Alle einblenden' }, t, { role: 'quit', label: 'Nonius beenden' }] }] : []),
    { label: 'Ablage', submenu: [
      { label: 'Neu', accelerator: 'CmdOrCtrl+N', click: () => neu() },
      { label: 'Öffnen …', accelerator: 'CmdOrCtrl+O', click: () => oeffnen(BrowserWindow.getFocusedWindow() ?? undefined) },
      { label: 'Benutzte Dokumente', submenu: gemerkt.zuletzt.length ? gemerkt.zuletzt.map((z) => ({ label: path.basename(z).replace(/\.nonius$/, ''), click: () => oeffnePfad(z) })) : [{ label: 'Keine', enabled: false }] },
      { label: 'Beispiel öffnen', click: () => neu('beispiel') }, t,
      { role: 'close', label: 'Schließen' },
      p('Sichern', 'CmdOrCtrl+S', 'sichern'), p('Sichern unter …', 'CmdOrCtrl+Shift+S', 'sichern-unter'), p('Frühere Versionen …', undefined, 'verlauf'), t,
      p('Angaben zur Arbeit …', 'CmdOrCtrl+Alt+A', 'angaben'), ...(MAC ? [] : [p('Einstellungen …', 'CmdOrCtrl+,', 'einstellungen')]), t,
      p('Als PDF exportieren …', 'CmdOrCtrl+E', 'export-pdf'), p('Als LaTeX exportieren …', undefined, 'export-latex'), t,
      p('Drucken über Vorschau …', 'CmdOrCtrl+P', 'drucken'),
      ...(MAC ? [] : [t, { role: 'quit', label: 'Beenden' }]),
    ] },
    { label: 'Bearbeiten', submenu: [
      p('Widerrufen', 'CmdOrCtrl+Z', 'widerrufen'), p('Wiederholen', 'CmdOrCtrl+Shift+Z', 'wiederholen'), t,
      { role: 'cut', label: 'Ausschneiden' }, { role: 'copy', label: 'Kopieren' }, { role: 'paste', label: 'Einsetzen' }, { role: 'pasteAndMatchStyle', label: 'Ohne Formatierung einsetzen' }, { role: 'selectAll', label: 'Alles auswählen' }, t,
      p('Suchen …', 'CmdOrCtrl+F', 'suchen'), p('In der ganzen Arbeit ersetzen …', 'CmdOrCtrl+Shift+F', 'ersetzen'),
    ] },
    { label: 'Einfügen', submenu: [
      p('Rechnung', 'CmdOrCtrl+R', 'rechnung'), p('Formel', 'CmdOrCtrl+Alt+F', 'formel'), p('Berechneter Wert', 'CmdOrCtrl+Shift+W', 'wert'), t,
      p('Bild …', 'CmdOrCtrl+Alt+B', 'bild'), p('Tabelle', 'CmdOrCtrl+T', 'tabelle'), p('3D-Modell (STEP) …', undefined, 'modell'), t,
      p('Zitat …', 'CmdOrCtrl+Alt+Z', 'zitat'), p('Verweis …', 'CmdOrCtrl+Alt+V', 'verweis'), p('Fußnote …', 'CmdOrCtrl+Alt+N', 'fussnote'), p('Link …', undefined, 'link'), p('Notiz an dich …', 'CmdOrCtrl+Alt+K', 'notiz'), t,
      p('Seitenumbruch', 'CmdOrCtrl+Shift+Return', 'umbruch'), p('Leerraum', undefined, 'leerraum'), t, p('Neues Kapitel', 'CmdOrCtrl+Shift+N', 'kapitel'),
    ] },
    { label: 'Format', submenu: [
      p('Gestaltung …', 'CmdOrCtrl+Alt+G', 'gestaltung'), p('Kopf- und Fußzeile …', undefined, 'kopf-fuss'), p('Zitierweise …', undefined, 'quellenstil'), p('Verweise und Beschriftungen …', undefined, 'verweisstil'), p('Abkürzungen …', undefined, 'abkuerzungen'), t,
      p('Fett', 'CmdOrCtrl+B', 'fett'), p('Kursiv', 'CmdOrCtrl+I', 'kursiv'), p('Unterstrichen', 'CmdOrCtrl+U', 'unter'), p('Durchgestrichen', undefined, 'durch'), p('Hochgestellt', 'Ctrl+CmdOrCtrl+Plus', 'hoch'), p('Tiefgestellt', 'Ctrl+CmdOrCtrl+-', 'tief'), p('Formatierung löschen', undefined, 'ohne-format'), t,
      { label: 'Ausrichtung', submenu: [p('Linksbündig', undefined, 'aus-links'), p('Zentriert', undefined, 'aus-mitte'), p('Rechtsbündig', undefined, 'aus-rechts'), p('Wie im Dokument', undefined, 'aus-block')] }, t,
      p('Fließtext', 'CmdOrCtrl+Alt+0', 'absatz-text'), p('Kapitel', 'CmdOrCtrl+Alt+1', 'absatz-chapter'), p('Abschnitt', 'CmdOrCtrl+Alt+2', 'absatz-section'), p('Unterabschnitt', 'CmdOrCtrl+Alt+3', 'absatz-subsection'), t,
      p('Liste', 'CmdOrCtrl+Shift+7', 'liste'), p('Nummerierte Liste', 'CmdOrCtrl+Shift+8', 'nummern'),
    ] },
    { label: 'Darstellung', submenu: [
      p('Seitenleiste', 'CmdOrCtrl+Alt+S', 'seitenleiste'), p('Formatleiste', undefined, 'formatleiste'), p('Seiten oder fortlaufend', 'CmdOrCtrl+Alt+L', 'seiten'), p('PDF daneben', 'CmdOrCtrl+Alt+P', 'pdf'), p('PDF aktualisieren', 'CmdOrCtrl+Return', 'setzen'), t,
      p('Text', 'CmdOrCtrl+1', 'ansicht-text'), p('Literatur', 'CmdOrCtrl+2', 'ansicht-literatur'), p('3D-Modelle', 'CmdOrCtrl+3', 'ansicht-modelle'), p('Prüfen', 'CmdOrCtrl+4', 'ansicht-pruefen'), p('Inhaltsverzeichnis', 'CmdOrCtrl+5', 'ansicht-verzeichnis'), t,
      p('Text größer', 'CmdOrCtrl+Plus', 'groesser'), p('Text kleiner', 'CmdOrCtrl+-', 'kleiner'), p('Normale Größe', 'CmdOrCtrl+0', 'normal'), t, p('Fokus', undefined, 'fokus'), p('Schreibmaschine', undefined, 'schreibmaschine'), t, { role: 'togglefullscreen', label: 'Vollbild' },
      ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' }]),
    ] },
    { role: 'windowMenu', label: 'Fenster' },
    { role: 'help', label: 'Hilfe', submenu: [p('Kurzanleitung', undefined, 'hilfe')] },
  ]));
}

// ---------- Start ----------
let beendet = false;
let wartend = [];
const entwuerfe = () => {
  const o = path.join(daten(), 'Entwürfe');
  if (!fs.existsSync(o)) return [];
  return fs.readdirSync(o).map((n) => path.join(o, n)).filter(istArbeit).map((p) => {
    let titel = '';
    try { titel = JSON.parse(fs.readFileSync(path.join(p, 'nonius.json'), 'utf8')).angaben?.titel ?? ''; } catch { /* beschädigt, ohne Titel zeigen */ }
    return { pfad: p, name: titel || 'Ohne Titel', ort: 'Noch nicht gesichert', zeit: fs.statSync(path.join(p, 'nonius.json')).mtimeMs };
  });
};
app.on('open-file', (e, p) => { e.preventDefault(); if (app.isReady()) oeffnePfad(p); else wartend.push(p); });
if (!process.env.NONIUS_DATEN && !app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { const f = BrowserWindow.getAllWindows()[0]; if (f) f.focus(); });
app.whenReady().then(() => {
  try { Object.assign(gemerkt, JSON.parse(fs.readFileSync(merkDatei(), 'utf8'))); } catch { /* erster Start */ }
  const dist = path.join(__dirname, '..', 'dist');
  protocol.handle('app', (a) => {
    const p = path.join(dist, path.normalize(decodeURIComponent(new URL(a.url).pathname)));
    return p.startsWith(dist + path.sep) && fs.existsSync(p) ? net.fetch(pathToFileURL(p).toString()) : new Response('', { status: 404 });
  });
  const darf = new Set(['local-fonts', 'clipboard-sanitized-write', 'clipboard-read', 'fullscreen']);
  session.defaultSession.setPermissionRequestHandler((_, was, ja) => ja(darf.has(was)));
  session.defaultSession.setPermissionCheckHandler((_, was) => darf.has(was));
  wendeAn();
  menue();
  const wieder = wartend.length ? wartend : gemerkt.sitzung.filter((p) => fs.existsSync(p) && istArbeit(p));
  if (wieder.length) wieder.forEach((p) => fenster(p)); else fenster(undefined, 'start');
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) fenster(undefined, 'start'); });
});
// ⌘Q behält Entwürfe und offene Fenster für den nächsten Start
app.on('before-quit', () => { if (!beendet) sitzungMerken(); beendet = 'behalten'; });
// Das Sichern hält das Schließen kurz auf, damit bricht Electron das Beenden ab. Nach dem letzten Fenster deshalb erneut.
app.on('window-all-closed', () => { if (!MAC || beendet) app.quit(); });
