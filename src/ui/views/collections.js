// Коллекции: каждый кейс — коллекция обычных скинов. Прогресс сбора и разовая награда за полную.
// #collections — список, #collection/<caseId> — состав коллекции (собранное цветное, остальное серое).

import { getCase, imgUrl } from '../../core/catalog.js';
import { cheapestPrice } from '../../core/pricing.js';
import { allCollections, claimCollection, collectionStatus } from '../../state/api.js';
import { getState, subscribe } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { itemCard } from '../components/itemCard.js';
import { $, esc, money, toast } from '../dom.js';

let filter = 'all';

const bar = (have, total) => `<div class="prog"><i style="width:${(have / total) * 100}%"></i></div>`;

async function claim(id) {
  try {
    const got = await claimCollection(id);
    sfx.coins();
    toast(`Коллекция собрана! +${money(got)}`, 'gold');
  } catch (err) { sfx.error(); toast(err.message, 'bad'); }
}

export function renderCollections(root) {
  root.innerHTML = `
  <div class="row spread" style="margin-bottom:14px">
    <h2 style="margin:0">Коллекции</h2>
    <div class="invstats" id="colStats"></div>
  </div>
  <p class="mute" style="margin:-6px 0 14px">Скин засчитывается, если он хоть раз выпадал тебе: продавать его потом можно. Ножи и перчатки в коллекцию не входят.</p>
  <div class="row toolbar">
    <div class="seg" id="filter">
      <button data-f="all">Все</button><button data-f="progress">В процессе</button><button data-f="ready">Готовы к награде</button><button data-f="done">Получены</button>
    </div>
  </div>
  <div class="grid" id="cols"></div>`;

  const draw = () => {
    const all = allCollections();
    const ready = all.filter((x) => x.done && !x.claimed).length;
    $('#colStats', root).innerHTML = `<span>Собрано <b>${all.filter((x) => x.done).length}</b> из ${all.length}</span>${ready ? `<span>Ждут награды <b>${ready}</b></span>` : ''}`;
    root.querySelectorAll('#filter button').forEach((b) => b.classList.toggle('on', b.dataset.f === filter));
    const l = all.filter((x) =>
      filter === 'all' || (filter === 'progress' && !x.done) || (filter === 'ready' && x.done && !x.claimed) || (filter === 'done' && x.claimed));
    $('#cols', root).innerHTML = l.length ? l.map(({ c, have, total, done, claimed, reward }) => `
      <a class="case col ${done ? 'done' : ''}" href="#collection/${esc(c.id)}">
        <img src="${esc(imgUrl(c.img))}" alt="" loading="lazy">
        <div class="nm">${esc(c.n.replace(/ Case$/, ''))}</div>
        <div class="mute" style="font-size:13px">${have} / ${total}</div>
        ${bar(have, total)}
        ${claimed ? '<div class="pr sm">Награда получена</div>'
          : done ? `<button class="btn sm" data-claim="${esc(c.id)}">Забрать ${money(reward)}</button>`
          : `<div class="pr sm">Награда ${money(reward)}</div>`}
      </a>`).join('') : '<div class="empty">Тут пока пусто</div>';
  };
  draw();
  const unsub = subscribe(draw);

  $('#filter', root).addEventListener('click', (e) => {
    const b = e.target.closest('[data-f]');
    if (b) { filter = b.dataset.f; draw(); }
  });
  $('#cols', root).addEventListener('click', (e) => {
    const b = e.target.closest('[data-claim]');
    if (!b) return;
    e.preventDefault();
    claim(b.dataset.claim);
  });
  return unsub;
}

export function renderCollection(root, [caseId]) {
  const c = getCase(caseId);
  if (!c) {
    root.innerHTML = `<a class="back" href="#collections">← Коллекции</a><div class="empty">Коллекция не найдена</div>`;
    return;
  }
  const draw = () => {
    const st = collectionStatus(c);
    const dex = getState().dex;
    const s = new Set(st.items.filter((id) => dex[id]));
    root.innerHTML = `
    <a class="back" href="#collections">← Коллекции</a>
    <section class="casehead">
      <img src="${esc(imgUrl(c.img, 360))}" alt="">
      <div>
        <h2>${esc(c.n)}</h2>
        <div class="mute">Собрано ${st.have} из ${st.total}</div>
        ${bar(st.have, st.total)}
        <div class="row" style="margin-top:14px">
          ${st.claimed ? '<span class="tag">Награда получена</span>'
            : `<button class="btn big" id="claim" ${st.done ? '' : 'disabled'}>${st.done ? 'Забрать' : 'Награда'} ${money(st.reward)}</button>`}
          <a class="btn ghost" href="#case/${esc(c.id)}">Открыть кейс</a>
        </div>
      </div>
    </section>
    <div class="items">${[...st.items].reverse().map((id) => itemCard({ id }, {
      cls: s.has(id) ? '' : 'missing', priceText: s.has(id) ? 'Есть' : `от ${money(cheapestPrice(id))}`,
    })).join('')}</div>`;
    $('#claim', root)?.addEventListener('click', () => claim(c.id));
  };
  draw();
  return subscribe(draw);
}
