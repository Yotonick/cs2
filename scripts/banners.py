# Баннеры к сообщениям бота: public/bot/*.jpg (1000×520). Рисуются из наших же кейсов и фона, браузером.
# Запуск: python3 scripts/banners.py (нужен playwright и Chrome). Поменял картинку — подними BANNER_V в server/bot.js,
# иначе Telegram покажет старую из своего кэша.
import base64, pathlib, sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
b64 = lambda p, t: f"data:image/{t};base64," + base64.b64encode((ROOT / p).read_bytes()).decode()
crate = lambda n: b64(f"public/cases/{n}.webp", "webp")

def box(n, w, x, y, rot=0, z=1, extra=''):
    return f'<img class="crate" src="{crate(n)}" style="width:{w}px;left:{x}px;top:{y}px;transform:rotate({rot}deg);z-index:{z};{extra}">'

MAN = '<svg viewBox="0 0 100 100"><circle cx="50" cy="38" r="19" fill="#fff"/><path d="M14 100c3-26 18-38 36-38s33 12 36 38z" fill="#fff"/></svg>'
def man(x, y, c, z=1): return f'<div class="man" style="left:{x}px;top:{y}px;--c:{c};z-index:{z}">{MAN}</div>'
def dot(x, y, c, path): return f'<div class="dot" style="left:{x}px;top:{y}px;--c:{c}"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="square">{path}</svg></div>'
PLUS, CHECK, SWAP = '<path d="M12 5v14M5 12h14"/>', '<path d="M5 12.5l5 5L19.5 7.5"/>', '<path d="M4 8h14l-4-4M20 16H6l4 4"/>'
MAIL = '<svg class="mail" viewBox="0 0 400 270"><path d="M8 8h384v254H8z" fill="#e9ebee"/><path d="M8 262L160 130M392 262L240 130" stroke="#b4b9c2" stroke-width="6"/><path d="M8 8l192 150L392 8z" fill="#cfd3da"/><path d="M8 8l192 150L392 8" fill="none" stroke="#9aa0ab" stroke-width="6"/><circle cx="200" cy="150" r="42" fill="#c22a2f"/><circle cx="200" cy="150" r="31" fill="none" stroke="#e4696c" stroke-width="4"/><path d="M200 128l20 22-20 22-20-22z" fill="#f3b13a"/></svg>'

# имя: (ярлык, цвет полосы, тонкая строка, жирная строка, картинка справа)
B = {
  'friend':  ('Друзья',   '#3fd3e6', 'Новая',      'заявка',     man(545, 150, '#4a7f88') + man(745, 150, '#5c6068') + dot(698, 215, '#2fae5c', PLUS)),
  'accept':  ('Друзья',   '#2fd66e', 'Теперь вы',  'друзья',     man(560, 150, '#4a7f88') + man(740, 150, '#3f8a5c') + dot(703, 215, '#2fae5c', CHECK)),
  'battle':  ('Вызов',    '#ef4b4b', 'Батл',       '1 на 1',     box('snowflake', 330, 430, 75, -5) + box('inferno', 350, 625, 205, 4, 2) + '<div class="vs" style="left:585px;top:215px">VS</div>'),
  'result':  ('Батл',     '#f3b13a', 'Батл',       'сыгран',     box('samurai', 270, 440, 95, -6) + box('diamond', 270, 710, 95, 6) + box('emperor', 390, 530, 175, 0, 3)),
  'trade':   ('Обмен',    '#3fd3e6', 'Новый',      'обмен', box('royalsapphire', 320, 465, 60, -4) + box('crimsonleaf', 320, 655, 240, 4, 2) + dot(690, 222, '#2f7f8b', SWAP)),
  'gift':    ('Подарок',  '#ef4b4b', 'Тебе',       'подарок',    box('gift', 470, 480, 90, 0)),
  'weekly':  ('Сгорит сегодня', '#d32ce6', 'Недельный', 'дроп',   box('deepsea', 290, 450, 70, -5) + box('burgundy', 290, 690, 85, 5) + box('champagne', 390, 540, 185, 0, 3)),
  'limited': ('Лимитка',  '#ef4b4b', 'Новый нож',  'сегодня',       box('limited', 490, 465, 95, 0)),
  'news':    ('Новое',    '#e8862a', 'Новости',    'игры',       box('exhibition', 290, 440, 90, -6) + box('xmaslights', 290, 700, 90, 6) + box('limited', 380, 540, 180, 0, 3)),
  'mail':    ('Письмо',   '#f3b13a', 'Тебе',       'письмо',     MAIL),
}
CSS = f'''*{{box-sizing:border-box;margin:0}}body{{width:1000px;height:520px;overflow:hidden;position:relative;color:#fff;font-family:"Fira Sans"}}
.bg{{position:absolute;inset:-20px;background:url({b64("public/bg/main.jpg","jpeg")}) center 40%/cover;filter:blur(2px) saturate(1.1)}}
.sh{{position:absolute;inset:0;background:linear-gradient(90deg,rgba(22,25,33,.94) 0,rgba(22,25,33,.8) 38%,rgba(30,34,44,.35) 100%),linear-gradient(0deg,rgba(18,20,27,.75),transparent 45%)}}
.line{{position:absolute;left:0;right:0;bottom:0;height:12px;background:var(--c)}}
.tag{{position:absolute;left:0;top:44px;padding:9px 20px 9px 48px;background:var(--c);color:var(--ti);font:600 27px "Fira Sans Condensed","Fira Sans";text-transform:uppercase;letter-spacing:.03em;z-index:5}}
.t{{position:absolute;left:48px;top:172px;text-transform:uppercase;text-shadow:0 4px 16px rgba(0,0,0,.5);z-index:5}}
.t span{{display:block;font:300 66px/1 "Fira Sans"}}.t b{{display:block;font:700 88px/1.05 "Fira Sans Condensed","Fira Sans"}}
.logo{{position:absolute;left:48px;bottom:46px;display:flex;align-items:center;gap:12px;font:italic 800 28px "Fira Sans Condensed","Fira Sans";text-transform:uppercase;color:#e8eaee;z-index:5}}
.logo i{{width:28px;height:28px;background:linear-gradient(135deg,#f3b13a,#d0811b);clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}}
.glow{{position:absolute;left:440px;top:0;width:560px;height:520px;background:radial-gradient(closest-side,rgba(255,255,255,.2),transparent)}}
.crate{{position:absolute;filter:drop-shadow(0 18px 22px rgba(0,0,0,.6))}}
.man{{position:absolute;width:210px;height:210px;background:linear-gradient(180deg,color-mix(in srgb,var(--c) 82%,#fff),var(--c));border:6px solid #e8eaee;overflow:hidden;box-shadow:0 18px 30px rgba(0,0,0,.5)}}
.man svg{{display:block;width:100%;opacity:.93}}
.dot{{position:absolute;width:88px;height:88px;background:var(--c);border:6px solid #fff;border-radius:50%;z-index:6;padding:12px;box-shadow:0 8px 20px rgba(0,0,0,.5)}}.dot svg{{display:block}}
.vs{{position:absolute;z-index:6;padding:4px 22px;background:#ef4b4b;font:italic 800 62px "Fira Sans Condensed","Fira Sans";box-shadow:0 10px 24px rgba(0,0,0,.6);transform:rotate(-5deg)}}
.mail{{position:absolute;left:520px;top:115px;width:410px;transform:rotate(-4deg);filter:drop-shadow(0 18px 22px rgba(0,0,0,.6))}}'''

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    g = b.new_page(viewport={'width': 1000, 'height': 520})
    for name, (tag, c, a, t, art) in B.items():
        ti = '#17191f' if c in ('#3fd3e6', '#2fd66e', '#f3b13a') else '#fff'
        g.set_content(f'<style>{CSS}</style><body style="--c:{c};--ti:{ti}"><div class="bg"></div><div class="sh"></div><div class="glow"></div>{art}<div class="tag">{tag}</div><div class="t"><span>{a}</span><b>{t}</b></div><div class="logo"><i></i>CS2 Case Sim</div><div class="line"></div>')
        g.wait_for_timeout(150)
        g.screenshot(path=str(ROOT / f'public/bot/{name}.jpg'), type='jpeg', quality=88)
