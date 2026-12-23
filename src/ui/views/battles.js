// Батлы: #battles (комнаты), #battles/new (создать), #battles/history (мои сыгранные), #battle/<id> (комната и анимация).
// Батл разыгрывает сервер; клиент только показывает раунды по времени startAt, чтобы у всех игроков всё совпадало.

import { avatar as playerAvatar, nameHtml } from '../components/player.js';
import { dressTape } from '../components/tape.js';
import { showVs } from '../components/vs.js';
import { BATTLE, ELO, TELEGRAM_BOT } from '../../config.js';
import { CASES, getItem, imgUrl, rarityColor } from '../../core/catalog.js';
import { activeEvent, eventCase } from '../../core/events.js';
import { battleCase, battleExpiresAt, leagueOf } from '../../core/battle.js';
import { fillerItem } from '../../core/drop.js';
import {
  battleEmote, battleHistory, battleLive, battleRating, battleRematch, deleteBattleSet, saveBattleSet,
  battleBots, battleCallFriend, battleCost, battleCreate, battleGet, battleJoin, battleLeave, battleList, caseCost, customCases, souvenirPacks, isOnline, myBattleId, playerCard, settleBattle,
} from '../../state/api.js';
import { getState } from '../../state/store.js';
import { casePic } from '../components/crate.js';
import { shareLink } from '../../platform/telegram.js';
import { sfx } from '../../audio/sfx.js';
import { itemCard } from '../components/itemCard.js';
import { pickFriend } from '../components/friendPick.js';
import { $, closeModal, confirmModal, esc, money, toast } from '../dom.js';

const MODE = { classic: 'Обычный', reverse: 'Наоборот' };
const MODE_HINT = { classic: 'Кто выбил дороже всех, забирает все предметы', reverse: 'Забирает тот, кто выбил дешевле всех' };

async function run(fn, ok) {
  try { const r = await fn(); ok?.(r); return r; } catch (err) { sfx.error(); toast(err.message, 'bad'); return null; }
}

const avatar = (p) => (p ? playerAvatar(p, 'hang') : '<i class="av">+</i>');

function offline(root) {
  root.innerHTML = `<div class="sec"><h2>Батлы</h2></div>
  <div class="panel offline">
    <b>Батлы идут на общем сервере, поэтому работают только в Telegram</b>
    <p class="mute">Там сервер узнаёт тебя по аккаунту. Открой игру через бота и зови друзей.</p>
    <a class="btn" href="https://t.me/${esc(TELEGRAM_BOT)}?startapp" target="_blank" rel="noopener">Открыть в Telegram</a>
  </div>`;
}

// Значок лиги с рейтингом
export const eloBadge = (elo) => { const l = leagueOf(elo); return `<span class="elo" style="--lc:${l.c}"><i></i>${esc(l.n)} <b>${elo}</b></span>`; };
const signed = (n) => `<b class="${n >= 0 ? 'up' : 'down'}">${n >= 0 ? '+' : '−'}${Math.abs(n)}</b>`;
const caseImg = (c) => esc(c?.pic ? casePic(c) : imgUrl(c?.img || '', 128));

// ---------- список и создание ----------

export function renderBattles(root, [tab = 'list', friend]) {
  if (!isOnline()) return offline(root);
  root.innerHTML = `<div class="sec"><h2>Батлы</h2><span class="sub">Одинаковые кейсы, победитель забирает всё</span></div>
  <a class="erow" id="erow" href="#top/elo" hidden></a>
  <div class="tabs" id="btabs">${[['list', 'Комнаты'], ['new', 'Создать'], ['history', 'История']].map(([t, n]) => `<button data-t="${t}" class="${t === tab ? 'on' : ''}">${n}</button>`).join('')}</div>
  <div id="bv"></div>`;
  battleRating().then((r) => {
    const e = $('#erow', root);
    if (!e || !r) return;
    const l = leagueOf(r.elo), next = ELO.leagues.find((x) => x.from > r.elo);
    e.hidden = false;
    e.innerHTML = `${eloBadge(r.elo)}<div class="prog"><i style="width:${next ? Math.max(3, ((r.elo - Math.max(l.from, ELO.min)) / (next.from - Math.max(l.from, ELO.min))) * 100) : 100}%;background:${l.c}"></i></div>
      <small class="mute">${!r.games ? 'Сыграй с живым соперником, чтобы попасть в рейтинг' : next ? `До лиги «${esc(next.n)}» ${next.from - r.elo}` : 'Высшая лига'}</small>`;
  }).catch(() => {});
  $('#btabs', root).addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]');
    if (b) location.hash = b.dataset.t === 'list' ? 'battles' : 'battles/' + b.dataset.t;
  });
  return ({ new: createView, history: historyView }[tab] || listView)($('#bv', root), Number(friend) || 0);
}

function roomRow(b) {
  const me = myBattleId();
  const inRoom = b.players.some((p) => p.id === me);
  const left = b.size - b.players.length;
  const call = b.status === 'open' && b.invite === me;
  const state = call ? 'Тебя вызвали' : b.status === 'open' ? (b.invite ? 'Личный вызов' : `Ждём ${left}`) : b.startAt + b.cases.length * BATTLE.roundMs > Date.now() ? 'Идёт' : 'Завершён';
  return `<a class="broom ${b.status} ${call ? 'call' : ''}" href="#battle/${esc(b.id)}">
    <div class="bcases">${b.cases.slice(0, 6).map((id) => { const c = battleCase(id); return c ? `<img src="${esc((c.pic ? casePic(c) : imgUrl(c.img, 128)))}" alt="" loading="lazy">` : ''; }).join('')}<span>${b.cases.length} ${b.cases.length === 1 ? 'кейс' : b.cases.length < 5 ? 'кейса' : 'кейсов'}</span></div>
    <div class="bpl">${Array.from({ length: b.size }, (_, i) => avatar(b.players[i])).join('')}</div>
    <div class="bmeta"><span class="tag">${MODE[b.mode]}</span><span class="${b.status === 'open' ? 'ok' : 'mute'}">${state}</span></div>
    <div class="bcost"><small>Вход</small>${money(b.cost)}</div>
    <span class="btn sm ${b.status === 'open' && !inRoom ? '' : 'ghost'}">${b.status === 'open' && !inRoom ? (call ? 'Ответить' : 'Войти') : inRoom ? 'Моя' : 'Смотреть'}</span>
  </a>`;
}

function listView(el) {
  el.innerHTML = `<div id="rooms"><div class="empty">Загружаем комнаты…</div></div>`;
  let alive = true;
  const load = async () => {
    try {
      const rows = await battleList();
      if (!alive) return;
      $('#rooms', el).innerHTML = rows.length
        ? `<div class="brooms">${rows.map(roomRow).join('')}</div>`
        : `<div class="empty">Сейчас открытых комнат нет.<br><a class="btn" href="#battles/new" style="margin-top:14px">Создать батл</a></div>`;
    } catch (err) {
      if (alive) $('#rooms', el).innerHTML = `<div class="empty">${esc(err.message)}</div>`;
    }
  };
  load();
  const t = setInterval(() => { if (!document.hidden) load(); }, 4000);
  return () => { alive = false; clearInterval(t); };
}

// Мои сыгранные батлы: тап открывает итог по раундам
function historyView(el) {
  el.innerHTML = '<div class="empty">Загружаем…</div>';
  let alive = true;
  battleHistory().then(({ rows }) => {
    if (!alive) return;
    const me = myBattleId();
    const won = rows.filter((b) => b.players[b.winner].id === me).length;
    el.innerHTML = rows.length ? `<div class="mute" style="margin-bottom:10px;font-size:14px">Последние ${rows.length}: побед ${won}</div><div class="brooms">${rows.map((b) => {
      const mi = b.players.findIndex((p) => p.id === me), win = b.winner === mi;
      const net = win ? b.pot - b.cost : -b.cost;
      return `<a class="bhist ${win ? 'won' : ''}" href="#battle/${esc(b.id)}">
        <div class="bcases">${b.cases.slice(0, 6).map((id) => { const c = battleCase(id); return c ? `<img src="${caseImg(c)}" alt="" loading="lazy">` : ''; }).join('')}</div>
        <div class="bhp">${b.players.map((p, i) => `<span class="${i === b.winner ? 'w' : ''}">${avatar(p)}<small>${money(b.totals[i])}</small></span>`).join('')}</div>
        <div class="bhr"><b class="${net >= 0 ? 'up' : 'down'}">${net >= 0 ? '+' : '−'}${money(Math.abs(net))}</b>${b.elo === null ? '' : `<small>рейтинг ${signed(b.elo)}</small>`}<small class="mute">${new Date(b.startAt).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></div>
      </a>`;
    }).join('')}</div>` : '<div class="empty">Ты ещё не играл в батлы.<br><a class="btn" href="#battles/new" style="margin-top:14px">Создать батл</a></div>';
  }).catch((err) => { if (alive) el.innerHTML = `<div class="empty">${esc(err.message)}</div>`; });
  return () => { alive = false; };
}

let draft = { cases: [], size: 2, mode: 'classic' };

function createView(el, friend = 0) {
  const ec = eventCase(activeEvent());
  const pool = [...(ec ? [ec] : []), ...customCases(), ...souvenirPacks(), ...CASES];
  let query = '';
  el.innerHTML = `<div class="panel bnew">
    ${friend ? '<div class="bcall" id="bcall">Вызов другу 1 на 1</div>' : '<button class="btn ghost wide bfriend" id="bfriend">Вызвать друга 1 на 1</button>'}
    <div class="bnrow" ${friend ? 'hidden' : ''}><span class="mute">Игроков</span><div class="seg" id="bsize">${BATTLE.sizes.map((n) => `<button data-n="${n}">${n === 2 ? '1 на 1' : `${n} игрока`}</button>`).join('')}</div></div>
    <div class="bnrow"><span class="mute">Режим</span><div class="seg" id="bmode">${BATTLE.modes.map((m) => `<button data-m="${m}">${MODE[m]}</button>`).join('')}</div></div>
    <p class="mute bhint" id="bhint"></p>
    <div class="bsets" id="bsets"></div>
    <div class="bpicked" id="bpicked"></div>
    <form class="row bsave" id="bsave" autocomplete="off" hidden><input name="name" maxlength="24" placeholder="Название набора" required><button class="btn ghost">Сохранить набор</button></form>
    <div class="row spread bgo"><div><small class="mute">Вход для каждого</small><div class="bsum" id="bsum"></div></div><button class="btn big" id="bcreate">Создать</button></div>
  </div>
  <div class="sec"><h2>Кейсы</h2><span class="sub">Каждый кейс — один раунд, до ${BATTLE.maxRounds}</span></div>
  <div class="findrow toolbar"><input id="bq" placeholder="Поиск" aria-label="Поиск кейса"></div>
  <div class="bpick" id="bpool"></div>`;

  const drawPool = () => {
    $('#bpool', el).innerHTML = pool.filter((c) => c.n.toLowerCase().includes(query.toLowerCase())).map((c) => `<button class="bpc" data-add="${esc(c.id)}">
      <img src="${esc((c.pic ? casePic(c) : imgUrl(c.img, 128)))}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"><span>${esc(c.n)}</span><b>${money(caseCost(c))}</b><i>+</i></button>`).join('');
  };
  const draw = () => {
    draft.cases = draft.cases.filter((id) => battleCase(id));
    el.querySelectorAll('#bsize button').forEach((b) => b.classList.toggle('on', +b.dataset.n === draft.size));
    el.querySelectorAll('#bmode button').forEach((b) => b.classList.toggle('on', b.dataset.m === draft.mode));
    $('#bhint', el).textContent = MODE_HINT[draft.mode];
    $('#bpicked', el).innerHTML = draft.cases.length
      ? draft.cases.map((id, i) => { const c = battleCase(id); return `<button class="bchip" data-rm="${i}" title="Убрать"><img src="${esc((c.pic ? casePic(c) : imgUrl(c.img, 128)))}" alt=""><span>${esc(c.n)}</span><i>×</i></button>`; }).join('')
      : '<div class="mute bempty">Добавь кейсы из списка ниже</div>';
    const sets = getState().battleSets;
    $('#bsets', el).innerHTML = sets.map((s) => `<span class="chip ${s.cases.join() === draft.cases.join() ? 'on' : ''}"><button data-set="${esc(s.name)}">${esc(s.name)} <small class="mute">${s.cases.length}</small></button><button class="x" data-unset="${esc(s.name)}" aria-label="Удалить набор">×</button></span>`).join('');
    $('#bsave', el).hidden = !draft.cases.length || sets.some((s) => s.cases.join() === draft.cases.join());
    const cost = draft.cases.length ? battleCost(draft.cases) : 0;
    $('#bsum', el).textContent = money(cost);
    const btn = $('#bcreate', el);
    btn.disabled = !draft.cases.length || getState().balance + 1e-9 < cost;
    btn.textContent = draft.cases.length && getState().balance + 1e-9 < cost ? 'Не хватает денег' : friend ? 'Вызвать' : 'Создать';
  };

  el.addEventListener('click', async (e) => {
    if (e.target.closest('#bfriend')) return pickFriend({ title: 'Кого вызвать', action: 'Вызвать', onPick: (f) => { closeModal(); location.hash = 'battles/new/' + f.id; } });
    const st = e.target.closest('[data-set]');
    if (st) { draft.cases = getState().battleSets.find((s) => s.name === st.dataset.set)?.cases.slice() || []; sfx.click(); return draw(); }
    const un = e.target.closest('[data-unset]');
    if (un) { await run(() => deleteBattleSet(un.dataset.unset)); sfx.toggle(); return draw(); }
    const n = e.target.closest('[data-n]');
    if (n) { draft.size = +n.dataset.n; sfx.toggle(); return draw(); }
    const m = e.target.closest('[data-m]');
    if (m) { draft.mode = m.dataset.m; sfx.toggle(); return draw(); }
    const a = e.target.closest('[data-add]');
    if (a) {
      if (draft.cases.length >= BATTLE.maxRounds) { sfx.error(); return toast(`Не больше ${BATTLE.maxRounds} кейсов`, 'bad'); }
      draft.cases.push(a.dataset.add); sfx.click(); return draw();
    }
    const r = e.target.closest('[data-rm]');
    if (r) { draft.cases.splice(+r.dataset.rm, 1); sfx.toggle(); return draw(); }
    if (e.target.closest('#bcreate')) {
      const btn = $('#bcreate', el);
      btn.disabled = true;
      const b = await run(() => battleCreate(friend ? { ...draft, size: 2, invite: friend } : draft));
      if (b) { sfx.coin(); if (friend) toast('Вызов отправлен', 'gold'); location.hash = 'battle/' + b.id; } else draw();
    }
  });
  $('#bsave', el).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    await run(() => saveBattleSet(f.name.value, draft.cases), () => { sfx.coin(); toast('Набор сохранён'); f.reset(); });
    draw();
  });
  $('#bq', el).addEventListener('input', (e) => { query = e.target.value; drawPool(); });
  drawPool();
  draw();
  if (friend) playerCard(friend).then((p) => {
    const x = $('#bcall', el);
    if (x) x.innerHTML = p.rel === 'friend' ? `${playerAvatar(p)}<div><small class="mute">Вызов 1 на 1</small><div class="nm">${nameHtml(p, 'span')}</div></div><a class="btn ghost sm" href="#battles/new" style="margin-left:auto">Убрать</a>` : 'Вызвать можно только друга';
  }).catch(() => {});
}

// ---------- комната ----------

export function renderBattle(root, [id]) {
  if (!isOnline()) return offline(root);
  root.innerHTML = `<a class="back" href="#battles">← Все батлы</a><div id="room"><div class="empty">Загружаем батл…</div></div>`;
  const el = $('#room', root);
  let b = null, alive = true, poll = 0, raf = 0, built = false, shownRound = -1, finished = false, revealed = false, live = 0, liveBusy = false, seen = 0, rematchId = null, picking = false, vs = null;

  const load = async () => {
    try {
      const nb = await battleGet(id);
      if (!alive) return;
      const changed = !b || nb.status !== b.status || nb.players.length !== b.players.length;
      b = nb;
      if (b.status === 'closed') {
        const r = settleBattle(b);
        if (r?.refund) toast(`Батл отменён, вернули ${money(r.refund)}`);
      }
      if (picking && b.status !== 'open') { picking = false; if (document.getElementById('fpk')) closeModal(); } // все собрались — окно выбора друга больше не нужно
      if (changed) { built = false; render(); }
      if (b.status !== 'open') { clearInterval(poll); startLive(); }
    } catch (err) {
      if (alive && !b) el.innerHTML = `<div class="empty">${esc(err.message)}</div>`;
    }
  };

  // ---------- эмоции и реванш ----------

  const endAt = () => b.startAt + b.cases.length * BATTLE.roundMs;
  // Пока идёт батл и пару минут после него спрашиваем сервер: кто что нажал и не зовут ли на реванш
  function startLive() {
    if (live || b.status !== 'done' || !hasRivals() || Date.now() > endAt() + BATTLE.chatMs) return;
    seen = Math.max(seen, Date.now() - 6000);
    live = setInterval(pollLive, BATTLE.livePollMs);
  }
  async function pollLive() {
    if (liveBusy || document.hidden) return;
    if (Date.now() > endAt() + BATTLE.chatMs) { clearInterval(live); el.querySelector('#bemo')?.remove(); return; }
    liveBusy = true;
    try {
      const r = await battleLive(id, seen);
      if (!alive) return;
      for (const x of r.emotes) { seen = Math.max(seen, x.t); if (x.u !== me) bubble(x.u, x.e); }
      if (r.rematch && r.rematch !== rematchId) { rematchId = r.rematch; drawRematch(); }
    } catch { /* следующий опрос */ } finally { liveBusy = false; }
  }
  // Облачко над игроком
  function bubble(uid, e) {
    const i = b.players.findIndex((p) => p.id === uid), col = el.querySelector(`[data-p="${i}"]`);
    if (!col) return;
    col.querySelector('.emob')?.remove();
    const x = document.createElement('div');
    x.className = 'emob' + (/^[\p{Extended_Pictographic}\uFE0F]+$/u.test(e) ? ' big' : '');
    x.textContent = e;
    col.appendChild(x);
    sfx.click();
    setTimeout(() => x.remove(), 3200);
  }
  const hasRivals = () => b.players.some((p) => !p.bot && p.id !== me);
  const emoteBar = () => (myIdx() >= 0 && hasRivals() && b.status === 'done' && Date.now() < endAt() + BATTLE.chatMs
    ? `<div class="bemo" id="bemo">${BATTLE.emotes.map((e) => `<button data-emo="${esc(e)}">${esc(e)}</button>`).join('')}</div>` : '');
  // Кнопка реванша в плашке итога: меняется, если соперник уже открыл комнату
  function drawRematch() {
    const x = el.querySelector('#brem');
    if (x) { x.textContent = rematchId ? 'Соперник зовёт на реванш' : 'Реванш'; x.classList.toggle('gold', !!rematchId); }
    if (x && rematchId) sfx.news?.();
  }

  const me = myBattleId();
  const myIdx = () => b.players.findIndex((p) => p.id === me);

  function head() {
    const pot = b.result ? b.result.pot : null;
    return `<div class="panel bhead">
      <div class="bcases big">${b.cases.map((cid, i) => { const c = battleCase(cid); return `<div class="bcase" data-r="${i}"><img src="${caseImg(c)}" alt=""><small>${i + 1}</small></div>`; }).join('')}</div>
      <div class="bhmeta"><span class="tag">${MODE[b.mode]}</span><span class="mute">${esc(MODE_HINT[b.mode])}</span></div>
      <div class="bhnums"><div><small class="mute">Вход</small><b>${money(b.cost)}</b></div><div><small class="mute">Банк</small><b id="bpot">${pot === null ? money(b.cost * b.size) : '—'}</b></div><div><small class="mute">Раунд</small><b id="bround">—</b></div></div>
    </div>`;
  }

  function render() {
    if (!b) return;
    const creator = b.creator === me;
    const inRoom = myIdx() >= 0;
    let actions = '';
    if (b.status === 'open') {
      const left = b.size - b.players.length, called = b.invite === me, wait = Math.max(1, Math.ceil((battleExpiresAt(b) - Date.now()) / 60000));
      actions = `<div class="bact">
        ${!inRoom && (!b.invite || called) ? `<button class="btn big" id="bjoin">${called ? 'Принять' : 'Войти'} за ${money(b.cost)}</button>` : ''}
        ${called ? '<button class="btn red" id="bleave">Отказаться</button>' : ''}
        ${inRoom && !b.invite ? `<button class="btn" id="binvite">Позвать друга</button>` : ''}
        ${creator ? `<button class="btn ghost" id="bbots">Добавить ${left === 1 ? 'бота' : 'ботов'}</button>` : ''}
        ${inRoom ? `<button class="btn red" id="bleave">${creator ? 'Отменить батл' : 'Выйти'}</button>` : ''}
      </div>
      <p class="mute bwait">${inRoom && b.invite ? `Ждём ответа: ${esc(b.inviteName)}. Можно уйти с этого экрана, позовём, когда он ответит. Если не ответит ${wait > 60 ? `за ${Math.ceil(wait / 60)} ч` : `за ${wait} мин`}, деньги вернутся.` : called ? `${esc(b.players[0]?.name || 'Друг')} вызвал тебя 1 на 1. Кейсы одинаковые, победитель забирает всё.` : b.invite ? 'Это личный вызов, войти может только приглашённый.' : inRoom ? `Ждём ещё ${left}. Комната закроется через ${wait} мин, тогда деньги вернутся.` : 'Деньги за вход списываются сразу; если батл не начнётся, они вернутся.'}</p>`;
    }
    if (b.status === 'closed') actions = `<div class="empty">Батл отменён.<br><a class="btn" href="#battles/new" style="margin-top:14px">Создать новый</a></div>`;

    el.innerHTML = head() + `<div class="bwin" id="bwin" hidden></div>
    <div class="bcols" style="--n:${b.size}">${Array.from({ length: b.size }, (_, i) => {
      const p = b.players[i];
      return `<div class="bcol ${p && p.id === me ? 'me' : ''}" data-p="${i}">
        <div class="bph">${avatar(p)}<span class="bname">${p ? nameHtml(p, 'span') : b.invite && b.status === 'open' ? `Ждём: ${esc(b.inviteName)}` : 'Свободно'}</span><b class="btot" data-tot="${i}">${p && b.status !== 'open' ? '$0.00' : ''}</b></div>
        <div class="reel" data-reel="${i}">${p ? '' : '<div class="reelwait">?</div>'}</div>
        <div class="bdrops" data-drops="${i}"></div>
      </div>`;
    }).join('')}</div>` + emoteBar() + actions;
    built = true;
    shownRound = -1;
  }

  // Лента раунда: вертикальная полоска предметов, едет вниз и останавливается на выпавшем
  const CELL = 74, CELLS = 28, WIN = 24;
  function spinReel(reel, c, inst, ms) {
    const cells = [];
    for (let i = 0; i < CELLS; i++) {
      const id = i === WIN ? inst.id : fillerItem(c).id;
      const it = getItem(id);
      const gold = it.r === 4 && i !== WIN;
      cells.push(`<div class="rc" style="--rc:${rarityColor(it)}">${gold ? '<span class="gq">★</span>' : `<img src="${esc(imgUrl(it.img, 128))}" alt="">`}</div>`);
    }
    reel.innerHTML = `<div class="rstrip">${cells.join('')}</div><i class="rline"></i>`;
    dressTape(reel, b.players[+reel.dataset.reel]?.look); // у каждого крутится его лента
    const strip = reel.firstElementChild;
    const mid = reel.clientHeight / 2 - CELL / 2;
    const target = mid - WIN * CELL + (Math.random() * 30 - 15);
    strip.style.transform = `translateY(${mid - CELL}px)`;
    if (ms <= 0) { strip.style.transform = `translateY(${mid - WIN * CELL}px)`; return; }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      strip.style.transition = `transform ${ms}ms cubic-bezier(.1,.65,.15,1)`;
      strip.style.transform = `translateY(${target}px)`;
      setTimeout(() => { strip.style.transition = 'transform .25s'; strip.style.transform = `translateY(${mid - WIN * CELL}px)`; }, ms + 30);
    }));
  }

  function showResult(reel, inst, price) {
    const it = getItem(inst.id);
    reel.innerHTML = `<div class="rres" style="--rc:${rarityColor(it)}"><img src="${esc(imgUrl(it.img, 128))}" alt=""><b>${money(price)}</b></div>`;
  }

  // Таймлайн по часам: до startAt — отсчёт, потом раунды по roundMs, потом итог
  function tick() {
    if (!alive) return;
    raf = requestAnimationFrame(tick);
    if (!b || !built || b.status !== 'done' || finished) return;
    const now = Date.now();
    const R = b.cases.length, spinMs = BATTLE.roundMs - 1300;
    const el2 = (s) => el.querySelector(s);
    if (now < b.startAt) {
      el2('#bround').textContent = `через ${Math.ceil((b.startAt - now) / 1000)}`;
      if (shownRound !== -2) {
        shownRound = -2;
        if (b.startAt - now > 1200) vs = showVs(b, me, b.startAt - now);
        el.querySelectorAll('[data-reel]').forEach((r) => { r.innerHTML = '<div class="reelwait">Старт</div>'; });
      }
      return;
    }
    const k = Math.floor((now - b.startAt) / BATTLE.roundMs);
    const into = (now - b.startAt) % BATTLE.roundMs;
    const { rounds } = b.result;
    const totalsAt = (upto) => b.players.map((_, p) => rounds.slice(0, upto).reduce((s, r) => s + r[p].price, 0));

    if (k >= R) { finish(); return; }
    if (k !== shownRound) {
      // Новый раунд (или зашли в середине — прошлые раунды показываем сразу)
      shownRound = k;
      el.querySelectorAll('.bcase').forEach((c) => { const r = +c.dataset.r; c.classList.toggle('on', r === k); c.classList.toggle('past', r < k); });
      el2('#bround').textContent = `${k + 1} / ${R}`;
      const c = battleCase(b.cases[k]);
      b.players.forEach((_, p) => {
        el.querySelector(`[data-drops="${p}"]`).innerHTML = rounds.slice(0, k).map((r) => dropTile(r[p])).reverse().join('');
        el.querySelector(`[data-tot="${p}"]`).textContent = money(totalsAt(k)[p]);
        const late = into > 400;
        spinReel(el.querySelector(`[data-reel="${p}"]`), c, rounds[k][p].inst, late ? 0 : spinMs - into);
      });
      if (into <= 400) sfx.open();
      revealed = false;
    }
    if (!revealed && into >= spinMs + 250) {
      revealed = true;
      b.players.forEach((_, p) => showResult(el.querySelector(`[data-reel="${p}"]`), rounds[k][p].inst, rounds[k][p].price));
      b.players.forEach((_, p) => { el.querySelector(`[data-tot="${p}"]`).textContent = money(totalsAt(k + 1)[p]); });
      const mi = myIdx();
      const best = Math.max(...rounds[k].map((d) => getItem(d.inst.id).r));
      sfx.reveal(mi >= 0 ? getItem(rounds[k][mi].inst.id).r : best);
    }
  }

  const dropTile = (d) => {
    const it = getItem(d.inst.id);
    return `<div class="bd" style="--rc:${rarityColor(it)}"><img src="${esc(imgUrl(it.img, 128))}" alt="" loading="lazy"><b>${money(d.price)}</b></div>`;
  };

  function finish() {
    finished = true;
    const { rounds, totals, winner, pot } = b.result;
    el.querySelectorAll('.bcase').forEach((c) => { c.classList.remove('on'); c.classList.add('past'); });
    el.querySelector('#bround').textContent = 'итог';
    el.querySelector('#bpot').textContent = money(pot);
    b.players.forEach((_, p) => {
      el.querySelector(`[data-drops="${p}"]`).innerHTML = rounds.map((r) => dropTile(r[p])).reverse().join('');
      el.querySelector(`[data-tot="${p}"]`).textContent = money(totals[p]);
      const reel = el.querySelector(`[data-reel="${p}"]`);
      reel.innerHTML = p === winner ? `<div class="reelwin">Победа<b>${money(pot)}</b></div>` : `<div class="reelwait lost">${money(totals[p])}</div>`;
      el.querySelector(`[data-p="${p}"]`).classList.add(p === winner ? 'won' : 'lost');
    });
    const w = b.players[winner];
    const res = settleBattle(b);
    const mi = myIdx();
    const banner = $('#bwin', el);
    banner.hidden = false;
    if (res?.won || (mi >= 0 && mi === winner)) {
      sfx.coins();
      banner.className = 'bwin me';
      banner.innerHTML = `<b>Ты победил!</b><span>${rounds.flat().length} предметов на ${money(pot)} уже в инвентаре</span><a class="btn" href="#inventory">В инвентарь</a>`;
    } else {
      banner.className = 'bwin';
      banner.innerHTML = `<b>Победил ${esc(w.name)}</b><span>Забирает всё: ${money(pot)}</span>`;
    }
    const d = mi >= 0 ? b.result.elo?.[me] : undefined;
    if (d !== undefined) banner.insertAdjacentHTML('beforeend', `<span class="bel">Рейтинг ${signed(d)}</span>`);
    if (mi >= 0 && Date.now() < endAt() + BATTLE.rematchMs) { banner.insertAdjacentHTML('beforeend', `<button class="btn" id="brem">Реванш</button>`); drawRematch(); }
    else if (mi >= 0) banner.insertAdjacentHTML('beforeend', '<a class="btn" href="#battles/new">Новый батл</a>');
    if (res?.won) {
      // Показать, что пришло
      $('#bwin', el).insertAdjacentHTML('beforeend', `<div class="items small">${res.items.slice(0, 12).map((x) => itemCard(x)).join('')}</div>`);
    }
  }

  el.addEventListener('click', async (e) => {
    const em = e.target.closest('[data-emo]');
    if (em) {
      const bar = el.querySelector('#bemo');
      if (bar.classList.contains('wait')) return;
      bar.classList.add('wait'); // сервер всё равно не примет чаще
      setTimeout(() => bar.classList.remove('wait'), BATTLE.emoteGapMs);
      bubble(me, em.dataset.emo);
      await run(() => battleEmote(id, em.dataset.emo));
      return;
    }
    const rm = e.target.closest('#brem');
    if (rm) {
      rm.disabled = true;
      const r = await run(() => battleRematch(id));
      if (!r) { rm.disabled = false; return; }
      sfx.coin();
      if (r.created && !hasRivals()) await run(() => battleBots(r.battle.id)); // соперниками были боты — сразу начинаем
      else if (r.created) toast('Комната открыта, соперник увидит приглашение');
      location.hash = 'battle/' + r.battle.id;
      return;
    }
    if (e.target.closest('#bjoin')) {
      e.target.disabled = true;
      const nb = await run(() => battleJoin(id));
      if (nb) { sfx.coin(); b = nb; built = false; render(); if (b.status !== 'open') { clearInterval(poll); startLive(); } } else e.target.disabled = false;
    }
    if (e.target.closest('#bbots')) {
      const nb = await run(() => battleBots(id));
      if (nb) { b = nb; built = false; render(); clearInterval(poll); startLive(); }
    }
    if (e.target.closest('#binvite')) {
      picking = true;
      pickFriend({
        title: 'Позвать в батл',
        skip: b.players.map((p) => p.id),
        onPick: async (f) => !!(await run(() => battleCallFriend(id, f.id), () => toast(`${f.name} получит приглашение`, 'gold'))),
        share: async () => {
          const r = await shareLink(`https://t.me/${TELEGRAM_BOT}?startapp=b_${id}`, `Залетай ко мне в батл на ${money(b.cost)}`);
          if (r === 'copied') toast('Ссылка скопирована');
        },
      });
    }
    if (e.target.closest('#bleave')) {
      if (!(await confirmModal(b.invite === me ? 'Отказаться от вызова?' : b.creator === me ? 'Отменить батл? Деньги вернутся.' : 'Выйти из комнаты? Деньги вернутся.', 'Да'))) return;
      const nb = await run(() => battleLeave(id));
      if (nb) { toast(nb.invite === me ? 'Ты отказался от вызова' : `Вернули ${money(nb.cost)}`); location.hash = 'battles'; }
    }
  });

  load();
  poll = setInterval(() => { if (!document.hidden) load(); }, BATTLE.pollMs);
  raf = requestAnimationFrame(tick);
  return () => { alive = false; vs?.(); clearInterval(poll); clearInterval(live); cancelAnimationFrame(raf); };
}
