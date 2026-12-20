// Точка входа воркера. Данные кейсов (~0.5 МБ) не вшиты в код: при холодном старте берём их из репозитория
// (raw.githubusercontent.com, тот же src/data, что у клиента), кладём в globalThis.__CS2_DATA и только потом
// загружаем приложение — модули каталога читают данные при импорте (см. server/data-shim.js).

const DATA = 'https://raw.githubusercontent.com/Yotonick/cs2/main/src/data/';
let app = null;

async function load() {
  const get = async (f) => {
    const r = await fetch(DATA + f, { cf: { cacheTtl: 600, cacheEverything: true } });
    if (!r.ok) throw new Error(`Данные ${f}: HTTP ${r.status}`);
    return r.json();
  };
  const [cases, items] = await Promise.all([get('cases.json'), get('items.json')]);
  globalThis.__CS2_DATA = { cases, items };
  return (await import('./worker.js')).default;
}

export default {
  async fetch(req, env, ctx) {
    try {
      app ??= load();
      return (await app).fetch(req, env, ctx);
    } catch (e) {
      app = null;
      console.error(e);
      return new Response(JSON.stringify({ error: 'Сервер не загрузил данные, попробуй ещё раз' }), { status: 503, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } });
    }
  },
};
