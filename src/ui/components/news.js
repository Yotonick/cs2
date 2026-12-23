// Окно «Что нового» при входе: самый свежий непрочитанный анонс (config.js → NEWS), один раз, с бонусом за прочтение.
// Закрыть можно как угодно (кнопка, крестик, «Назад») — анонс засчитывается и бонус приходит.

import { getItem, imgUrl } from '../../core/catalog.js';
import { account, claimNews, findCase, pendingNews } from '../../state/api.js';
import { getState } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { crateArt } from './crate.js';
import { avatar, nameHtml } from './player.js';
import { esc, money, openModal, toast } from '../dom.js';

// Карточка «тебе подарок» или письмо от владельца (приходит через почту сервера, см. applyInbox → kind 'admin').
// Подарок-скин и подарок-кейс показываем картинкой, остальное — значком. Подписи «от кого» нет: так решил владелец.
const CARD = { gift: ['Подарок', 'Забрать'], msg: ['Тебе письмо', 'Понятно'], news: ['Новости игры', 'Понятно'], info: ['Изменения', 'Понятно'] };
const cardGo = (c) => (c.item && getItem(c.item.id) ? 'inventory' : c.case && findCase(c.case) ? 'case/' + findCase(c.case).id : '');
// Вёрстка отдельно: ею же админка показывает «что увидит игрок»
export function adminCardHtml(c) {
  const [tag, btn] = CARD[c.kind] || ['Новое', 'Понятно'];
  const it = c.item && getItem(c.item.id), box = c.case && findCase(c.case);
  // В письме первая строка — заголовок, если после неё есть что-то ещё (так же выглядит и сообщение бота)
  const [head, ...rest] = c.text.trim().split('\n'), body = rest.join('\n').trim();
  const title = c.title || (body ? head : ''), text = c.title || !body ? c.text : body;
  const art = it ? `<div class="aart"><img src="${esc(imgUrl(it.img, 512))}" alt=""></div>` : box ? `<div class="aart">${box.custom ? crateArt(box) : `<img src="${esc(imgUrl(box.img, 512))}" alt="">`}</div>` : `<div class="aico">${esc(c.icon || '🎁')}</div>`;
  const go = cardGo(c);
  return `<div class="wnew acard k-${esc(c.kind || 'info')}"${it ? ` style="--ac:var(--r${Math.min(4, it.r)})"` : ''}>
    <div class="nhero"><span class="lim">${tag}</span>${art}${title ? `<h3>${esc(title)}</h3>` : ''}${c.sub ? `<p>${esc(c.sub)}</p>` : ''}</div>
    ${text ? `<p class="atext${title ? '' : ' solo'}">${esc(text)}</p>` : ''}
    ${c.comment ? `<div class="acom"><i>💬</i><span>${esc(c.comment)}</span></div>` : ''}
    <div class="nbtns${go ? '' : ' one'}">${go ? '<button class="btn ghost" data-close>Позже</button>' : ''}<button class="btn" ${go ? `data-to="${esc(go)}"` : 'data-close'}>${it ? 'В инвентарь' : box ? 'К кейсу' : btn}</button></div>
  </div>`;
}
export function showAdminCard(c) {
  openModal(adminCardHtml(c), (el, close) => {
    el.classList.add('newsbox');
    document.getElementById('modal').classList.add('glass');
    if (c.kind === 'gift') sfx.coins?.();
    el.addEventListener('click', (e) => {
      const to = e.target.closest('[data-to]')?.dataset.to;
      if (to) { close(); location.hash = to; } else if (e.target.closest('[data-close]')) close();
    });
  }, { onClose: () => document.getElementById('modal').classList.remove('glass') });
}

// Друг вызвал на батл (или принял вызов): карточка с кнопкой в комнату
export function showChallenge(p) {
  openModal(`<div class="wnew acard">
    <div class="nhero"><span class="lim">${p.accepted ? 'Вызов принят' : 'Вызов'}</span><div class="aico">⚔️</div><h3>${esc(p.from)}</h3></div>
    <p class="atext">${p.accepted ? 'принял твой вызов. Батл уже идёт!' : p.open ? `зовёт к себе в батл. Игроков: ${p.size | 0}, кейсов: ${p.cases | 0}, вход ${money(p.cost)}. Место займёт тот, кто зайдёт первым.` : `зовёт на батл 1 на 1. Кейсов: ${p.cases | 0}, вход ${money(p.cost)}. Победитель забирает всё.`}</p>
    <div class="nbtns"><button class="btn ghost" data-close>Позже</button><button class="btn" data-go>${p.accepted ? 'Смотреть' : 'К батлу'}</button></div>
  </div>`, (box, close) => {
    box.classList.add('newsbox');
    document.getElementById('modal').classList.add('glass');
    box.addEventListener('click', (e) => {
      if (e.target.closest('[data-go]')) { close(); location.hash = 'battle/' + p.battle; } else if (e.target.closest('[data-close]')) close();
    });
  }, { onClose: () => document.getElementById('modal').classList.remove('glass') });
}

const plural = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'новинка' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'новинки' : 'новинок');
export function showNews() {
  const n = pendingNews();
  if (!n) return;
  // Уже открыто другое окно (например, подарок от владельца) — покажем чуть позже
  if (document.getElementById('modal').classList.contains('on')) { setTimeout(showNews, 3000); return; }
  let done = false;
  const claim = async () => {
    if (done) return;
    done = true;
    try {
      const got = await claimNews(n.id);
      if (got) { sfx.coins?.(); toast(`Подарок за прочтение · +${money(got)}`, 'gold'); }
    } catch { /* в следующий раз */ }
  };
  // Витрина: ты в огненной рамке с переливающимся ником, по бокам — другие рамки
  const a = account();
  const name = getState().cosmo.nick || a.name || 'Ты';
  const me = { name, photo: a.photo || '', look: { f: 'fire', c: 'shine', b: 'fire' } };
  const side = (f, c, letter) => avatar({ name: letter, look: { f, c } }, 'side');
  openModal(`<div class="wnew">
    <div class="nhero ${n.page ? 'scene' : ''}">
      <span class="lim">${esc(n.tag || 'Новое')}</span>
      ${n.page ? `<div class="nscene" style="background-image:url(${import.meta.env.BASE_URL}pages/${esc(n.page)}.webp)"></div>` : n.pics ? `<div class="npics">${n.pics.map((p) => `<img src="${import.meta.env.BASE_URL}cases/${esc(p)}.webp" alt="">`).join('')}</div>` : `<div class="nshow">${side('diamond', '', 'A')}${avatar(me, 'big')}${side('galaxy', '', 'K')}</div>
      <div class="nm">${nameHtml(me, 'span')}</div>`}
      <h3>${esc(n.title)}</h3>
      ${n.sub ? `<p>${esc(n.sub)}</p>` : ''}
    </div>
    <div class="ngrid">${n.items.map((it) => `<div class="nit" style="--nc:${esc(it.c || '#2fd66e')}"><i>${it.icon}</i><b>${esc(it.t)}</b><span>${esc(it.d)}</span></div>`).join('')}</div>
    ${n.more ? `<details class="nmore"><summary>И ещё ${n.more.length} ${plural(n.more.length)}</summary><ul>${n.more.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
    ${n.bonus ? `<div class="ngift"><span>Подарок за прочтение</span><b>+${money(n.bonus)}</b></div>` : ''}
    <div class="nbtns"><button class="btn ghost" data-a="ok">Понятно</button>${n.cta ? `<button class="btn" data-a="go">${esc(n.cta.text)}</button>` : ''}</div>
    <button class="lnk nall" data-a="all">Все обновления</button>
  </div>`, (box, close) => {
    box.classList.add('newsbox');
    document.getElementById('modal').classList.add('glass');
    box.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-a]');
      if (!b) return;
      await claim();
      close();
      if (b.dataset.a === 'go') location.hash = n.cta.hash;
      if (b.dataset.a === 'all') location.hash = 'updates';
    });
  }, { onClose: () => { document.getElementById('modal').classList.remove('glass'); claim(); } });
}
