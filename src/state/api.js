// ЕДИНСТВЕННЫЙ вход для интерфейса. Все игровые действия живут в state/actions.js, а здесь решается, где их выполнять:
//  - в Telegram (онлайн): действие уходит на сервер cs2-sim, сервер считает его над своим состоянием игрока
//    и возвращает новое состояние — его кладём в store. Подкрутить баланс или инвентарь на клиенте нельзя.
//  - в браузере (гость): действие выполняется локально, сохранение в localStorage.
// Функции только для чтения (цены, статусы, превью) работают одинаково: читают store.

import * as A from './actions.js';
import { BATTLE, GAMES } from '../config.js';
import { crashMult } from '../core/games.js';
export { charmPacks, souvenirPacks } from '../core/packs.js';
import { tickOf } from '../core/market.js';
import { battleSetup } from '../core/battle.js';
import { tgUser } from '../platform/telegram.js';
import { online, req } from './net.js';
import { botsOnline } from '../core/bots.js';
import { getState, mutate, setServerState } from './store.js';

export * from './actions.js';

let server = false, owner = false, bot = 0;
export const isOnline = () => online;
export const serverMode = () => server;
// Владелец игры (сервер говорит по OWNER_ID): ему видна админка
export const isOwner = () => owner;
// Может ли бот писать игроку: 1 — да, 0 — ещё не проверяли, −1 — не давал доступ, −2 — заблокировал
export const botAccess = () => bot;

// ---------- связь с сервером ----------

const notices = [];
let noticeFn = null;
export const takeNotices = () => notices.splice(0);
export const onNotices = (fn) => { noticeFn = fn; };
let rev = -1;

// Ивенты: сервер присылает, что запущено; экраны узнают об изменениях через onLive (сюда же входит начало и конец по времени)
let liveFn = null, liveSig = '';
export const onLive = (fn) => { liveFn = fn; };
export function checkLive() {
  const sig = A.activeBoosts().map((b) => b.id + b.until).join();
  if (sig === liveSig) return;
  liveSig = sig;
  liveFn?.();
}
function gotLive(live, limited, goal) {
  if (goal) A.setGoal(goal);
  if (limited) A.setLimited(limited);
  if (live) { A.setLive(live); checkLive(); }
}

function apply(r) {
  if (typeof r.owner === 'boolean') owner = r.owner;
  if (typeof r.bot === 'number') bot = r.bot;
  gotLive(r.live, r.limited, r.goal);
  if (r.state && r.rev >= rev) { rev = r.rev; setServerState(r.state); } // фоновый ответ мог опоздать — старое состояние не берём
  if (r.events?.length) A.pushProgressEvents(r.events);
  if (r.notices?.length) { notices.push(...r.notices); noticeFn?.(); }
  return r;
}

// Первый вход: берём состояние с сервера; если его там ещё нет — сервер заводит новое (с телефона берёт только настройки)
export async function connectServer() {
  if (!online) return false;
  let r = await req('/api/state');
  if (!r.state) r = await req('/api/state/import', { method: 'POST', body: { settings: getState().settings } });
  apply(r);
  server = true;
  return true;
}

// Проверить доступ бота; если он есть, сервер один раз даёт бонус → { bot, paid }
export async function checkAccess() {
  if (!server) return { bot: 0, paid: 0 };
  const r = apply(await req('/api/bot/check', { method: 'POST', body: {} }));
  return { bot: r.bot, paid: r.result || 0 };
}

// Подтянуть свежее состояние (подарки, обмены, итоги батлов приходят так)
export async function refreshState() {
  if (!server) return;
  try { apply(await req('/api/state?rev=' + rev)); } catch { /* попробуем позже */ }
}

async function call(fn, args) {
  const r = apply(await req('/api/act', { method: 'POST', body: { fn, args } }));
  return r.result;
}

const wrap = (fn) => (...args) => (server ? call(fn, args) : A[fn](...args));

const openCaseWrap = wrap('openCase');
export async function openCase(...a) { const r = await openCaseWrap(...a); if (server) A.bumpGoal(r.drops.length); return r; }
// Кто сколько внёс в общую цель недели → [{ id, name, look, photo, n }]
export const goalWho = async () => (server ? (await req('/api/goal')).rows : []);
export const claimGoal = wrap('claimGoal');
export const prestige = wrap('prestige');
export const hideGuide = wrap('hideGuide');
export const sell = wrap('sell');
export const toggleFavCase = wrap('toggleFavCase');
export const saveBattleSet = wrap('saveBattleSet');
export const deleteBattleSet = wrap('deleteBattleSet');
export const toggleFav = wrap('toggleFav');
export const toggleLock = wrap('toggleLock');
export const equip = wrap('equip');
export const unequip = wrap('unequip');
export const claimCollection = wrap('claimCollection');
export const buyListing = wrap('buyListing');
export const listItem = wrap('listItem');
export const cancelLot = wrap('cancelLot');
export const placeOrder = wrap('placeOrder');
export const cancelOrder = wrap('cancelOrder');
// Лотов и ордеров нет — серверу считать нечего, не дёргаем его зря
// Серверу есть что считать, только если есть лоты или ордера и начался новый тик рынка
const marketIdle = () => (!getState().lots.length && !getState().orders.length) || tickOf(Date.now()) <= getState().market.lastTick;
export const processMarket = async () => (server && marketIdle() ? { sold: [], filled: [] } : server ? call('processMarket', []) : A.processMarket());
export const signTradeup = wrap('signTradeup');
export const upgrade = wrap('upgrade');
export const applySticker = wrap('applySticker');
export const scrapeSticker = wrap('scrapeSticker');
export const attachCharm = wrap('attachCharm');
export const detachCharm = wrap('detachCharm');
export const craftStickers = wrap('craftStickers');
export const setNameTag = wrap('setNameTag');
export const removeNameTag = wrap('removeNameTag');
export const playCoinflip = wrap('playCoinflip');
export const playRoulette = wrap('playRoulette');
export const playScratch = wrap('playScratch');
export const playPlinko = wrap('playPlinko');
export const minesStart = wrap('minesStart');
export const minesOpen = wrap('minesOpen');
export const minesCashout = wrap('minesCashout');
export const towerStart = wrap('towerStart');
export const towerPick = wrap('towerPick');
export const towerCashout = wrap('towerCashout');
export const buyClicker = wrap('buyClicker');
export const claimAuto = wrap('claimAuto');
export const claimHourly = wrap('claimHourly');
export const claimDaily = wrap('claimDaily');
export const spinWheel = wrap('spinWheel');
export const setSetting = wrap('setSetting');
export const claimDailyTask = wrap('claimDailyTask');
export const claimDailyBonus = wrap('claimDailyBonus');
export const swapDailyTask = wrap('swapDailyTask');
export const claimWeekTask = wrap('claimWeekTask');
export const claimWeekBonus = wrap('claimWeekBonus');
export const revealWeekly = wrap('revealWeekly');
export const pickWeekly = wrap('pickWeekly');
export const claimSeasonLevel = wrap('claimSeasonLevel');
export const buyCosmo = wrap('buyCosmo');
export const equipCosmo = wrap('equipCosmo');
export const setNick = wrap('setNick');
export const setAchShow = wrap('setAchShow');
export const claimNews = wrap('claimNews');
const redeemLocal = wrap('redeemPromo');
// → сумма или, если в коде подарок, что показать на карточке (core/adminNote.js)
// Онлайн промокод проверяет сервер: и коды из config.js, и созданные владельцем в игре
export const redeemPromo = async (code) => (server ? apply(await req('/api/promo', { method: 'POST', body: { code } })).result : redeemLocal(code));
// Только для владельца: свои промокоды (создать, список, удалить)
export const promoList = () => req('/api/promos');
export const promoCreate = (p) => req('/api/promos', { method: 'POST', body: p });
export const promoDelete = (hash) => req('/api/promos/' + encodeURIComponent(hash), { method: 'DELETE' });

// Админка владельца: статистика, поиск игроков, выдача денег/косметики/тегов, ник, бан.
// comment — слова от владельца, quiet — выдать молча. Ответ: { user, bot: написал ли бот (null — выдали молча), result, undo: { nid, can } }
// act: undo { nid } — отменить запись журнала | money {amount} | item {item} | take {uid} | case {case,n} | grant/revoke {kind,id} | tag {text,color} | untag {text} | nick {nick} | ban | unban
export const adminStats = () => req('/api/admin/stats');
// group — фильтр (all, online, new, sleep, top), sort — порядок (seen, bal, inv, opened, new) → { total, rows }
export const adminUsers = (q = '', { group = 'all', sort = 'seen', page = 0 } = {}) => req(`/api/admin/users?q=${encodeURIComponent(q)}&group=${group}&sort=${sort}&page=${page}`);
export const adminLog = (user = 0, before = 0) => req(`/api/admin/log?user=${Number(user)}&before=${Number(before)}`);
export const adminGiveCount = async (to) => (await req('/api/admin/give', { method: 'POST', body: { to, dry: true } })).n;
// Раздача и её отмена идут порциями. Порцию, на которой пропала связь, повторяем: сервер по batch не выдаст второй раз
async function steps(path, body, onStep) {
  const sum = { n: 0, bot: 0, fail: [] };
  for (let after; after !== null;) {
    const go = () => req(path, { method: 'POST', body: { ...body, after } });
    const r = await go().catch(() => go());
    sum.n += r.n; sum.bot += r.bot || 0; sum.fail.push(...r.fail); after = r.next;
    onStep?.(sum.n);
  }
  await refreshState();
  return sum;
}
// → { n: скольким, bot: скольким написал бот, fail: [{ name, error }], batch }
export async function adminGiveMany(to, give, { comment = '', quiet = false } = {}, onStep) {
  const batch = Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => x.toString(16).padStart(2, '0')).join('');
  return { ...(await steps('/api/admin/give', { to, give, comment, quiet, batch, at: Date.now() }, onStep)), batch };
}
export const adminUndoAll = (batch) => steps('/api/admin/undo', { batch });
export const adminUser = (id) => req('/api/admin/user/' + Number(id));
export async function adminAct(id, body) {
  const r = await req('/api/admin/user/' + Number(id), { method: 'POST', body });
  if (String(id) === String(tgUser?.id)) await refreshState(); // поменял себе — подтягиваем своё состояние
  return r; // { user, bot: написал ли бот игроку }
}

export const adminFull = (id) => req(`/api/admin/user/${Number(id)}/full`);
export const adminLosers = () => req('/api/admin/losers');
export const adminPings = () => req('/api/admin/pings');
export const adminEcon = (days) => req('/api/admin/econ?days=' + Number(days));
async function liveCall(body) { const r = await req('/api/admin/live', body ? { method: 'POST', body } : {}); gotLive(r); return r; }
export const adminLive = () => liveCall();
export const adminLiveStart = (b) => liveCall({ act: 'start', ...b });
export const adminLiveStop = (id) => liveCall({ act: 'stop', id });
// Лимитка: размер партии и сколько можно в одни руки → { day, left, perDay, perHand }
export async function adminLimit(perDay, perHand) { const r = await req('/api/admin/limit', { method: 'POST', body: { perDay, perHand } }); gotLive(null, r.limited); return r.limited; }
export const broadcastCount = async (group) => (await req('/api/admin/broadcast', { method: 'POST', body: { group, dry: true } })).n;
// Рассылка идёт порциями; onStep(отправлено) — для полоски на экране. → { n: сколько игроков, bot: скольким написал бот }
export async function broadcast(group, text, onStep) {
  const at = Date.now(), sum = { n: 0, bot: 0 };
  for (let after = 0; after !== null;) {
    const r = await req('/api/admin/broadcast', { method: 'POST', body: { group, text, at, after } });
    sum.n += r.n; sum.bot += r.bot; after = r.next;
    onStep?.(sum.n);
  }
  return sum;
}

// ---------- кликер: онлайн клики копятся и уходят пачкой раз в секунду ----------

let clicks = 0, clickTimer = 0, lastTap = 0;
export async function click() {
  if (!server) return A.click();
  const now = performance.now();
  if (now - lastTap < 66) return 0;
  lastTap = now;
  clicks++;
  // Сразу показываем деньги; ответ сервера всё равно заменит состояние
  const a = A.clickAmount();
  mutate((s) => { s.balance = Math.round((s.balance + a) * 100) / 100; s.stats.clicks++; });
  clickTimer ||= setTimeout(flushClicks, 1000);
  return a;
}
async function flushClicks() {
  clickTimer = 0;
  const n = clicks;
  clicks = 0;
  if (n) await call('clickBatch', [n]).catch(() => {});
}

// ---------- краш онлайн: множитель рисуем по своим часам, исход узнаём у сервера ----------

let crash = null; // { bet, auto, t0, done, final, cashed, point }
let pollTimer = 0;

export async function crashStart(bet, auto = 0) {
  if (!server) return A.crashStart(bet, auto);
  if (crash && !crash.done) throw new Error('Раунд уже идёт');
  const r = await call('crashStart', [bet, auto]);
  crash = { bet: r.bet, auto: r.auto, t0: Date.now(), done: false };
  clearInterval(pollTimer);
  pollTimer = setInterval(pollCrash, GAMES.crash.pollMs);
  return r;
}

async function pollCrash() {
  if (!crash || crash.done) return clearInterval(pollTimer);
  try {
    const st = await call('crashPoll', []);
    if (st?.done && crash && !crash.done) Object.assign(crash, { done: true, final: st.mult, cashed: st.cashed, point: st.point });
  } catch { /* следующий опрос */ }
  if (crash?.done) clearInterval(pollTimer);
}

export function crashState() {
  if (!server) return A.crashState();
  if (!crash) return null;
  if (crash.done) return { mult: crash.final, crashed: !crash.cashed, cashed: crash.cashed, point: crash.point, done: true, bet: crash.bet };
  // Пока сервер не сказал «конец», множитель растёт; на автозаборе замираем и ждём подтверждения
  let mult = crashMult(Date.now() - crash.t0);
  if (crash.auto && mult > crash.auto) mult = crash.auto;
  return { mult, crashed: false, cashed: 0, done: false, bet: crash.bet };
}

export async function crashCashout() {
  if (!server) return A.crashCashout();
  if (!crash || crash.done) throw new Error('Раунд не идёт');
  try {
    const r = await call('crashCashout', []);
    Object.assign(crash, { done: true, final: r.mult, cashed: r.mult, point: null });
    clearInterval(pollTimer);
    return r;
  } catch (e) {
    await pollCrash();
    throw e;
  }
}

// ---------- живая лента и топ ----------

let onlineCount = null;
let lastDrop = 0;
// Всё фоновое одним запросом: своё состояние и почта (если что-то изменилось), лента, онлайн, ивенты, лимитка, цель, заявки в друзья
export async function poll() {
  if (!server) return;
  try {
    const r = apply(await req(`/api/poll?rev=${rev}&drop=${lastDrop}`));
    onlineCount = r.online;
    setFriendReq(r.freq);
    if (r.rows) { lastDrop = r.rows[0]?.id || 0; A.setLiveDrops(r.rows, tgUser?.id || 0); }
  } catch { /* в следующий раз */ }
}

// Сколько людей в сети: с сервера (игроки за 5 минут + боты), без сервера — только боты
export const onlineNow = () => onlineCount ?? botsOnline();

// Лидерборд: by = inv | best | knives | battles → { rows, me: { v, place } }
export const topList = (by, friends = false) => req(`/api/top?by=${encodeURIComponent(by)}${friends ? '&friends=1' : ''}`);
export const playerCard = (id) => req('/api/user/' + Number(id));

// ---------- друзья ----------

// → { friends, incoming, outgoing }: строки игроков; у друзей ещё seen — когда заходил
export async function friendList() { const r = await req('/api/friends'); setFriendReq(r.incoming.length); return r; }
// rel после действия: '' | out (заявка отправлена) | in | friend
export const friendAdd = async (id) => (await req('/api/friends/' + Number(id), { method: 'POST', body: { act: 'add' } })).rel;
export const friendRemove = async (id) => (await req('/api/friends/' + Number(id), { method: 'POST', body: { act: 'remove' } })).rel;
let reqCount = null;
export const friendReq = () => reqCount || 0;
function setFriendReq(n) {
  if (reqCount !== null && n > reqCount) { notices.push({ text: 'Новая заявка в друзья: Профиль → Друзья', kind: 'gold' }); noticeFn?.(); }
  reqCount = n;
}

// ---------- батлы: деньги списывает и начисляет сервер ----------

export const myBattleId = () => tgUser?.id || 0;
export const battleCost = (cases) => battleSetup({ cases, size: BATTLE.sizes[0], mode: BATTLE.modes[0] }, A.market()).cost;
export const battleList = async () => (await req('/api/battles')).rows;
export const battleHistory = () => req('/api/battles/history');
export const battleRating = () => req('/api/battles/rating');
// Во время и после батла: { emotes: новые после after, rematch, t } — лёгкий ответ без раундов
export const battleLive = (id, after) => req(`/api/battles/${encodeURIComponent(id)}/live?after=${Number(after) || 0}`);
export const battleEmote = (id, e) => req(`/api/battles/${encodeURIComponent(id)}/emote`, { method: 'POST', body: { e } });
// Реванш: → { battle, created } — новая комната с теми же кейсами или та, что соперник уже открыл
export async function battleRematch(id) { const r = apply(await req(`/api/battles/${encodeURIComponent(id)}/rematch`, { method: 'POST', body: {} })); return { battle: r.battle, created: !!r.created }; }
export const battleGet = (id) => req('/api/battles/' + encodeURIComponent(id));

async function battleCall(path, body) {
  const r = apply(await req(path, { method: 'POST', body }));
  return r.battle;
}
export function battleCreate({ cases, size, mode, invite }) {
  if (getState().balance + 1e-9 < battleCost(cases)) throw new Error('Недостаточно средств');
  return battleCall('/api/battles', { cases, size, mode, ...(invite ? { invite } : {}) });
}
export const battleJoin = (id) => battleCall(`/api/battles/${encodeURIComponent(id)}/join`);
// Позвать друга в свою открытую комнату: карточка в игре и сообщение от бота
export const battleCallFriend = (id, to) => req(`/api/battles/${encodeURIComponent(id)}/call`, { method: 'POST', body: { to: Number(to) } });
export const battleBots = (id) => battleCall(`/api/battles/${encodeURIComponent(id)}/bots`);
export const battleLeave = (id) => battleCall(`/api/battles/${encodeURIComponent(id)}/leave`);

// Итог батла для экрана. Сами предметы и статистику начисляет сервер к концу анимации — тут только подтягиваем состояние.
export function settleBattle(b) {
  const idx = b.players.findIndex((p) => p.id === myBattleId());
  setTimeout(refreshState, 1200);
  if (idx < 0 || b.status !== 'done' || !b.result) return null;
  const { rounds, winner, pot } = b.result;
  return { won: winner === idx, items: winner === idx ? rounds.flat().map((d) => d.inst) : [], pot };
}

// ---------- подарки и обмен ----------

export const findPlayers = async (q) => (await req('/api/users?q=' + encodeURIComponent(q))).rows;
export const playerInventory = async (id) => (await req(`/api/user/${Number(id)}/inv`)).items;
export const sendGift = async (to, uids, money) => apply(await req('/api/gift', { method: 'POST', body: { to, uids, money } })).result;
export const tradeList = () => req('/api/trades');
export const tradeCreate = async (to, give, want) => apply(await req('/api/trades', { method: 'POST', body: { to, give, want } })).trade;
export const tradeAccept = async (id) => apply(await req(`/api/trades/${encodeURIComponent(id)}/accept`, { method: 'POST' })).trade;
export const tradeCancel = async (id) => apply(await req(`/api/trades/${encodeURIComponent(id)}/cancel`, { method: 'POST' })).trade;
