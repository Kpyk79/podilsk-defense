import { defineConfig } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// one id per build: names the offline cache and versions data/sound URLs, so a release never reuses old files
const BUILD = Date.now().toString(36);

export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(BUILD) },
  // relative paths: the site works from any sub-path (GitHub Pages serves it at /<repo>/)
  base: './',
  plugins: [{
    name: 'sw-build-id',
    apply: 'build',
    closeBundle() {
      const file = resolve('dist/sw.js');
      writeFileSync(file, readFileSync(file, 'utf8').replaceAll('__BUILD__', BUILD));
    },
  }],
});
