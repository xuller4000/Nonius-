const { contextBridge, ipcRenderer } = require('electron');
const ruf = (n) => (...a) => ipcRenderer.invoke(n, ...a);
contextBridge.exposeInMainWorld('nonius', {
  startInfo: ruf('start:info'), startNeu: ruf('start:neu'), startOeffnen: ruf('start:oeffnen'), startPfad: ruf('start:pfad'), akzent: ruf('akzent'),
  lade: ruf('lade'), schreibe: ruf('schreibe'), schreibeBinaer: ruf('schreibeBinaer'), lies: ruf('lies'), loesche: ruf('loesche'),
  geaendert: ruf('geaendert'), vorschlag: ruf('vorschlag'), waehle: ruf('waehle'), setze: ruf('setze'), exportPdf: ruf('exportPdf'),
  exportLatex: ruf('exportLatex'), vorschau: ruf('vorschau'), verlauf: ruf('verlauf'), verlaufHole: ruf('verlaufHole'), hole: ruf('hole'),
  aussen: ruf('aussen'), einstellungen: ruf('einstellungen'), beiEinstellungen: (f) => ipcRenderer.on('einstellungen', (_, e) => f(e)), frage: ruf('frage'), befehl: ruf('befehl'),
  gesichert: () => ipcRenderer.send('gesichert'),
  beiBefehl: (f) => ipcRenderer.on('befehl', (_, b) => f(b)),
  beiTitel: (f) => ipcRenderer.on('titel', (_, t) => f(t)),
});
