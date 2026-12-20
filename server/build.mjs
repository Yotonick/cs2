// Сборка воркера в один файл server/dist/worker.js. Данные кейсов не вшиваются (см. server/entry.js):
// импорты src/data/*.json подменяются на server/data-shim.js.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const shim = fileURLToPath(new URL('./data-shim.js', import.meta.url));
const dataShim = {
  name: 'data-shim',
  setup(b) {
    b.onResolve({ filter: /data\/(cases|items)\.json$/ }, (a) => ({ path: a.path.includes('cases') ? 'cases' : 'items', namespace: 'cs2data' }));
    b.onLoad({ filter: /.*/, namespace: 'cs2data' }, (a) => ({
      contents: `import { ${a.path}Data } from ${JSON.stringify(shim)}; export default ${a.path}Data;`,
      resolveDir: '.',
    }));
  },
};

await build({
  entryPoints: ['server/entry.js'],
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  minify: true,
  plugins: [dataShim],
  outfile: 'server/dist/worker.js',
  logLevel: 'info',
});
