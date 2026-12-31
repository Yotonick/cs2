// Админка: окно «Выдать» — деньги, скин, кейс, стиль. Выбор картинками, предпросмотр, комментарий и отмена в одном месте.

import { CAPSULES, CASES, ITEMS, RARITIES, WEARS, getItem, imgUrl, rarityColor, splitName, wearIndex, wearRange } from '../../core/catalog.js';
import { adminNote, itemName } from '../../core/adminNote.js';
import { KINDS, KIND_NAMES, listOf } from '../../core/cosmo.js';
import { patternInfo } from '../../core/patterns.js';
import { adminAct, adminGiveMany, adminUndoAll, caseFullCost, charmPacks, customCases, priceOf, souvenirPacks } from '../../state/api.js';
import { sfx } from '../../audio/sfx.js';
import { crateArt } from '../components/crate.js';
import { itemCard } from '../components/itemCard.js';
import { adminCardHtml } from '../components/news.js';
import { avatar, coverHtml, nameHtml, pagePreview, tagHtml } from '../components/player.js';
import { TAPE_KEY, tapePreview } from '../components/tape.js';
import { $, closeModal, esc, money, openModal, toast } from '../dom.js';
import { failText } from './adminLog.js';
import { botPreview } from './adminTools.js';

export const TAG_COLORS = ['#ff4655', '#2fd66e', '#3fd3e6', '#e4ae39', '#f0a040', '#e86ac8', '#a8dcff', '#ffffff'];
export const caseOptions = () => [...customCases(), ...souvenirPacks(), ...charmPacks()].map((c) => `<option value="${esc(c.id)}">${esc(c.n)} · ${money(c.price)}</option>`).join('');

const TABS = [['item', 'Скин'], ['money', 'Деньги'], ['case', 'Кейс'], ['style', 'Стиль']];
const TYPES = [['', 'Всё'], ['0', 'Оружие'], ['1', 'Ножи'], ['2', 'Перчатки'], ['3', 'Наклейки'], ['4', 'Брелоки']];
const PAGE = 24;
const nameOf = (it) => it.n + (it.ph ? ` (${it.ph})` : '');
const words = (q) => q.trim().toLowerCase().split(/\s+/).filter(Boolean);

// Все скины для поиска: один раз за сеанс. Цена — самая высокая у этого скина (лучший износ), без StatTrak
let all = null;
function catalog() {
  if (all) return all;
  const seen = new Set();
  all = [];
  for (const [id, it] of Object.entries(ITEMS)) {
    const n = nameOf(it);
    const key = n + it.k + (it.leg && it.sv ? 'sv' : ''); // сувенирная легенда — отдельной строкой
    if (it.tour || seen.has(key)) continue;
    seen.add(key);
    all.push({ id, it, low: n.toLowerCase(), price: priceOf({ id, fl: it.fmin, pat: -1, st: false }) });
  }
  return all.sort((a, b) => b.price - a.price);
}

// Три режима:
//   u — карточка игрока с сервера: выдать ему; onDone(u) — окно закрыли после выдачи;
//   many: { to, label, n } — раздача группе или выбранным (state/api.js → adminGiveMany);
//   onPick(gift, name) — ничего не выдаём, только выбираем награду (промокоды): gift — тело выдачи.
const NOBODY = { name: 'Игрок', photo: '', look: {}, balance: 0, cosmo: { owned: {}, tags: [] } };
export function openGive(u, { tab = 'item', many = null, onPick = null, onDone } = {}) {
  let comment = '', tell = true, done = false, busy = false, last = null, sure = '';
  u ||= NOBODY;
  const S = {
    item: { q: '', type: '', rar: '', asc: false, n: PAGE, id: null, fl: 0, pat: '', st: false },
    money: { take: false, amount: '' },
    case: { q: '', id: null, n: 1 },
    style: { kind: 'frame', id: null, text: '', color: TAG_COLORS[0] },
  };
  const pool = [...customCases(), ...souvenirPacks(), ...charmPacks(), ...CASES, ...CAPSULES];

  openModal(`<div class="gv">
    <div class="gvh">${onPick ? '<div><div class="nm">Что будет в промокоде</div></div>' : many ? `<div><small class="mute">Кому</small><div class="nm">${esc(many.label)}</div></div><b class="gvbal">${many.n}</b>` : `${avatar(u)}<div><small class="mute">Кому</small><div class="nm">${nameHtml(u, 'span')}</div></div><b class="gvbal"></b>`}</div>
    <div class="tabs seg4 gvt">${TABS.filter(([t]) => !onPick || t !== 'style').map(([t, n]) => `<button data-gt="${t}">${n}</button>`).join('')}</div>
    <div id="gvb"></div>
    <div id="gvf">${onPick ? '' : `<input id="gvc" maxlength="300" placeholder="Комментарий: за победу в турнире" autocomplete="off">
      <label class="check"><input type="checkbox" id="gvs" checked> Сообщить ${many ? 'игрокам' : 'игроку'}</label>`}
      <button class="btn big wide" id="gvgo"></button></div>
    <div id="gvu" aria-live="polite"></div>
    <details id="gvd"><summary>Что увидит игрок</summary><div id="gvp"></div></details></div>`, (box) => {
    const el = box.firstElementChild, body = $('#gvb', el);

    // Что выбрано сейчас → { body: запрос, name: что это, btn: коротко для кнопки } или null
    const current = () => {
      if (tab === 'money') {
        const m = Math.round(+String(S.money.amount).replace(',', '.') * 100) / 100;
        if (!(m > 0)) return null;
        return { body: { act: 'money', amount: S.money.take ? -m : m }, name: money(m), take: S.money.take };
      }
      if (tab === 'item') {
        const x = S.item, it = x.id && getItem(x.id);
        if (!it || (it.fmin >= 0 && !(x.fl >= it.fmin && x.fl <= it.fmax))) return null;
        const pat = x.pat === '' ? null : +x.pat;
        if (pat !== null && !(Number.isInteger(pat) && pat >= 0 && pat <= 999)) return null;
        const inst = { id: x.id, fl: x.fl, pat: pat ?? -1, st: x.st };
        return { body: { act: 'item', item: { id: x.id, fl: x.fl, pat, st: x.st } }, inst, name: itemName(inst), btn: `скин · ${money(priceOf(inst))}` };
      }
      if (tab === 'case') {
        const c = pool.find((k) => k.id === S.case.id);
        return c ? { body: { act: 'case', case: c.id, n: S.case.n }, caseName: c.n, name: `${c.n}${S.case.n > 1 ? ` ×${S.case.n}` : ''}` } : null;
      }
      const s = S.style;
      if (s.kind === 'tag') {
        const text = s.text.trim().toUpperCase().slice(0, 8);
        return text ? { body: { act: 'tag', text, color: s.color }, name: `тег ${text}` } : null;
      }
      const it = listOf(s.kind).find((x) => x.id === s.id);
      return it && !owned(s.kind, it.id) ? { body: { act: 'grant', kind: s.kind, id: it.id }, name: `${KIND_NAMES[s.kind].toLowerCase()} «${it.n}»` } : null;
    };
    const owned = (kind, id) => u.cosmo.owned?.[kind]?.includes(id);

    // Низ окна: кнопка и то, что увидит игрок
    const foot = () => {
      const c = current(), go = $('#gvgo', el);
      go.disabled = !c || busy;
      go.classList.toggle('red', !!c?.take);
      if (sure && sure !== JSON.stringify(c?.body)) sure = ''; // выбрали другое — подтверждать заново
      go.textContent = busy && many ? 'Раздаём…' : c && sure ? `Точно раздать? Получат: ${many.n}` : c ? `${onPick ? 'Выбрать' : c.take ? 'Забрать' : many ? 'Раздать' : 'Выдать'} ${c.btn || c.name}` : { item: 'Выбери скин', money: 'Введи сумму', case: 'Выбери кейс', style: S.style.kind === 'tag' ? 'Введи текст тега' : 'Выбери, что выдать' }[tab];
      $('#gvf', el).hidden = tab === 'item' && !S.item.id; // пока ищем скин, не занимаем экран
      $('#gvd', el).hidden = !c || !tell || !!onPick;
      if (!c || !tell || onPick || !$('#gvd', el).open) return;
      const n = { ...adminNote({ ...c.body, inst: c.inst, caseName: c.caseName }), text: '', comment: comment.trim() };
      $('#gvp', el).innerHTML = `<h4>В Telegram</h4>${botPreview(n.kind === 'gift' ? 'gift' : '', `${n.icon} ${n.title}\n${n.sub || ''}`, n.comment, n.kind === 'gift' ? '🎁 Смотреть подарок' : undefined)}<h4>В игре</h4><div class="gvcard">${adminCardHtml(n)}</div>`;
    };

    const draw = {
      money() {
        const m = S.money;
        body.innerHTML = `${many || onPick ? '' : '<div class="seg gvsign"><button data-sign="0">Выдать</button><button data-sign="1">Забрать</button></div>'}
          <input id="gma" class="gvbig" type="text" inputmode="decimal" placeholder="$0" value="${esc(m.amount)}" aria-label="Сумма" autocomplete="off">
          <div class="achips gvq">${[5, 10, 25, 50, 100, 500].map((x) => `<button class="chip" data-sum="${x}">$${x}</button>`).join('')}</div><div class="gvwas" id="gmw"></div>`;
        draw.moneySync();
      },
      moneySync() {
        const c = current();
        body.querySelectorAll('[data-sign]').forEach((b) => b.classList.toggle('on', !!+b.dataset.sign === S.money.take));
        $('#gmw', body).innerHTML = onPick ? 'Каждому, кто введёт код' : many ? (c ? `Всего уйдёт <b>${money(c.body.amount * many.n)}</b>` : 'Каждому') : `Баланс: ${money(u.balance)}${c ? ` → <b>${money(Math.max(0, u.balance + c.body.amount))}</b>` : ''}`;
        foot();
      },
      item() {
        const x = S.item;
        if (x.id) return draw.setup();
        body.innerHTML = `<input id="gq" type="search" placeholder="Найти: awp asiimov, karambit…" value="${esc(x.q)}" autocomplete="off">
          <div class="gvtypes">${TYPES.map(([t, n]) => `<button class="chip" data-type="${t}">${n}</button>`).join('')}</div>
          <div class="gvsort"><select id="grar" aria-label="Редкость"><option value="">Любая редкость</option>${RARITIES.map((r, i) => `<option value="${i}" ${x.rar === String(i) ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select><button class="btn ghost sm" id="gsort"></button></div><div id="gl"></div>`;
        draw.list();
      },
      list() {
        const x = S.item, w = words(x.q);
        body.querySelectorAll('[data-type]').forEach((b) => b.classList.toggle('on', b.dataset.type === x.type));
        $('#gsort', body).textContent = x.asc ? 'Сначала дешёвые' : 'Сначала дорогие';
        let rows = catalog().filter((r) => (x.type === '' || r.it.k === +x.type) && (x.rar === '' || r.it.r === +x.rar) && w.every((k) => r.low.includes(k)));
        if (x.asc) rows = rows.slice().reverse();
        $('#gl', body).innerHTML = rows.length ? `<div class="gvgrid">${rows.slice(0, x.n).map(({ id, it, price }) => { const { weapon, skin } = splitName(it); return `<button class="gpk" data-gid="${esc(id)}" style="--rc:${rarityColor(it)}"><img src="${esc(imgUrl(it.img, 128))}" alt="" loading="lazy"><small>${esc(weapon)}</small><b>${esc(skin || (it.k === 1 ? 'Ванильный' : ''))}</b><em>${it.fmin < 0 ? '' : 'до '}${money(price)}</em></button>`; }).join('')}</div>${rows.length > x.n ? `<button class="btn ghost wide" id="gmore" style="margin-top:10px">Показать ещё (${rows.length - x.n})</button>` : ''}` : '<div class="empty">Ничего не нашлось</div>';
        foot();
      },
      setup() {
        const x = S.item, it = getItem(x.id), wears = WEARS.map((w, i) => ({ i, w, r: wearRange(it, i) })).filter((k) => k.r);
        body.innerHTML = `<button class="btn ghost sm" id="gback">← Другой скин</button>
          <div class="gvset"><div id="gpv"></div><div>
          ${wears.length ? `<div class="gvw">${wears.map((k) => `<button class="chip" data-gw="${k.i}" title="${esc(k.w.name)}">${k.w.short}</button>`).join('')}</div>
            <input type="range" id="gfr" min="${it.fmin}" max="${it.fmax}" step="0.0001" aria-label="Износ">
            <label class="gvl">Флоат<input id="gfl" type="text" inputmode="decimal" autocomplete="off"></label>
            <label class="gvl">Паттерн<span class="gvpat"><input id="gpat" type="text" inputmode="numeric" placeholder="случайный" value="${esc(x.pat)}" autocomplete="off"><button class="btn ghost sm" id="gdice" type="button" aria-label="Случайный паттерн">🎲</button></span></label>` : ''}
          ${it.st ? '<label class="check"><input type="checkbox" id="gst"> StatTrak™</label>' : ''}
          <div class="mute" id="gnote"></div></div></div>`;
        if ($('#gfl', body)) $('#gfl', body).value = x.fl.toFixed(4);
        draw.sync();
      },
      sync() {
        const x = S.item, it = getItem(x.id), c = current(), w = wearIndex(x.fl);
        if ($('#gfr', body)) $('#gfr', body).value = x.fl;
        if ($('#gst', body)) $('#gst', body).checked = x.st;
        body.querySelectorAll('[data-gw]').forEach((b) => b.classList.toggle('on', +b.dataset.gw === w));
        if (c) $('#gpv', body).innerHTML = itemCard(c.inst, { price: priceOf(c.inst) });
        const pi = c && x.pat !== '' && patternInfo(c.inst);
        $('#gnote', body).textContent = !c ? `Флоат от ${it.fmin} до ${it.fmax}, паттерн от 0 до 999` : pi?.label ? pi.label : '';
        foot();
      },
      case() {
        const x = S.case;
        body.innerHTML = `<input id="cq" type="search" placeholder="Найти кейс" value="${esc(x.q)}" autocomplete="off"><div id="cl"></div>
          <div class="gvn"><span class="mute">Сколько открытий</span><button class="btn ghost sm" data-cn="-1" aria-label="Меньше">−</button><input id="cn" type="text" inputmode="numeric" value="${x.n}" aria-label="Сколько"><button class="btn ghost sm" data-cn="1" aria-label="Больше">+</button></div>`;
        draw.cases();
      },
      cases() {
        const x = S.case, w = words(x.q), rows = pool.filter((c) => w.every((k) => c.n.toLowerCase().includes(k)));
        $('#cl', body).innerHTML = rows.length ? `<div class="gvgrid gvscroll">${rows.map((c) => `<button class="gpk ${c.id === x.id ? 'on' : ''}" data-cid="${esc(c.id)}" style="--rc:var(--line2)">${c.custom ? crateArt(c) : `<img src="${esc(imgUrl(c.img, 128))}" alt="" loading="lazy">`}<b>${esc(c.n)}</b><em>${money(caseFullCost(c))}</em></button>`).join('')}</div>` : '<div class="empty">Ничего не нашлось</div>';
        foot();
      },
      style() {
        const s = S.style;
        body.innerHTML = `<div class="gvtypes">${[...Object.keys(KINDS), 'tag'].map((k) => `<button class="chip ${k === s.kind ? 'on' : ''}" data-kind="${k}">${KIND_NAMES[k]}</button>`).join('')}</div><div id="gsp"></div>
          ${s.kind === 'tag' ? `<input id="gtt" maxlength="8" placeholder="Текст, до 8 букв" value="${esc(s.text)}" style="text-transform:uppercase" autocomplete="off"><div class="swatches">${TAG_COLORS.map((c) => `<button data-c="${c}" style="background:${c}" aria-label="Цвет ${c}"></button>`).join('')}</div>`
            : `<div class="gvstyle">${listOf(s.kind).map((it) => { const has = owned(s.kind, it.id); return `<button class="gst" data-sid="${it.id}" ${has ? 'disabled' : ''}>${s.kind === 'frame' ? avatar({ ...u, look: { f: it.id } }) : s.kind === 'badge' ? `<span class="gsi">${it.icon}</span>` : TAPE_KEY[s.kind] ? tapePreview({ [TAPE_KEY[s.kind]]: it.id }) : s.kind === 'page' ? `<span class="gsb">${pagePreview(it.id)}</span>` : s.kind === 'bg' ? `<span class="gsb"><span class="pbg bg-${it.id}"></span></span>` : `<span class="gsc">${nameHtml({ name: 'Aa', look: { c: it.id } }, 'span')}</span>`}<small>${esc(it.n)}${has ? ' · есть' : ''}</small></button>`; }).join('')}</div>`}`;
        draw.styleSync();
      },
      styleSync() {
        const s = S.style, k = { frame: 'f', color: 'c', badge: 'b', bg: 'g', page: 'w', ...TAPE_KEY }[s.kind], text = s.text.trim().toUpperCase();
        const look = { ...u.look, ...(k && s.id ? { [k]: s.id } : {}), ...(s.kind === 'tag' && text ? { t: { text, color: s.color } } : {}) };
        $('#gsp', body).innerHTML = coverHtml({ ...u, look }, `${avatar({ ...u, look }, 'big')}<div class="nm">${nameHtml({ ...u, look }, 'span')}</div>`) + (TAPE_KEY[s.kind] ? tapePreview(look, 'wide') : '');
        body.querySelectorAll('[data-sid]').forEach((b) => b.classList.toggle('on', b.dataset.sid === s.id));
        body.querySelectorAll('[data-c]').forEach((b) => b.classList.toggle('on', b.dataset.c === s.color));
        foot();
      },
    };
    const show = () => {
      el.querySelectorAll('[data-gt]').forEach((b) => b.classList.toggle('on', b.dataset.gt === tab));
      if (!many && !onPick) $('.gvbal', el).textContent = money(u.balance);
      draw[tab]();
    };
    const drawUndo = (text, can) => { $('#gvu', el).innerHTML = text ? `<div class="gvdone"><span>${esc(text)}</span>${can ? '<button class="btn ghost sm" id="gvundo">Отменить</button>' : ''}</div>` : ''; };

    const give = async () => {
      const c = current();
      if (!c || busy) return;
      if (onPick) { done = false; closeModal(); return onPick(c.body, c.name); }
      if (many && !sure) { sure = JSON.stringify(c.body); return foot(); } // раздачу подтверждаем вторым нажатием
      busy = true; foot();
      try {
        if (many) {
          const r = await adminGiveMany(many.to, c.body, { comment: comment.trim(), quiet: !tell }, (k) => { $('#gvgo', el).textContent = `Раздали ${k} из ${many.n}`; });
          last = r.n ? { batch: r.batch } : null;
          drawUndo(`Раздали ${c.name}. Получили: ${r.n}${tell ? `, бот написал ${r.bot}` : ', молча'}${failText(r.fail)}`, !!last);
        } else {
          const r = await adminAct(u.id, { ...c.body, comment: comment.trim(), quiet: !tell });
          u = r.user;
          last = r.undo?.can ? { nid: r.undo.nid } : null;
          drawUndo(`${c.take ? 'Забрали' : 'Выдано'}: ${c.name}${r.bot === null ? ', молча' : r.bot ? '. Бот написал игроку' : '. Бот не смог написать, игрок увидит в игре'}`, !!last);
        }
        done = true; sfx.coin();
        if (tab === 'style') { S.style.id = null; S.style.text = ''; }
      } catch (e) { sfx.error(); toast(e.message, 'bad'); }
      busy = false; sure = '';
      show();
    };
    const undo = async () => {
      if (!last || busy) return;
      busy = true; foot();
      const x = last;
      try {
        if (x.batch) { const r = await adminUndoAll(x.batch); drawUndo(`Отменили у ${r.n}${failText(r.fail)}`); } else { u = (await adminAct(u.id, { act: 'undo', ...x })).user; drawUndo('Отменено'); }
        last = null; sfx.toggle();
      } catch (e) { sfx.error(); toast(e.message, 'bad'); }
      busy = false;
      show();
    };

    el.addEventListener('click', (e) => {
      const at = (s) => e.target.closest(s);
      let b;
      if ((b = at('[data-gt]'))) { tab = b.dataset.gt; if (!last) drawUndo(''); return show(); }
      if (at('#gvgo')) return give();
      if (at('#gvundo')) return undo();
      if ((b = at('[data-sign]'))) { S.money.take = !!+b.dataset.sign; return draw.moneySync(); }
      if ((b = at('[data-sum]'))) { S.money.amount = b.dataset.sum; $('#gma', body).value = b.dataset.sum; return draw.moneySync(); }
      if ((b = at('[data-type]'))) { S.item.type = b.dataset.type; S.item.n = PAGE; return draw.list(); }
      if (at('#gsort')) { S.item.asc = !S.item.asc; S.item.n = PAGE; return draw.list(); }
      if (at('#gmore')) { S.item.n += PAGE * 2; return draw.list(); }
      if ((b = at('[data-gid]'))) {
        const it = getItem(b.dataset.gid), w = WEARS.findIndex((_, i) => wearRange(it, i)), r = w >= 0 && wearRange(it, w);
        Object.assign(S.item, { id: b.dataset.gid, fl: r ? +((r[0] + r[1]) / 2).toFixed(4) : -1, pat: '', st: false });
        draw.item(); box.scrollIntoView?.({ block: 'start' });
        return;
      }
      if (at('#gback')) { S.item.id = null; return draw.item(); }
      if ((b = at('[data-gw]'))) { const r = wearRange(getItem(S.item.id), +b.dataset.gw); S.item.fl = +((r[0] + r[1]) / 2).toFixed(4); $('#gfl', body).value = S.item.fl.toFixed(4); return draw.sync(); }
      if (at('#gdice')) { S.item.pat = String(Math.floor(Math.random() * 1000)); $('#gpat', body).value = S.item.pat; return draw.sync(); }
      if ((b = at('[data-cid]'))) { S.case.id = b.dataset.cid; body.querySelectorAll('[data-cid]').forEach((x) => x.classList.toggle('on', x === b)); return foot(); }
      if ((b = at('[data-cn]'))) { S.case.n = Math.max(1, Math.min(50, S.case.n + +b.dataset.cn)); $('#cn', body).value = S.case.n; return foot(); }
      if ((b = at('[data-kind]'))) { S.style.kind = b.dataset.kind; S.style.id = null; return draw.style(); }
      if ((b = at('[data-sid]'))) { S.style.id = b.dataset.sid; return draw.styleSync(); }
      if ((b = at('[data-c]'))) { S.style.color = b.dataset.c; return draw.styleSync(); }
    });
    el.addEventListener('input', (e) => {
      const t = e.target, num = (v) => (v.trim() === '' ? NaN : +v.replace(',', '.'));
      if (t.id === 'gvc') { comment = t.value; return foot(); }
      if (t.id === 'gvs') { tell = t.checked; return foot(); }
      if (t.id === 'gma') { S.money.amount = t.value.replace(/[^\d.,]/g, ''); if (S.money.amount !== t.value) t.value = S.money.amount; return draw.moneySync(); }
      if (t.id === 'gq') { S.item.q = t.value; S.item.n = PAGE; return draw.list(); }
      if (t.id === 'grar') { S.item.rar = t.value; S.item.n = PAGE; return draw.list(); }
      if (t.id === 'gfr') { S.item.fl = +t.value; $('#gfl', body).value = S.item.fl.toFixed(4); return draw.sync(); }
      if (t.id === 'gfl') { S.item.fl = num(t.value); return draw.sync(); }
      if (t.id === 'gpat') { S.item.pat = t.value.trim(); return draw.sync(); }
      if (t.id === 'gst') { S.item.st = t.checked; return draw.sync(); }
      if (t.id === 'cq') { S.case.q = t.value; return draw.cases(); }
      if (t.id === 'cn') { S.case.n = Math.max(1, Math.min(50, Math.floor(num(t.value)) || 1)); return foot(); }
      if (t.id === 'gtt') { S.style.text = t.value; return draw.styleSync(); }
    });
    $('#gvd', el).addEventListener('toggle', foot);
    show();
  }, { wide: true, onClose: () => { if (done) onDone?.(u); } });
}
