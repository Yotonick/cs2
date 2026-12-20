// Окно «Что нового» при входе: самый свежий непрочитанный анонс (config.js → NEWS), один раз, с бонусом за прочтение.
// Закрыть можно как угодно (кнопка, крестик, «Назад») — анонс засчитывается и бонус приходит.

import { account, claimNews, pendingNews } from '../../state/api.js';
import { getState } from '../../state/store.js';
import { lookOf } from '../../core/cosmo.js';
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
      if (got) { sfx.coins?.(); toast(`Спасибо за прочтение · +${money(got)}`, 'gold'); }
    } catch { /* в следующий раз */ }
  };
  // Шапка: как выглядит огненная рамка с переливающимся ником на тебе
  const a = account();
  const me = { name: getState().cosmo.nick || a.name || 'Игрок', photo: a.photo || '', look: { ...lookOf(getState()), f: 'fire', c: 'shine' } };
  openModal(`<div class="wnew">
    <div class="nhead">${avatar(me, 'big')}<div class="nm">${nameHtml(me, 'span')}</div></div>
    <h3>${esc(n.title)}</h3>
    <div class="nlist">${n.items.map((it) => `<div class="nit"><i>${it.icon}</i><div><b>${esc(it.t)}</b><span>${esc(it.d)}</span></div></div>`).join('')}</div>
    ${n.bonus ? `<div class="nbonus">За прочтение <b>+${money(n.bonus)}</b></div>` : ''}
    <div class="nbtns"><button class="btn ghost" data-a="ok">Понятно</button>${n.cta ? `<button class="btn" data-a="go">${esc(n.cta.text)}</button>` : ''}</div>
  </div>`, (box, close) => box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-a]');
    if (!b) return;
    await claim();
    close();
    if (b.dataset.a === 'go') location.hash = n.cta.hash;
  }), { onClose: claim });
}
