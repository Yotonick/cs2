// Экран «Обновления»: что и когда менялось в игре (changelog.js, большие анонсы — NEWS в config.js)

import { CHANGELOG } from '../../changelog.js';
import { NEWS } from '../../config.js';
import { esc } from '../dom.js';

const day = (at) => new Date(at + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

export function renderUpdates(root) {
  const list = CHANGELOG.map((x) => (x.news ? { ...NEWS.find((n) => n.id === x.news), at: x.at } : x));
  root.innerHTML = `<div class="row spread" style="margin-bottom:14px"><h2 style="margin:0">Обновления</h2><a class="btn ghost sm" href="#profile">Профиль</a></div>${list.map((u, i) => `<section class="panel upd">
    <time datetime="${esc(u.at)}">${esc(day(u.at))}</time>${i ? '' : '<span class="fresh">Свежее</span>'}
    <h3>${esc(u.title)}</h3>
    <ul>${u.items.map((it) => `<li${it.c ? ` style="--nc:${esc(it.c)}"` : ''}><i>${esc(it.icon)}</i><div><b>${esc(it.t)}</b><span>${esc(it.d)}</span></div></li>`).join('')}</ul>
    ${u.more ? `<details><summary>И ещё ${u.more.length}</summary><ul>${u.more.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
    ${u.cta ? `<a class="btn ghost ugo" href="#${esc(u.cta.hash)}">${esc(u.cta.text)}</a>` : ''}
  </section>`).join('')}`;
}
