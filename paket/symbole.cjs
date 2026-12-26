// Zeichnet App- und Dokumentsymbol und packt sie als .icns. Aufruf: node paket/symbole.cjs
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const quelle = fs.readFileSync(path.join(__dirname, '../src/ui/start.ts'), 'utf8');
const innen = /export const LOGO = '<svg[^>]*>(.*)<\/svg>'/.exec(quelle)[1];
// Platz ringsum nach dem Raster von macOS: 824 von 1024
const app = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-7.1 -7.1 134.2 134.2"><defs><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="1.3" stdDeviation="1.6" flood-opacity=".3"/></filter></defs><g filter="url(#s)">${innen}</g></svg>`;
const blatt = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="1.3" stdDeviation="1.6" flood-opacity=".32"/></filter></defs><path filter="url(#s)" d="M26 6h46l24 24v78a6 6 0 0 1-6 6H26a6 6 0 0 1-6-6V12a6 6 0 0 1 6-6z" fill="#fff"/><path d="M72 6l24 24H78a6 6 0 0 1-6-6z" fill="#dfe3ea"/><g transform="translate(25 40) scale(.55)" fill="none">${innen.replace(/<defs>.*?<\/defs><rect[^>]*>/, '')}</g></svg>`;
const icns = (bilder) => { const t = bilder.map(([art, b]) => { const k = Buffer.alloc(8); k.write(art, 0, 'latin1'); k.writeUInt32BE(b.length + 8, 4); return Buffer.concat([k, b]); }); const k = Buffer.alloc(8); k.write('icns', 0, 'latin1'); const alles = Buffer.concat(t); k.writeUInt32BE(alles.length + 8, 4); return Buffer.concat([k, alles]); };
(async () => {
  const b = await chromium.launch();
  for (const [name, svg] of [['icon', app], ['arbeit', blatt]]) {
    const bilder = [];
    for (const [art, px] of [['icp4', 16], ['icp5', 32], ['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024], ['ic11', 32], ['ic12', 64], ['ic13', 256], ['ic14', 512]]) {
      const s = await b.newPage({ viewport: { width: px, height: px } });
      await s.setContent(`<style>body{margin:0}svg{display:block;width:${px}px;height:${px}px}</style>${svg}`);
      bilder.push([art, await s.screenshot({ omitBackground: true })]);
      if (px === 1024 && process.env.NONIUS_BILDER) fs.writeFileSync(path.join(process.env.NONIUS_BILDER, `${name}.png`), bilder.at(-1)[1]);
      await s.close();
    }
    fs.writeFileSync(path.join(__dirname, `${name}.icns`), icns(bilder));
  }
  await b.close();
})();
