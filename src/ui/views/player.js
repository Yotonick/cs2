// Публичный профиль игрока: #player/<id>. Открывается из топа, из друзей и по ссылке t.me/<бот>?startapp=u_<id>.
// Чужие деньги и потери здесь не показываем: только инвентарь, дропы, ачивки и батлы.

import { ACHIEVEMENTS, TELEGRAM_BOT } from '../../config.js';
import { getItem } from '../../core/catalog.js';
import { loadoutOf } from '../../core/loadout.js';
import { getState } from '../../state/store.js';
import { friendAdd, friendRemove, isOnline, myBattleId, playerCard } from '../../state/api.js';
import { shareLink } from '../../platform/telegram.js';
import { sfx } from '../../audio/sfx.js';
import { itemCard } from '../components/itemCard.js';
import { mountStand, standHtml } from '../components/stand.js';
import { avatar, pageBg, coverHtml, nameHtml, offlinePanel, rankBadge, seenText } from '../components/player.js';
import { $, confirmModal, esc, money, toast } from '../dom.js';
import { eloBadge } from './battles.js';

export const profileLink = (id) => `https://t.me/${TELEGRAM_BOT}?startapp=u_${id}`;
export async function shareProfile(id, name) {
  const r = await shareLink(profileLink(id), id === myBattleId() ? 'Мой профиль в CS2 Case Sim' : `Профиль ${name} в CS2 Case Sim`);
  if (r === 'copied') toast('Ссылка скопирована');
}

const FRIEND_BTN = {
  '': '<button class="btn" data-f="add">Добавить в друзья</button>',
  in: '<button class="btn" data-f="add">Принять в друзья</button>',
  out: '<button class="btn ghost" data-f="remove">Отменить заявку</button>',
  friend: '<button class="btn ghost" data-f="remove">Убрать из друзей</button>',
};

export function renderPlayer(root, [id]) {
  id = Number(id);
  if (!isOnline()) { root.innerHTML = offlinePanel('Профили игроков открываются в Telegram', 'Там видно витрину, ачивки и лучшие дропы друзей.'); return; }
  root.innerHTML = '<div class="empty">Загружаем…</div>';
  let p = null, alive = true;

  const draw = () => {
    const items = p.showcase.filter((x) => getItem(x.id));
    const ach = (p.look?.a || []).map((a) => ACHIEVEMENTS.find((x) => x.id === a)).filter(Boolean);
    const lo = p.rel === 'me' ? loadoutOf(getState()) : p.loadout; // у ботов и на старом сервере лоадаута нет
    const cell = (label, value) => `<div><small class="mute">${label}</small><b>${value}</b></div>`;
    root.innerHTML = `${coverHtml(p, `${avatar(p, 'big')}<div><div class="nm">${nameHtml(p, 'span')}</div>${rankBadge(p.rank)}${p.rel === 'friend' ? `<div class="seen ${p.online ? 'on' : ''}">${seenText(p)}</div>` : ''}</div>`)}
      <div class="pbtns">
        ${p.rel === 'me' ? '<a class="btn" href="#profile/look">Настроить стиль</a>' : p.bot ? '' : `${p.rel === 'friend' ? `<a class="btn" href="#battles/new/${p.id}">Вызвать на батл</a>` : ''}${FRIEND_BTN[p.rel] || ''}<a class="btn ghost" href="#trade/new/${p.id}">Обмен, подарок</a>`}
        ${p.bot ? '' : '<button class="btn ghost" data-share>Поделиться</button>'}
      </div>
      ${lo ? standHtml(lo, p.rel === 'me') : ''}
      ${ach.length ? `<div class="panel"><h3>Ачивки</h3><div class="achshow">${ach.map((a) => `<div><i>★</i><b>${esc(a.name)}</b><small class="mute">${esc(a.text)}</small></div>`).join('')}</div></div>`
        : p.rel === 'me' ? '<div class="panel mute">Выбери до трёх ачивок в <a class="lnk" href="#profile/ach">Профиль → Ачивки</a>, и они появятся здесь.</div>' : ''}
      <div class="panel"><h3>Статистика</h3><div class="pstats">
        ${cell('Инвентарь', money(p.inv_value))}${cell('Открыто кейсов', Number(p.opened).toLocaleString('ru-RU'))}${cell('Ножей и перчаток', p.knives)}${cell('Побед в батлах', p.battles_won)}
        ${p.elo_games ? cell('Рейтинг батлов', eloBadge(p.elo)) : ''}${p.created ? cell('Играет с', new Date(p.created).toLocaleDateString('ru-RU')) : ''}
      </div></div>
      ${p.best_item && getItem(p.best_item.id) ? `<div class="panel"><h3>Лучший дроп</h3><div class="items small">${itemCard(p.best_item, { price: p.best_price })}</div></div>` : ''}
      ${items.length ? `<div class="panel"><h3>Самое дорогое в инвентаре</h3><div class="items small">${items.map((x) => itemCard(x)).join('')}</div></div>` : ''}`;
    if (lo) mountStand(root, lo, p.rel === 'me');
    pageBg(p.rel === 'me' || getState().settings.walls !== false ? p.look?.w : '');
  };

  const load = async () => {
    try { p = await playerCard(id); if (alive) draw(); } catch (err) { if (alive) root.innerHTML = `<div class="empty">${esc(err.message)}</div>`; }
  };
  const onClick = async (e) => {
    if (e.target.closest('[data-share]')) return shareProfile(p.id, p.name);
    const b = e.target.closest('[data-f]');
    if (!b) return;
    if (p.rel === 'friend' && !(await confirmModal(`Убрать ${p.name} из друзей?`, 'Убрать'))) return;
    b.disabled = true;
    try {
      const rel = await (b.dataset.f === 'add' ? friendAdd : friendRemove)(p.id);
      sfx.toggle();
      toast({ out: 'Заявка отправлена', friend: `${p.name} теперь у тебя в друзьях`, '': 'Готово' }[rel], rel === 'friend' ? 'gold' : '');
      if (alive) await load();
    } catch (err) { sfx.error(); toast(err.message, 'bad'); b.disabled = false; }
  };
  root.addEventListener('click', onClick);
  load();
  return () => { alive = false; pageBg(''); root.removeEventListener('click', onClick); };
}
