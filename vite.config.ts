import { cpSync, mkdirSync } from 'node:fs';
import { defineConfig } from 'vite';

// Dateien, die zur Laufzeit nachgeladen werden, unverändert mitgeben
const mitgeben = () => ({
  name: 'mitgeben',
  closeBundle() {
    mkdirSync('dist/occt', { recursive: true });
    for (const f of ['occt-import-js.js', 'occt-import-js.wasm', 'license.occt-import-js.txt', 'license.occt.txt']) cpSync(`node_modules/occt-import-js/dist/${f}`, `dist/occt/${f}`);
    for (const o of ['cmaps', 'standard_fonts', 'wasm']) cpSync(`node_modules/pdfjs-dist/${o}`, `dist/pdf/${o}`, { recursive: true });
  },
});
export default defineConfig({
  base: './',
  build: { target: 'chrome140', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0 },
  plugins: [mitgeben()],
  test: { include: ['test/*.test.ts'] },
} as Parameters<typeof defineConfig>[0]);
