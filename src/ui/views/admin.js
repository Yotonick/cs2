// Админка владельца игры: #admin (статистика и игроки), #admin/events|send|econ|loss|promo (вкладки, см. adminTools.js), #admin/<id> (карточка игрока и выдача).
// Сервер пускает только владельца (OWNER_ID), остальным тут пусто.

import { COSMO } from '../../config.js';
import { KIND_NAMES, listOf } from '../../core/cosmo.js';
import { adminAct, adminFull, adminStats, adminUser, adminUsers, isOwner, promoCreate, promoDelete, promoList } from '../../state/api.js';
import { avatar, nameHtml, rankBadge, tagHtml } from '../components/player.js';
import { botPreview, econTab, eventsTab, losersTab, lossLine, lossSum, sendTab } from './adminTools.js';
import { openGive } from './adminGive.js';
import { itemCard, fullName } from '../components/itemCard.js';
import { getItem } from '../../core/catalog.js';
import { sfx } from '../../audio/sfx.js';
import { $, confirmModal, esc, money, toast } from '../dom.js';

const fmt = (n) => Math.floor(n || 0).toLocaleString('ru-RU');
const ago = (t) => {
  const m = Math.floor((Date.now() - t) / 60000);
  return m < 1 ? 'только что' : m < 60 ? `${m} мин назад` : m < 1440 ? `${Math.floor(m / 60)} ч назад` : `${Math.floor(m / 1440)} дн назад`;
};

const TABS = [['', 'Игроки'], ['events', 'Ивенты'], ['send', 'Рассылка'], ['econ', 'Экономика'], ['loss', 'Слив'], ['promo', 'Промокоды']];

export function renderAdmin(root, [id]) {
  root.innerHTML = `<div class="sec"><h2>Админка</h2></div><div id="adm"></div>`;
  const el = $('#adm', root);
  if (!isOwner()) {
    el.innerHTML = '<div class="panel offline"><b>Админка только для владельца игры</b><p class="mute">Она открывается в Telegram под аккаунтом владельца.</p></div>';
    return;
  }
  if (/^\d+$/.test(id || '')) return userView(el, id);
  const tab = TABS.some(([t]) => t === id) ? id : '';
  el.innerHTML = `<div class="tabs atabs">${TABS.map(([t, n]) => `<a class="${t === tab ? 'on' : ''}" href="#admin${t ? '/' + t : ''}">${n}</a>`).join('')}</div><div id="av"></div>`;
  const box = $('#av', el);
  if (tab === 'promo') { box.innerHTML = '<div class="panel"></div>'; return promoAdmin(box.firstChild); }
  ({ events: eventsTab, send: sendTab, econ: econTab, loss: losersTab }[tab] || mainView)(box);
}

// ---------- главная: статистика, игроки, промокоды ----------

function mainView(el) {
  el.innerHTML = `<div class="panel"><h3>Сейчас в игре</h3><div class="stats" id="ast"><div class="mute">Загружаем…</div></div></div>
    <div class="panel" style="margin-top:12px"><h3>Игроки</h3>
      <form class="row" id="aq" autocomplete="off"><input id="aqi" placeholder="Ник, имя, @username или id" style="flex:1;min-width:0"><button class="btn">Найти</button></form>
      <div id="alist" style="margin-top:10px"></div>
    </div>`;

  adminStats().then((s) => {
    const cell = (l, v, cls = '') => `<div class="sc"><span>${l}</span><b class="${cls}">${v}</b></div>`;
    $('#ast', el).innerHTML = [
      cell('Игроков всего', fmt(s.users)),
      cell('В сети (5 мин)', `${fmt(s.online)} + ${fmt(s.bots)} ботов`),
      cell('Заходили за сутки', fmt(s.day)),
      cell('За неделю', fmt(s.week)),
      cell('Открыто кейсов', fmt(s.opened)),
      cell('Деньги у игроков', money(s.balance || 0), 'money'),
      cell('Инвентари', money(s.inv || 0), 'money'),
      cell('Батлов за сутки', fmt(s.battles)),
      cell('Обменов за сутки', fmt(s.trades)),
      cell('В бане', fmt(s.banned)),
    ].join('');
  }).catch((e) => { $('#ast', el).innerHTML = `<div class="mute">${esc(e.message)}</div>`; });

  const search = async (q) => {
    const box = $('#alist', el);
    try {
      const { rows } = await adminUsers(q);
      box.innerHTML = rows.length ? `<div class="tlist">${rows.map((r) => `<a class="trow" href="#admin/${r.id}">${avatar(r)}
        <span class="tnm">${nameHtml(r)}${rankBadge(r.rank)}${r.banned ? '<span class="tag down">бан</span>' : ''}</span>
        <span class="tv"><small class="mute">${esc(ago(r.updated))}</small></span></a>`).join('')}</div>` : '<div class="mute">Никого не нашли</div>';
    } catch (e) { box.innerHTML = `<div class="mute">${esc(e.message)}</div>`; }
  };
  $('#aq', el).addEventListener('submit', (e) => { e.preventDefault(); search($('#aqi', el).value.trim()); });
  search('');
}

// ---------- карточка игрока ----------

const UTABS = [['main', 'Обзор'], ['inv', 'Инвентарь'], ['style', 'Стиль'], ['msg', 'Письмо']];
const GIVE = [['item', '🔫', 'Скин'], ['money', '💰', 'Деньги'], ['case', '📦', 'Кейс'], ['style', '✨', 'Стиль']];

function userView(el, id) {
  let u = null, full = null, tab = 'main';
  // Всё, кроме выдачи (она в своём окне, adminGive.js): забрать, снять, ник, письмо, бан
  const act = async (body, ok) => {
    try {
      const r = await adminAct(id, body);
      u = r.user; sfx.coin();
      toast(`${ok}${r.bot === true ? ' · бот написал игроку' : r.bot === false ? ' · бот не смог написать, игрок увидит в игре' : ''}`, 'gold');
      full = null; draw();
    } catch (e) { sfx.error(); toast(e.message, 'bad'); }
  };

  el.addEventListener('click', async (e) => {
    const at = (s) => e.target.closest(s);
    let b;
    if ((b = at('[data-give]'))) return openGive(u, { tab: b.dataset.give, onDone: (nu) => { u = nu; full = null; draw(); } });
    if ((b = at('[data-ut]'))) { tab = b.dataset.ut; return drawTab(); }
    if ((b = at('[data-g]'))) {
      const n = listOf(b.dataset.k).find((x) => x.id === b.dataset.g)?.n;
      if (await confirmModal(`Забрать у ${u.name}: ${KIND_NAMES[b.dataset.k].toLowerCase()} «${n}»?`, 'Забрать')) act({ act: 'revoke', kind: b.dataset.k, id: b.dataset.g }, 'Забрали');
      return;
    }
    if ((b = at('[data-take]'))) {
      const x = full?.inv.find((i) => i.uid === b.dataset.take);
      if (x && await confirmModal(`Забрать у ${u.name}: ${fullName(x)}?`, 'Забрать')) act({ act: 'take', uid: x.uid }, 'Предмет забран');
      return;
    }
    if ((b = at('[data-untag]'))) {
      if (await confirmModal(`Снять с ${u.name} тег ${b.dataset.untag}?`, 'Снять')) act({ act: 'untag', text: b.dataset.untag }, 'Тег снят');
      return;
    }
    if (at('#aban')) {
      const ban = !u.banned;
      if (ban && !(await confirmModal(`Заблокировать ${u.name}? Игрок не сможет зайти в игру, пока не разбанишь.`, 'Заблокировать'))) return;
      act({ act: ban ? 'ban' : 'unban' }, ban ? 'Игрок заблокирован' : 'Разблокирован');
    }
  });
  el.addEventListener('input', (e) => { if (e.target.name === 'text' && e.target.form.id === 'amsg') $('#apv', el).innerHTML = botPreview('mail', e.target.value); });
  el.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.id === 'anick') return act({ act: 'nick', nick: f.nick.value.trim() }, 'Ник изменён');
    if (f.id === 'amsg') return act({ act: 'msg', text: f.text.value }, 'Письмо отправлено');
  });

  const draw = () => {
    el.innerHTML = `<a class="btn ghost sm" href="#admin" style="margin-bottom:12px">← Все игроки</a>
      <div class="panel">
        <div class="pcard">${avatar(u)}<div><h3 class="pname">${nameHtml(u, 'span')}</h3>${rankBadge(u.rank)}</div></div>
        <div class="mute" style="font-size:13px">Telegram: ${esc(u.tgName)}${u.username ? ' · @' + esc(u.username) : ''} · id ${u.id}<br>Был в игре ${esc(ago(u.updated))}${u.banned ? ' · <b style="color:var(--red)">в бане</b>' : ''}</div>
        ${u.cosmo ? `<div class="agv"><b>Выдать</b>${GIVE.map(([t, i, n]) => `<button class="btn" data-give="${t}"><i>${i}</i>${n}</button>`).join('')}</div>` : '<p class="mute" style="margin:12px 0 0">Игрок ещё не заходил после переноса сохранений на сервер, выдавать пока нечего.</p>'}
      </div>
      <div class="tabs seg4" id="aut" style="margin:12px 0">${UTABS.map(([t, n]) => `<button data-ut="${t}">${n}</button>`).join('')}</div><div id="aub"></div>`;
    drawTab();
  };
  const drawTab = () => {
    el.querySelectorAll('[data-ut]').forEach((b) => b.classList.toggle('on', b.dataset.ut === tab));
    const c = u.cosmo, box = $('#aub', el);
    if (tab === 'main') {
      box.innerHTML = `<div class="panel"><div class="pstats">
          <div><small class="mute">Баланс</small><b>${u.balance == null ? '—' : money(u.balance)}</b></div>
          <div><small class="mute">Инвентарь</small><b>${money(u.inv_value)}</b></div>
          <div><small class="mute">Открыто кейсов</small><b>${fmt(u.opened)}</b></div>
          <div><small class="mute">Ножей</small><b>${fmt(u.knives)}</b></div></div></div>
        ${c ? '<div id="afull"></div>' : ''}
        ${u.owner ? '' : `<button class="btn wide ${u.banned ? '' : 'red'}" id="aban" style="margin-top:12px">${u.banned ? 'Разблокировать' : 'Заблокировать'}</button>`}`;
      if (c) loadFull(mainHtml);
    } else if (tab === 'inv') {
      box.innerHTML = '<div class="panel" id="afull"></div>';
      if (c) loadFull(invHtml); else $('#afull', el).innerHTML = '<span class="mute">Пусто</span>';
    } else if (tab === 'style') {
      const has = (kind) => listOf(kind).filter((it) => c.owned?.[kind]?.includes(it.id));
      box.innerHTML = !c ? '<div class="panel"><span class="mute">Пока нечего показать</span></div>' : `<div class="panel"><h3>Ник</h3>
          <form class="row" id="anick" autocomplete="off"><input name="nick" maxlength="${COSMO.nickMax}" value="${esc(c.nick || '')}" placeholder="${esc(u.tgName)}" style="flex:1;min-width:0"><button class="btn">Сменить</button></form>
          <div class="mute" style="font-size:12px;margin-top:6px">Пусто — имя из Telegram. Игроку не нужно ждать неделю.</div></div>
        <div class="panel"><div class="row spread"><h3 style="margin:0">Есть у игрока</h3><button class="btn sm" data-give="style">Добавить</button></div>
          <div class="mute" style="font-size:12px;margin-top:6px">Нажми, чтобы забрать. Открытое за ранг и ножи здесь не видно.</div>
          <h4>Теги</h4><div class="achips">${c.tags.length ? c.tags.map((t) => `<span class="chip">${tagHtml(t)}<button class="x" data-untag="${esc(t.text)}" aria-label="Снять">×</button></span>`).join('') : '<span class="mute">Нет</span>'}</div>
          ${['frame', 'color', 'badge', 'bg'].map((k) => `<h4>${KIND_NAMES[k]}</h4><div class="achips">${has(k).map((it) => `<button class="chip" data-k="${k}" data-g="${it.id}">${k === 'badge' ? it.icon + ' ' : k === 'color' && it.c !== 'shine' ? `<i class="sw" style="background:${it.c}"></i>` : ''}${esc(it.n)} <span class="mute">×</span></button>`).join('') || '<span class="mute">Нет</span>'}</div>`).join('')}</div>`;
    } else {
      box.innerHTML = `<div class="panel amsg"><h3>Письмо игроку</h3><form id="amsg" autocomplete="off"><textarea name="text" maxlength="1000" placeholder="Первая строка станет заголовком" required></textarea><div id="apv"></div><button class="btn wide" style="margin-top:10px">Отправить</button></form></div>`;
    }
  };

  // Инвентарь, дропы, обмены и слив грузим отдельно: это тяжелее карточки
  const loadFull = async (html) => {
    const box = $('#afull', el);
    if (!full) box.innerHTML = '<span class="mute">Загружаем…</span>';
    try { full ||= await adminFull(id); } catch (e) { box.innerHTML = `<span class="mute">${esc(e.message)}</span>`; return; }
    if (box.isConnected) box.innerHTML = html();
  };
  const when = (t) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const invHtml = () => `<div class="row spread"><h3 style="margin:0">Предметов: ${fmt(full.count)}</h3><button class="btn sm" data-give="item">Добавить</button></div>
    <div class="mute" style="font-size:12px;margin:6px 0">Нажми на предмет, чтобы забрать.${full.count > full.inv.length ? ` Показаны ${full.inv.length} самых дорогих.` : ''}</div>
    <div class="items small">${full.inv.map((x) => itemCard({ ...x, uid: undefined }, { price: x.price, attrs: `data-take="${esc(x.uid)}" role="button"` })).join('') || '<span class="mute">Пусто</span>'}</div>`;
  const mainHtml = () => {
    const side = (s) => [...s.items.map((x) => getItem(x.id)?.n || '?'), ...(s.money ? [money(s.money)] : [])].map(esc).join(', ') || '—';
    const ST = { open: 'ждёт', accepted: 'состоялся', declined: 'отклонён', cancelled: 'отменён', expired: 'сгорел' };
    return `<div class="panel"><div class="row spread"><h3 style="margin:0">Слил</h3>${lossSum(full.loss.total)}</div><div class="mute" style="font-size:13px;margin-top:6px">${esc(lossLine(full.loss.by))}</div></div>
      <details class="panel"><summary>Последние дропы · ${full.history.length}</summary>${full.history.map((h) => `<div class="prow b3"><b>${esc(fullName(h))}</b><span>${money(h.price)}</span><span class="mute">${when(h.t)}</span></div>`).join('') || '<span class="mute">Пусто</span>'}</details>
      <details class="panel"><summary>Обмены · ${full.trades.length}</summary>${full.trades.map((t) => `<div class="atr"><b>${esc(t.from.name)} → ${esc(t.to.name)}</b> <span class="mute">${ST[t.status] || ''} · ${when(t.created)}</span><div>Отдаёт: ${side(t.give)}</div><div>Хочет: ${side(t.want)}</div></div>`).join('') || '<span class="mute">Обменов не было</span>'}</details>`;
  };

  el.innerHTML = '<div class="mute">Загружаем…</div>';
  adminUser(id).then((r) => { u = r; draw(); }).catch((e) => { el.innerHTML = `<div class="panel"><span class="mute">${esc(e.message)}</span></div>`; });
}

// ---------- промокоды (раньше были в профиле) ----------

async function promoAdmin(box) {
  let rows;
  try { rows = (await promoList()).rows; } catch (e) { box.innerHTML = `<span class="mute">${esc(e.message)}</span>`; return; }
  const list = () => (rows.length ? rows.map((p) => `<div class="prow">
      <b>${esc(p.code)}</b><span>${money(p.money)}</span>
      <span class="mute">${p.max_uses ? `${p.uses}/${p.max_uses}` : `${p.uses} акт.`}${p.until ? ` · до ${new Date(p.until).toLocaleDateString('ru', { day: 'numeric', month: 'short' })}` : ''}</span>
      <button class="btn ghost sm" data-del="${esc(p.hash)}" aria-label="Удалить">×</button></div>`).join('') : '<div class="mute">Пока нет своих промокодов</div>');
  box.innerHTML = `<h3>Промокоды</h3>
    <div class="mute" style="font-size:13px;margin-bottom:10px">Придумай код и раздай его друзьям. Активируют в Профиле.</div>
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
