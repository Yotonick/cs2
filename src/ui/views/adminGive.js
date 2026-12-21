// Админка: выдача скина с настройкой износа, флоата, паттерна и StatTrak, и бесплатных кейсов.

import { ITEMS, WEARS, getItem, wearIndex } from '../../core/catalog.js';
import { patternInfo } from '../../core/patterns.js';
import { charmPacks, customCases, priceOf, souvenirPacks } from '../../state/api.js';
import { itemCard } from '../components/itemCard.js';
import { $, esc, money } from '../dom.js';

const nameOf = (it) => it.n + (it.ph ? ` (${it.ph})` : '');

// onGive(body, текст) — отправить выдачу
export function giveItem(el, onGive) {
  let id = null, st = false;
  el.innerHTML = `<h3>Выдать скин</h3>
    <input id="gq" placeholder="Поиск: AWP Asiimov, Karambit, наклейка…" style="width:100%" autocomplete="off">
    <div class="glist" id="gl"></div><div id="gset"></div>`;
  const list = () => {
    const words = $('#gq', el).value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) { $('#gl', el).innerHTML = ''; return; }
    const seen = new Set(), out = [];
    for (const [k, it] of Object.entries(ITEMS)) {
      const n = nameOf(it), low = n.toLowerCase();
      if (it.tour || seen.has(n) || !words.every((w) => low.includes(w))) continue;
      seen.add(n); out.push([k, n, it]);
      if (out.length >= 24) break;
    }
    $('#gl', el).innerHTML = out.length ? out.map(([k, n]) => `<button type="button" class="chip" data-gid="${esc(k)}">${esc(n)}</button>`).join('') : '<span class="mute">Ничего не нашлось</span>';
  };
  const read = () => {
    const it = getItem(id);
    const fl = it.fmin < 0 ? -1 : +$('#gfl', el).value;
    const pat = $('#gpat', el)?.value ?? '';
    return { id, fl, pat: pat === '' ? null : +pat, st };
  };
  const preview = () => {
    const it = getItem(id), x = read();
    const bad = it.fmin >= 0 && !(x.fl >= it.fmin && x.fl <= it.fmax);
    const inst = { ...x, pat: x.pat ?? -1 };
    $('#gpv', el).innerHTML = bad ? `<div class="mute">Флоат от ${it.fmin} до ${it.fmax}</div>` : itemCard(inst, { price: priceOf(inst) });
    const pi = !bad && x.pat !== null && patternInfo(inst);
    $('#gnote', el).textContent = x.pat === null && it.fmin >= 0 ? 'Паттерн случайный' : pi?.label ? pi.label : '';
    $('#ggo', el).disabled = bad;
    const w = wearIndex(x.fl);
    el.querySelectorAll('[data-gw]').forEach((b) => b.classList.toggle('on', +b.dataset.gw === w));
  };
  const choose = (k) => {
    id = k; st = false;
    const it = getItem(id);
    const edges = [0, 0.07, 0.15, 0.38, 0.45, 1];
    const wears = it.fmin < 0 ? [] : WEARS.map((w, i) => ({ i, w, a: Math.max(edges[i], it.fmin), b: Math.min(edges[i + 1], it.fmax) })).filter((x) => x.b > x.a);
    const start = wears[0] ? (wears[0].a + wears[0].b) / 2 : -1;
    $('#gl', el).innerHTML = '';
    $('#gset', el).innerHTML = `<div class="gform"><div id="gpv"></div><div>
      <b>${esc(nameOf(it))}</b>
      ${wears.length ? `<div class="achips">${wears.map((x) => `<button type="button" class="chip" data-gw="${x.i}" data-mid="${((x.a + x.b) / 2).toFixed(4)}">${esc(x.w.short)}</button>`).join('')}</div>
        <label>Флоат <small class="mute">${it.fmin}–${it.fmax}</small><input id="gfl" type="number" inputmode="decimal" step="any" min="${it.fmin}" max="${it.fmax}" value="${start.toFixed(4)}"></label>
        <label>Паттерн <small class="mute">0–999, пусто — случайный</small><input id="gpat" type="number" inputmode="numeric" min="0" max="999" step="1"></label>` : ''}
      ${it.st ? '<button type="button" class="chip" id="gst">StatTrak™</button>' : ''}
      <div class="mute" id="gnote" style="font-size:13px;min-height:18px"></div>
      <button type="button" class="btn" id="ggo" style="width:100%">Выдать</button></div></div>`;
    preview();
  };
  $('#gq', el).addEventListener('input', list);
  el.addEventListener('input', (e) => { if (e.target.id === 'gfl' || e.target.id === 'gpat') preview(); });
  el.addEventListener('click', (e) => {
    const g = e.target.closest('[data-gid]');
    if (g) return choose(g.dataset.gid);
    const w = e.target.closest('[data-gw]');
    if (w) { $('#gfl', el).value = w.dataset.mid; return preview(); }
    if (e.target.closest('#gst')) { st = !st; e.target.closest('#gst').classList.toggle('on', st); return preview(); }
    if (e.target.closest('#ggo')) onGive({ act: 'item', item: read() }, `Выдан ${nameOf(getItem(id))}`);
  });
}

export const caseOptions = () => [...customCases(), ...souvenirPacks(), ...charmPacks()].map((c) => `<option value="${esc(c.id)}">${esc(c.n)} · ${money(c.price)}</option>`).join('');

export function giveCase(el, onGive) {
  el.innerHTML = `<h3>Подарить бесплатные открытия</h3><form class="row" autocomplete="off">
    <select name="case" style="flex:1;min-width:0">${caseOptions()}</select><input name="n" type="number" inputmode="numeric" min="1" max="50" value="1" aria-label="Сколько" style="width:76px"><button class="btn">Подарить</button></form>`;
  $('form', el).addEventListener('submit', (e) => {
    e.preventDefault(); e.stopPropagation();
    const f = e.target;
    onGive({ act: 'case', case: f.case.value, n: +f.n.value }, 'Кейс подарен');
  });
}
