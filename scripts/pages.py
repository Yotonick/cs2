# Рисует фоны страницы профиля: public/pages/<id>.webp (1500×1500) и <id>-s.webp (превью в магазине стиля).
# Всё своё, без чужих картинок. Запуск: python3 scripts/pages.py [id ...]   (нужны numpy и opencv-python)
import os
import sys

import cv2
import numpy as np

N = 1500
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'pages')
Y, X = np.mgrid[0:N, 0:N].astype(np.float32) / N


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def noise(seed, cells, w=N, h=N, octaves=6, sx=1.0, sy=1.0, gain=.5):
    r, out, amp, tot = np.random.default_rng(seed), np.zeros((h, w), np.float32), 1.0, 0.0
    for o in range(octaves):
        a, b = max(2, int(cells * sy * 2 ** o)) + 3, max(2, int(cells * sx * 2 ** o)) + 3
        if max(a, b) > max(w, h):
            break
        out += amp * cv2.resize(r.random((a, b), np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
        tot += amp
        amp *= gain
    return out / tot


def warp(img, dx, dy):
    return cv2.remap(img, (X * N + dx * N).astype(np.float32), (Y * N + dy * N).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)


def grad(*stops):
    ys, cs = zip(*[(s, rgb(c)) for s, c in stops])
    g = np.stack([np.interp(Y[:, 0], ys, [c[i] for c in cs]) for i in range(3)], -1).astype(np.float32)
    return np.repeat(g[:, None], N, 1)


def mix(a, b, m):
    return a + (b - a) * np.clip(m, 0, 1)[..., None]


def glow(cx, cy, r, p=2.0):
    return np.exp(-(((X - cx) ** 2 + (Y - cy) ** 2) / r ** 2) ** (p / 2))


def ridge(seed, base, amp, cells=3, sharp=1.0, octaves=8):
    r, x, h = np.random.default_rng(seed), np.linspace(0, 1, N), np.zeros(N)
    a, tot = 1.0, 0
    for o in range(octaves):
        n = int(cells * 2 ** o) + 2
        v = np.interp(x * (n - 1), np.arange(n), r.random(n))
        h += a * (1 - np.abs(2 * v - 1)) ** sharp
        tot += a
        a *= .48
    return (base - amp * h / tot).astype(np.float32)


def below(line, soft=1.2):
    return np.clip((Y - line[None]) * N / soft, 0, 1)


def stars(seed, n, ymax=.7, big=.03):
    r, im = np.random.default_rng(seed), np.zeros((N, N), np.float32)
    for x, y, v in zip(r.integers(0, N, n), (r.random(n) * ymax * N).astype(int), r.random(n) ** 3):
        cv2.circle(im, (int(x), int(y)), 2 if v > 1 - big * 6 else 1, float(.25 + .75 * v), -1, cv2.LINE_AA)
    return im + cv2.GaussianBlur(im, (0, 0), 3) * .8


def spruce(im, x, base, h, col, seed, snow=None):
    """Ель: рваные ярусы. im меняется на месте."""
    r = np.random.default_rng(seed)
    w, k = h * .21, max(9, int(h / 13))
    L, R = [], []
    for i in range(k):
        t = i / (k - 1)
        y, ww = base - h + h * .97 * t, w * t ** .85
        L += [(x - ww * (.52 + r.random() * .1), y), (x - ww * (.92 + r.random() * .3), y + h / k * 1.15)]
        R += [(x + ww * (.52 + r.random() * .1), y), (x + ww * (.92 + r.random() * .3), y + h / k * 1.15)]
    p = np.array(L + R[::-1], np.float32)
    cv2.fillPoly(im, [(p * 16).astype(np.int32)], tuple(map(float, col)), cv2.LINE_AA, 4)
    if snow is not None:
        for i in range(1, k):
            for side, s in ((L, 1), (R, -1)):
                a, b = side[2 * i - 1], side[2 * i]
                q = np.array([(a[0], a[1] - 1), (b[0], b[1] - h / k * .25), (b[0] + s * w * .22, b[1] + h / k * .3), (a[0] + s * w * .15, a[1] - h / k * .12)], np.float32)
                cv2.fillPoly(im, [(q * 16).astype(np.int32)], tuple(map(float, snow * (.8 + .2 * r.random()))), cv2.LINE_AA, 4)


def tree(im, x, base, h, seed):
    """Нарядная ёлка: крупные ярусы снизу вверх, снег по краям. Возвращает точки для огней."""
    r, dots, k = np.random.default_rng(seed), [], 7
    cv2.rectangle(im, (int(x - h * .03), int(base - h * .08)), (int(x + h * .03), int(base)), tuple(map(float, rgb('#3a2a22'))), -1, cv2.LINE_AA)
    for i in range(k - 1, -1, -1):
        top, bot = base - h + h * .115 * i, base - h + h * (.24 + .118 * i)
        w, n = h * (.075 + .046 * i), 5 + i
        edge = []
        for j in range(n * 2 + 1):
            t = j / (n * 2) * 2 - 1
            edge.append((x + t * w * (1 + .04 * r.random()), bot - abs(t) ** 2 * h * .035 + (h * .02 if j % 2 == 0 else -h * .004)))
        shade = .75 + .5 * i / k
        poly = np.array([(x, top)] + edge, np.float32)
        cv2.fillPoly(im, [(poly * 16).astype(np.int32)], tuple(map(float, rgb('#1c4a40') * shade)), cv2.LINE_AA, 4)
        lit = np.array([(x, top)] + edge[:n + 1], np.float32)
        cv2.fillPoly(im, [(lit * 16).astype(np.int32)], tuple(map(float, rgb('#2a6455') * shade)), cv2.LINE_AA, 4)
        for j in range(0, n * 2 + 1, 2):  # снег на кончиках веток
            ex, ey = edge[j]
            q = np.array([(ex - w * .1, ey - h * .016), (ex, ey - h * .034), (ex + w * .1, ey - h * .016), (ex, ey + h * .002)], np.float32)
            cv2.fillPoly(im, [(q * 16).astype(np.int32)], tuple(map(float, rgb('#dcebec'))), cv2.LINE_AA, 4)
        for t in np.linspace(-.8, .8, 3 + i):  # гирлянда провисает поперёк яруса
            dots.append((x + t * w * .82, bot - h * .062 + h * .018 * (1 - t * t)))
    return dots


def dawn():
    im = grad((0, '#27425c'), (.3, '#6d8ea0'), (.47, '#f0b98a'), (.56, '#ffdca8'), (1, '#ffdca8'))
    c = noise(3, 3, sy=3.4, sx=.9)
    im = mix(im, rgb('#ffcfa0'), np.clip((c - .5) * 4, 0, 1) * np.clip(1 - Y * 1.7, 0, 1) * .7)
    im += glow(.56, .5, .2)[..., None] * rgb('#ffb060') * .55 + glow(.56, .5, .035, 6)[..., None] * .7
    for i, (b, a, col) in enumerate([(.63, .16, '#b98f86'), (.7, .17, '#86707a'), (.78, .19, '#54566a'), (.88, .19, '#303c50'), (1.0, .2, '#172232')]):
        l = ridge(20 + i, b, a, 2 + i, 1.2)
        im = mix(im, rgb(col), below(l))
        mist = np.exp(-((Y - l[None] - .13) / .06) ** 2) * noise(40 + i, 3, sy=2) * (.75 - i * .12)
        im = mix(im, rgb('#ffd9b0'), mist * below(l))
    return im


def city():
    im = grad((0, '#0d1826'), (.45, '#1f3d51'), (.66, '#c98a55'), (.8, '#e0a868'))
    im = mix(im, rgb('#0f1c2a'), np.clip((noise(5, 3, sy=2.5) - .45) * 3, 0, 1) * .55)
    r = np.random.default_rng(8)
    for layer, (top, col, lit) in enumerate([(.5, '#5e6163', .12), (.56, '#34444f', .3), (.64, '#14202b', .5)]):
        x = -20
        while x < N:
            w = int(r.integers(46, 130) * (1 + layer * .35))
            t = int(N * (top + r.random() ** 1.6 * .22 - (.14 if r.random() < .14 else 0)))
            cv2.rectangle(im, (x, t), (x + w, N), tuple(map(float, rgb(col) * (.9 + .2 * r.random()))), -1)
            if r.random() < .3:
                cv2.line(im, (x + w // 2, t), (x + w // 2, t - int(r.integers(20, 70))), tuple(map(float, rgb(col))), 3, cv2.LINE_AA)
            s = 9 + layer * 4
            for yy in range(t + 14, N, s * 2):
                for xx in range(x + 9, x + w - s, s + 7):
                    if r.random() < lit * .55:
                        cv2.rectangle(im, (xx, yy), (xx + s - 4, yy + s), tuple(map(float, rgb(['#ffd08a', '#ffb45e', '#ffe9c0', '#9fd4df'][min(3, int(r.random() * 3.3))]) * (.45 + .55 * r.random()))), -1)
            x += w + int(r.integers(-6, 16))
        im = mix(im, rgb('#c98f62'), np.exp(-((Y - .86) / .2) ** 2) * (.42 - layer * .14))
    return im + cv2.GaussianBlur(np.clip(im - .6, 0, 1), (0, 0), 14) * 1.6


def forest():
    im = grad((0, '#a9bdb5'), (.5, '#c9d4c5'), (1, '#8fa79c'))
    im += glow(.5, .22, .4)[..., None] * rgb('#fff2c8') * .28
    r = np.random.default_rng(4)
    for i, (b, h, col) in enumerate([(.5, 210, '#9db3aa'), (.6, 290, '#7b988f'), (.72, 390, '#527268'), (.88, 540, '#2b4841'), (1.08, 760, '#12241f')]):
        l = ridge(60 + i, b, .1, 2)
        x = -40
        while x < N + 40:
            spruce(im, x, l[min(N - 1, max(0, int(x)))] * N + 24, h * (.6 + r.random() * .6), rgb(col) * (.93 + .14 * r.random()), int(r.integers(1e9)))
            x += h * (.12 + r.random() * .17)
        im = mix(im, rgb(col), below(l + .01))
        im = mix(im, rgb('#d5ded0'), np.exp(-((Y - b - .06) / .08) ** 2) * noise(80 + i, 2.5, sy=2.5) * (1.05 - i * .2))
    return im


def dunes():
    im = grad((0, '#24465a'), (.3, '#7f9a97'), (.46, '#f2c48b'), (.55, '#f7d6a2'))
    im += glow(.3, .4, .26)[..., None] * rgb('#ff9a4a') * .4 + glow(.3, .4, .05, 8)[..., None] * .8
    for i, (b, a, li, sh) in enumerate([(.54, .06, '#d9a377', '#a97761'), (.63, .11, '#dc9a63', '#8d5a4a'), (.77, .16, '#d8894d', '#6b3f36'), (.97, .2, '#c87840', '#40262a')]):
        x = np.linspace(0, 1, N)
        l = (b - a * (.5 + .5 * np.sin(x * (3.2 + i) + i * 2.1 + .5 * np.sin(x * 4 + i)))).astype(np.float32)
        m, d = below(l), Y - l[None]
        crest = .5 + .5 * np.tanh((np.sin(X * (4.2 + i * .8) + i * 2.4 + d * 9 + .6 * np.sin(X * 5 + d * 14)) + .1) * 9)
        rip = .5 + .5 * np.sin((d * 150 + X * 24 + 5 * noise(90 + i, 4)) * (1.5 - i * .22))
        im = mix(im, rgb(sh) + (rgb(li) - rgb(sh)) * (crest * (.82 + .18 * rip))[..., None], m)
        im = mix(im, rgb('#ffd9a0'), np.exp(-(d / .004) ** 2) * m * .5)
    return im * (.95 + .1 * noise(9, 300, octaves=1))[..., None]


def ocean():
    im = grad((0, '#0a1a28'), (.35, '#1e4457'), (.48, '#4d7f8c'), (1, '#4d7f8c'))
    im += stars(3, 500, .4)[..., None] * .7
    im = mix(im, rgb('#a9c6c8'), np.clip((noise(6, 3, sy=3) - .5) * 4, 0, 1) * np.exp(-((Y - .3) / .15) ** 2) * .7)
    im += glow(.5, .24, .2)[..., None] * rgb('#cfe6e2') * .35
    im = mix(im, rgb('#f6f7ea') * (.86 + .2 * noise(31, 14))[..., None], np.clip((.052 - np.hypot(X - .5, Y - .24)) * 500, 0, 1))
    d = np.clip((Y - .48) / .52, 1e-4, 1)
    u, v = (X - .5) / (d * 1.2 + .06), 1 / (d + .06)
    n = noise(12, 4, 1500, 1500, 7)
    f = lambda a, b: cv2.remap(n, np.mod(u * a + b, N).astype(np.float32), np.mod(v * 260 * a / 200, N).astype(np.float32), cv2.INTER_LINEAR)
    w = f(200, 700) * .6 + f(420, 300) * .4
    sea = mix(np.ones_like(im) * rgb('#0d2a3a'), rgb('#3f7486'), (w - .38) * 3.2 * (1 - d * .45))
    path = np.exp(-((X - .5) / (.035 + d * .16)) ** 2) * np.clip((w - .47) * 9, 0, 1) * (1 - d * .5)
    sea += path[..., None] * rgb('#f2f4e0') * 1.0
    return mix(im, sea, np.clip((Y - .48) * N / 2, 0, 1))


def storm():
    a = noise(14, 3, sy=1.7, octaves=8)
    c = warp(noise(15, 3.5, sy=1.9, octaves=8), (a - .5) * .25, (a - .5) * .15)
    im = mix(np.ones((N, N, 3), np.float32) * rgb('#141c22'), rgb('#7f929a'), np.clip((c - .33) * 2.5, 0, 1) * np.clip(1.15 - Y, .2, 1))
    im += (glow(.58, .25, .34) * (.35 + c))[..., None] * rgb('#cfe6f2') * .75
    r, bolt = np.random.default_rng(29), np.zeros((N, N), np.float32)

    def draw(x, y, ang, ln, w):
        while ln > 0 and y < N * .79:
            s = r.uniform(12, 34)
            nx, ny = x + np.sin(ang) * s, y + np.cos(ang) * s
            cv2.line(bolt, (int(x), int(y)), (int(nx), int(ny)), 1.0, max(1, int(w)), cv2.LINE_AA)
            x, y, ln = nx, ny, ln - s
            ang = np.clip(ang * .7 + r.normal(0, .55), -1.2, 1.2)
            if w > 1.5 and r.random() < .13:
                draw(x, y, ang + r.choice([-1, 1]) * r.uniform(.5, .9), r.uniform(90, 330), w * .4)
    draw(N * .58, N * .2, 0, 3000, 6)
    im += (bolt + cv2.GaussianBlur(bolt, (0, 0), 8) * 2 + cv2.GaussianBlur(bolt, (0, 0), 40) * 4)[..., None] * rgb('#d8efff')
    im = mix(im, rgb('#a5bac2'), (.5 + .5 * np.sin((X * 260 + Y * 60 + noise(17, 60, octaves=2) * 40))) ** 14 * .16)
    l = ridge(71, .86, .09, 3)
    return mix(mix(im, rgb('#8ea5ad'), np.exp(-((Y - .8) / .07) ** 2) * .4), rgb('#0b1114'), below(l))


def volcano():
    c = noise(31, 3, octaves=8)
    im = grad((0, '#100c0d'), (.4, '#33191a'), (.62, '#6d2a1c'), (1, '#1a0f0f'))
    cone = np.abs(X - .5) * 1.25 + .4 + (noise(33, 10) - .5) * .035
    smoke = warp(noise(32, 4, octaves=8), (c - .5) * .3, 0)
    pl = np.exp(-((X - .5 - (.42 - Y) * .35 * (c - .1)) / (.06 + np.clip(.45 - Y, 0, 1) * .5)) ** 2) * (Y < .46)
    im = mix(im, rgb('#4a3836') * (.4 + smoke)[..., None], pl * np.clip(smoke * 2 - .3, 0, 1))
    im += (glow(.5, .38, .17) * (.4 + smoke))[..., None] * rgb('#ff6a1e') * 1.25
    body = np.clip((Y - np.maximum(cone, .43)) * N / 2, 0, 1)
    rock = noise(34, 22, octaves=6)
    im = mix(im, rgb('#1d1517') * (.5 + rock)[..., None], body)
    lava = np.zeros((N, N), np.float32)
    r = np.random.default_rng(5)
    for k in range(9):
        x, y, s = N * (.5 + (k - 4) * .012), N * .425, (k - 4) * .22
        while y < N:
            nx, ny = x + (s + r.normal(0, .55)) * 14, y + 14
            cv2.line(lava, (int(x), int(y)), (int(nx), int(ny)), float(1 - (y / N - .42) * 1.1), int(3 + r.random() * 6), cv2.LINE_AA)
            x, y = nx, ny
    im += (lava * (.6 + rock * .7))[..., None] * rgb('#ff8a2a') + cv2.GaussianBlur(lava, (0, 0), 22)[..., None] * rgb('#ff4a12') * 1.3
    sp = np.zeros((N, N), np.float32)
    for _ in range(420):
        a, d = r.normal(0, .55), r.random() ** .7 * .5
        cv2.circle(sp, (int(N * (.5 + np.sin(a) * d)), int(N * (.44 - np.cos(a) * d * .85))), int(r.integers(1, 4)), float(1 - d * 1.4), -1, cv2.LINE_AA)
    return im + (sp + cv2.GaussianBlur(sp, (0, 0), 6) * 2)[..., None] * rgb('#ff9a3c')


def space():
    a = noise(41, 2.5, octaves=8)
    b = warp(noise(42, 3, octaves=8), (a - .5) * .5, (noise(43, 3) - .5) * .5)
    band = np.exp(-(((Y - .5) + (X - .5) * .55 + (a - .5) * .4) / .24) ** 2)
    im = np.ones((N, N, 3), np.float32) * rgb('#04080d')
    im += (band * np.clip(b * 2.4 - .75, 0, 1) ** 1.5)[..., None] * rgb('#2f8f9c') * 1.1
    im += (band ** 2 * np.clip(a * 3 - 1.35, 0, 1) ** 2)[..., None] * rgb('#f0a050') * 1.2
    im *= (1 - .75 * np.clip((warp(noise(44, 5, octaves=8), (b - .5) * .3, 0) - .52) * 6, 0, 1) * band)[..., None]
    im += stars(45, 2600, 1, .02)[..., None] * rgb('#e8f4ff')
    cx, cy, R = .68, .3, .13
    dx, dy = (X - cx) / R, (Y - cy) / R
    d2 = dx * dx + dy * dy
    z = np.sqrt(np.clip(1 - d2, 0, 1))
    light = np.clip(-dx * .7 - dy * .35 + z * .5, 0, 1)
    tex = np.interp(dy + (a - .5) * .5 + dx * .22, [-1, -.5, -.2, 0, .3, .6, 1], [.55, .85, .6, 1, .7, .9, .5]).astype(np.float32)
    im = mix(im, rgb('#e3b482') * (light * tex)[..., None] * 1.1 + .01, np.clip((1 - np.sqrt(d2)) * R * N / 1.5, 0, 1))
    return im + (np.exp(-((np.sqrt(d2) - 1) / .05) ** 2) * light * .5)[..., None] * rgb('#ffd9a8')


def aurora():
    im = grad((0, '#050f1a'), (.5, '#0f3040'), (.7, '#2a5a62')) + stars(51, 1100, .65)[..., None]
    for k, (base, amp, col, s) in enumerate([(.44, .1, '#3fe0a0', 1.0), (.36, .08, '#58d8c8', .6), (.52, .07, '#a8f07a', .55)]):
        x = np.linspace(0, 1, N)
        l = (base + amp * np.sin(x * 5 + k * 2) + amp * .5 * np.sin(x * 13 + k)).astype(np.float32)
        rays = cv2.resize(noise(52 + k, 60, N, 8, 3, sy=.02), (N, 1)) ** 1.5
        d = l[None] - Y
        cur = np.where(d > 0, np.exp(-d / (.07 + .17 * rays)), np.exp(-(d / .014) ** 2)) * (.3 + 1.3 * rays)
        im += (cur * s)[..., None] * rgb(col) * .85
    for i, (b, a, col, sn) in enumerate([(.8, .24, '#1a3a48', '#8fc4c0'), (.95, .24, '#0b1d28', '#4f8f90')]):
        l = ridge(55 + i, b, a, 3, 1.1)
        m, d = below(l), Y - l[None]
        side = np.gradient(cv2.GaussianBlur(l[None], (0, 0), 3)[0])[None] * N
        shade = np.clip(.5 + side * .35 + (noise(57 + i, 26) - .5) * 2.2, 0, 1)
        im = mix(im, rgb(col) + (rgb(sn) - rgb(col)) * (shade * np.exp(-d / .09))[..., None], m)
    return im


def damask():
    a, b = noise(61, 3, octaves=5), noise(62, 3, octaves=5)
    f = warp(noise(63, 2.2, octaves=4), (a - .5) * .55, (b - .5) * .55)
    lines = .5 + .5 * np.sin(f * 120 + a * 14)
    v = .23 + .34 * np.clip(lines * 1.5 - .25, 0, 1) + .05 * noise(64, 200, octaves=1, sx=.05, sy=2)
    gx, gy = cv2.Sobel(lines, cv2.CV_32F, 1, 0), cv2.Sobel(lines, cv2.CV_32F, 0, 1)
    v += (gx + gy) * .12
    v = cv2.GaussianBlur(v, (0, 0), 1.6)
    return (v * (.7 + .75 * np.exp(-(((X + Y - 1.0) / .33) ** 2))))[..., None] * rgb('#dfe6ec') * 1.15


def tactic():
    h = warp(noise(71, 3, octaves=4, gain=.4), (noise(72, 3) - .5) * .2, 0) * 24
    g = np.hypot(cv2.Sobel(h, cv2.CV_32F, 1, 0), cv2.Sobel(h, cv2.CV_32F, 0, 1)) / 8 + 1e-4
    fr = np.abs(h - np.round(h)) / g
    big = np.abs(h / 4 - np.round(h / 4)) * 4 / g
    im = np.ones((N, N, 3), np.float32) * rgb('#1c2a26') * (.7 + h / 24 * .75)[..., None]
    im = mix(im, rgb('#6f9a80'), np.clip(1.3 - fr, 0, 1) * .5)
    im = mix(im, rgb('#a9d4b4'), np.clip(2.0 - big, 0, 1) * .6)
    for k in range(0, N, 125):
        im[k:k + 1] = im[k:k + 1] * .75 + rgb('#8fb79c') * .25
        im[:, k:k + 1] = im[:, k:k + 1] * .75 + rgb('#8fb79c') * .25
    r = np.random.default_rng(3)
    pts = [(330, 1130), (520, 940), (640, 900), (760, 700), (930, 610)]
    for p, q in zip(pts, pts[1:]):
        for t in np.arange(0, 1, .14):
            a, b = np.array(p) + (np.array(q) - p) * t, np.array(p) + (np.array(q) - p) * (t + .08)
            cv2.line(im, tuple(a.astype(int).tolist()), tuple(b.astype(int).tolist()), tuple(map(float, rgb('#f0b040'))), 5, cv2.LINE_AA)
    e = tuple(map(float, rgb('#e8583c')))
    cv2.circle(im, (930, 610), 46, e, 4, cv2.LINE_AA)
    for s in (-1, 1):
        cv2.line(im, (930 - 22, 610 - 22 * s), (930 + 22, 610 + 22 * s), e, 6, cv2.LINE_AA)
    return im * (.92 + .16 * noise(74, 200, octaves=2))[..., None]


def gold():
    a = np.arctan2(Y - 1.12, X - .5)
    rays = .5 + .5 * np.sin(a * 46)
    r = np.hypot(X - .5, Y - 1.12)
    im = mix(np.ones((N, N, 3), np.float32) * rgb('#2a1a08'), rgb('#a8741f'), np.clip(1.25 - r, 0, 1) * (.35 + .65 * np.clip(rays * 6 - 2.5, 0, 1)))
    u, v = np.mod(X * 9 + np.mod(np.floor(Y * 9), 2) * .5, 1) - .5, np.mod(Y * 9, 1) - .5
    d = np.abs(u) + np.abs(v)
    im = mix(im, rgb('#ffd980'), np.clip(1 - np.abs(d - .42) * 60, 0, 1) * .28 + np.clip((.09 - d) * 60, 0, 1) * .5)
    im += np.exp(-((X + Y * .5 - .85) / .11) ** 2)[..., None] * rgb('#ffe2a0') * .22
    rr, sp = np.random.default_rng(6), np.zeros((N, N), np.float32)
    for _ in range(300):
        cv2.circle(sp, tuple(rr.integers(0, N, 2).tolist()), int(rr.integers(1, 5)), float(rr.random()), -1, cv2.LINE_AA)
    return im + (sp * .6 + cv2.GaussianBlur(sp, (0, 0), 7) * 1.4)[..., None] * rgb('#ffdf9a')


def newyear():
    im = grad((0, '#0b1c2e'), (.45, '#1f4a60'), (.66, '#6f9aa2')) + stars(81, 800, .5)[..., None]
    im += glow(.24, .17, .16)[..., None] * rgb('#dff0ee') * .3
    im = mix(im, rgb('#f7f6e8'), np.clip((.038 - np.hypot(X - .24, Y - .17)) * 500, 0, 1))
    r = np.random.default_rng(14)
    for i, (b, h, col, sn) in enumerate([(.62, 200, '#3f6b78', '#8fb4ba'), (.7, 330, '#24485a', '#a9c8cc')]):
        x = -30
        while x < N + 30:
            spruce(im, x, N * b + 20, h * (.6 + r.random() * .6), rgb(col), int(r.integers(1e9)), rgb(sn))
            x += h * (.16 + r.random() * .22)
        im = mix(im, rgb('#a9c4c8'), np.exp(-((Y - b) / .05) ** 2) * .4)
    x = np.linspace(0, 1, N)
    l = (.71 + .025 * np.sin(x * 5 + 1) + .012 * np.sin(x * 13)).astype(np.float32)
    d = Y - l[None]
    im = mix(im, mix(np.ones_like(im) * rgb('#d6e6ea'), rgb('#4f7d92'), d * 3.2 + (noise(83, 5, sy=2) - .5) * .5), below(l))
    # Большая ёлка с огнями, свет ложится на снег
    im += (np.exp(-(((X - .54) / .24) ** 2 + ((Y - .85) / .06) ** 2)))[..., None] * rgb('#ffb45a') * .38
    im = np.ascontiguousarray(im.astype(np.float32))
    dots = tree(im, N * .54, N * .86, N * .54, 5)
    li = np.zeros((N, N, 3), np.float32)
    cols = [rgb(c) for c in ('#ffcf6a', '#ff6a4a', '#ffe8b0', '#6fe0a0', '#ffb040')]
    for i, (px, py) in enumerate(dots):
        cv2.circle(li, (int(px), int(py)), 8, tuple(map(float, cols[i % 5])), -1, cv2.LINE_AA)
    st = np.array([(N * .54 + np.sin(i * np.pi / 5) * (36 if i % 2 == 0 else 15), N * .322 - np.cos(i * np.pi / 5) * (36 if i % 2 == 0 else 15)) for i in range(10)])
    cv2.fillPoly(li, [st.astype(np.int32)], tuple(map(float, rgb('#ffdc80'))), cv2.LINE_AA)
    im += li + cv2.GaussianBlur(li, (0, 0), 12) * 1.5 + cv2.GaussianBlur(li, (0, 0), 50) * 1.6
    fl = np.zeros((N, N), np.float32)
    for _ in range(420):
        cv2.circle(fl, tuple(r.integers(0, N, 2).tolist()), int(1 + r.random() ** 4 * 6), float(.3 + .6 * r.random()), -1, cv2.LINE_AA)
    return im + cv2.GaussianBlur(fl, (0, 0), 1.6)[..., None] * .8


ALL = dict(dawn=dawn, city=city, forest=forest, dunes=dunes, ocean=ocean, storm=storm, volcano=volcano, space=space, aurora=aurora, damask=damask, tactic=tactic, gold=gold, newyear=newyear)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for k in sys.argv[1:] or ALL:
        im = np.clip(ALL[k](), 0, 1)
        im = im + (np.random.default_rng(1).random((N, N, 1), np.float32) - .5) / 90  # лёгкое зерно, чтобы градиенты не полосили
        bgr = (np.clip(im, 0, 1)[..., ::-1] * 255).astype(np.uint8)
        cv2.imwrite(f'{OUT}/{k}.webp', bgr, [cv2.IMWRITE_WEBP_QUALITY, 45 if k == 'damask' else 62])
        s = cv2.resize(bgr[300:1200], (300, 180), interpolation=cv2.INTER_AREA)
        cv2.imwrite(f'{OUT}/{k}-s.webp', s, [cv2.IMWRITE_WEBP_QUALITY, 70])
        print(k, os.path.getsize(f'{OUT}/{k}.webp') // 1024, 'КБ')
