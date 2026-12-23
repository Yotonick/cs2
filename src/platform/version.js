// Свежая ли игра. Telegram держит страницу в кэше и после обновления сайта ещё долго открывает старую.
// Сверяем вшитый номер сборки с version.json на сайте; не совпал — открываем ту же страницу заново, мимо кэша.

/* global __BUILD__ */
const AWAY_MS = 5 * 60 * 1000; // столько игра должна пробыть в фоне, чтобы проверить снова
const KEY = 'cs2sim.build';    // на какую версию уже перезагружались: второй раз не пробуем, чтобы не зациклиться

// Адрес запуска запоминаем сразу: main.js потом чистит его (параметры ?b=, ?go= и данные Telegram в хэше)
const launch = location.href;

export async function checkVersion(url = launch) {
  if (import.meta.env.DEV) return;
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return;
    const { build } = await r.json();
    if (!build || build === __BUILD__ || sessionStorage.getItem(KEY) === build) return;
    if (busy() && (url !== launch || performance.now() > 8000)) return; // сразу после запуска перезагрузка никому не мешает
    sessionStorage.setItem(KEY, build);
    const u = new URL(url);
    u.searchParams.set('v', build);
    location.replace(u);
  } catch { /* нет сети или хранилища — играем на том, что есть */ }
}

// Не выдёргиваем игрока из открытия, батла, мини-игры или открытого окна
const busy = () => !!document.querySelector('.openrow.busy, #modal.on') || /^#(battle|games)\b/.test(location.hash);

export function watchVersion() {
  let left = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) left = Date.now();
    else if (left && Date.now() - left > AWAY_MS) checkVersion(location.href);
  });
}
