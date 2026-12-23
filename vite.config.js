import { defineConfig } from 'vite';

// Номер сборки: вшит в код и лежит рядом в version.json. По ним игра понимает, что вышла новая версия (src/platform/version.js)
const build = (process.env.GITHUB_SHA || '').slice(0, 10) || 'b' + Date.now().toString(36);

// base = имя репозитория, чтобы сайт работал на GitHub Pages: https://yotonick.github.io/cs2/
export default defineConfig({
  base: '/cs2/',
  define: { __BUILD__: JSON.stringify(build) },
  plugins: [{
    name: 'version-json',
    apply: 'build',
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build }) }); },
  }],
});
