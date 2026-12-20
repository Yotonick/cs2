// Профиль и прогрессия: #profile (ранг и статистика), #profile/tasks (задания дня и недельный дроп),
// #profile/pass (пропуск сезона), #profile/ach (ачивки). Вся логика — в state/api.js.

import { RANKS, SEASON, TELEGRAM_BOT, WEEKLY, XP } from '../../config.js';
import { RARITIES, getItem } from '../../core/catalog.js';
import {
  account, achievements, claimDailyBonus, setSetting, claimDailyTask, claimSeasonLevel, pickWeekly, profileStats, progressStatus, promoCreate, promoDelete, promoList, rankStatus, redeemPromo, revealWeekly, serverMode,
} from '../../state/api.js';
import { getState, subscribe } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { itemCard } from '../components/itemCard.js';
import { showItem } from '../components/inspect.js';
import { $, duration, esc, money, toast } from '../dom.js';

const TABS = [
  { id: 'stats', name: 'Профиль' },
  { id: 'tasks', name: 'Задания' },
  { id: 'pass', name: 'Пропуск' },
  { id: 'ach', name: 'Ачивки' },
];

// Значок ранга: своя простая плашка (без картинок Valve), цвет — по группе рангов
export function rankBadge(rank, cls = '') {
  return `<span class="rk t${RANKS.tier[rank]} ${cls}" title="${esc(RANKS.names[rank])}"><b>${esc(RANKS.short[rank])}</b></span>`;
}

const fmt = (n) => Math.floor(n).toLocaleString('ru-RU');
const bar = (k) => `<div class="prog"><i style="width:${Math.max(0, Math.min(1, k)) * 100}%"></i></div>`;
const dateRu = (d) => new Date(d + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

async function run(fn, ok) {
  try { const r = await fn(); ok?.(r); return r; } catch (err) { sfx.error(); toast(err.message, 'bad'); return null; }
}

export function renderProfile(root, [tab = 'stats']) {
  if (!TABS.some((t) => t.id === tab)) tab = 'stats';
  root.innerHTML = `
  <div class="row spread" style="margin-bottom:14px"><h2 style="margin:0">Профиль</h2></div>
  <div class="tabs" id="ptabs">${TABS.map((t) => `<button class="${t.id === tab ? 'on' : ''}" data-tab="${t.id}">${t.name}<i class="dot"></i></button>`).join('')}</div>
  <div id="pv"></div>`;
  $('#ptabs', root).addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) location.hash = 'profile/' + b.dataset.tab;
  });
  const el = $('#pv', root);
  const views = { stats: statsView, tasks: tasksView, pass: passView, ach: achView };
  const draw = views[tab](el);
  const marks = () => {
    const p = progressStatus();
    const tasks = p.daily.tasks.some((t) => t.done && !t.claimed) || (p.daily.allClaimed && !p.daily.bonusClaimed) || (p.weekly.unlocked && !p.weekly.picked);
    const pass = p.season.active && p.season.levels.some((l) => l.open && !l.claimed);
    root.querySelector('[data-tab="tasks"]').classList.toggle('ready', tasks);
    root.querySelector('[data-tab="pass"]').classList.toggle('ready', pass);
  };
  marks();
  const unsub = subscribe(() => { draw?.(); marks(); });
  return () => unsub();
}

// ---------- Профиль: ранг, статистика, промокод ----------

function statsView(el) {
  const a = account();
  el.innerHTML = `<div class="panel acc" style="margin-bottom:12px">${a.telegram
    ? `${a.photo ? `<img src="${esc(a.photo)}" alt="">` : `<span class="ava">${esc(a.name.slice(0, 1))}</span>`}
      <div><div class="nm">${esc(a.name)}</div><div class="mute">${a.username ? '@' + esc(a.username) + ' · ' : ''}${a.cloud ? 'прогресс сохраняется в облаке Telegram' : 'обнови Telegram, чтобы прогресс сохранялся в облаке'}</div></div>
      <button class="btn ghost sm" id="vibro"></button>`
    : `<span class="ava">?</span><div><div class="nm">Гость</div><div class="mute">Прогресс сохраняется только в этом браузере. В Telegram он будет в облаке, на всех твоих устройствах.</div></div>
      <a class="btn sm" href="https://t.me/${esc(TELEGRAM_BOT)}?startapp" target="_blank" rel="noopener">Играть в Telegram</a>`}</div>
  <div class="pgrid">
    <div class="panel rankcard" id="rank"></div>
    <div class="panel"><h3>Промокод</h3>
      <form class="row" id="promo" autocomplete="off"><input id="code" placeholder="Введи код" maxlength="32" style="flex:1;text-transform:uppercase"><button class="btn">Активировать</button></form>
      <div class="mute" style="font-size:13px;margin-top:8px">Коды раздаёт владелец игры. Каждый код можно активировать один раз.</div>
    </div>
  </div>
  <div class="panel" id="promoAdmin" hidden style="margin-top:12px"></div>
  <div class="panel" style="margin-top:12px"><h3>Статистика</h3><div class="stats" id="st"></div></div>
  <div class="panel" style="margin-top:12px"><h3>Что выпадало из кейсов</h3><div id="rar"></div></div>`;

  const vb = $('#vibro', el);
  const vbText = () => { if (vb) vb.textContent = getState().settings.vibro === false ? 'Вибрация: выкл' : 'Вибрация: вкл'; };
  vbText();
  vb?.addEventListener('click', async () => { await setSetting('vibro', getState().settings.vibro === false); vbText(); });

  $('#promo', el).addEventListener('submit', async (e) => {
    e.preventDefault();
    await run(() => redeemPromo($('#code', el).value), (m) => { sfx.coins(); toast(`Промокод активирован · +${money(m)}`, 'gold'); $('#code', el).value = ''; });
  });

  if (serverMode()) promoAdmin($('#promoAdmin', el));

  const draw = () => {
    const r = rankStatus();
    $('#rank', el).innerHTML = `
      <div class="rankhead">${rankBadge(r.rank, 'big')}
        <div><div class="mute" style="font-size:13px">Ранг</div><b class="rkname">${esc(r.name)}</b></div>
      </div>
      ${r.max ? `<div class="mute" style="margin-top:12px">Максимальный ранг. Опыт: ${fmt(r.xp)} XP</div>` : `
      <div class="row spread" style="margin-top:12px;font-size:13px"><span class="mute">${fmt(r.into)} / ${fmt(r.need)} XP</span><span class="mute">Дальше: <b style="color:var(--ink)">${esc(RANKS.names[r.rank + 1])}</b> · <span class="money">+${money(r.rewardNext)}</span></span></div>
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

const msToMidnight = () => { const d = new Date(); d.setHours(24, 0, 0, 0); return d - Date.now(); };

function tasksView(el) {
  let pick = new Set();
  el.innerHTML = `<div class="panel"><div class="row spread"><h3 style="margin:0">Задания дня</h3><span class="mute" style="font-size:13px" id="reset"></span></div><div id="daily"></div></div>
    <div class="weekly" id="weekly"></div>`;

  el.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-task]');
    if (t) return run(() => claimDailyTask(+t.dataset.task), (r) => { sfx.coin(); toast(`+${money(r.money)} · +${r.stars} ★`); });
    if (e.target.closest('#dbonus')) return run(claimDailyBonus, (r) => { sfx.coins(); toast(`Все задания дня · +${money(r.money)} · +${r.stars} ★`, 'gold'); });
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

  const draw = () => {
    const p = progressStatus();
    $('#reset', el).textContent = `Новые через ${duration(msToMidnight())}`;
    $('#daily', el).innerHTML = p.daily.tasks.map((t) => `<div class="task ${t.claimed ? 'claimed' : ''}">
      <div class="tx"><b>${esc(t.text)}</b>
        <div class="row" style="gap:8px;font-size:13px"><span class="mute">${t.metric === 'soldSum' ? `${money(t.have)} / ${money(t.n)}` : `${fmt(t.have)} / ${t.n}`}</span><span class="money">+${money(t.money)}</span><span class="star">+${t.stars} ★</span></div>
        ${bar(t.have / t.n)}</div>
      ${t.claimed ? '<span class="mute ok">Получено</span>' : `<button class="btn sm" data-task="${t.slot}" ${t.done ? '' : 'disabled'}>Забрать</button>`}
    </div>`).join('') + `<div class="task bonus ${p.daily.bonusClaimed ? 'claimed' : ''}">
      <div class="tx"><b>Все три задания</b><div class="row" style="gap:8px;font-size:13px"><span class="money">+${money(p.daily.bonus.money)}</span><span class="star">+${p.daily.bonus.stars} ★</span></div></div>
      ${p.daily.bonusClaimed ? '<span class="mute ok">Получено</span>' : `<button class="btn sm gold" id="dbonus" ${p.daily.allClaimed ? '' : 'disabled'}>Забрать</button>`}
    </div>`;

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
  const timer = setInterval(() => { if (el.isConnected) $('#reset', el).textContent = `Новые через ${duration(msToMidnight())}`; else clearInterval(timer); }, 30000);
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
  const draw = () => {
    const list = achievements();
    const got = list.filter((a) => a.got).length;
    el.innerHTML = `<div class="row spread" style="margin-bottom:10px"><span class="mute">Получено ${got} из ${list.length}</span><span class="mute" style="font-size:13px">Награда выдаётся сразу</span></div>
    <div class="achs">${list.map((a) => `<div class="ach ${a.got ? 'got' : ''}">
      <b>${esc(a.name)}</b><span class="mute">${esc(a.text)}</span>
      ${a.got ? `<span class="ok">Получено ${new Date(a.got).toLocaleDateString('ru-RU')}</span>` : `${bar(a.have / a.n)}<span class="mute" style="font-size:12px">${a.metric === 'best' ? `${money(a.have)} / ${money(a.n)}` : `${fmt(a.have)} / ${fmt(a.n)}`}</span>`}
      <span class="rw"><span class="money">+${money(a.money)}</span> <span class="star">+1 ★</span></span>
    </div>`).join('')}</div>`;
  };
  draw();
  return draw;
}

// Владелец игры создаёт промокоды прямо здесь (сервер пускает только его, остальным панель не видна)
async function promoAdmin(box) {
  let rows;
  try { rows = (await promoList()).rows; } catch { return; }
  const list = () => (rows.length ? rows.map((p) => `<div class="prow">
      <b>${esc(p.code)}</b><span>${money(p.money)}</span>
      <span class="mute">${p.max_uses ? `${p.uses}/${p.max_uses}` : `${p.uses} акт.`}${p.until ? ` · до ${new Date(p.until).toLocaleDateString('ru', { day: 'numeric', month: 'short' })}` : ''}</span>
      <button class="btn ghost sm" data-del="${esc(p.hash)}" aria-label="Удалить">×</button></div>`).join('') : '<div class="mute">Пока нет своих промокодов</div>');
  box.hidden = false;
  box.innerHTML = `<h3>Создать промокод</h3>
    <div class="mute" style="font-size:13px;margin-bottom:10px">Видно только тебе как владельцу. Придумай код и раздай его друзьям.</div>
    <form class="pform" id="pnew" autocomplete="off">
      <label>Код<input name="code" maxlength="24" placeholder="NEWYEAR" style="text-transform:uppercase" required></label>
      <label>Сумма, $<input name="money" type="number" inputmode="decimal" min="0.01" max="1000" step="0.01" value="5" required></label>
      <label>Сколько раз<input name="uses" type="number" inputmode="numeric" min="0" value="0" placeholder="0 — без лимита"></label>
      <label>Дней<input name="days" type="number" inputmode="numeric" min="0" max="365" value="0" placeholder="0 — бессрочно"></label>
      <button class="btn">Создать</button>
    </form>
    <div class="mute" style="font-size:12px;margin:6px 0 12px">0 в «Сколько раз» — без лимита, 0 в «Дней» — бессрочно.</div>
    <div id="plist">${list()}</div>`;
  const refresh = async () => { rows = (await promoList()).rows; $('#plist', box).innerHTML = list(); };
  $('#pnew', box).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      await promoCreate({ code: f.get('code'), money: +f.get('money'), uses: +f.get('uses') || 0, days: +f.get('days') || 0 });
      toast('Промокод создан', 'gold'); e.target.code.value = ''; await refresh();
    } catch (err) { toast(err.message, 'bad'); }
  });
  $('#plist', box).addEventListener('click', async (e) => {
    const h = e.target.closest('[data-del]')?.dataset.del;
    if (!h) return;
    try { await promoDelete(h); await refresh(); } catch (err) { toast(err.message, 'bad'); }
  });
}
