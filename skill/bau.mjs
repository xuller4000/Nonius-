// Baut den Skill nach release/skill/nonius: Anleitung, Werkzeug und STEP-Leser.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { build } from 'rolldown';

const ziel = process.argv[2] ?? 'release/skill/nonius';
rmSync(ziel, { recursive: true, force: true });
cpSync('skill/nonius', ziel, { recursive: true });
mkdirSync(`${ziel}/scripts/occt`, { recursive: true });
await build({
  input: 'skill/werkzeug.ts', platform: 'node', logLevel: 'warn',
  plugins: [{ name: 'ohne-fenster', resolveId: (id, von) => (von && /(^|\/)(ui\/)?h$/.test(id) && !/skill\//.test(von.replace(/\\/g, '/')) ? new URL('./h.ts', import.meta.url).pathname : null) }],
  output: { file: `${ziel}/scripts/nonius.cjs`, format: 'cjs', minify: false },
});
for (const [f, n] of [["occt-import-js.js", "occt-import-js.cjs"], ["occt-import-js.wasm"], ["license.occt-import-js.txt"], ["license.occt.txt"]]) cpSync(`node_modules/occt-import-js/dist/${f}`, `${ziel}/scripts/occt/${n ?? f}`);
