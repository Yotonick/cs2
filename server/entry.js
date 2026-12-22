import { dueReminders } from './bot.js';

// Точка входа воркера. Данные кейсов (~0.5 МБ) не вшиты в код: при холодном старте берём их из репозитория
// (raw.githubusercontent.com, тот же src/data, что у клиента), кладём в globalThis.__CS2_DATA и только потом
// загружаем приложение — модули каталога читают данные при импорте (см. server/data-shim.js).

// Данные берём из конкретного коммита, а не из main: сервер и его данные всегда одной версии.
// Поменялся src/data — запушь его и впиши сюда новый хэш (docs/SERVER.md).
const DATA = 'https://raw.githubusercontent.com/Yotonick/cs2/7297c09892db55116a12936f70106d77d837713d/src/data/';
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
      if (!app) { app = load(); ctx.waitUntil(app.catch(() => {})); } // игрок отключился во время запуска — загрузку всё равно доводим
      return (await app).fetch(req, env, ctx);
    } catch (e) {
      app = null;
      console.error(e);
      return new Response(JSON.stringify({ error: 'Сервер не загрузил данные, попробуй ещё раз' }), { status: 503, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } });
    }
  },  // Напоминания: раз в день, несколько коротких запусков подряд. Если писать некому, игру даже не загружаем
  async scheduled(ev, env) {
    const due = await dueReminders(env);
    if (!due.length) return;
    app ||= load();
    try { await (await app).remind(env, due); } catch (e) { app = null; throw e; }
  },
};
