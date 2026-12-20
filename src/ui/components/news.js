// Окно «Что нового» при входе: самый свежий непрочитанный анонс (config.js → NEWS), один раз, с бонусом за прочтение.
// Закрыть можно как угодно (кнопка, крестик, «Назад») — анонс засчитывается и бонус приходит.

import { account, claimNews, pendingNews } from '../../state/api.js';
import { getState } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { avatar, nameHtml } from './player.js';
import { esc, money, openModal, toast } from '../dom.js';

export function showNews() {
  const n = pendingNews();
  if (!n) return;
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
      <div class="nshow">${side('diamond', '', 'A')}${avatar(me, 'big')}${side('galaxy', '', 'K')}</div>
      <div class="nm">${nameHtml(me, 'span')}</div>
      <h3>${esc(n.title)}</h3>
      ${n.sub ? `<p>${esc(n.sub)}</p>` : ''}
    </div>
    <div class="ngrid">${n.items.map((it) => `<div class="nit" style="--nc:${esc(it.c || '#2fd66e')}"><i>${it.icon}</i><b>${esc(it.t)}</b><span>${esc(it.d)}</span></div>`).join('')}</div>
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
