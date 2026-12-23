// Профиль и прогрессия: #profile (ранг и статистика), #profile/tasks (задания дня и недельный дроп),
// #profile/pass (пропуск сезона), #profile/ach (ачивки). Вся логика — в state/api.js.

import { msToNextDay } from '../../core/time.js';
import { COSMO, PRESTIGE, RANKS, SEASON, TELEGRAM_BOT, WEEKLY, XP } from '../../config.js';
import { RARITIES, getItem, imgUrl, splitName } from '../../core/catalog.js';
import { fillerItem } from '../../core/drop.js';
import { customCases } from '../../core/custom.js';
import {
  account, achievements, buyCosmo, caseName, claimWeekBonus, claimWeekTask, swapDailyTask, equipCosmo, setNick, setAchShow, prestige, friendReq, myBattleId, isOwner, claimDailyBonus, setSetting, claimDailyTask, claimSeasonLevel, pickWeekly, profileStats, progressStatus, rankStatus, redeemPromo, revealWeekly,
} from '../../state/api.js';
import { getState, subscribe } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { itemCard } from '../components/itemCard.js';
import { avatar, coverHtml, nameHtml, pageBg, pagePreview, rankBadge, tagHtml } from '../components/player.js';
import { spinRoulette } from '../components/roulette.js';
import { TAPE_KEY, tapePreview } from '../components/tape.js';
import { KIND_NAMES, achShown, eventOpen, howText, isOwned, listOf, lookOf } from '../../core/cosmo.js';
import { showItem } from '../components/inspect.js';
import { showAdminCard } from '../components/news.js';
import { $, confirmModal, duration, esc, money, toast } from '../dom.js';

const TABS = [
  { id: 'stats', name: 'Обзор' },
  { id: 'tasks', name: 'Задания' },
  { id: 'pass', name: 'Пропуск' },
  { id: 'ach', name: 'Ачивки' },
  { id: 'look', name: 'Стиль' },
];

// Значок ранга — эмблема из components/player.js (тут реэкспорт, чтобы старые импорты работали)
export { rankBadge };

const fmt = (n) => Math.floor(n).toLocaleString('ru-RU');
const bar = (k) => `<div class="prog"><i style="width:${Math.max(0, Math.min(1, k)) * 100}%"></i></div>`;
const dateRu = (d) => new Date(d + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

let busy = false; // быстрый двойной тап не должен слать второй запрос
async function run(fn, ok) {
  if (busy) return null;
  busy = true;
  try { const r = await fn(); ok?.(r); return r; } catch (err) { sfx.error(); toast(err.message, 'bad'); return null; } finally { busy = false; }
}

export function renderProfile(root, [tab = 'stats', part]) {
  if (!TABS.some((t) => t.id === tab)) tab = 'stats';
  root.innerHTML = `
  <div class="row spread" style="margin-bottom:14px"><h2 style="margin:0">Профиль</h2></div>
  <div class="tabs seg4" id="ptabs">${TABS.map((t) => `<button class="${t.id === tab ? 'on' : ''}" data-tab="${t.id}">${t.name}<i class="dot"></i></button>`).join('')}</div>
  <div id="pv"></div>`;
  $('#ptabs', root).addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) location.hash = 'profile/' + b.dataset.tab;
  });
  const el = $('#pv', root);
  pageBg(tab === 'look' ? me().look.w : ''); // во вкладке «Стиль» фон страницы виден сразу
  const views = { stats: statsView, tasks: tasksView, pass: passView, ach: achView, look: lookView };
  const draw = views[tab](el, part);
  const marks = () => {
    const p = progressStatus();
    const tasks = [...p.daily.tasks, ...p.weekTasks.tasks].some((t) => t.done && !t.claimed) || (p.weekTasks.allClaimed && !p.weekTasks.bonusClaimed) || (p.daily.allClaimed && !p.daily.bonusClaimed) || (p.weekly.unlocked && !p.weekly.picked);
    const pass = p.season.active && p.season.levels.some((l) => l.open && !l.claimed);
    root.querySelector('[data-tab="tasks"]').classList.toggle('ready', tasks);
    root.querySelector('[data-tab="pass"]').classList.toggle('ready', pass);
  };
  marks();
  const unsub = subscribe(() => { draw?.(); marks(); });
  return () => { unsub(); pageBg(''); };
}

// ---------- Профиль: ранг, статистика, промокод ----------

function statsView(el) {
  const a = account();
  el.innerHTML = `<div class="panel acc" style="margin-bottom:12px">${a.telegram
    ? `${avatar(me())}
      <div><div class="nm">${nameHtml(me(), 'span')}</div><div class="mute">${a.username ? '@' + esc(a.username) + ' · ' : ''}${a.cloud ? 'прогресс сохраняется в облаке Telegram' : 'обнови Telegram, чтобы прогресс сохранялся в облаке'}</div></div>
      <button class="btn ghost sm" id="vibro"></button>`
    : `<span class="ava">?</span><div><div class="nm">Гость</div><div class="mute">Прогресс сохраняется только в этом браузере. В Telegram он будет в облаке, на всех твоих устройствах.</div></div>
      <a class="btn sm" href="https://t.me/${esc(TELEGRAM_BOT)}?startapp" target="_blank" rel="noopener">Играть в Telegram</a>`}</div>
  <div class="plinks">
    <a href="#friends"><b>Друзья</b><small class="mute">Кто в игре и заявки</small><i class="fcnt" id="fcnt"></i></a>
    <a href="#history"><b>История</b><small class="mute">График и дропы</small></a>
    <a href="#player/${myBattleId()}"><b>Мой профиль</b><small class="mute">Как видят другие</small></a>
    <a href="#updates"><b>Обновления</b><small class="mute">Что нового в игре</small></a>
  </div>
  <div class="pgrid">
    <div class="panel rankcard" id="rank"></div>
    <div class="panel"><h3>Промокод</h3>
      <form class="row" id="promo" autocomplete="off"><input id="code" placeholder="Введи код" maxlength="32" style="flex:1;text-transform:uppercase"><button class="btn">Активировать</button></form>
      <div class="mute" style="font-size:13px;margin-top:8px">Коды раздаёт владелец игры. Каждый код можно активировать один раз.</div>
    </div>
  </div>
  ${isOwner() ? '<a class="panel adminlink" href="#admin"><b>Админка</b><span class="mute">Игроки, выдача денег, рамок и тегов, промокоды</span></a>' : ''}
  ${a.telegram ? `<div class="panel ntf" style="margin-top:12px"><h3>Сообщения от бота</h3>
    <label class="ntfr"><span><b>От друзей</b><small class="mute">Заявки, вызовы и итоги батлов, обмены и подарки</small></span><input type="checkbox" data-set="pings"><i></i></label>
    <label class="ntfr"><span><b>Напоминания</b><small class="mute">Дроп скоро сгорит, лимитка дня. Не чаще раза в день</small></span><input type="checkbox" data-set="tips"><i></i></label>
    <div class="mute" style="font-size:12px;margin-top:8px">Ночью приходят без звука.</div></div>` : ''}
  <div class="panel ntf" style="margin-top:12px"><h3>Профили игроков</h3>
    <label class="ntfr"><span><b>Чужие фоны</b><small class="mute">Показывать фон игрока, когда заходишь к нему</small></span><input type="checkbox" data-set="walls"><i></i></label></div>
  <div class="panel" style="margin-top:12px"><h3>Статистика</h3><div class="stats" id="st"></div></div>
  <div class="panel" style="margin-top:12px"><h3>Что выпадало из кейсов</h3><div id="rar"></div></div>`;

  $('#rank', el).addEventListener('click', async (e) => {
    if (!e.target.closest('#prest')) return;
    const n = getState().progress.prestige + 1;
    if (!(await confirmModal(`Взять престиж ${n}? Ранг и опыт начнутся с нуля. Получишь ${money(PRESTIGE.money)}${n === 1 ? ' и рамку «Престиж»' : n === 3 ? ' и фон «Легенда»' : ''}. За ранги по новому кругу дают кейсы, без денег.`, 'Начать заново'))) return;
    run(prestige, (p) => { sfx.reveal(4); toast(`Престиж ${p}!`, 'gold'); });
  });

  const vb = $('#vibro', el);
  const vbText = () => { if (vb) vb.textContent = getState().settings.vibro === false ? 'Вибрация: выкл' : 'Вибрация: вкл'; };
  vbText();
  vb?.addEventListener('click', async () => { await setSetting('vibro', getState().settings.vibro === false); vbText(); });

  el.querySelectorAll('[data-set]').forEach((x) => {
    x.addEventListener('change', async () => { sfx.toggle(); if (!(await run(() => setSetting(x.dataset.set, x.checked).then(() => true)))) x.checked = !x.checked; });
  });

  $('#promo', el).addEventListener('submit', async (e) => {
    e.preventDefault();
    await run(() => redeemPromo($('#code', el).value), (m) => {
      $('#code', el).value = '';
      if (typeof m === 'object') return showAdminCard({ ...m, text: '', comment: '' }); // в коде был скин или кейс
      sfx.coins(); toast(`Промокод активирован · +${money(m)}`, 'gold');
    });
  });


  const draw = () => {
    $('#fcnt', el).textContent = friendReq() || '';
    el.querySelectorAll('[data-set]').forEach((x) => { x.checked = getState().settings[x.dataset.set] !== false; });
    const r = rankStatus();
    $('#rank', el).innerHTML = `
      <div class="rankhead">${rankBadge(r.rank, 'big')}
        <div><div class="mute" style="font-size:13px">Ранг${r.prestige ? ` · <span class="pstar">✦${r.prestige}</span> престиж` : ''}</div><b class="rkname">${esc(r.name)}</b></div>
      </div>
      ${r.max ? `<div class="mute" style="margin-top:12px">Максимальный ранг. Опыт: ${fmt(r.xp)} XP</div>
      ${r.prestige < PRESTIGE.max ? `<button class="btn" id="prest" style="width:100%;margin-top:12px">Взять престиж ${r.prestige + 1}</button>
      <p class="mute" style="font-size:12px;margin:8px 0 0">Ранг начнётся с Silver I, а у ника появится знак ✦${r.prestige + 1}. Деньги, скины и стиль остаются.</p>` : ''}` : `
      <div class="row spread" style="margin-top:12px;font-size:13px"><span class="mute">${fmt(r.into)} / ${fmt(r.need)} XP</span><span class="mute">Дальше: <b style="color:var(--ink)">${esc(RANKS.names[r.rank + 1])}</b> · ${r.rewardNext ? `<span class="money">+${money(r.rewardNext)}</span>` : `кейс «${esc(r.caseNext)}»`}</span></div>
      ${bar(r.progress)}`}
      <p class="mute" style="font-size:12px;margin:10px 0 0">Опыт идёт за деньги, вложенные в игру: кейсы ${XP.perDollar.case} XP за $1, контракты ${XP.perDollar.tradeup}, апгрейд ${XP.perDollar.upgrade}, мини-игры и рынок ${XP.perDollar.game}.</p>`;

    const s = profileStats();
    const g = s.games;
    const cell = (label, value, cls = '') => `<div class="sc"><span>${label}</span><b class="${cls}">${value}</b></div>`;
    $('#st', el).innerHTML = [
      cell('Открыто кейсов', fmt(s.opened)),
      cell('Потрачено', money(s.spent), 'money'),
      cell('Выручка с продаж', money(s.earned), 'money'),
      cell('Инвентарь', `${money(s.invValue)} · ${s.invCount} шт`, 'money'),
      cell('Лучший дроп', s.best ? money(s.best.price) : '—', 'money'),
      cell('Ножей и перчаток', fmt(s.drops.knives)),
      cell('Контрактов и крафтов', fmt(s.crafts)),
      cell('Апгрейдов выиграно', `${fmt(s.upgradesWon)} из ${fmt(s.upgrades)}`),
      cell('Ставок в мини-играх', fmt(g.bets)),
      cell('Итог мини-игр', (s.gamesNet >= 0 ? '+' : '−') + money(Math.abs(s.gamesNet)), s.gamesNet >= 0 ? 'up' : 'down'),
      cell('Скинов собрано', `${fmt(s.dex)} из ${fmt(s.dexTotal)}`),
      cell('Коллекций', `${s.collections} из ${s.collectionsTotal}`),
      cell('Бонусы и награды', money(s.bonusEarned + s.clickEarned), 'money'),
      cell('Играешь с', new Date(s.since).toLocaleDateString('ru-RU')),
    ].join('');

    const total = s.byRarity.reduce((a, b) => a + b, 0);
    $('#rar', el).innerHTML = total ? `<div class="rarbar">${s.byRarity.map((n, i) => n ? `<i style="flex:${n};background:${RARITIES[i].color}"></i>` : '').join('')}</div>
      <div class="rarlist">${s.byRarity.map((n, i) => `<span><i style="background:${RARITIES[i].color}"></i>${esc(RARITIES[i].name)} <b>${fmt(n)}</b> <small>${total ? ((n / total) * 100).toFixed(n / total < 0.01 ? 2 : 1) : 0}%</small></span>`).join('')}</div>`
      : `<div class="mute">Пока пусто. Открой первый кейс.</div>`;
  };
  draw();
  return draw;
}

// ---------- Задания дня и недельный дроп ----------

function tasksView(el) {
  let pick = new Set();
  el.innerHTML = `<div class="panel"><div class="row spread"><h3 style="margin:0">Задания дня</h3><span class="mute" style="font-size:13px" id="reset"></span></div><div id="daily"></div></div>
    <div class="panel" style="margin-top:12px"><div class="row spread"><h3 style="margin:0">Задания недели</h3><span class="mute" style="font-size:13px">Новые в понедельник</span></div><div id="week"></div></div>
    <div class="weekly" id="weekly"></div>`;

  el.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-task]');
    if (t) return run(() => claimDailyTask(+t.dataset.task), (r) => { sfx.coin(); toast(`+${money(r.money)} · +${r.stars} ★`); });
    if (e.target.closest('#dbonus')) return run(claimDailyBonus, (r) => { sfx.coins(); toast(`Все задания дня · +${money(r.money)} · +${r.stars} ★`, 'gold'); });
    const wt = e.target.closest('[data-wtask]');
    if (wt) return run(() => claimWeekTask(+wt.dataset.wtask), (r) => { sfx.coin(); toast(`+${money(r.money)} · +${r.stars} ★`); });
    if (e.target.closest('#wbonus')) return run(claimWeekBonus, (r) => { sfx.coins(); toast(`Все задания недели · кейс «${r.box}» и +${r.stars} ★`, 'gold'); });
    const sw = e.target.closest('[data-swap]');
    if (sw) return run(() => swapDailyTask(+sw.dataset.swap), (r) => { sfx.toggle(); toast(`Новое задание: ${r.text}`); });
    if (e.target.closest('#wopen')) return run(revealWeekly, () => { sfx.open(); draw(); });
    const o = e.target.closest('[data-offer]');
    if (o) {
      const u = o.dataset.offer;
      if (pick.has(u)) pick.delete(u); else if (pick.size < WEEKLY.pick) pick.add(u);
      sfx.toggle();
      return draw();
    }
    if (e.target.closest('#wpick')) return run(() => pickWeekly([...pick]), () => { sfx.coins(); toast('Предметы в инвентаре', 'gold'); pick = new Set(); });
  });

  // Список заданий (дня или недели): attr — что нажимают, bonus — награда за все
  const taskRows = (list, attr, canSwap) => list.map((t) => `<div class="task ${t.claimed ? 'claimed' : ''}">
      <div class="tx"><b>${esc(t.text)}</b>
        <div class="row" style="gap:8px;font-size:13px"><span class="mute">${t.metric === 'soldSum' ? `${money(t.have)} / ${money(t.n)}` : `${fmt(t.have)} / ${t.n}`}</span><span class="money">+${money(t.money)}</span><span class="star">+${t.stars} ★</span></div>
        ${bar(t.have / t.n)}</div>
      ${canSwap && !t.done && !t.claimed ? `<button class="btn ghost sm swap" data-swap="${t.slot}" aria-label="Заменить задание" title="Заменить задание">⟳</button>` : ''}
      ${t.claimed ? '<span class="mute ok">Получено</span>' : `<button class="btn sm" data-${attr}="${t.slot}" ${t.done ? '' : 'disabled'}>Забрать</button>`}
    </div>`).join('');
  const bonusRow = (d, id, title, prize) => `<div class="task bonus ${d.bonusClaimed ? 'claimed' : ''}">
      <div class="tx"><b>${title}</b><div class="row" style="gap:8px;font-size:13px"><span class="money">+${esc(prize)}</span><span class="star">+${d.bonus.stars} ★</span></div></div>
      ${d.bonusClaimed ? '<span class="mute ok">Получено</span>' : `<button class="btn sm gold" id="${id}" ${d.allClaimed ? '' : 'disabled'}>Забрать</button>`}
    </div>`;

  const draw = () => {
    const p = progressStatus();
    $('#reset', el).textContent = `Новые через ${duration(msToNextDay())}`;
    $('#daily', el).innerHTML = taskRows(p.daily.tasks, 'task', p.daily.canSwap) + bonusRow(p.daily, 'dbonus', 'Все три задания', money(p.daily.bonus.money))
      + `<div class="mute" style="font-size:12px">${p.daily.canSwap ? 'Не нравится задание? Одно в день можно заменить кнопкой ⟳.' : 'Замена на сегодня уже использована.'}</div>`;
    $('#week', el).innerHTML = taskRows(p.weekTasks.tasks, 'wtask') + bonusRow(p.weekTasks, 'wbonus', 'Все три за неделю', `кейс «${caseName(p.weekTasks.bonus.case)}»`);

    // Недельный дроп — оранжевая панель с «?»-карточками, как на кейс-сайтах
    const w = p.weekly;
    const q = (cls = '') => `<div class="wq ${cls}">${'<div>?</div>'.repeat(WEEKLY.offers)}</div>`;
    let rib, body;
    if (w.picked) { rib = 'Забрано'; body = `<p>Дроп этой недели уже у тебя. Новый откроется в понедельник.</p>`; }
    else if (!w.unlocked) {
      rib = 'Набери опыт';
      body = `<p>Набери ${w.need} XP за неделю: открывай кейсы, подписывай контракты, делай апгрейды. Потом выберешь ${WEEKLY.pick} предмета из ${WEEKLY.offers}, как в CS2. Бонус: +${WEEKLY.stars} ★.</p>
      ${q('locked')}<div class="wbar"><i style="width:${Math.min(1, w.xp / w.need) * 100}%"></i></div><div class="wbt">${fmt(w.xp)} / ${w.need} XP</div>`;
    } else if (!w.offers) {
      rib = 'Открой награды';
      body = `<p>Опыт набран. Посмотри, что выпало на этой неделе, и забери ${WEEKLY.pick} предмета из ${WEEKLY.offers}.</p>${q()}<button class="btn wbt" id="wopen">Открыть</button>`;
    } else {
      rib = `Выбери ${WEEKLY.pick} из ${WEEKLY.offers}`;
      body = `<p>Остальные сгорят.</p>
      <div class="items small wk">${w.offers.map((inst) => itemCard(inst, { cls: pick.has(inst.uid) ? 'sel' : '', attrs: `data-offer="${esc(inst.uid)}"` })).join('')}</div>
      <button class="btn wbt" id="wpick" ${pick.size === WEEKLY.pick ? '' : 'disabled'}>Забрать ${pick.size} из ${WEEKLY.pick}</button>`;
    }
    $('#weekly', el).innerHTML = `<h3>Недельный дроп</h3><div class="rib">${rib}</div>${body}`;
  };
  draw();
  const timer = setInterval(() => { if (el.isConnected) $('#reset', el).textContent = `Новые через ${duration(msToNextDay())}`; else clearInterval(timer); }, 30000);
  return draw;
}

// ---------- Пропуск сезона ----------

function passView(el) {
  el.addEventListener('click', async (e) => {
    if (e.target.closest('#lvall')) {
      // Забрать все открытые денежные уровни разом (скины — по одному, чтобы каждый показать)
      const lvls = progressStatus().season.levels.filter((l) => l.open && !l.claimed && l.money);
      let sum = 0;
      for (const l of lvls) { const r = await run(() => claimSeasonLevel(l.lv)); if (!r) break; sum += r.money; }
      if (sum) { sfx.coins(); toast(`Награды сезона · +${money(sum)}`, 'gold'); }
      return;
    }
    const b = e.target.closest('[data-lv]');
    if (!b) return;
    await run(() => claimSeasonLevel(+b.dataset.lv), (r) => {
      if (r.inst) { sfx.reveal(getItem(r.inst.id).r); showItem(r.inst); toast(`Награда сезона: скин · ${money(r.price)}`, 'gold'); } else { sfx.coin(); toast(`+${money(r.money)}`); }
    });
  });
  const draw = () => {
    const s = progressStatus().season;
    const into = s.stars - s.level * s.perLevel;
    el.innerHTML = `<div class="panel passhead">
      <div><h3 style="margin:0">${esc(s.name)}</h3><div class="mute" style="font-size:13px">${s.active ? `до ${dateRu(SEASON.to)}` : 'Сезон закончился'} · бесплатный</div></div>
      <div class="passlv"><b>${s.level}</b><span class="mute">из ${s.max}</span></div>
      <div style="grid-column:1/-1">
        <div class="row spread" style="font-size:13px"><span class="star">${s.stars} ★</span><span class="mute">${s.level < s.max ? `до уровня ${s.level + 1}: ${into} / ${s.perLevel} ★` : 'Все уровни открыты'}</span></div>
        ${bar(s.level < s.max ? into / s.perLevel : 1)}
        ${s.active && s.levels.filter((l) => l.open && !l.claimed && l.money).length > 1 ? '<button class="btn sm" id="lvall" style="margin-top:10px">Забрать все деньги</button>' : ''}
        <p class="mute" style="font-size:12px;margin:8px 0 0">Звёзды дают задания дня (по 1 и ещё 1 за все три), недельный дроп (${WEEKLY.stars}) и ачивки (по 1).</p>
      </div>
    </div>
    <div class="pass">${s.levels.map((l) => {
      const what = l.item != null
        ? `<span class="pr" style="color:${RARITIES[l.item].color}">Скин</span><small>${esc(RARITIES[l.item].name)}</small>`
        : `<span class="pr money">${money(l.money)}</span><small>деньги</small>`;
      const state = l.claimed ? 'claimed' : l.open ? 'open' : 'locked';
      return `<div class="lv ${state} ${l.item != null ? 'big' : ''}" ${l.item != null ? `style="--rc:${RARITIES[l.item].color}"` : ''}>
        <span class="n">${l.lv}</span>${what}
        ${l.claimed ? '<span class="mute ok">Получено</span>' : l.open && s.active ? `<button class="btn sm" data-lv="${l.lv}">Забрать</button>` : '<span class="mute lock">Закрыто</span>'}
      </div>`;
    }).join('')}</div>`;
  };
  draw();
  return draw;
}

// ---------- Ачивки ----------

function achView(el) {
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-show]');
    if (!b) return;
    const cur = achShown(getState()), id = b.dataset.show;
    run(() => setAchShow(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]), () => sfx.toggle());
  });
  const draw = () => {
    const list = achievements();
    const got = list.filter((a) => a.got).length, shown = achShown(getState());
    el.innerHTML = `<div class="row spread" style="margin-bottom:10px"><span class="mute">Получено ${got} из ${list.length}</span><span class="mute" style="font-size:13px">В витрине ${shown.length} из ${COSMO.achShow}</span></div>
    <div class="achs">${list.map((a) => `<div class="ach ${a.got ? 'got' : ''}">
      <b>${esc(a.name)}</b><span class="mute">${esc(a.text)}</span>
      ${a.got ? `<span class="ok">Получено ${new Date(a.got).toLocaleDateString('ru-RU')}</span>` : `${bar(a.have / a.n)}<span class="mute" style="font-size:12px">${a.metric === 'best' ? `${money(a.have)} / ${money(a.n)}` : `${fmt(a.have)} / ${fmt(a.n)}`}</span>`}
      <span class="rw"><span class="money">+${money(a.money)}</span> <span class="star">+1 ★</span></span>
      ${a.got ? `<button class="btn sm ${shown.includes(a.id) ? '' : 'ghost'}" data-show="${a.id}" ${!shown.includes(a.id) && shown.length >= COSMO.achShow ? 'disabled' : ''}>${shown.includes(a.id) ? 'Убрать' : 'В витрину'}</button>` : ''}
    </div>`).join('')}</div>`;
  };
  draw();
  return draw;
}

// ---------- Стиль: ник, рамка, цвет ника, значок, тег ----------

// Я глазами других: ник из игры (или имя в Telegram), фото, надетое
function me() {
  const s = getState(), a = account();
  return { name: s.cosmo.nick || a.name || 'Гость', photo: a.photo || '', look: lookOf(s) };
}

function preview(kind, it) {
  if (TAPE_KEY[kind]) return tapePreview({ [TAPE_KEY[kind]]: it.id });
  if (kind === 'charm') return `<img class="chprev" src="${esc(imgUrl(it.img, 128))}" alt="" loading="lazy">`;
  if (kind === 'page') return pagePreview(it.id);
  if (kind === 'bg') return `<span class="pbg bg-${it.id}"></span>`;
  if (kind === 'frame') return avatar({ ...me(), look: { f: it.id } });
  if (kind === 'color') return `<span class="pnm ${it.c === 'shine' ? 'shine' : ''}" ${it.c === 'shine' ? '' : `style="color:${it.c}"`}>Ник</span>`;
  return `<span class="cbig">${it.icon}</span>`;
}

const PARTS = [['profile', 'Профиль'], ['nick', 'Ник'], ['tape', 'Лента']];
function lookView(el, part) {
  if (!PARTS.some(([k]) => k === part)) part = 'profile';
  let spin = null;
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const { a, k, id } = b.dataset;
    if (a === 'part') { part = id; spin = null; sfx.click(); history.replaceState(null, '', '#profile/look/' + id); return draw(); }
    if (a === 'try') { // просто посмотреть ленту в движении: ничего не выпадает
      if (spin) return spin.skip();
      const box = $('#ttry', el), c = customCases()[Math.floor(Math.random() * 12)];
      box.classList.remove('done');
      spin = spinRoulette(box, c, { id: fillerItem(c).id, uid: 'try' }, { look: lookOf(getState()) });
      b.textContent = 'Стоп';
      await spin.done;
      spin = null;
      if (b.isConnected) b.textContent = 'Прокрутить';
      return;
    }
    if (a === 'buy') return run(() => buyCosmo(k, id), (n) => { sfx.coins(); toast(`«${n}» твоё и уже надето`, 'gold'); });
    if (a === 'on') return run(() => equipCosmo(k, k === 'tag' ? Number(id) : id), () => sfx.toggle());
    if (a === 'off') return run(() => equipCosmo(k, k === 'tag' ? null : ''), () => sfx.toggle());
  });
  el.innerHTML = `<div id="lme"></div>
    <div class="tabs seg4 lparts">${PARTS.map(([k, n]) => `<button data-a="part" data-id="${k}">${n}</button>`).join('')}</div>
    <div class="panel" id="tpan"><h3>Твоя лента</h3><div class="roll" id="ttry"></div><div class="row spread"><span class="mute" style="font-size:13px">Так видят её в кейсах и в батлах. При проверке ничего не выпадает.</span><button class="btn sm" data-a="try">Прокрутить</button></div></div>
    <div class="panel" id="npan"><h3>Ник</h3>
      <form class="row" id="nickf" autocomplete="off"><input id="nick" maxlength="${COSMO.nickMax}" style="flex:1;min-width:0"><button class="btn">Сохранить</button></form>
      <div class="mute" id="nickh" style="font-size:13px;margin-top:8px"></div>
    </div>
    <div id="lgrid"></div>`;
  $('#nickf', el).addEventListener('submit', async (e) => {
    e.preventDefault();
    await run(() => setNick($('#nick', el).value.trim()), (n) => { sfx.coin(); toast(n ? `Теперь ты ${n}` : 'Вернули имя из Telegram'); });
  });

  const draw = () => {
    const s = getState(), c = s.cosmo;
    pageBg(me().look.w);
    el.querySelectorAll('[data-a="part"]').forEach((x) => x.classList.toggle('on', x.dataset.id === part));
    $('#npan', el).hidden = part !== 'nick';
    $('#tpan', el).hidden = part !== 'tape';
    if (part === 'tape' && !spin) $('#ttry', el).innerHTML = tapePreview(me().look, 'fill');
    $('#lme', el).innerHTML = coverHtml(me(), `${avatar(me(), 'big')}<div><div class="nm">${nameHtml(me(), 'span')}</div>${rankBadge(s.progress.rank)}
      <div class="mute" style="font-size:13px;margin-top:6px">Так тебя видят другие</div></div>`);
    const inp = $('#nick', el);
    if (document.activeElement !== inp) { inp.value = c.nick; inp.placeholder = account().name || 'Твой ник'; }
    const left = c.nickAt + COSMO.nickCooldownMs - Date.now();
    $('#nickh', el).textContent = c.nick && left > 0
      ? `Сменить можно через ${Math.ceil(left / 86400000)} дн.`
      : `${COSMO.nickMin}–${COSMO.nickMax} символов: буквы, цифры, пробел, _ . -. Менять можно раз в неделю. Пустой ник — имя из Telegram.`;

    const tile = (kind, it) => {
      const own = isOwned(s, kind, it.id), on = c.eq[kind] === it.id;
      const btn = on ? `<button class="btn sm ghost" data-a="off" data-k="${kind}">Снять</button>`
        : own ? `<button class="btn sm" data-a="on" data-k="${kind}" data-id="${it.id}">Надеть</button>`
          : eventOpen(it) ? `<button class="btn sm" data-a="buy" data-k="${kind}" data-id="${it.id}">Забрать</button>`
          : it.how === 'buy' ? `<button class="btn sm gold" data-a="buy" data-k="${kind}" data-id="${it.id}" ${s.balance + 1e-9 < it.price ? 'disabled' : ''}>${money(it.price)}</button>`
            : `<span class="mute lk">${esc(howText(it))}</span>`;
      const till = !own && eventOpen(it) ? `<span class="lim">до ${new Date(it.to + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '')}</span>` : '';
      return `<div class="ctile ${on ? 'on' : ''} ${own ? '' : 'locked'}">${till}<div class="cpv">${preview(kind, it)}</div><b>${esc(it.n)}</b>${btn}</div>`;
    };
    const sec = (kind, title) => `<div class="panel" style="margin-top:12px"><h3>${title}</h3><div class="cgrid">${listOf(kind)
      .filter((it) => (it.how !== 'admin' && it.how !== 'event') || eventOpen(it) || isOwned(s, kind, it.id)).map((it) => tile(kind, it)).join('')}</div></div>`;
    const tags = c.tags.length
      ? `<div class="cgrid">${c.tags.map((t, i) => `<div class="ctile ${c.eq.tag === i ? 'on' : ''}"><div class="cpv">${tagHtml(t)}</div><b>${esc(t.text)}</b>${c.eq.tag === i
        ? '<button class="btn sm ghost" data-a="off" data-k="tag">Снять</button>' : `<button class="btn sm" data-a="on" data-k="tag" data-id="${i}">Надеть</button>`}</div>`).join('')}</div>`
      : '<div class="mute">Теги (клантеги) выдаёт владелец игры: за турниры, помощь, просто за то, что ты свой.</div>';
    // Брелки: настоящие, из инвентаря и с оружия
    const charms = [...new Set(s.inv.flatMap((x) => (getItem(x.id)?.k === 4 ? [x.id] : x.charm ? [x.charm.id] : [])))].map((id) => ({ id, ...getItem(id) }));
    const charmSec = `<div class="panel" style="margin-top:12px"><h3>Брелок на аватарке</h3>${charms.length
      ? `<div class="cgrid">${charms.map((it) => `<div class="ctile ${c.eq.charm === it.id ? 'on' : ''}"><div class="cpv">${preview('charm', it)}</div><b>${esc(splitName(it).skin || it.n)}</b>${c.eq.charm === it.id
        ? '<button class="btn sm ghost" data-a="off" data-k="charm">Снять</button>' : `<button class="btn sm" data-a="on" data-k="charm" data-id="${esc(it.id)}">Повесить</button>`}</div>`).join('')}</div>`
      : '<div class="mute">Брелков пока нет. Они выпадают из наборов: <a class="lnk" href="#cases">Кейсы → Брелоки</a>. С оружия снимать не нужно.</div>'}</div>`;
    $('#lgrid', el).innerHTML = (part === 'tape' ? sec('line', 'Линия') + sec('pointer', 'Указатель') + sec('tape', 'Подложка')
      : part === 'nick' ? sec('color', 'Цвет ника') + sec('badge', 'Значки') + `<div class="panel" style="margin-top:12px"><h3>${KIND_NAMES.tag}</h3>${tags}</div>`
        : sec('page', 'Фон профиля') + sec('bg', 'Шапка профиля') + sec('frame', 'Рамки') + charmSec)
      + `<p class="mute" style="font-size:12px;margin:12px 2px 0">Редкие вещи иногда выпадают при открытии кейсов. Другие открываются за ранг или ножи, часть можно купить.</p>`;
  };
  draw();
  return draw;
}
