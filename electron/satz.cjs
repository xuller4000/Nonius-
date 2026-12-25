// PDF-Satz. Nimmt das mitgelieferte Tectonic, sonst eine vorhandene TeX-Installation.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');

const ORTE = ['/Library/TeX/texbin', '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin'];
const suche = (name) => ORTE.map((o) => path.join(o, name)).find((p) => fs.existsSync(p));

function werkzeug(ressourcen) {
  const eigen = path.join(ressourcen, 'tex', 'tectonic');
  if (fs.existsSync(eigen)) return { art: 'tectonic', pfad: eigen };
  const x = suche('xelatex');
  const b = suche('bibtex');
  if (x && b) return { art: 'xelatex', pfad: x, bibtex: b };
  const t = suche('tectonic');
  return t ? { art: 'tectonic', pfad: t } : undefined;
}

function starte(pfad, args, cwd, env, laeuft) {
  return new Promise((fertig) => {
    const p = spawn(pfad, args, { cwd, env: { ...process.env, PATH: [path.dirname(pfad), ...ORTE, process.env.PATH].join(':'), ...env } });
    laeuft.prozess = p;
    let aus = '';
    const uhr = setTimeout(() => { aus += '\n! Nach fünf Minuten abgebrochen.\n'; p.kill('SIGKILL'); }, 300000);
    p.stdout.on('data', (d) => (aus += d));
    p.stderr.on('data', (d) => (aus += d));
    p.on('error', (e) => { clearTimeout(uhr); fertig({ code: -1, aus: aus + e.message }); });
    p.on('close', (code) => { clearTimeout(uhr); fertig({ code, aus }); });
  });
}

const DEUTSCH = [
  [/Undefined control sequence/, 'Unbekannter LaTeX-Befehl'],
  [/Missing \$ inserted/, 'Ein Formelzeichen steht außerhalb einer Formel. Es fehlt ein $.'],
  [/File `(.+?)' not found/, 'Datei „$1“ fehlt'],
  [/LaTeX Error: Unable to load picture or PDF file ['`]?(.+?)['`]?\.?$/, 'Das Bild $1 lässt sich nicht lesen'],
  [/Environment (.+?) undefined/, 'Die Umgebung $1 gibt es nicht'],
  [/\\begin\{(.+?)\}.*ended by \\end\{(.+?)\}/, 'Auf \\begin{$1} folgt \\end{$2}'],
  [/Extra \}, or forgotten/, 'Eine geschweifte Klammer zu viel oder zu wenig'],
  [/Runaway argument|File ended while scanning/, 'Eine geschweifte Klammer wird nicht geschlossen'],
  [/Misplaced alignment tab character &/, 'Ein & steht außerhalb einer Tabelle. Im Text \\& schreiben.'],
];
const uebersetze = (m) => { for (const [r, d] of DEUTSCH) { const t = r.exec(m); if (t) return d.replace(/\$(\d)/g, (_, i) => t[+i] ?? ''); } return m; };

function fehlerAus(log) {
  const aus = [];
  const zeilen = log.split(/\r?\n/);
  zeilen.forEach((z, i) => {
    const m = /^(?:error: )?(?:\.\/)?([^\s:]+\.(?:tex|bib)):(\d+): (.+)$/.exec(z);
    if (!m || /==> Fatal|^warning/.test(m[3])) return;
    let text = uebersetze(m[3].replace(/^LaTeX Error: /, ''));
    if (/Unbekannter LaTeX-Befehl/.test(text)) {
      const c = zeilen.slice(i + 1, i + 4).map((x) => /^l\.\d+.*(\\[A-Za-z@]+)\s*$/.exec(x)).find(Boolean);
      if (c) text += `: ${c[1]}`;
    }
    aus.push({ datei: m[1], zeile: Number(m[2]), text });
  });
  if (!aus.length) {
    const f = zeilen.find((z) => /^! |^error: /.test(z));
    if (f) aus.push({ datei: '', zeile: 0, text: uebersetze(f.replace(/^! |^error: /, '')) });
  }
  return aus.slice(0, 20);
}

/** SyncTeX: Zuordnung Quellzeile ↔ Stelle im PDF, in Punkt von oben links */
function synctex(pfad, ordner) {
  if (!fs.existsSync(pfad)) return [];
  const t = zlib.gunzipSync(fs.readFileSync(pfad)).toString('utf8');
  const dateien = new Map();
  const aus = new Map();
  let seite = 0, einheit = 1, mag = 1000;
  for (const z of t.split('\n')) {
    let m;
    if ((m = /^Input:(\d+):(.*)$/.exec(z))) {
      let r = m[2].trim();
      if (path.isAbsolute(r)) r = path.relative(fs.realpathSync(ordner), r);
      dateien.set(m[1], path.normalize(r));
    } else if ((m = /^Unit:(\d+)/.exec(z))) einheit = +m[1];
    else if ((m = /^Magnification:(\d+)/.exec(z))) mag = +m[1];
    else if ((m = /^\{(\d+)/.exec(z))) seite = +m[1];
    else if ((m = /^[hxkg$([](\d+),(\d+):(-?\d+),(-?\d+)/.exec(z))) {
      const d = dateien.get(m[1]);
      if (!d || !d.startsWith('kapitel')) continue;
      const k = `${d}:${m[2]}:${seite}`;
      // 65536 sp = 1 TeX-Punkt, PDF rechnet mit 72 statt 72,27 je Zoll
      const y = ((+m[4] * einheit * mag) / 1000 / 65536) * (72 / 72.27);
      const alt = aus.get(k);
      if (!alt || y < alt.y) aus.set(k, { datei: d, zeile: +m[2], seite, y });
    }
  }
  return [...aus.values()];
}

const pruefe = (dir, namen) => {
  const h = crypto.createHash('md5');
  for (const n of namen) { const p = path.join(dir, n); if (fs.existsSync(p)) h.update(fs.readFileSync(p)); }
  return h.digest('hex');
};

/** Setzt in einem eigenen Arbeitsordner, damit in der Arbeit keine Hilfsdateien landen */
async function setze(quelle, bau, ressourcen, datenOrdner, laeuft) {
  const w = werkzeug(ressourcen);
  if (!w) return { ok: false, fehler: [{ datei: '', zeile: 0, text: 'Es ist kein LaTeX vorhanden. Nonius bringt normalerweise eines mit; bitte das Programm neu installieren.' }], log: '' };
  fs.mkdirSync(bau, { recursive: true });
  for (const n of ['kapitel', 'bilder', 'arbeit.tex', 'layout.tex', 'gestaltung.tex', 'werte.tex', 'formelzeichen.tex', 'literatur.bib']) {
    const v = path.join(quelle, n), z = path.join(bau, n);
    if (fs.existsSync(v)) fs.cpSync(v, z, { recursive: true });
  }
  let log = '', code = 0;
  if (w.art === 'tectonic') {
    // Mitgelieferten Paketspeicher einmal kopieren, damit der erste Satz ohne Netz geht
    const speicher = path.join(datenOrdner, 'tex-pakete');
    const mit = path.join(ressourcen, 'tex', 'pakete');
    const stand = (o) => { try { return fs.readFileSync(path.join(o, 'stand.txt'), 'utf8'); } catch { return ''; } };
    fs.mkdirSync(speicher, { recursive: true });
    if (fs.existsSync(mit) && stand(mit) !== stand(speicher)) fs.cpSync(mit, speicher, { recursive: true });
    const x = (...mehr) => starte(w.pfad, ['-X', 'compile', 'arbeit.tex', '--synctex', '--keep-logs', '--keep-intermediates', ...mehr], bau, { TECTONIC_CACHE_DIR: speicher }, laeuft);
    // Erst ohne Netz. Nur wenn ein Paket oder eine Schrift fehlt, lädt Tectonic nach.
    let r = await x('--only-cached');
    if (r.code !== 0 && !process.env.NONIUS_OHNE_NETZ && /not found|not loadable|(could not|cannot|can't|unable to) (open|find|load|get|read)|only.cached/i.test(r.aus)) r = await x();
    log = r.aus; code = r.code;
  } else {
    const x = () => starte(w.pfad, ['-interaction=nonstopmode', '-file-line-error', '-halt-on-error', '-synctex=1', 'arbeit.tex'], bau, {}, laeuft);
    const hilfen = ['arbeit.aux', 'arbeit.toc', 'arbeit.lof', 'arbeit.lot', 'arbeit.out', 'arbeit.bbl'];
    let bibAlt = '';
    for (let i = 0; i < 5; i++) {
      const vorher = pruefe(bau, hilfen);
      const r = await x();
      log = r.aus; code = r.code;
      if (code !== 0) break;
      const aux = fs.readFileSync(path.join(bau, 'arbeit.aux'), 'utf8');
      const bib = [...aux.matchAll(/\\(?:citation|abx@aux@cite)[^\n]*/g)].map((m) => m[0]).join() + pruefe(bau, ['literatur.bib', 'arbeit-blx.bib']);
      if (bib !== bibAlt) { bibAlt = bib; await starte(w.bibtex, ['arbeit'], bau, {}, laeuft); }
      if (pruefe(bau, hilfen) === vorher) break;
    }
  }
  const pdf = path.join(bau, 'arbeit.pdf');
  const ok = code === 0 && fs.existsSync(pdf);
  return {
    ok, log, fehler: ok ? [] : fehlerAus(log),
    pdf: ok ? fs.readFileSync(pdf) : undefined,
    marken: ok ? marken(path.join(bau, 'arbeit.aux')) : {},
    toc: ok ? ['toc', 'lof', 'lot'].map((e) => path.join(bau, `arbeit.${e}`)).filter((p) => fs.existsSync(p)).map((p) => fs.readFileSync(p, 'utf8')).join('\n') : '',
    stellen: ok ? synctex(path.join(bau, 'arbeit.synctex.gz'), bau) : [],
  };
}
module.exports = { setze, werkzeug, fehlerAus };

/** Marke → Seite, wie sie gedruckt wird. „LastPage“ ist die letzte Seite. */
function marken(datei) {
  if (!fs.existsSync(datei)) return {};
  const aus = {};
  for (const m of fs.readFileSync(datei, 'utf8').matchAll(/\\newlabel\{([^}]+)\}\{\{(?:[^{}]|\{[^{}]*\})*\}\{([^{}]*)\}/g)) if (!m[1].includes('@')) aus[m[1]] = m[2].replace(/\\\w+\s*/g, '');
  return aus;
}
