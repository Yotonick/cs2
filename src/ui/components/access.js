// Окно «Разреши боту писать»: перекрывает игру, пока у бота нет доступа. Кнопки «Позже» нет — решение владельца (23.12.2026).
// Сервер проверяет доступ один раз и запоминает; снова окно появится, только если сообщение бота не дошло.
// Если проверить не вышло (нет сети, Telegram молчит), пускаем играть: чужой сбой не должен закрывать игру.

import { ACCESS } from '../../config.js';
import { botAccess, checkAccess } from '../../state/api.js';
import { getState } from '../../state/store.js';
import { sfx } from '../../audio/sfx.js';
import { inTelegram, openBot, requestWrite } from '../../platform/telegram.js';
import { money, toast } from '../dom.js';

const NONE = -1, BLOCKED = -2;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function accessGate() {
  if (!inTelegram || (botAccess() === 1 && getState().access)) return;
  const check = async () => {
    try {
      const r = await checkAccess();
      if (r.paid) { sfx.coins(); toast(`Бот на связи · +${money(r.paid)}`, 'gold'); }
      return r.bot;
    } catch { return 0; }
  };
  const first = await check();
  if (first !== NONE && first !== BLOCKED) return;

  const blocked = first === BLOCKED, prize = !getState().access; // бонус уже брал — второй раз не обещаем
  const el = document.createElement('div');
  el.className = 'gate';
  el.innerHTML = `<div class="mbox newsbox" role="dialog" aria-modal="true" aria-labelledby="gth"><div class="wnew acard">
    <div class="nhero"><span class="lim">${prize ? `Бонус ${money(ACCESS.money)}` : 'Важно'}</span><div class="aico">🔔</div>
      <h3 id="gth">${blocked ? 'Ты заблокировал бота' : 'Разреши боту писать'}</h3>
      <p>Без этого ты не узнаешь о самом важном</p></div>
    <ul class="glist"><li><i>🎁</i>Подарки и промокоды</li><li><i>⚔️</i>Вызовы на батл и заявки в друзья</li><li><i>📦</i>Недельный дроп, пока он не сгорел</li></ul>
    <p class="gmsg" id="gmsg" aria-live="polite">${prize ? 'Одно нажатие, и бонус твой.' : 'Верни доступ, чтобы играть дальше.'}</p>
    <div class="nbtns one"><button class="btn" id="gyes">Разрешить</button><button class="btn ghost" id="gbot">Открыть бота</button></div>
  </div></div>`;
  document.body.append(el);
  document.documentElement.classList.add('modal-open');
  const msg = (t) => { el.querySelector('#gmsg').textContent = t; };

  await new Promise((done) => {
    let busy = false, tried = false;
    const pass = async () => {
      if (busy) return false;
      busy = true;
      const r = await check();
      busy = false;
      if (r === NONE || r === BLOCKED) return false;
      done();
      return true;
    };
    const back = () => { if (!document.hidden && tried) pass(); }; // вернулся из чата с ботом
    document.addEventListener('visibilitychange', back);
    addEventListener('focus', back);
    el.addEventListener('click', async (e) => {
      if (e.target.closest('#gbot')) {
        tried = true;
        msg('В чате с ботом нажми «Запустить» или «Разблокировать», потом вернись в игру.');
        return openBot();
      }
      if (!e.target.closest('#gyes')) return;
      if (tried && await pass()) return; // мог уже разрешить в чате с ботом
      tried = true;
      const ok = await requestWrite();
      if (ok === false) return msg('Доступа пока нет. Нажми ещё раз и выбери «Разрешить».');
      for (let i = 0; i < 3; i++) { if (await pass()) return; await wait(800); }
      msg('Не сработало. Нажми «Открыть бота», а там «Запустить» или «Разблокировать».');
    });
    el.done = () => { document.removeEventListener('visibilitychange', back); removeEventListener('focus', back); };
  });
  el.done();
  el.remove();
  document.documentElement.classList.remove('modal-open');
}
