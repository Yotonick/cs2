// Обучение новичка на главной: показываем следующий шаг, остальные — списком. Шаги засчитываются сами (core/progress.js).

import { GUIDE } from '../../config.js';
import { guideDone } from '../../core/progress.js';
import { caseName, hideGuide } from '../../state/api.js';
import { getState } from '../../state/store.js';
import { confirmModal, esc, money, toast } from '../dom.js';

export function startGuide(el) {
  const draw = () => {
    const s = getState();
    if (s.guide.off || guideDone(s)) { el.innerHTML = ''; return; }
    const got = s.guide.got, cur = GUIDE.steps.find((x) => !got.includes(x.id));
    el.innerHTML = `<div class="panel guide">
      <div class="row spread"><h3 style="margin:0">С чего начать</h3><button class="x" data-hide aria-label="Скрыть обучение">×</button></div>
      <div class="gnow"><div><b>${esc(cur.n)}</b><span class="mute">${esc(cur.d)}</span></div><a class="btn" href="#${esc(cur.hash)}">${esc(cur.btn)}</a></div>
      <div class="gsteps">${GUIDE.steps.map((x) => `<i class="${got.includes(x.id) ? 'ok' : x === cur ? 'now' : ''}" title="${esc(x.n)}"></i>`).join('')}</div>
      <div class="mute" style="font-size:13px">Шаг ${got.length + 1} из ${GUIDE.steps.length} · за каждый ${money(cur.money)}, за все кейс «${esc(caseName(GUIDE.bonusCase))}»</div>
    </div>`;
  };
  el.addEventListener('click', async (e) => {
    if (!e.target.closest('[data-hide]')) return;
    if (!(await confirmModal('Скрыть обучение? Награды за оставшиеся шаги пропадут.', 'Скрыть'))) return;
    try { await hideGuide(); draw(); } catch (err) { toast(err.message, 'bad'); }
  });
  draw();
}
