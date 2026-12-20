// Проверка подписи Telegram initData (https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app):
// secret = HMAC_SHA256(key = "WebAppData", msg = bot_token); hash = hex(HMAC_SHA256(secret, data_check_string)).

const enc = new TextEncoder();

async function hmac(key, msg) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, typeof msg === 'string' ? enc.encode(msg) : msg));
}

const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');

// Подписать initData (нужно только для тестов: так же, как это делает Telegram)
export async function signInitData(fields, botToken) {
  const check = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join('\n');
  const secret = await hmac(enc.encode('WebAppData'), botToken);
  return new URLSearchParams({ ...fields, hash: hex(await hmac(secret, check)) }).toString();
}

// → { id, name, username, photo, startParam } или null, если подпись неверна или данные старше maxAgeSec
export async function checkInitData(initData, botToken, maxAgeSec = 7 * 24 * 3600) {
  if (!initData || !botToken) return null;
  const p = new URLSearchParams(initData);
  const hash = p.get('hash');
  if (!hash) return null;
  p.delete('hash');
  const check = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = await hmac(enc.encode('WebAppData'), botToken);
  const want = hex(await hmac(secret, check));
  if (want.length !== hash.length) return null;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ hash.charCodeAt(i);
  if (diff) return null;
  const age = Date.now() / 1000 - Number(p.get('auth_date') || 0);
  if (!(age < maxAgeSec)) return null;
  let u;
  try { u = JSON.parse(p.get('user') || 'null'); } catch { return null; }
  if (!u?.id) return null;
  return {
    id: u.id,
    name: [u.first_name, u.last_name].filter(Boolean).join(' ').slice(0, 64) || 'Игрок',
    username: (u.username || '').slice(0, 64),
    photo: (u.photo_url || '').slice(0, 512),
    startParam: p.get('start_param') || '',
  };
}
