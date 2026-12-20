var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// dist/worker.js
var Qt = Object.defineProperty;
var h = /* @__PURE__ */ __name((t, e, n) => () => {
  if (n) throw n[0];
  try {
    return t && (e = t(t = 0)), e;
  } catch (r) {
    throw n = [r], r;
  }
}, "h");
var qt = /* @__PURE__ */ __name((t, e) => {
  for (var n in e) Qt(t, n, { get: e[n], enumerable: true });
}, "qt");
var E;
var Ge;
var ut;
var k;
var j;
var w;
var J;
var G;
var _;
var $e;
var y = h(() => {
  E = { startBalance: 20, keyPrice: 2.49, targetRTP: 0.7, minCasePrice: 0.03, rarityOdds: [0.7992, 0.1598, 0.032, 64e-4, 26e-4], stattrakChance: 0.1, maxOpenAtOnce: 5 }, Ge = { hourly: { amount: 2, cooldownMs: 3600 * 1e3 }, daily: { base: 5, perStreak: 1, maxStreak: 7, cooldownMs: 1200 * 60 * 1e3, streakBreakMs: 2880 * 60 * 1e3 }, click: { amount: 0.02 } }, ut = [{ skin: "Case Hardened", tiers: [{ label: "Blue Gem \xB7 Tier 1", cls: "gem", count: 3, mult: { 0: 12, 1: 8, 2: 6 }, seeds: { "AK-47": [661, 670, 321, 955, 151, 179], "Five-SeveN": [278, 690, 868, 363, 872], "\u2605 Karambit": [387, 442, 463, 853, 269] } }, { label: "Blue Gem \xB7 Tier 2", cls: "gem", count: 12, mult: { 0: 4, 1: 3, 2: 2.5 } }, { label: "\u0421\u0438\u043D\u0438\u0439 \u0432\u0435\u0440\u0445", cls: "good", count: 40, mult: 1.4 }] }, { skin: "Marble Fade", tiers: [{ label: "Fire & Ice", cls: "gem", count: 12, mult: 2.2 }, { label: "Fake Fire & Ice", cls: "good", count: 25, mult: 1.3 }] }, { skin: "Crimson Web", tiers: [{ label: "\u0426\u0435\u043D\u0442\u0440\u0430\u043B\u044C\u043D\u0430\u044F \u043F\u0430\u0443\u0442\u0438\u043D\u0430", cls: "good", count: 25, mult: { 0: 1.15, 1: 1.5, 2: 1.4 } }] }, { skin: "Fade", fade: { min: 80, max: 100, steps: [[99, 1.35, "gem"], [97, 1.18, "good"], [94, 1.06, ""], [88, 1, ""], [0, 0.92, ""]] } }], k = { tickMs: 120 * 1e3, window: 260, historyTicks: 360, series: { all: { a: 0.99, sigma: 5e-3 }, case: { a: 0.98, sigma: 0.018 }, knife: { a: 0.985, sigma: 0.015 }, glove: { a: 0.985, sigma: 0.016 }, item: { a: 0.97, sigma: 9e-3 } }, events: { chance: 0.035, decay: 0.995, lookback: 1e3 }, sellFee: 0.1, listingFee: 0.05, maxCatchUpMs: 1440 * 60 * 1e3, lot: { base: 0.12, steep: 7, maxCount: 20, maxMarkup: 3 }, order: { base: 0.1, steep: 9, maxCount: 10, minShare: 0.5 }, listingsPerItem: 6, listingsRefreshTicks: 15, rotation: { periodMs: 10080 * 60 * 1e3, inDrop: 8, dropMult: 0.85, newMult: 1.25, newFrom: 10, outGrowth: 0.03, outMax: 1.3, outLookback: 10 } }, j = [{ target: "case", pct: [15, 40], text: "\u0421\u0442\u0440\u0438\u043C\u0435\u0440 \u043E\u0442\u043A\u0440\u044B\u043B \xAB{name}\xBB \u043D\u0430 \u0442\u0440\u0430\u043D\u0441\u043B\u044F\u0446\u0438\u0438: \u0441\u043F\u0440\u043E\u0441 \u0432\u044B\u0440\u043E\u0441 \u043D\u0430 {pct}%" }, { target: "case", pct: [10, 25], text: "\u041F\u0440\u043E-\u0438\u0433\u0440\u043E\u043A \u0437\u0430\u0441\u0432\u0435\u0442\u0438\u043B \u0441\u043A\u0438\u043D\u044B \u0438\u0437 \xAB{name}\xBB: +{pct}%" }, { target: "case", pct: [-25, -10], text: "\u041F\u0435\u0440\u0435\u043A\u0443\u043F\u0449\u0438\u043A\u0438 \u0441\u0431\u0440\u0430\u0441\u044B\u0432\u0430\u044E\u0442 \xAB{name}\xBB: \u2212{pct}%" }, { target: "case", pct: [-20, -8], text: "\u0421\u043B\u0443\u0445\u0438 \u043E \u043F\u0435\u0440\u0435\u0438\u0437\u0434\u0430\u043D\u0438\u0438 \xAB{name}\xBB: \u0446\u0435\u043D\u044B \u043F\u0440\u043E\u0441\u0435\u043B\u0438 \u043D\u0430 {pct}%" }, { target: "knife", pct: [8, 20], text: "\u041D\u043E\u0436\u0438 \u0432 \u043C\u043E\u0434\u0435: \u0432\u0435\u0441\u044C \u0441\u0435\u0433\u043C\u0435\u043D\u0442 +{pct}%" }, { target: "knife", pct: [-15, -6], text: "\u041A\u0440\u0443\u043F\u043D\u044B\u0439 \u0442\u0440\u0435\u0439\u0434\u0435\u0440 \u043F\u0440\u043E\u0434\u0430\u0451\u0442 \u043A\u043E\u043B\u043B\u0435\u043A\u0446\u0438\u044E \u043D\u043E\u0436\u0435\u0439: \u2212{pct}%" }, { target: "glove", pct: [8, 22], text: "\u041F\u0435\u0440\u0447\u0430\u0442\u043A\u0438 \u0441\u043D\u043E\u0432\u0430 \u0432 \u0442\u0440\u0435\u043D\u0434\u0435: +{pct}%" }, { target: "glove", pct: [-15, -6], text: "\u041F\u0435\u0440\u0447\u0430\u0442\u043A\u0438 \u0434\u0435\u0448\u0435\u0432\u0435\u044E\u0442: \u2212{pct}%" }, { target: "all", pct: [5, 10], text: "\u0410\u043D\u043E\u043D\u0441 \u043C\u0435\u0439\u0434\u0436\u043E\u0440\u0430: \u0432\u0435\u0441\u044C \u0440\u044B\u043D\u043E\u043A \u0440\u0430\u0441\u0442\u0451\u0442 \u043D\u0430 {pct}%" }, { target: "all", pct: [-8, -4], text: "\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u0438\u0433\u0440\u044B \u043E\u0431\u0432\u0430\u043B\u0438\u043B\u043E \u0440\u044B\u043D\u043E\u043A \u043D\u0430 {pct}%" }], w = { sizes: [2, 3, 4], maxRounds: 6, modes: ["classic", "reverse"], expireMs: 1800 * 1e3, startDelayMs: 3e3, roundMs: 4200, pollMs: 1500, listSize: 30, bots: ["bot_kenny", "bot_flick", "bot_ez4", "bot_awper", "bot_rush", "bot_clutch", "bot_lurker", "bot_eco"] }, J = { size: 50, feedSize: 30, pushEveryMs: 60 * 1e3 }, G = { priceRange: [[0.03, 0.6], [0.15, 3], [0.8, 14], [3, 90]], slots: 5, applyShare: [0.03, 0.05, 0.1, 0.2], craftCount: 5 }, _ = { count: 10, covertCount: 5, floorShare: 0.85, covertFloorShare: 1.15 }, $e = { id: "s1-winter", name: "\u0421\u0435\u0437\u043E\u043D 1 \xB7 \u0417\u0438\u043C\u0430", from: "2026-12-01", to: "2027-02-28", starsPerLevel: 3, levels: Array.from({ length: 30 }, (t, e) => {
    let n = e + 1;
    return n === 10 ? { item: 1 } : n === 20 ? { item: 2 } : n === 30 ? { item: 3 } : { money: Math.round((1 + n * 0.25) * 2) / 2 };
  }) };
});
var mt;
var ft;
var V = h(() => {
  mt = globalThis.__CS2_DATA.cases, ft = globalThis.__CS2_DATA.items;
});
var $;
var dt = h(() => {
  V();
  $ = mt;
});
var ht;
var xt = h(() => {
  V();
  ht = ft;
});
var je;
var g;
var gt;
var O;
var te;
var B;
var d;
var D;
var Y;
var ee;
var St;
var A = h(() => {
  dt();
  xt();
  je = $.imgPrefix, g = $.cases, gt = $.capsules || [], O = ht, te = new Map([...g, ...gt].map((t) => [t.id, t])), B = /* @__PURE__ */ __name((t) => te.get(t), "B"), d = /* @__PURE__ */ __name((t) => O[t], "d"), D = {};
  for (let t of g) for (let e of t.pool) for (let n of e) D[n] ??= t.id;
  Y = {};
  for (let t of gt) for (let e of t.pool) for (let n of e) Y[n] ??= t.id;
  ee = [{ max: 0.07, name: "\u041F\u0440\u044F\u043C\u043E \u0441 \u0437\u0430\u0432\u043E\u0434\u0430", short: "FN", en: "Factory New" }, { max: 0.15, name: "\u041D\u0435\u043C\u043D\u043E\u0433\u043E \u043F\u043E\u043D\u043E\u0448\u0435\u043D\u043D\u043E\u0435", short: "MW", en: "Minimal Wear" }, { max: 0.38, name: "\u041F\u043E\u0441\u043B\u0435 \u043F\u043E\u043B\u0435\u0432\u044B\u0445 \u0438\u0441\u043F\u044B\u0442\u0430\u043D\u0438\u0439", short: "FT", en: "Field-Tested" }, { max: 0.45, name: "\u041F\u043E\u043D\u043E\u0448\u0435\u043D\u043D\u043E\u0435", short: "WW", en: "Well-Worn" }, { max: 1, name: "\u0417\u0430\u043A\u0430\u043B\u0451\u043D\u043D\u043E\u0435 \u0432 \u0431\u043E\u044F\u0445", short: "BS", en: "Battle-Scarred" }], St = /* @__PURE__ */ __name((t) => t < 0 ? -1 : ee.findIndex((e) => t < e.max || e.max === 1), "St");
});
function Et(t = /* @__PURE__ */ new Date()) {
  let e = t.toISOString().slice(0, 10);
  return ne.find((n) => e >= n.from && e <= n.to) || null;
}
__name(Et, "Et");
function wt(t) {
  if (!t) return null;
  if (X?.evId === t.id) return X.c;
  let e = [[], [], [], [], []];
  for (let [r, o] of Object.entries(O)) {
    let a = o.n.split(" | ")[1] || "";
    t.keywords.test(a) && e[o.r].push(r);
  }
  for (let r = 0; r < 5; r++) e[r].length || (e[r] = g[0].pool[r].slice());
  let n = { id: "event-" + t.id, n: t.caseName, img: g.find((r) => /Winter/.test(r.n))?.img || g[0].img, date: t.from, pool: e, event: t.id };
  return X = { evId: t.id, c: n }, n;
}
__name(wt, "wt");
var ne;
var X;
var Mt = h(() => {
  A();
  ne = [{ id: "newyear-2027", title: "\u041D\u043E\u0432\u043E\u0433\u043E\u0434\u043D\u0438\u0439 \u0438\u0432\u0435\u043D\u0442", from: "2026-12-15", to: "2027-01-14", snow: true, giftCase: true, caseName: "\u0417\u0438\u043C\u043D\u0438\u0439 \u043A\u0435\u0439\u0441", keywords: /Winter|Frost|Snow|Ice|Polar|Glacier|Arctic|Blizzard|Cold|Freeze|Chill|Boreal|Night|Christmas|Gift|Candy|Mint|Aurora/i }];
  X = null;
});
function T() {
  let t = new Uint32Array(1);
  return crypto.getRandomValues(t), t[0] / 4294967296;
}
__name(T, "T");
function v(t) {
  let e = 2166136261;
  for (let n = 0; n < t.length; n++) e ^= t.charCodeAt(n), e = Math.imul(e, 16777619);
  return e >>> 0;
}
__name(v, "v");
function F() {
  return Date.now().toString(36) + Math.floor(T() * 1e9).toString(36);
}
__name(F, "F");
var bt;
var L;
var x;
var C = h(() => {
  bt = /* @__PURE__ */ __name((t, e) => t + Math.floor(T() * (e - t + 1)), "bt"), L = /* @__PURE__ */ __name((t) => t[Math.floor(T() * t.length)], "L");
  x = /* @__PURE__ */ __name((t) => {
    let e = v(t);
    return e ^= e >>> 15, e = Math.imul(e, 2246822507), e ^= e >>> 13, e = Math.imul(e, 3266489909), e ^= e >>> 16, (e >>> 0) / 4294967296;
  }, "x");
});
function kt(t) {
  if (Z[t] !== void 0) return Z[t];
  let e = d(t), [, n = ""] = e.n.split(" | ");
  return Z[t] = e.fmin >= 0 && ut.find((r) => r.skin === n) || null;
}
__name(kt, "kt");
function oe(t, e) {
  if (Q[t]) return Q[t];
  let n = d(t), r = n.n.split(" | ")[0], o = Array.from({ length: I + 1 }, (s, i) => i).sort((s, i) => x(`pat:${n.n}:${s}`) - x(`pat:${n.n}:${i}`)), a = /* @__PURE__ */ new Map(), c = 0;
  return e.tiers.forEach((s, i) => {
    let p = s.seeds?.[r];
    if (p) p.forEach((l) => a.has(l) || a.set(l, i));
    else {
      let l = 0;
      for (; l < s.count && c < o.length; ) {
        let u = o[c++];
        a.has(u) || (a.set(u, i), l++);
      }
    }
  }), Q[t] = a;
}
__name(oe, "oe");
function se(t, e, n) {
  return Math.round((n.min + (n.max - n.min) * x(`fade:${t.n}:${e}`)) * 10) / 10;
}
__name(se, "se");
function ae(t) {
  let e = t.pat;
  if (e == null || e < 0) return null;
  let n = kt(t.id), r = { seed: e, label: "", cls: "", mult: 1 };
  if (!n) return r;
  let o = d(t.id);
  if (n.fade) {
    let s = se(o, e, n.fade), [, i, p] = n.fade.steps.find(([l]) => s >= l);
    return { ...r, label: `Fade ${s}%`, cls: p, mult: i };
  }
  let a = oe(t.id, n).get(e);
  if (a === void 0) return r;
  let c = n.tiers[a];
  return { ...r, label: c.label, cls: c.cls, mult: re(c.mult, o.k) };
}
__name(ae, "ae");
function At(t) {
  if (W[t] !== void 0) return W[t];
  if (!kt(t)) return W[t] = 1;
  let e = 0;
  for (let n = 0; n <= I; n++) e += q({ id: t, pat: n });
  return W[t] = e / (I + 1);
}
__name(At, "At");
var I;
var Z;
var re;
var Q;
var q;
var W;
var tt = h(() => {
  y();
  A();
  C();
  I = 999, Z = {};
  re = /* @__PURE__ */ __name((t, e) => typeof t == "number" ? t : t[e] ?? 1, "re"), Q = {};
  q = /* @__PURE__ */ __name((t) => ae(t)?.mult ?? 1, "q"), W = {};
});
function ie(t) {
  let e = T(), n = 0, r = 0;
  for (let o = 0; o < E.rarityOdds.length; o++) {
    if (n += E.rarityOdds[o], e < n) {
      r = o;
      break;
    }
    r = o;
  }
  for (; r > 0 && !t.pool[r].length; ) r--;
  return r;
}
__name(ie, "ie");
function ce(t) {
  return t.fmin < 0 ? -1 : t.fmin + T() * (t.fmax - t.fmin);
}
__name(ce, "ce");
function pe(t, { st: e = null, fl: n = null, pat: r = null, source: o = null } = {}) {
  let a = d(t);
  return { uid: F(), id: t, fl: n ?? ce(a), pat: r ?? le(a), st: e ?? (a.st ? T() < E.stattrakChance : false), t: Date.now(), src: o };
}
__name(pe, "pe");
function yt(t) {
  let e = ie(t), n = L(t.pool[e]);
  return pe(n, { source: { type: "case", id: t.id } });
}
__name(yt, "yt");
var le;
var Tt = h(() => {
  y();
  A();
  C();
  tt();
  le = /* @__PURE__ */ __name((t) => t.fmin < 0 ? -1 : bt(0, I), "le");
});
function U(t) {
  if (nt[t] !== void 0) return nt[t];
  let e = d(t), n = x("price:" + t), r = e.n.split(" | ")[0], o;
  return e.k === 3 ? o = et(G.priceRange[e.r], n) : e.r < 4 ? o = et(ue[e.r], n) * (Ct[r] || 1) : (o = et(e.k === 2 ? fe : me, n), e.fmin < 0 && (o *= 0.75), o *= de[e.ph] || 1, o *= Ct[r] || 1), nt[t] = Math.max(o, he(t, e));
}
__name(U, "U");
function he(t, e) {
  let n = e.k === 3;
  if (e.k !== 0 && !n) return 0;
  let r = B(n ? Y[t] : D[t]);
  if (!r || r.event || e.r >= (n ? 3 : 4)) return 0;
  let o = r.id + ":" + e.r;
  if (rt[o] === void 0) {
    let a = r.pool[e.r + 1] || [], c = n ? G.craftCount : e.r === 3 ? _.covertCount : _.count;
    rt[o] = a.length ? a.reduce((s, i) => s + U(i), 0) / a.length * (e.r === 3 && !n ? _.covertFloorShare : _.floorShare) / c : 0;
  }
  return rt[o];
}
__name(he, "he");
function Ot(t) {
  return t.k === 1 ? 1.25 : 1.9;
}
__name(Ot, "Ot");
function Dt(t, e = null) {
  let n = d(t.id), r = U(t.id), o = St(t.fl);
  return o > 0 && (r *= Rt[o]), t.st && (r *= Ot(n)), r *= q(t), t.stickers?.length && (r += xe(t)), e && (r *= e.mult(t.id)), R(Math.max(0.03, r));
}
__name(Dt, "Dt");
function xe(t) {
  let e = 0;
  for (let n of t.stickers) {
    let r = d(n.id);
    r && (e += U(n.id) * G.applyShare[r.r]);
  }
  return e;
}
__name(xe, "xe");
function ge(t) {
  if (t.fmin < 0) return 1;
  let e = [0, 0.07, 0.15, 0.38, 0.45, 1], n = t.fmax - t.fmin || 1, r = 0;
  for (let o = 0; o < 5; o++) {
    let a = Math.max(e[o], t.fmin), c = Math.min(e[o + 1], t.fmax);
    c > a && (r += (c - a) / n * Rt[o]);
  }
  return r;
}
__name(ge, "ge");
function Se(t) {
  let e = E.rarityOdds, n = 0;
  return t.pool.forEach((r, o) => {
    if (!r.length) return;
    let a = 0;
    for (let c of r) {
      let s = O[c], i = s.st ? 1 + E.stattrakChance * (Ot(s) - 1) : 1;
      a += U(c) * ge(s) * i * At(c);
    }
    n += e[o] * (a / r.length);
  }), n;
}
__name(Se, "Se");
function Ee(t) {
  if (ot[t.id] === void 0) {
    let e = Se(t) / E.targetRTP - (t.capsule ? 0 : E.keyPrice), n = 0.9 + 0.2 * x("case:" + t.id);
    ot[t.id] = Math.max(E.minCasePrice, e * n);
  }
  return ot[t.id];
}
__name(Ee, "Ee");
function we(t, e = null) {
  let n = Ee(t);
  return e && (n *= e.caseMult(t.id)), R(n);
}
__name(we, "we");
var ue;
var me;
var fe;
var Ct;
var de;
var Rt;
var et;
var nt;
var rt;
var R;
var ot;
var Nt;
var _t = h(() => {
  y();
  A();
  C();
  tt();
  ue = [[0.06, 1.6], [0.4, 9], [2.5, 50], [10, 240]], me = [110, 1500], fe = [90, 1100], Ct = { "AK-47": 2, AWP: 2.2, M4A4: 1.6, "M4A1-S": 1.7, "Desert Eagle": 1.5, "USP-S": 1.5, "Glock-18": 1.4, "\u2605 Karambit": 1.9, "\u2605 Butterfly Knife": 2, "\u2605 M9 Bayonet": 1.7, "\u2605 Talon Knife": 1.5, "\u2605 Skeleton Knife": 1.5, "\u2605 Sport Gloves": 1.8, "\u2605 Specialist Gloves": 1.4, "\u2605 Driver Gloves": 1.3 }, de = { Ruby: 4.5, Sapphire: 5, "Black Pearl": 3.2, Emerald: 6, "Phase 2": 1.35, "Phase 4": 1.2 }, Rt = [1, 0.72, 0.5, 0.41, 0.36], et = /* @__PURE__ */ __name(([t, e], n) => t * Math.pow(e / t, n), "et"), nt = {};
  rt = {};
  R = /* @__PURE__ */ __name((t) => Math.round(t * 100) / 100, "R");
  ot = {};
  Nt = /* @__PURE__ */ __name((t, e) => R(we(t, e) + (t.capsule ? 0 : E.keyPrice)), "Nt");
});
function vt(t, e = /* @__PURE__ */ new Date()) {
  let n = B(t);
  if (n) return n;
  let r = wt(Et(e));
  return r && r.id === t ? r : null;
}
__name(vt, "vt");
function It({ cases: t, size: e, mode: n }, r) {
  if (!Array.isArray(t) || !t.length || t.length > w.maxRounds) throw new Error(`\u041D\u0443\u0436\u043D\u043E \u043E\u0442 1 \u0434\u043E ${w.maxRounds} \u043A\u0435\u0439\u0441\u043E\u0432`);
  if (!w.sizes.includes(e)) throw new Error("\u041D\u0435\u0432\u0435\u0440\u043D\u043E\u0435 \u0447\u0438\u0441\u043B\u043E \u0438\u0433\u0440\u043E\u043A\u043E\u0432");
  if (!w.modes.includes(n)) throw new Error("\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u0440\u0435\u0436\u0438\u043C");
  let o = t.map((c) => vt(String(c)));
  if (o.some((c) => !c)) throw new Error("\u041A\u0435\u0439\u0441 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
  let a = R(o.reduce((c, s) => c + Nt(s, r), 0));
  return { cases: o.map((c) => c.id), size: e, mode: n, cost: a };
}
__name(It, "It");
function Pt(t, e) {
  let n = t.cases.map((i) => {
    let p = vt(i);
    return t.players.map(() => {
      let l = yt(p);
      return { inst: l, price: Dt(l, e) };
    });
  }), r = t.players.map((i, p) => R(n.reduce((l, u) => l + u[p].price, 0))), o = t.mode === "reverse" ? Math.min(...r) : Math.max(...r), a = r.map((i, p) => i === o ? p : -1).filter((i) => i >= 0), c = a.length > 1 ? L(a) : a[0], s = R(r.reduce((i, p) => i + p, 0));
  return { rounds: n, totals: r, winner: c, pot: s };
}
__name(Pt, "Pt");
var Gt = h(() => {
  y();
  A();
  Mt();
  Tt();
  _t();
  C();
});
function $t(t, e) {
  let n = Math.max(1e-12, x(`${t}#${e}`)), r = x(`${t}@${e}`);
  return Math.sqrt(-2 * Math.log(n)) * Math.cos(2 * Math.PI * r);
}
__name($t, "$t");
function Lt(t) {
  if (P.has(t)) return P.get(t);
  let e = null;
  if (x(`ev#${t}`) < k.events.chance) {
    let n = j[v(`evt#${t}`) % j.length], [r, o] = n.pct, a = Math.round(r + (o - r) * x(`evp#${t}`)), c = n.target, s = "";
    if (n.target === "case") {
      let i = g[v(`evc#${t}`) % g.length];
      c = `case:${i.id}`, s = i.n;
    }
    e = { t, key: c, pct: a, shock: Math.log(1 + a / 100), text: n.text.replace("{name}", s).replace("{pct}", Math.abs(a)) };
  }
  return P.size > 5e3 && P.clear(), P.set(t, e), e;
}
__name(Lt, "Lt");
function be(t, e, n = 1) {
  let r = `${t}|${e}`, o = z.get(r);
  if (o && o.length >= n) return o.slice(o.length - n);
  let { a, sigma: c } = k.series[Bt(t)], s = k.events.decay, i = e - n + 1, p = 0;
  for (let f = i - k.window; f < i; f++) p = a * p + c * $t(t, f);
  let l = 0, u = Bt(t) !== "item";
  for (let f = i - k.events.lookback; u && f < i; f++) {
    l *= s;
    let b = Lt(f);
    b && b.key === t && (l += b.shock);
  }
  let M = new Array(n);
  for (let f = 0; f < n; f++) {
    let b = i + f;
    if (p = a * p + c * $t(t, b), u) {
      l *= s;
      let H = Lt(b);
      H && H.key === t && (l += H.shock);
    }
    M[f] = p + l;
  }
  return z.size > 4e3 && z.clear(), z.set(r, M), M;
}
__name(be, "be");
function Ae(t) {
  let e = d(t), n = ["all", `item:${t}`];
  return e.r === 4 ? n.push(e.k === 2 ? "glove" : "knife") : D[t] && n.push(`case:${D[t]}`), n;
}
__name(Ae, "Ae");
function Ft(t) {
  if (st.has(t)) return st.get(t);
  let e = k.rotation, n = g.map((c) => c.id).sort((c, s) => x(`rot#${t}#${c}`) - x(`rot#${t}#${s}`)), r = g.slice().sort((c, s) => (s.date || "").localeCompare(c.date || "")).slice(0, e.newFrom), o = r[v(`new#${t}`) % r.length].id, a = { w: t, inDrop: new Set(n.slice(0, e.inDrop).filter((c) => c !== o)), newCase: o };
  return st.set(t, a), a;
}
__name(Ft, "Ft");
function Te(t, e) {
  let n = k.rotation, r = Ft(e);
  if (r.newCase === t) return { status: "new", weeksOut: 0, mult: n.newMult };
  if (r.inDrop.has(t)) return { status: "drop", weeksOut: 0, mult: n.dropMult };
  let o = 1;
  for (; o < n.outLookback; ) {
    let a = Ft(e - o);
    if (a.inDrop.has(t) || a.newCase === t) break;
    o++;
  }
  return { status: "out", weeksOut: o, mult: Math.min(n.outMax, 1 + n.outGrowth * o) };
}
__name(Te, "Te");
function at(t = Date.now()) {
  let e = Me(t), n = ye(t), r = /* @__PURE__ */ new Map(), o = /* @__PURE__ */ __name((a) => (r.has(a) || r.set(a, ke(a, e)), r.get(a)), "o");
  return { T: e, w: n, now: t, mult: /* @__PURE__ */ __name((a) => Math.exp(Ae(a).reduce((c, s) => c + o(s), 0)), "mult"), caseMult: /* @__PURE__ */ __name((a) => Re(a) ? Math.exp(o("all") + o(`case:${a}`)) * Te(a, n).mult : Math.exp(o("all")), "caseMult") };
}
__name(at, "at");
var Me;
var Bt;
var P;
var z;
var ke;
var ye;
var st;
var Ce;
var Re;
var Wt = h(() => {
  y();
  A();
  C();
  Me = /* @__PURE__ */ __name((t) => Math.floor(t / k.tickMs), "Me");
  Bt = /* @__PURE__ */ __name((t) => t.split(":")[0], "Bt"), P = /* @__PURE__ */ new Map();
  z = /* @__PURE__ */ new Map();
  ke = /* @__PURE__ */ __name((t, e) => be(t, e, 1)[0], "ke");
  ye = /* @__PURE__ */ __name((t) => Math.floor(t / k.rotation.periodMs), "ye"), st = /* @__PURE__ */ new Map();
  Ce = new Set(g.map((t) => t.id)), Re = /* @__PURE__ */ __name((t) => Ce.has(t), "Re");
});
async function Ut(t, e) {
  let n = await crypto.subtle.importKey("raw", t, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", n, typeof e == "string" ? zt.encode(e) : e));
}
__name(Ut, "Ut");
async function Kt(t, e, n = 168 * 3600) {
  if (!t || !e) return null;
  let r = new URLSearchParams(t), o = r.get("hash");
  if (!o) return null;
  r.delete("hash");
  let a = [...r.entries()].sort(([u], [M]) => u < M ? -1 : u > M ? 1 : 0).map(([u, M]) => `${u}=${M}`).join(`
`), c = await Ut(zt.encode("WebAppData"), e), s = Oe(await Ut(c, a));
  if (s.length !== o.length) return null;
  let i = 0;
  for (let u = 0; u < s.length; u++) i |= s.charCodeAt(u) ^ o.charCodeAt(u);
  if (i || !(Date.now() / 1e3 - Number(r.get("auth_date") || 0) < n)) return null;
  let l;
  try {
    l = JSON.parse(r.get("user") || "null");
  } catch {
    return null;
  }
  return l?.id ? { id: l.id, name: [l.first_name, l.last_name].filter(Boolean).join(" ").slice(0, 64) || "\u0418\u0433\u0440\u043E\u043A", username: (l.username || "").slice(0, 64), photo: (l.photo_url || "").slice(0, 512), startParam: r.get("start_param") || "" } : null;
}
__name(Kt, "Kt");
var zt;
var Oe;
var Ht = h(() => {
  zt = new TextEncoder();
  Oe = /* @__PURE__ */ __name((t) => [...t].map((e) => e.toString(16).padStart(2, "0")).join(""), "Oe");
});
var Xt = {};
qt(Xt, { default: /* @__PURE__ */ __name(() => _e, "default") });
function Vt(t) {
  let e = t.headers.get("Origin");
  return { "Access-Control-Allow-Origin": jt.includes(e) ? e : jt[0], "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Max-Age": "86400", Vary: "Origin" };
}
__name(Vt, "Vt");
async function De(t, e) {
  if (!e.BOT_TOKEN) throw new S(503, "\u0421\u0435\u0440\u0432\u0435\u0440 \u0435\u0449\u0451 \u043D\u0435 \u043D\u0430\u0441\u0442\u0440\u043E\u0435\u043D: \u043D\u0435\u0442 \u0442\u043E\u043A\u0435\u043D\u0430 \u0431\u043E\u0442\u0430");
  let n = t.headers.get("Authorization") || "", r = n.startsWith("tma ") ? await Kt(n.slice(4), e.BOT_TOKEN) : null;
  if (!r) throw new S(401, "\u041E\u0442\u043A\u0440\u043E\u0439 \u0438\u0433\u0440\u0443 \u0447\u0435\u0440\u0435\u0437 Telegram");
  let o = Date.now();
  return await e.DB.prepare(`INSERT INTO users (id, name, username, photo, created, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?5)
    ON CONFLICT(id) DO UPDATE SET name = ?2, username = ?3, photo = ?4`).bind(r.id, r.name, r.username, r.photo, o).run(), r;
}
__name(De, "De");
async function it(t) {
  try {
    return await t.json();
  } catch {
    throw new S(400, "\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u0437\u0430\u043F\u0440\u043E\u0441");
  }
}
__name(it, "it");
function ct(t) {
  if (!t || typeof t != "object" || !d(String(t.id))) return null;
  let e = { id: String(t.id), fl: Number(t.fl), pat: Number(t.pat) | 0, st: !!t.st };
  return e.fl >= -1 && e.fl <= 1 || (e.fl = -1), typeof t.name == "string" && t.name && (e.name = t.name.slice(0, 20)), Array.isArray(t.stickers) && (e.stickers = t.stickers.slice(0, 5).filter((n) => d(String(n?.id))).map((n) => ({ id: String(n.id), slot: n.slot | 0 }))), e;
}
__name(ct, "ct");
async function K(t, e) {
  return Yt(await t.DB.prepare("SELECT * FROM battles WHERE id = ?").bind(e).first());
}
__name(K, "K");
async function lt(t, e, n) {
  let r = n.length >= e.size, o = "open", a = null, c = null;
  if (r) {
    let i = Date.now();
    c = Pt({ ...e, players: n }, at(i)), o = "done", a = i + w.startDelayMs;
  }
  if (!(await t.DB.prepare(`UPDATE battles SET players = ?1, status = ?2, start_at = ?3, result = ?4
    WHERE id = ?5 AND players = ?6 AND status = 'open'`).bind(JSON.stringify(n), o, a, c && JSON.stringify(c), e.id, JSON.stringify(e.players)).run()).meta.changes) throw new S(409, "\u041A\u043E\u043C\u043D\u0430\u0442\u0430 \u0443\u0436\u0435 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0430\u0441\u044C, \u043F\u043E\u043F\u0440\u043E\u0431\u0443\u0439 \u0435\u0449\u0451 \u0440\u0430\u0437");
  if (r) {
    let i = n[c.winner];
    i.bot || await t.DB.prepare("UPDATE users SET battles_won = battles_won + 1 WHERE id = ?").bind(i.id).run();
  }
  return K(t, e.id);
}
__name(lt, "lt");
async function Ne(t, e) {
  let n = new URL(t.url), r = n.pathname.replace(/\/+$/, ""), o = t.method;
  if (r === "" || r === "/api/health") return m(t, { ok: true, configured: !!e.BOT_TOKEN });
  let a = await De(t, e);
  if (r === "/api/me" && o === "GET") return m(t, { id: a.id, name: a.name, startParam: a.startParam });
  if (r === "/api/profile" && o === "POST") {
    let s = await it(t), i = ct(s.best), p = (Array.isArray(s.showcase) ? s.showcase : []).slice(0, 5).map(ct).filter(Boolean);
    return await e.DB.prepare("UPDATE users SET rank = ?1, inv_value = ?2, best_price = ?3, best_item = ?4, knives = ?5, opened = ?6, showcase = ?7, updated = ?8 WHERE id = ?9").bind(N(s.rank, 100) | 0, N(s.invValue), i ? N(s.bestPrice) : 0, i ? JSON.stringify(i) : null, N(s.knives) | 0, N(s.opened) | 0, JSON.stringify(p), Date.now(), a.id).run(), m(t, { ok: true });
  }
  if (r === "/api/top" && o === "GET") {
    let s = { inv: "inv_value", best: "best_price", knives: "knives", battles: "battles_won" }[n.searchParams.get("by")] || "inv_value", { results: i } = await e.DB.prepare(`SELECT id, name, photo, rank, inv_value, best_price, best_item, knives, battles_won FROM users
      WHERE ${s} > 0 ORDER BY ${s} DESC LIMIT ?`).bind(J.size).all(), p = await e.DB.prepare(`SELECT ${s} AS v, (SELECT COUNT(*) FROM users WHERE ${s} > (SELECT ${s} FROM users WHERE id = ?1)) + 1 AS place FROM users WHERE id = ?1`).bind(a.id).first();
    return m(t, { rows: i.map((l) => ({ ...l, best_item: l.best_item ? JSON.parse(l.best_item) : null })), me: p });
  }
  if (r.startsWith("/api/user/") && o === "GET") {
    let s = await e.DB.prepare("SELECT id, name, photo, rank, inv_value, best_price, best_item, knives, opened, showcase, battles_won FROM users WHERE id = ?").bind(Number(r.split("/").pop())).first();
    if (!s) throw new S(404, "\u0418\u0433\u0440\u043E\u043A \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
    return m(t, { ...s, best_item: s.best_item ? JSON.parse(s.best_item) : null, showcase: JSON.parse(s.showcase) });
  }
  if (r === "/api/drop" && o === "POST") {
    let s = await it(t), i = ct(s.inst);
    if (!i || d(i.id).r < 2) return m(t, { ok: false });
    let p = Date.now();
    return await e.DB.batch([e.DB.prepare("INSERT INTO drops (user_id, name, item, price, case_id, t) VALUES (?, ?, ?, ?, ?, ?)").bind(a.id, a.name, JSON.stringify(i), N(s.price), String(s.caseId || "").slice(0, 64), p), e.DB.prepare("DELETE FROM drops WHERE id <= (SELECT id FROM drops ORDER BY id DESC LIMIT 1 OFFSET 500)")]), m(t, { ok: true });
  }
  if (r === "/api/feed" && o === "GET") {
    let { results: s } = await e.DB.prepare("SELECT id, user_id, name, item, price, case_id, t FROM drops ORDER BY id DESC LIMIT ?").bind(J.feedSize).all();
    return m(t, { rows: s.map((i) => ({ ...i, item: JSON.parse(i.item) })) });
  }
  if (r === "/api/battles" && o === "GET") {
    let s = Date.now() - w.expireMs, { results: i } = await e.DB.prepare(`SELECT * FROM battles WHERE (status = 'open' AND created > ?1) OR (status = 'done' AND start_at > ?2)
      ORDER BY created DESC LIMIT ?3`).bind(s, Date.now() - 600 * 1e3, w.listSize).all();
    return m(t, { rows: i.map(Yt) });
  }
  if (r === "/api/battles" && o === "POST") {
    let s = await it(t), i = It({ cases: s.cases, size: Number(s.size), mode: String(s.mode) }, at(Date.now())), p = F().slice(0, 10);
    return await e.DB.prepare("INSERT INTO battles (id, creator, cases, size, mode, cost, players, status, created) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)").bind(p, a.id, JSON.stringify(i.cases), i.size, i.mode, i.cost, JSON.stringify([Jt(a)]), Date.now()).run(), m(t, await K(e, p));
  }
  let c = r.match(/^\/api\/battles\/([\w-]+)(?:\/(join|bots|leave))?$/);
  if (c) {
    let s = await K(e, c[1]);
    if (!s) throw new S(404, "\u0411\u0430\u0442\u043B \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D");
    let i = c[2];
    if (!i && o === "GET") return m(t, s);
    if (o !== "POST") throw new S(405, "\u041C\u0435\u0442\u043E\u0434 \u043D\u0435 \u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u0442\u0441\u044F");
    if (s.status !== "open") throw new S(409, "\u0411\u0430\u0442\u043B \u0443\u0436\u0435 \u043D\u0430\u0447\u0430\u043B\u0441\u044F \u0438\u043B\u0438 \u0437\u0430\u043A\u0440\u044B\u0442");
    if (Date.now() - s.created > w.expireMs) throw new S(409, "\u041A\u043E\u043C\u043D\u0430\u0442\u0430 \u0443\u0441\u0442\u0430\u0440\u0435\u043B\u0430");
    let p = s.players.some((l) => l.id === a.id);
    if (i === "join") return p ? m(t, s) : m(t, await lt(e, s, [...s.players, Jt(a)]));
    if (i === "bots") {
      if (s.creator !== a.id) throw new S(403, "\u0411\u043E\u0442\u043E\u0432 \u0434\u043E\u0431\u0430\u0432\u043B\u044F\u0435\u0442 \u0441\u043E\u0437\u0434\u0430\u0442\u0435\u043B\u044C \u043A\u043E\u043C\u043D\u0430\u0442\u044B");
      let l = new Set(s.players.map((f) => f.name)), u = w.bots.filter((f) => !l.has(f)), M = Array.from({ length: s.size - s.players.length }, (f, b) => ({ id: -(b + 1), name: u[b] || `bot_${b + 1}`, photo: "", bot: true }));
      return m(t, await lt(e, s, [...s.players, ...M]));
    }
    if (i === "leave") return p ? s.creator === a.id ? (await e.DB.prepare("UPDATE battles SET status = 'closed' WHERE id = ? AND status = 'open'").bind(s.id).run(), m(t, await K(e, s.id))) : m(t, await lt(e, s, s.players.filter((l) => l.id !== a.id))) : m(t, s);
  }
  throw new S(404, "\u041D\u0435\u0442 \u0442\u0430\u043A\u043E\u0433\u043E \u0430\u0434\u0440\u0435\u0441\u0430");
}
__name(Ne, "Ne");
var jt;
var S;
var m;
var N;
var Yt;
var Jt;
var _e;
var Zt = h(() => {
  y();
  A();
  Gt();
  Wt();
  C();
  Ht();
  jt = ["https://yotonick.github.io", "http://localhost:5173", "http://localhost:4173"], S = class extends Error {
    static {
      __name(this, "S");
    }
    constructor(e, n) {
      super(n), this.status = e;
    }
  };
  m = /* @__PURE__ */ __name((t, e, n = 200) => new Response(JSON.stringify(e), { status: n, headers: { "Content-Type": "application/json; charset=utf-8", ...Vt(t) } }), "m");
  N = /* @__PURE__ */ __name((t, e = 1e9) => Math.max(0, Math.min(e, Number(t) || 0)), "N");
  Yt = /* @__PURE__ */ __name((t) => t && { id: t.id, creator: t.creator, cases: JSON.parse(t.cases), size: t.size, mode: t.mode, cost: t.cost, players: JSON.parse(t.players), status: t.status, created: t.created, startAt: t.start_at, result: t.result ? JSON.parse(t.result) : null }, "Yt");
  Jt = /* @__PURE__ */ __name((t) => ({ id: t.id, name: t.name, photo: t.photo, bot: false }), "Jt");
  _e = { async fetch(t, e) {
    if (t.method === "OPTIONS") return new Response(null, { status: 204, headers: Vt(t) });
    try {
      return await Ne(t, e);
    } catch (n) {
      let r = n.status || (n instanceof Error && /^(Нужно|Неверн|Кейс)/.test(n.message) ? 400 : 500);
      return r === 500 && console.error(n), m(t, { error: r === 500 ? "\u041E\u0448\u0438\u0431\u043A\u0430 \u0441\u0435\u0440\u0432\u0435\u0440\u0430" : n.message }, r);
    }
  } };
});
var ve = "https://raw.githubusercontent.com/Yotonick/cs2/main/src/data/";
var pt = null;
async function Ie() {
  let t = /* @__PURE__ */ __name(async (r) => {
    let o = await fetch(ve + r, { cf: { cacheTtl: 600, cacheEverything: true } });
    if (!o.ok) throw new Error(`\u0414\u0430\u043D\u043D\u044B\u0435 ${r}: HTTP ${o.status}`);
    return o.json();
  }, "t"), [e, n] = await Promise.all([t("cases.json"), t("items.json")]);
  return globalThis.__CS2_DATA = { cases: e, items: n }, (await Promise.resolve().then(() => (Zt(), Xt))).default;
}
__name(Ie, "Ie");
var Nn = { async fetch(t, e, n) {
  try {
    return pt ??= Ie(), (await pt).fetch(t, e, n);
  } catch (r) {
    return pt = null, console.error(r), new Response(JSON.stringify({ error: "\u0421\u0435\u0440\u0432\u0435\u0440 \u043D\u0435 \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u043B \u0434\u0430\u043D\u043D\u044B\u0435, \u043F\u043E\u043F\u0440\u043E\u0431\u0443\u0439 \u0435\u0449\u0451 \u0440\u0430\u0437" }), { status: 503, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } });
  }
} };

// ../node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-B5yLyj/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = Nn;

// ../node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-B5yLyj/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=worker.js.map
