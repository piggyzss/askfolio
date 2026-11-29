// Folio 小短片的共用库: 缓动、关键帧、Folio 本体 (各种眼睛和嘴), 小星星
const E = {
  lin: (x) => x,
  out: (x) => 1 - Math.pow(1 - x, 3),
  in: (x) => x * x * x,
  inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  back: (x) => { const c1 = 1.6, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  elastic: (x) => (x === 0 || x === 1 ? x : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
  bounce: (x) => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; },
};
const k = (t, a, b, f, to, e = "out") => (t <= a ? f : t >= b ? to : f + (to - f) * E[e]((t - a) / (b - a)));
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const EYES = {
  normal: `<ellipse cx="24.5" cy="36" rx="3.1" ry="4.1" fill="#1d1b26"/><ellipse cx="37.5" cy="36" rx="3.1" ry="4.1" fill="#1d1b26"/><circle cx="25.6" cy="34.3" r="1.1" fill="#fff"/><circle cx="38.6" cy="34.3" r="1.1" fill="#fff"/>`,
  wide: `<circle cx="24.5" cy="35.5" r="4.6" fill="#1d1b26"/><circle cx="37.5" cy="35.5" r="4.6" fill="#1d1b26"/><circle cx="26" cy="33.6" r="1.6" fill="#fff"/><circle cx="39" cy="33.6" r="1.6" fill="#fff"/>`,
  happy: `<path d="M21.3 37.5q3.2-4.2 6.4 0M34.3 37.5q3.2-4.2 6.4 0" fill="none" stroke="#1d1b26" stroke-width="2.6" stroke-linecap="round"/>`,
  closed: `<path d="M21.3 36q3.2 3 6.4 0M34.3 36q3.2 3 6.4 0" fill="none" stroke="#1d1b26" stroke-width="2.4" stroke-linecap="round"/>`,
  droopy: `<path d="M21.2 35.2h6.6M34.2 35.2h6.6" stroke="#1d1b26" stroke-width="2.2" stroke-linecap="round"/><path d="M21.6 35.4a3 2.6 0 0 0 5.8 0zM34.6 35.4a3 2.6 0 0 0 5.8 0z" fill="#1d1b26"/>`,
  spiral: `<g fill="none" stroke="#1d1b26" stroke-width="1.5" stroke-linecap="round"><path class="sp" d="M24.5 36m0 0a1 1 0 0 1 1.2 1a2 2 0 0 1-2.6 1.4a3 3 0 0 1-2-3.6a4 4 0 0 1 4.6-2.6"/><path class="sp" d="M37.5 36m0 0a1 1 0 0 1 1.2 1a2 2 0 0 1-2.6 1.4a3 3 0 0 1-2-3.6a4 4 0 0 1 4.6-2.6"/></g>`,
  stars: `<path d="M24.5 31.5l1.3 3.2 3.4.3-2.6 2.2.8 3.3-2.9-1.8-2.9 1.8.8-3.3-2.6-2.2 3.4-.3z" fill="#ffc533" stroke="#1d1b26" stroke-width=".8"/><path d="M37.5 31.5l1.3 3.2 3.4.3-2.6 2.2.8 3.3-2.9-1.8-2.9 1.8.8-3.3-2.6-2.2 3.4-.3z" fill="#ffc533" stroke="#1d1b26" stroke-width=".8"/>`,
};
const MOUTHS = {
  smile: `<path d="M27 45.5q4 4 8 0" fill="none" stroke="#1d1b26" stroke-width="2.7" stroke-linecap="round"/>`,
  grin: `<path d="M26 45q5 6.5 10 0z" fill="#1d1b26"/><path d="M28 47.6q3 1.6 6 0" fill="none" stroke="#ff8b7a" stroke-width="1.6" stroke-linecap="round"/>`,
  o: `<ellipse cx="31" cy="47" rx="2.2" ry="2.6" fill="#1d1b26"/>`,
  yawn: `<ellipse cx="31" cy="47.5" rx="3.4" ry="4.6" fill="#1d1b26"/><ellipse cx="31" cy="49.6" rx="2" ry="1.4" fill="#ff8b7a"/>`,
  flat: `<path d="M27.5 46.5h7" stroke="#1d1b26" stroke-width="2.4" stroke-linecap="round"/>`,
  wobble: `<path d="M26.5 46.5q1.5-1.6 3 0t3 0 3 0" fill="none" stroke="#1d1b26" stroke-width="2.2" stroke-linecap="round"/>`,
  sleep: `<path d="M29 46.5q2 1.4 4 0" fill="none" stroke="#1d1b26" stroke-width="2" stroke-linecap="round"/>`,
};

/** 一个 Folio: 放在 parent 里, 中心点 (x, y), 宽 size. 返回 set(): 位置 / 旋转 / 压扁拉长 / 表情 / 眼睛往哪看 / 身体颜色 */
function makeFolio(parent, size, opts = {}) {
  const el = document.createElement("div");
  el.style.cssText = `position:absolute;left:0;top:0;width:${size}px;height:${size}px;transform-origin:50% 92%;will-change:transform`;
  const eyes = Object.entries(EYES).map(([n, s]) => `<g data-e="${n}" style="display:none">${s}</g>`).join("");
  const mouths = Object.entries(MOUTHS).map(([n, s]) => `<g data-m="${n}" style="display:none">${s}</g>`).join("");
  el.innerHTML = `<svg viewBox="1 0 66 66" width="${size}" height="${size}" style="overflow:visible">
    <ellipse class="shadow" cx="32" cy="63" rx="17" ry="2.6" fill="rgba(46,44,69,.16)"/>
    <g class="tilt">
      <defs><clipPath id="clip${size}${Math.random().toString(36).slice(2, 6)}"><path d="M15 8H37l16 16V54a6 6 0 0 1-6 6H15a6 6 0 0 1-6-6V14a6 6 0 0 1 6-6z"/></clipPath></defs>
      <path class="body" d="M15 8H37l16 16V54a6 6 0 0 1-6 6H15a6 6 0 0 1-6-6V14a6 6 0 0 1 6-6z" fill="${opts.color || "#ab9ff2"}"/>
      <g class="paint"></g>
      <path class="corner" d="M37 8v10a6 6 0 0 0 6 6h10z" fill="${opts.corner || "#8a7be3"}"/>
      <circle class="cheek" cx="17.5" cy="44" r="3.3" fill="#ff9f88"/><circle class="cheek" cx="44.5" cy="44" r="3.3" fill="#ff9f88"/>
      <g class="face"><g class="eyes">${eyes}</g><g class="mouths">${mouths}</g></g>
    </g></svg>`;
  parent.appendChild(el);
  const svg = el.querySelector("svg");
  const clipId = svg.querySelector("clipPath").id;
  svg.querySelector(".paint").setAttribute("clip-path", `url(#${clipId})`);
  const state = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, eyes: "normal", mouth: "smile", lookX: 0, lookY: 0, opacity: 1, blink: 0, shadow: 1 };
  function set(p) {
    Object.assign(state, p);
    const s = state;
    el.style.opacity = s.opacity;
    el.style.transform = `translate(${s.x - size / 2}px, ${s.y - size * 0.92}px) rotate(${s.rot}deg) scale(${s.sx}, ${s.sy})`;
    const eye = s.blink > 0.5 ? "closed" : s.eyes;
    svg.querySelectorAll("[data-e]").forEach((g) => (g.style.display = g.dataset.e === eye ? "inline" : "none"));
    svg.querySelectorAll("[data-m]").forEach((g) => (g.style.display = g.dataset.m === s.mouth ? "inline" : "none"));
    svg.querySelector(".face").setAttribute("transform", `translate(${s.lookX} ${s.lookY})`);
    svg.querySelector(".shadow").style.opacity = s.shadow;
  }
  set({});
  return { el, svg, set, state, paint: svg.querySelector(".paint") };
}

/** 四角星 (和 App 图标同一种) */
function star(fill = "#ffd966") {
  return `<svg viewBox="-12 -12 24 24" width="100%" height="100%"><path d="M0-11C1-3 3-1 11 0 3 1 1 3 0 11-1 3-3 1-11 0-3-1-1-3 0-11z" fill="${fill}"/></svg>`;
}
/** 片尾小字标 askfolio. */
const WORDMARK = `<span style="color:#7b68e0">a</span>sk<span style="color:#e0a422">f</span>oli<span style="color:#4a90e2">o</span><span style="color:#6a5ad6">.</span>`;

/** 片尾: 从 (ox, oy) 圆形扩开一层底色, 一句话 (line, 可带 HTML) + 一行小字 (sub, 可选) + 字标. 返回 render(t) */
function makeEnd(t0, line, { sub = "", bg = "#f5f4f1", color = "#2e2c45", ox = 540, oy = 1200, mark = WORDMARK } = {}) {
  const st = document.getElementById("stage");
  st.insertAdjacentHTML("beforeend", `<div id="endbg" style="position:absolute;inset:0;background:${bg};z-index:50"></div>
    <div id="endtx" style="position:absolute;left:0;right:0;top:${sub ? 740 : 780}px;text-align:center;z-index:51;color:${color}">
      <div id="endl" style="font-weight:600;font-size:100px;letter-spacing:-0.035em;line-height:1.1">${line}</div>
      ${sub ? `<div id="ends" style="margin-top:28px;font-size:46px;opacity:.6">${sub}</div>` : ""}
      <div id="endm" style="margin-top:70px;font-weight:600;font-size:64px;letter-spacing:-0.04em">${mark}</div></div>`);
  return (t) => {
    document.getElementById("endbg").style.clipPath = `circle(${k(t, t0, t0 + 0.7, 0, 1700, "inOut")}px at ${ox}px ${oy}px)`;
    const l = document.getElementById("endl"); l.style.opacity = k(t, t0 + 0.5, t0 + 0.9, 0, 1); l.style.transform = `translateY(${k(t, t0 + 0.5, t0 + 1.0, 40, 0)}px)`;
    const s = document.getElementById("ends"); if (s) s.style.opacity = k(t, t0 + 1.0, t0 + 1.3, 0, 0.6);
    document.getElementById("endm").style.opacity = k(t, t0 + (sub ? 1.3 : 1.0), t0 + (sub ? 1.6 : 1.3), 0, 1);
  };
}
/** 每部片子的页面骨架 (样式 + 舞台), bg = 底色 */
function frame(bg) {
  document.head.insertAdjacentHTML("beforeend", `<link href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;600;800&family=Source+Code+Pro:wght@500&display=swap" rel="stylesheet">
  <style>*{box-sizing:border-box;margin:0;padding:0}body{width:1080px;height:1920px;overflow:hidden;font-family:Figtree,sans-serif;color:#2e2c45}
  #stage{position:relative;width:1080px;height:1920px;overflow:hidden;background:${bg}}.abs{position:absolute}</style>`);
}

/** agent 机器人 (定稿形象, 不画嘴): 眼睛 normal / scan / think / happy / x / sleep / heart. 用法和 makeFolio 一样 */
function makeRobot(parent, size) {
  const el = document.createElement("div");
  el.style.cssText = `position:absolute;left:0;top:0;width:${size}px;height:${size}px;transform-origin:50% 92%`;
  el.innerHTML = `<svg viewBox="-20 -10 230 240" width="${size}" height="${size}" style="overflow:visible">
    <ellipse class="shadow" cx="95" cy="226" rx="70" ry="9" fill="rgba(46,44,69,.16)"/>
    <rect x="-8" y="96" width="18" height="56" rx="8" fill="#2e2c45"/><rect x="180" y="96" width="18" height="56" rx="8" fill="#2e2c45"/>
    <line x1="94" y1="30" x2="94" y2="6" stroke="#1d1b26" stroke-width="7" stroke-linecap="round"/><rect class="ant" x="84" y="-6" width="20" height="16" rx="5" fill="#ffd966"/>
    <path d="M28 30H136l44 44V196a18 18 0 0 1-18 18H28a18 18 0 0 1-18-18V48a18 18 0 0 1 18-18z" fill="#ab9ff2"/><path d="M136 30v28a16 16 0 0 0 16 16h28z" fill="#8a7be3"/>
    <rect x="28" y="92" width="134" height="60" rx="30" fill="#2e2c45"/>
    <g data-e="normal"><circle cx="74" cy="120" r="13" fill="#86dcae"/><circle cx="128" cy="120" r="13" fill="#86dcae"/><circle cx="78" cy="115" r="4" fill="#d6fbe7"/><circle cx="132" cy="115" r="4" fill="#d6fbe7"/></g>
    <g data-e="scan"><rect class="bar" x="44" y="115" width="102" height="10" rx="5" fill="#86dcae"/></g>
    <g data-e="think"><text x="70" y="135" font-family="Figtree" font-weight="700" font-size="40" fill="#86dcae" text-anchor="middle">?</text><circle cx="126" cy="120" r="13" fill="#86dcae"/></g>
    <g data-e="happy"><path d="M58 128q16-18 32 0M112 128q16-18 32 0" fill="none" stroke="#86dcae" stroke-width="9" stroke-linecap="round"/></g>
    <g data-e="x"><path d="M64 110l20 20M84 110l-20 20M118 110l20 20M138 110l-20 20" stroke="#ff8b7a" stroke-width="7" stroke-linecap="round"/></g>
    <g data-e="sleep"><path d="M60 122h28M114 122h28" stroke="#86dcae" stroke-width="7" stroke-linecap="round"/></g>
    <g data-e="heart"><path d="M74 132s-14-8-14-17a7 7 0 0 1 14-3 7 7 0 0 1 14 3c0 9-14 17-14 17zM128 132s-14-8-14-17a7 7 0 0 1 14-3 7 7 0 0 1 14 3c0 9-14 17-14 17z" fill="#ff8b7a"/></g>
    <circle cx="40" cy="182" r="9" fill="#ffab95"/><circle cx="150" cy="182" r="9" fill="#ffab95"/>
  </svg>`;
  parent.appendChild(el);
  const svg = el.querySelector("svg");
  const s = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, eyes: "normal", opacity: 1, shadow: 1, t: 0 };
  function set(p) {
    Object.assign(s, p);
    el.style.opacity = s.opacity;
    el.style.transform = `translate(${s.x - size / 2}px, ${s.y - size * 0.92}px) rotate(${s.rot}deg) scale(${s.sx}, ${s.sy})`;
    svg.querySelectorAll("[data-e]").forEach((g) => (g.style.display = g.dataset.e === s.eyes ? "inline" : "none"));
    const w = 40 + 62 * (0.5 + 0.5 * Math.sin(s.t * 9)); const bar = svg.querySelector(".bar"); bar.setAttribute("width", w); bar.setAttribute("x", 95 - w / 2);
    svg.querySelector(".ant").setAttribute("fill", (s.eyes === "scan" || s.eyes === "think") && Math.floor(s.t * 5) % 2 ? "#fff0b8" : "#ffd966");
    svg.querySelector(".shadow").style.opacity = s.shadow;
  }
  set({});
  return { el, svg, set, state: s };
}
/** 一本书 (侧面看): 颜色、宽、高 */
const bookHTML = (c, w, h) => `<div style="width:${w}px;height:${h}px;border-radius:${Math.min(16, h / 4)}px;background:${c};box-shadow:inset 0 -${h * 0.12}px 0 rgba(0,0,0,.08);position:relative"><div style="position:absolute;left:${w * 0.1}px;right:${w * 0.1}px;top:${h / 2 - h * 0.08}px;height:${h * 0.16}px;border-radius:${h}px;background:rgba(255,255,255,.55)"></div></div>`;
/** 一张白卡片 (闪卡 / 便签), 里面一行字 */
const cardHTML = (txt, w = 300, h = 190, bg = "#fff", fs = 36) => `<div style="width:${w}px;height:${h}px;border-radius:24px;background:${bg};box-shadow:0 14px 34px rgba(46,44,69,.18);display:flex;align-items:center;justify-content:center;text-align:center;padding:16px;font-weight:600;font-size:${fs}px;line-height:1.15;color:#2e2c45">${txt}</div>`;
/** 放一个绝对定位的元素, 返回它; 之后用 pos(el, x, y, rot, s, op) 摆放 (x, y 是中心) */
function addEl(html, w, h, parent = document.getElementById("stage")) {
  const d = document.createElement("div"); d.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${h}px`; d.innerHTML = html; d.dataset.w = w; d.dataset.h = h; parent.appendChild(d); return d;
}
function pos(el, x, y, rot = 0, s = 1, op = 1) { el.style.opacity = op; el.style.transform = `translate(${x - el.dataset.w / 2}px, ${y - el.dataset.h / 2}px) rotate(${rot}deg) scale(${s})`; }
/** 一圈炸开的星星: 先 sparks(n) 建好, 再每帧 burst(els, t, t0, x, y, r) */
function sparks(n, cols = ["#ffd966", "#fff", "#ff9f88", "#86dcae"], size = 60) { return Array.from({ length: n }, (_, i) => addEl(star(cols[i % cols.length]), size, size)); }
function burst(els, t, t0, x, y, r = 300, d = 1.0) {
  els.forEach((el, i) => { const q = clamp((t - t0 - i * 0.02) / d, 0, 1), a = (i / els.length) * Math.PI * 2;
    pos(el, x + Math.cos(a) * r * E.out(q), y + Math.sin(a) * r * E.out(q), q * 180, 1 - q * 0.4, q > 0 && q < 1 ? 1 - q : 0); });
}
/** 跳: t 在 [a, a+d] 之间返回抛物线高度 */
const hopY = (t, a, h, d = 0.5) => (t > a && t < a + d ? Math.sin(((t - a) / d) * Math.PI) * h : 0);

/** 把舞台上已有的东西 (片尾除外) 放进一层, 以 (ox, oy) 为中心放大 s 倍. 在所有元素都建好之后调用 */
function zoomScene(s, ox, oy) {
  const st = document.getElementById("stage");
  const wrap = document.createElement("div"); wrap.style.cssText = `position:absolute;inset:0;transform-origin:${ox}px ${oy}px;transform:scale(${s})`;
  [...st.children].filter((c) => c.id !== "endbg" && c.id !== "endtx").forEach((c) => wrap.appendChild(c));
  st.insertBefore(wrap, st.firstChild);
}

/** 价签: 一根绳 + 一张圆角牌子; old 是划掉的原价 (可选) */
const tagHTML = (price, old = "", bg = "#fff", color = "#e85a45") => `<svg viewBox="0 0 300 260" width="300" height="260" style="overflow:visible"><path d="M150 0V60" stroke="#2e2c45" stroke-width="5"/>
  <rect x="20" y="60" width="260" height="190" rx="34" fill="${bg}" stroke="#2e2c45" stroke-width="6"/><circle cx="150" cy="88" r="12" fill="#ddd4fc" stroke="#2e2c45" stroke-width="5"/>
  ${old ? `<text x="150" y="150" text-anchor="middle" font-family="Figtree" font-weight="600" font-size="44" fill="#a3a0aa">${old}</text><path d="M85 135L215 135" stroke="#e85a45" stroke-width="7" stroke-linecap="round"/>` : ""}
  <text x="150" y="${old ? 222 : 190}" text-anchor="middle" font-family="Figtree" font-weight="800" font-size="${old ? 76 : 86}" fill="${color}">${price}</text></svg>`;
/** 顶部大标题 (两行: 标题 + 小字), 在 [a, b] 之间显示. 返回 render(t) */
function makeTitle(a, b, line, sub = "", top = 230, color = "#2e2c45") {
  const d = document.createElement("div");
  d.style.cssText = `position:absolute;left:60px;right:60px;top:${top}px;text-align:center;color:${color};z-index:40`;
  d.innerHTML = `<div style="font-weight:700;font-size:92px;letter-spacing:-0.035em;line-height:1.05">${line}</div>${sub ? `<div style="margin-top:22px;font-size:44px;opacity:.65">${sub}</div>` : ""}`;
  document.getElementById("stage").appendChild(d);
  return (t) => { const o = Math.min(k(t, a, a + 0.4, 0, 1), k(t, b - 0.3, b, 1, 0)); d.style.opacity = o; d.style.transform = `translateY(${k(t, a, a + 0.5, 40, 0)}px)`; };
}

/** 圣诞帽: 先 addEl(hatHTML(), 200, 170) 建好, 每帧用 hatOn(hat, 角色.state, 角色大小, 是不是机器人) 戴到头上 */
const hatHTML = () => `<svg viewBox="0 0 200 170" width="200" height="170" style="overflow:visible"><path d="M20 130Q60 10 150 30q30 10 30 60" fill="#e85a45"/><circle cx="182" cy="100" r="20" fill="#fff"/><rect x="0" y="118" width="190" height="44" rx="22" fill="#fff"/></svg>`;
function hatOn(hat, s, size, robot = false, show = true) {
  const top = s.y - size * 0.92 + size * (robot ? -0.02 : 0.1);
  const r = ((s.rot || 0) * Math.PI) / 180, dy = s.y - top;
  const x = s.x + Math.sin(r) * dy * 0.9 - size * 0.04, y = s.y - Math.cos(r) * dy * 0.9 * (s.sy || 1);
  pos(hat, x, y, (s.rot || 0) - 8, size / 300, show && (s.opacity ?? 1) > 0.5 ? 1 : 0);
}
/** 飘雪: snow(n) 建好, 每帧 snowFall(els, t) */
function snow(n) { return Array.from({ length: n }, (_, i) => addEl(`<div style="width:${10 + (i % 3) * 6}px;height:${10 + (i % 3) * 6}px;border-radius:50%;background:#fff"></div>`, 20, 20)); }
function snowFall(els, t, area = [0, 1080, -40, 1960]) { els.forEach((f, i) => pos(f, area[0] + ((i * 137 + Math.sin(t + i) * 40) % (area[1] - area[0])), area[2] + ((t * (90 + (i % 4) * 25) + i * 97) % (area[3] - area[2])), 0, 1, 0.9)); }
