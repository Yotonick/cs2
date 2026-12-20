// Мелкие помощники интерфейса: экранирование, деньги, тосты, модалка.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export const money = (x) => '$' + (Math.round(x * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function duration(ms) {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (h) return `${h} ч ${m} мин`;
  if (m) return `${m}:${String(sec).padStart(2, '0')}`;
  return `${sec} с`;
}

let toastTimer;
export function toast(text, kind = '') {
  const el = $('#toast');
  el.textContent = text;
  el.className = 'toast on ' + kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = 'toast'), 2600);
}

// Модалка: openModal(html, onMount) → возвращает функцию закрытия
let onCloseCb = null;
export function openModal(html, onMount, { onClose, wide = false } = {}) {
  const m = $('#modal');
  // Каждый раз новый элемент, чтобы обработчики прошлой модалки не срабатывали
  const box = document.createElement('div');
  box.id = 'mbox';
  $('#mbox').replaceWith(box);
  box.className = 'mbox' + (wide ? ' wide' : '');
  box.innerHTML = html;
  m.classList.add('on');
  document.documentElement.classList.add('modal-open');
  onCloseCb = onClose || null;
  onMount?.(box, closeModal);
  return closeModal;
}

export function closeModal() {
  $('#modal').classList.remove('on');
  document.documentElement.classList.remove('modal-open');
  $('#mbox').innerHTML = '';
  const cb = onCloseCb;
  onCloseCb = null;
  cb?.();
}

// Подтверждение внутри страницы (без системного confirm)
export function confirmModal(text, okText = 'Да') {
  return new Promise((resolve) => {
    openModal(
      `<h3>${esc(text)}</h3><div class="row" style="justify-content:center;margin-top:16px">
        <button class="btn ghost" data-a="no">Отмена</button><button class="btn" data-a="yes">${esc(okText)}</button></div>`,
      (box, close) => {
        box.addEventListener('click', (e) => {
          const a = e.target.closest('[data-a]')?.dataset.a;
          if (!a) return;
          resolve(a === 'yes');
          close();
        });
      },
      { onClose: () => resolve(false) },
    );
  });
}

export function initModal() {
  $('#modal').addEventListener('click', (e) => {
    if (e.target.id === 'modal') closeModal();
  });
  $('#mclose').addEventListener('click', closeModal);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#modal').classList.contains('on')) closeModal();
  });
}
