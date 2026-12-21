// Окно «Что нового» при входе: самый свежий непрочитанный анонс (config.js → NEWS), один раз, с бонусом за прочтение.
// Закрыть можно как угодно (кнопка, крестик, «Назад») — анонс засчитывается и бонус приходит.

import { account, claimNews, pendingNews } from '../../state/api.js';
import { getState } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { avatar, nameHtml } from './player.js';
import { esc, money, openModal, toast } from '../dom.js';

// Карточка «тебе выдали…» от владельца (приходит через почту сервера, см. applyInbox → kind 'admin')
export function showAdminCard(c) {
  openModal(`<div class="wnew acard">
    <div class="nhero"><span class="lim">От разработчика</span><div class="aico">${esc(c.icon || '🎁')}</div><h3>${esc(c.title)}</h3></div>
    ${c.text ? `<p class="atext">${esc(c.text)}</p>` : ''}
    ${c.comment ? `<div class="acom"><i>💬</i><span>${esc(c.comment)}</span></div>` : ''}
    <div class="nbtns one"><button class="btn" data-close>Круто</button></div>
  </div>`, (box, close) => {
    box.classList.add('newsbox');
    document.getElementById('modal').classList.add('glass');
    box.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  }, { onClose: () => document.getElementById('modal').classList.remove('glass') });
}

// Друг вызвал на батл (или принял вызов): карточка с кнопкой в комнату
export function showChallenge(p) {
  openModal(`<div class="wnew acard">
    <div class="nhero"><span class="lim">${p.accepted ? 'Вызов принят' : 'Вызов'}</span><div class="aico">⚔️</div><h3>${esc(p.from)}</h3></div>
    <p class="atext">${p.accepted ? 'принял твой вызов. Батл уже идёт!' : `зовёт на батл 1 на 1. Кейсов: ${p.cases | 0}, вход ${money(p.cost)}. Победитель забирает всё.`}</p>
    <div class="nbtns"><button class="btn ghost" data-close>Позже</button><button class="btn" data-go>${p.accepted ? 'Смотреть' : 'К батлу'}</button></div>
  </div>`, (box, close) => {
    box.classList.add('newsbox');
    document.getElementById('modal').classList.add('glass');
    box.addEventListener('click', (e) => {
      if (e.target.closest('[data-go]')) { close(); location.hash = 'battle/' + p.battle; } else if (e.target.closest('[data-close]')) close();
    });
  }, { onClose: () => document.getElementById('modal').classList.remove('glass') });
}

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
    <div class="nhero">
      <span class="lim">${esc(n.tag || 'Новое')}</span>
      ${n.pics ? `<div class="npics">${n.pics.map((p) => `<img src="${import.meta.env.BASE_URL}cases/${esc(p)}.webp" alt="">`).join('')}</div>` : `<div class="nshow">${side('diamond', '', 'A')}${avatar(me, 'big')}${side('galaxy', '', 'K')}</div>
      <div class="nm">${nameHtml(me, 'span')}</div>`}
      <h3>${esc(n.title)}</h3>
      ${n.sub ? `<p>${esc(n.sub)}</p>` : ''}
    </div>
    <div class="ngrid">${n.items.map((it) => `<div class="nit" style="--nc:${esc(it.c || '#2fd66e')}"><i>${it.icon}</i><b>${esc(it.t)}</b><span>${esc(it.d)}</span></div>`).join('')}</div>
    ${n.more ? `<details class="nmore"><summary>И ещё ${n.more.length} новинок</summary><ul>${n.more.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
    ${n.bonus ? `<div class="ngift"><span>Подарок за прочтение</span><b>+${money(n.bonus)}</b></div>` : ''}
    <div class="nbtns"><button class="btn ghost" data-a="ok">Понятно</button>${n.cta ? `<button class="btn" data-a="go">${esc(n.cta.text)}</button>` : ''}</div>
  </div>`, (box, close) => {
    box.classList.add('newsbox');
    document.getElementById('modal').classList.add('glass');
    box.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-a]');
      if (!b) return;
      await claim();
      close();
      if (b.dataset.a === 'go') location.hash = n.cta.hash;
    });
  }, { onClose: () => { document.getElementById('modal').classList.remove('glass'); claim(); } });
}
