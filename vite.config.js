import { defineConfig } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

export default defineConfig({
  // relative paths: the site works from any sub-path (GitHub Pages serves it at /<repo>/)
  base: './',
  plugins: [{
    name: 'sw-build-id',
    apply: 'build',
    closeBundle() {
      const file = resolve('dist/sw.js');
      writeFileSync(file, readFileSync(file, 'utf8').replaceAll('__BUILD__', Date.now().toString(36)));
    },
  }],
});
