// 全对通关彩蛋的场景 (build.cjs 用): render(name, t) -> 一帧 SVG, t ∈ [0,1) 是循环进度. Folio 和网页插画 (parts.tsx) 同一个形象
const TAU = Math.PI * 2;
const R = Math.PI / 180;
const C = {
  lilac: "#ab9ff2", deep: "#8a7be3", butter: "#ffd966", peach: "#ffb39a", coral: "#ff8466",
  mint: "#86dcae", mintDeep: "#5fc394", sky: "#94c3f5", skyDeep: "#6aa8ea", ink: "#1d1b26",
  paper: "#ffffff", sand: "#fbe5b2", sandDeep: "#f3d494",
};
const f = (n) => +n.toFixed(2);
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lerp = (a, b, k) => a + (b - a) * k;

// 软软的「面条」手脚: 起点 -> 第一段角度/长度 -> 第二段角度/长度
function limb(x0, y0, a1, l1, a2, l2, w = 4.2, color = C.ink) {
  const ex = x0 + l1 * Math.cos(a1 * R), ey = y0 + l1 * Math.sin(a1 * R);
  const hx = ex + l2 * Math.cos(a2 * R), hy = ey + l2 * Math.sin(a2 * R);
  return { svg: `<path d="M${f(x0)} ${f(y0)} Q${f(ex)} ${f(ey)} ${f(hx)} ${f(hy)}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`, hx, hy };
}
function foot(x, y, rot = 0, rx = 4.2, ry = 2.6) {
  return `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${rx}" ry="${ry}" transform="rotate(${f(rot)} ${f(x)} ${f(y)})" fill="${C.ink}"/>`;
}
function star(x, y, r, color = C.butter, op = 1) {
  const k = r * 0.28;
  return `<path d="M${f(x)} ${f(y - r)} Q${f(x + k)} ${f(y - k)} ${f(x + r)} ${f(y)} Q${f(x + k)} ${f(y + k)} ${f(x)} ${f(y + r)} Q${f(x - k)} ${f(y + k)} ${f(x - r)} ${f(y)} Q${f(x - k)} ${f(y - k)} ${f(x)} ${f(y - r)}Z" fill="${color}" opacity="${f(op)}"/>`;
}
function heart(x, y, s, color, op) {
  return `<path transform="translate(${f(x)} ${f(y)}) scale(${f(s)})" d="M0 3C-6-2-5-8 0-5C5-8 6-2 0 3Z" fill="${color}" opacity="${f(op)}"/>`;
}

let uid = 0;
/** 竖版 (手机整屏) 渲染时为 true: 场景可以把背景画得更大 (横版只看得到 0..400 × 0..300, 多画的部分被裁掉) */
let TALL = false;
// Folio 本体 (和 parts.tsx 同一个形象). 局部坐标: 身体 x 8..76, y 4..92; (42, ay) 落在 (x, y)
function folio(o) {
  const { x, y, s = 1, rot = 0, sx = 1, sy = 1, ay = 92, mood = "happy", shades = false, shine = -1, back = "", front = "", top = "" } = o;
  const id = `lens${uid++}`;
  let eyes = "";
  if (shades) {
    eyes = `<clipPath id="${id}"><rect x="22.5" y="42.5" width="18" height="12" rx="5"/><rect x="43.5" y="42.5" width="18" height="12" rx="5"/></clipPath>
      <path d="M22 46.5 9 44.5M62 46.5 75 44.5M40 46H44" stroke="${C.ink}" stroke-width="2.4" stroke-linecap="round" fill="none"/>
      <rect x="22.5" y="42.5" width="18" height="12" rx="5" fill="${C.ink}"/><rect x="43.5" y="42.5" width="18" height="12" rx="5" fill="${C.ink}"/>
      <g clip-path="url(#${id})">
        <path d="M25 52 31 44M46 52 52 44" stroke="#fff" stroke-opacity=".35" stroke-width="2.2" stroke-linecap="round"/>
        ${shine >= 0 ? `<rect x="${f(lerp(10, 70, shine))}" y="36" width="7" height="26" fill="#fff" opacity=".75" transform="rotate(25 ${f(lerp(13, 73, shine))} 48)"/>` : ""}
      </g>`;
  } else if (mood === "bliss") {
    eyes = `<path d="M28 50.5Q32 45 36 50.5M48 50.5Q52 45 56 50.5" fill="none" stroke="${C.ink}" stroke-width="2.8" stroke-linecap="round"/>`;
  } else {
    eyes = [32, 52].map((cx) => `<ellipse cx="${cx}" cy="49" rx="3.8" ry="${mood === "grin" ? 5.6 : 5}" fill="${C.ink}"/><circle cx="${cx + 1.3}" cy="46.8" r="1.3" fill="#fff"/>`).join("");
  }
  let mouth;
  if (mood === "grin") {
    mouth = `<path d="M35 59Q42 72 49 59Z" fill="${C.ink}" stroke="${C.ink}" stroke-width="2" stroke-linejoin="round"/><ellipse cx="42" cy="64.3" rx="3.2" ry="1.7" fill="${C.coral}"/>`;
  } else if (mood === "lick") {
    mouth = `<path d="M36 59Q42 66 48 59" fill="${C.ink}" stroke="${C.ink}" stroke-width="2.4" stroke-linejoin="round"/><path d="M42 61Q50 60 52 66Q49 70 44 66Z" fill="${C.coral}"/>`;
  } else if (mood === "oo") {
    mouth = `<ellipse cx="43" cy="62" rx="2.6" ry="3" fill="${C.ink}"/>`;
  } else {
    mouth = `<path d="M36 60Q42 66 48 60" fill="none" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>`;
  }
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${f(s * sx)} ${f(s * sy)}) translate(-42 -${ay})">
    ${back}
    <path d="M16 4H54L76 26V84Q76 92 68 92H16Q8 92 8 84V12Q8 4 16 4Z" fill="${C.lilac}"/>
    <path d="M54 4V18Q54 26 62 26H76Z" fill="${C.deep}"/>
    <circle cx="23" cy="60" r="4.5" fill="${C.peach}"/><circle cx="61" cy="60" r="4.5" fill="${C.peach}"/>
    ${eyes}${mouth}${front}${top}
  </g>`;
}

// ───────────────────────── A. 草裙舞 Aloha ─────────────────────────
function palm(bx, by, tx, ty, sway, scale = 1, flip = 1, leaf = [C.mint, C.mintDeep]) {
  const leaves = [-150, -115, -70, -30, 5].map((a, i) => {
    const ang = (a + sway * (i % 2 ? 1 : 0.6)) * R;
    const L = (52 + (i % 2) * 8) * scale;
    const ex = tx + flip * L * Math.cos(ang), ey = ty + L * Math.sin(ang) + 22 * scale;
    const mx = tx + flip * L * 0.5 * Math.cos(ang), my = ty + L * 0.5 * Math.sin(ang) - 10 * scale;
    return `<path d="M${f(tx)} ${f(ty)} Q${f(mx)} ${f(my - 8 * scale)} ${f(ex)} ${f(ey)} Q${f(mx)} ${f(my + 6 * scale)} ${f(tx)} ${f(ty)}Z" fill="${leaf[i % 2]}"/>`;
  }).join("");
  return `<path d="M${bx} ${by} Q${f((bx + tx) / 2 + flip * -18 * scale)} ${f((by + ty) / 2)} ${tx} ${ty}" fill="none" stroke="#d9a074" stroke-width="${f(11 * scale)}" stroke-linecap="round"/>
    <path d="M${bx} ${by} Q${f((bx + tx) / 2 + flip * -18 * scale)} ${f((by + ty) / 2)} ${tx} ${ty}" fill="none" stroke="#c48a5e" stroke-width="${f(11 * scale)}" stroke-dasharray="3 9"/>
    ${leaves}
    <circle cx="${f(tx - 5 * scale)}" cy="${f(ty + 6 * scale)}" r="${f(5 * scale)}" fill="#a9744d"/><circle cx="${f(tx + 5 * scale)}" cy="${f(ty + 7 * scale)}" r="${f(5 * scale)}" fill="#a9744d"/>`;
}
function note(x, y, op, color) {
  return `<g opacity="${f(op)}" transform="translate(${f(x)} ${f(y)})"><ellipse cx="0" cy="0" rx="5" ry="4" transform="rotate(-20)" fill="${color}"/><path d="M4 -1V-18Q10 -15 11 -9" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round"/></g>`;
}
// 波浪胳膊: 从肩膀往外, 一道波沿着手臂往手指尖跑 (肩膀那头不动, 越往外摆得越大)
function waveArm(x0, y0, ang, len, ph, side) {
  const dx = Math.cos(ang * R), dy = Math.sin(ang * R), nx = -dy, ny = dx;
  let d = "";
  for (let i = 0; i <= 24; i++) {
    const u = i / 24, sL = u * len;
    const off = 7 * Math.sin(u * TAU * 1.3 - ph * 2) * Math.min(1, u * 2.2) * side;
    const x = x0 + dx * sL + nx * off, y = y0 + dy * sL + ny * off;
    d += `${i ? "L" : "M"}${f(x)} ${f(y)}`;
  }
  return `<path d="${d}" fill="none" stroke="${C.ink}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>`;
}
// 背景: 清新白天 (2026-11-25 定; 试过薰衣草黄昏和夜晚篝火, 见 docs/product/design-log.md)
function hulaBg(t) {
  const ph = TAU * t;
  const shimmer = (col, op) => [0, 1, 2].map((i) => `<path d="M${f(((i * 140 + t * 140) % 420) - 30)} ${206 + i * 10}h${36 - i * 6}" stroke="${col}" stroke-opacity="${op}" stroke-width="3" stroke-linecap="round"/>`).join("");
  const cloud = (x, y, k) => `<path transform="translate(${f(x)} ${y}) scale(${k})" d="M0 20q4-16 22-10q8-16 28-6q18-4 18 16Z" fill="#fff"/>`;
  return {
    sky: `<defs><linearGradient id="skyA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9e0ff"/><stop offset="1" stop-color="#eaf8ff"/></linearGradient></defs>
      <rect width="400" height="300" fill="url(#skyA)"/>
      <circle cx="318" cy="64" r="40" fill="#fff6cf" opacity=".6"/><circle cx="318" cy="64" r="26" fill="${C.butter}"/>
      ${cloud(40 + 6 * Math.sin(ph), 54, 1)}${cloud(196 + 6 * Math.sin(ph + 2), 30, 0.75)}
      <rect y="194" width="400" height="44" fill="#86d6d2"/><rect y="194" width="400" height="10" fill="#a9e6e1"/>
      ${shimmer("#fff", 0.8)}
      <path d="M0 236Q100 226 200 234T400 232V300H0Z" fill="#fdecc6"/>`,
    leaf: [C.mint, C.mintDeep], note: [C.deep, C.coral, C.skyDeep], sparkle: C.paper,
  };
}
function hula(t) {
  const ph = TAU * 2 * t, p = Math.sin(ph), c = Math.cos(ph);
  const B = hulaBg(t);
  // 草裙: 身体往一边扭, 草裙晚半拍往另一边甩
  const blades = Array.from({ length: 13 }, (_, i) => {
    const bx = 12 + i * 5, dx = -9 * Math.sin(ph - 0.8) * (0.7 + 0.3 * Math.abs(i - 6) / 6);
    return `<path d="M${bx} 86Q${f(bx + dx * 0.3)} 97 ${f(bx + dx)} ${108 + (i % 2) * 2}" stroke="${i % 2 ? C.mintDeep : C.mint}" stroke-width="5.2" stroke-linecap="round" fill="none"/>`;
  }).join("");
  const lei = Array.from({ length: 9 }, (_, i) => {
    const lx = 14 + i * 7, ly = 69 + 7 * Math.sin((Math.PI * (lx - 14)) / 56);
    const col = [C.coral, C.butter, C.paper, C.peach][i % 4];
    return `<circle cx="${lx}" cy="${f(ly)}" r="4.6" fill="${col}"/><circle cx="${lx}" cy="${f(ly)}" r="1.5" fill="${col === C.butter ? C.coral : C.butter}"/>`;
  }).join("");
  const kL = 4 * Math.max(0, p), kR = 4 * Math.max(0, -p);
  const legs = limb(33, 100, 100 - kL * 3, 8, 90, 7).svg + limb(51, 100, 80 + kR * 3, 8, 90, 7).svg + foot(31, 115 - kL, 0) + foot(53, 115 - kR, 0);
  // 短短的小胳膊: 两只一起往一边摆, 手腕轻轻一翻 (草裙舞的手势)
  const armL = limb(10, 66, 196 - 26 * p, 9, 196 - 26 * p - 40 - 20 * c, 8, 4.6);
  const armR = limb(74, 66, -16 - 26 * p, 9, -16 - 26 * p + 40 + 20 * c, 8, 4.6);
  const flower = `<g transform="translate(17 7) rotate(${f(10 * p)})">${[0, 72, 144, 216, 288].map((a) => `<circle cx="${f(5 * Math.cos(a * R))}" cy="${f(5 * Math.sin(a * R))}" r="4.6" fill="${C.coral}"/>`).join("")}<circle r="2.6" fill="${C.butter}"/></g>`;
  const notes = [0, 1 / 3, 2 / 3].map((o, i) => {
    const k = (t + o) % 1;
    return note(290 + 10 * Math.sin(TAU * (k * 1.5 + i)), 190 - 110 * k, Math.sin(Math.PI * k), B.note[i]);
  }).join("");
  const sparkle = [0, 0.5].map((o, i) => { const k = (t * 2 + o) % 1; return star(i ? 315 : 92, i ? 150 : 140, 7 * Math.sin(Math.PI * k), B.sparkle, 0.9); }).join("");
  return `${B.sky}
    ${palm(58, 268, 88, 112, 4 * Math.sin(TAU * t), 1, 1, B.leaf)}
    ${palm(352, 262, 330, 150, 4 * Math.sin(TAU * t + 1), 0.72, -1, B.leaf)}
    ${notes}${sparkle}
    <ellipse cx="${f(200 + 4 * p)}" cy="270" rx="48" ry="6" fill="${C.ink}" opacity=".12"/>
    ${folio({ x: 200 + 7 * p, y: 270, s: 1.28, rot: 7 * p, ay: 117, mood: "bliss", back: armL.svg + armR.svg + legs, front: lei + `<rect x="8" y="80" width="68" height="8" rx="4" fill="${C.butter}"/>` + blades, top: flower })}`;
}

// ───────────────────────── B. 海滩躺椅 Beach chill ─────────────────────────
function beach(t) {
  // 一个循环: 0-0.25 放下汽水晃脚, 0.25-0.4 举起, 0.4-0.65 吸, 0.65-0.8 放下
  const up = ease((t - 0.22) / 0.16) * (1 - ease((t - 0.66) / 0.16));
  const bob = Math.sin(TAU * 3 * t);
  const sun = `<g transform="rotate(${f(30 * t)} 336 58)">${Array.from({ length: 12 }, (_, i) => `<path d="M336 22V12" transform="rotate(${i * 30} 336 58)" stroke="${C.butter}" stroke-width="5" stroke-linecap="round"/>`).join("")}</g><circle cx="336" cy="58" r="26" fill="${C.butter}"/>`;
  const umbAng = -14 + 1.5 * Math.sin(TAU * t);
  const wedges = Array.from({ length: 6 }, (_, k) => {
    const a0 = (180 + k * 30) * R, a1 = (180 + (k + 1) * 30) * R;
    const p = (a) => `${f(95 * Math.cos(a))} ${f(44 * Math.sin(a))}`;
    return `<path d="M0 0L${p(a0)}A95 44 0 0 1 ${p(a1)}Z" fill="${k % 2 ? C.paper : C.coral}"/>`;
  }).join("");
  const umbrella = `<g transform="translate(118 96) rotate(${f(umbAng + 26)})"><path d="M0 -40V170" stroke="#d9cbb3" stroke-width="5" stroke-linecap="round"/><g transform="translate(0 -38)">${wedges}<path d="M-95 0Q-79 10 -63 0Q-47 10 -31 0Q-15 10 0 0Q15 10 31 0Q47 10 63 0Q79 10 95 0" fill="${C.coral}" opacity=".0"/></g><circle cx="0" cy="-84" r="5" fill="${C.coral}"/></g>`;
  // 躺椅
  const chair = `<path d="M168 238 132 166" stroke="#e7a96b" stroke-width="5" stroke-linecap="round"/>
    <path d="M150 248 300 248" stroke="#e7a96b" stroke-width="5" stroke-linecap="round"/>
    <path d="M160 248 140 270M290 248 304 270M190 248 210 270" stroke="#e7a96b" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M136 168 L172 238 L298 238 L298 228 L176 228 L146 162Z" fill="${C.sky}"/>
    <path d="M140 165 L156 196 M150 162 L163 190" stroke="#fff" stroke-width="4" opacity=".7"/>
    <path d="M200 228V238M230 228V238M260 228V238" stroke="#fff" stroke-width="5" opacity=".7"/>`;
  // Folio 半躺: 身体向后仰
  const ROT = -27, S = 1.12;
  const cr = Math.cos(ROT * R), sr = Math.sin(ROT * R);
  const X = 174 + 34 * S * cr, Y = 234 + 34 * S * sr; // 左下角坐在椅子折角上
  const W = (lx, ly) => [X + (lx - 42) * S * cr - (ly - 92) * S * sr, Y + (lx - 42) * S * sr + (ly - 92) * S * cr];
  const hand = { x: lerp(54, 47, up), y: lerp(84, 66, up) };
  const canRot = lerp(-10, 18, up);
  const can = `<g transform="translate(${f(hand.x)} ${f(hand.y)}) rotate(${f(canRot)})">
      <path d="M2 -16 L-4 -30" stroke="${C.paper}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M2 -16 L-4 -30" stroke="${C.coral}" stroke-width="2.6" stroke-dasharray="2 3" stroke-linecap="round"/>
      <rect x="-6" y="-16" width="13" height="22" rx="3" fill="${C.coral}"/><rect x="-6" y="-9" width="13" height="6" fill="${C.paper}"/>
      <rect x="-5" y="-17.5" width="11" height="3" rx="1.5" fill="#e8e3f2"/></g>`;
  const armR = `<path d="M74 68Q${f(lerp(80, 84, up))} ${f(lerp(92, 80, up))} ${f(hand.x + 4)} ${f(hand.y + 2)}" fill="none" stroke="${C.ink}" stroke-width="4.2" stroke-linecap="round"/>`;
  const armL = `<path d="M10 62Q-10 34 14 10" fill="none" stroke="${C.ink}" stroke-width="4.2" stroke-linecap="round"/>`;
  // 跷二郎腿: 世界坐标里画
  const [hx0, hy0] = W(50, 88); const hx = f(hx0), hy = f(hy0);
  const legLow = `<path d="M${hx} ${hy} Q${hx + 34} ${hy - 3} ${hx + 62} ${hy - 4}" fill="none" stroke="${C.ink}" stroke-width="4.6" stroke-linecap="round"/>${foot(hx + 64, hy - 7, -70, 4.6, 2.8)}`;
  const fa = 8 * bob;
  const fx = hx + 60 + 3 * bob, fy = hy - 22 + 5 * bob;
  const legTop = `<path d="M${hx - 2} ${hy - 3} Q${hx + 30} ${hy - 30} ${f(fx)} ${f(fy)}" fill="none" stroke="${C.ink}" stroke-width="4.6" stroke-linecap="round"/>
    ${foot(fx + 1, fy - 3, -70 + fa, 4.6, 2.8)}
    <g transform="rotate(${f(fa * 1.8)} ${f(fx + 1)} ${f(fy)})"><rect x="${f(fx - 1)}" y="${f(fy - 2)}" width="5" height="14" rx="2.5" fill="${C.mint}" transform="rotate(-20 ${f(fx)} ${f(fy)})"/></g>`;
  const hearts = [0, 0.12].map((o, i) => { const k = (t - 0.5 - o) / 0.35; return k > 0 && k < 1 ? heart(X - 30 + 8 * i + 6 * Math.sin(k * 6), Y - 110 - 40 * k, 1.5 - i * 0.3, C.coral, Math.sin(Math.PI * k)) : ""; }).join("");
  const shine = t > 0.78 && t < 0.98 ? (t - 0.78) / 0.2 : -1;
  // 小螃蟹
  const cx = 336 + 8 * Math.sin(TAU * 2 * t), clap = 12 * Math.abs(Math.sin(TAU * 3 * t));
  const crab = `<g transform="translate(${f(cx)} 272)">
      ${[-1, 1].map((sd) => `<path d="M${sd * 9} 2l${sd * 7} 6M${sd * 11} -1l${sd * 9} 4" stroke="${C.coral}" stroke-width="2.4" stroke-linecap="round"/>`).join("")}
      ${[-1, 1].map((sd) => `<g transform="translate(${sd * 15} -10) rotate(${f(sd * (clap - 6))})"><path d="M0 8 ${sd * 2} 0" stroke="${C.coral}" stroke-width="2.6"/><circle cx="${sd * 2}" cy="-3" r="5" fill="${C.coral}"/><path d="M${sd * 2} -3l${sd * 4} -4" stroke="${C.sand}" stroke-width="2"/></g>`).join("")}
      <ellipse rx="13" ry="8.5" fill="${C.coral}"/>
      <path d="M-4 -7V-13M4 -7V-13" stroke="${C.coral}" stroke-width="2"/><circle cx="-4" cy="-14" r="2.6" fill="${C.ink}"/><circle cx="4" cy="-14" r="2.6" fill="${C.ink}"/>
      <path d="M-3 1Q0 4 3 1" stroke="${C.ink}" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>`;
  return `<defs><linearGradient id="skyB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfdefc"/><stop offset="1" stop-color="#e9f4ff"/></linearGradient></defs>
    <rect width="400" height="300" fill="url(#skyB)"/>
    ${sun}
    <path d="M30 70q8-14 22-6q10-12 24 0q12 0 10 10H30z" fill="#fff" transform="translate(0 ${f(2 * Math.sin(TAU * t))})"/>
    <rect y="170" width="400" height="40" fill="${C.sky}"/>
    ${[0, 1].map((i) => `<path d="M0 ${182 + i * 14}${Array.from({ length: 11 }, (_, k) => `q10 ${i ? 4 : -4} 20 0 t20 0`).join("")}" transform="translate(${f(-40 * ((t * (i ? -1 : 1) + 1) % 1))} 0)" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.4"/>`).join("")}
    <path d="M0 206Q120 198 220 206T400 202V300H0Z" fill="${C.sand}"/>
    <ellipse cx="190" cy="274" rx="110" ry="9" fill="${C.ink}" opacity=".08"/>
    ${umbrella}${chair}
    ${folio({ x: X, y: Y, s: S, rot: ROT, mood: up > 0.6 ? "oo" : "happy", shades: true, shine, back: armL, front: armR + can })}
    ${legLow}${legTop}${hearts}${crab}`;
}

// ───────────────────────── D. 迪斯科 Disco ─────────────────────────
function disco(t) {
  const beats = 6, b = t * beats, bi = Math.floor(b), bf = b - bi;
  const hop = Math.abs(Math.sin(Math.PI * b));
  const pose = ease(Math.abs(((b / 2) % 2) - 1) * 1.6 - 0.3); // 两拍换一次: 指天 / 指地
  const ball = { x: 200, y: 44 };
  const beams = [C.lilac, C.butter, C.sky, C.peach].map((col, i) => {
    const a = (90 + (i - 1.5) * 38 + 22 * Math.sin(TAU * t + i)) * R;
    const L = 360, w = 0.13;
    const p1 = [ball.x + L * Math.cos(a - w), ball.y + L * Math.sin(a - w)], p2 = [ball.x + L * Math.cos(a + w), ball.y + L * Math.sin(a + w)];
    return `<path d="M${ball.x} ${ball.y}L${f(p1[0])} ${f(p1[1])}L${f(p2[0])} ${f(p2[1])}Z" fill="${col}" opacity=".16"/>`;
  }).join("");
  const off = (t * 4 * 8) % 8;
  const facets = Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => {
    const x = ball.x - 30 + c * 8 + off - 4 * (r % 2), y = ball.y - 24 + r * 6;
    const lit = (r * 3 + c + bi) % 5 === 0;
    return `<rect x="${f(x)}" y="${y}" width="6.5" height="5" fill="${lit ? "#fff" : (r + c) % 2 ? "#cfc8ea" : "#b4abdc"}"/>`;
  }).join("")).join("");
  const floorCols = [C.lilac, C.butter, C.sky, C.peach];
  const tiles = Array.from({ length: TALL ? 7 : 2 }, (_, r) => Array.from({ length: 9 }, (_, c) => {
    const y0 = 228 + r * 34, h = 34, w = 400 / 8;
    const x0 = c * w - 25 + (r ? -12 : 0);
    const on = (c + r + bi) % 3 === 0;
    return `<rect x="${f(x0 + 2)}" y="${y0 + 2}" width="${f(w - 4)}" height="${h - 4}" rx="4" fill="${floorCols[(c + r * 2) % 4]}" opacity="${on ? 0.95 : 0.22}"/>`;
  }).join("")).join("");
  const confetti = Array.from({ length: TALL ? 46 : 26 }, (_, i) => {
    const x = (i * 61) % 400 + 8 * Math.sin(TAU * (t * 2) + i);
    const y = TALL ? ((((i * 97) % 600) + 600 * t) % 600) - 220 : ((((i * 97) % 300) + 600 * t) % 320) - 14;
    const col = [C.butter, C.peach, C.mint, C.sky, C.lilac, C.coral][i % 6];
    const rot = 360 * 2 * t * (i % 2 ? 1 : -1) + i * 40;
    return i % 3 ? `<rect x="-3.5" y="-2" width="7" height="4" rx="1" fill="${col}" transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)})"/>` : `<circle cx="${f(x)}" cy="${f(y)}" r="2.6" fill="${col}"/>`;
  }).join("");
  // 动作: 右手 指天 (pose=0) ↔ 斜着指地 (pose=1), 左手叉腰
  const a1 = lerp(-60, 135, pose), a2 = lerp(-75, 150, pose);
  const armR = limb(74, 64, a1, 17, a2, 15);
  const finger = `<circle cx="${f(armR.hx)}" cy="${f(armR.hy)}" r="2.8" fill="${C.ink}"/>`;
  const armL = `<path d="M10 64Q-6 68 -2 78Q2 84 12 80" fill="none" stroke="${C.ink}" stroke-width="4.2" stroke-linecap="round"/>`;
  const side = Math.sin(Math.PI * b / 2);
  const legs = limb(33, 98, 100 + 14 * side, 9, 90, 9).svg + limb(51, 98, 80 + 14 * side, 9, 90, 9).svg + foot(31 + 4 * side, 116, 0, 5) + foot(53 + 4 * side, 116, 0, 5);
  const hat = `<g transform="rotate(-14 30 6)"><path d="M18 8 L42 8 L30 -24Z" fill="${C.butter}"/><path d="M22 -2 L38 -2 M26 -13 L34 -13" stroke="${C.coral}" stroke-width="3.5"/><circle cx="30" cy="-25" r="4.5" fill="${C.coral}"/></g>`;
  const sparks = [0, 1, 2, 3].map((i) => { const k = (t * 3 + i / 4) % 1; return star([120, 284, 92, 312][i], [36, 30, 120, 112][i], 8 * Math.sin(Math.PI * k), [C.butter, C.paper, C.sky, C.peach][i]); }).join("");
  const squash = 1 - 0.07 * (1 - hop) ** 3;
  return `<defs><radialGradient id="bgD" cx=".5" cy=".2" r=".9"><stop offset="0" stop-color="#4a3c7a"/><stop offset="1" stop-color="#231d38"/></radialGradient>
      <clipPath id="ballClip"><circle cx="${ball.x}" cy="${ball.y}" r="24"/></clipPath></defs>
    ${TALL ? `<radialGradient id="bgDT" gradientUnits="userSpaceOnUse" cx="200" cy="40" r="420"><stop offset="0" stop-color="#4a3c7a"/><stop offset="1" stop-color="#231d38"/></radialGradient><rect x="-300" y="-600" width="1000" height="1500" fill="url(#bgDT)"/>` : `<rect width="400" height="300" fill="url(#bgD)"/>`}
    ${beams}
    <path d="M200 0V20" stroke="#8b82b0" stroke-width="2"/>
    <circle cx="${ball.x}" cy="${ball.y}" r="25" fill="#9e95c9"/>
    <g clip-path="url(#ballClip)">${facets}</g>
    <circle cx="${ball.x - 8}" cy="${ball.y - 9}" r="5" fill="#fff" opacity=".8"/>
    ${sparks}
    ${tiles}
    <ellipse cx="200" cy="262" rx="${f(44 - 10 * hop)}" ry="6" fill="#000" opacity=".25"/>
    ${folio({ x: 200 + 6 * side, y: 264 - 18 * hop, s: 1.1, rot: 7 * side, ay: 119, sy: squash, sx: 2 - squash, mood: "grin", shades: true, back: legs + armL + armR.svg + finger, top: hat })}
    ${confetti}`;
}


// Folio 局部坐标 -> 世界坐标 (和 folio() 用同一组参数)
function W(o, lx, ly) {
  const { x, y, s = 1, rot = 0, sx = 1, sy = 1, ay = 92 } = o;
  const cr = Math.cos(rot * R), sr = Math.sin(rot * R);
  const ux = (lx - 42) * s * sx, uy = (ly - ay) * s * sy;
  return [x + ux * cr - uy * sr, y + ux * sr + uy * cr];
}

// ───────────────────────── E. 火烈鸟游泳圈 Pool float ─────────────────────────
function pool(t) {
  const ph = TAU * t, bob = Math.sin(ph * 2), tilt = 4 * Math.sin(ph);
  const cx = 200, cy = 196 + 4 * bob;
  const ripples = [0, 0.5].map((o) => { const k = (t * 2 + o) % 1; return `<ellipse cx="${cx}" cy="${f(cy + 18)}" rx="${f(90 + 90 * k)}" ry="${f(16 + 16 * k)}" fill="none" stroke="#fff" stroke-width="2.5" opacity="${f(0.6 * (1 - k))}"/>`; }).join("");
  const caustics = Array.from({ length: 7 }, (_, i) => {
    const x = ((i * 70 + t * 70) % 490) - 40, y = 230 + (i % 3) * 22;
    return `<path d="M${f(x)} ${y}q8 -5 16 0t16 0" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2.4" stroke-linecap="round"/>`;
  }).join("");
  const o = { x: cx, y: cy + 8, s: 1.05, rot: tilt * 0.6, mood: "happy", shades: true, shine: t > 0.55 && t < 0.75 ? (t - 0.55) / 0.2 : -1 };
  // 胳膊搭在游泳圈上
  o.back = `<path d="M10 62Q-8 70 -14 84" fill="none" stroke="${C.ink}" stroke-width="4.2" stroke-linecap="round"/><path d="M74 62Q92 70 98 84" fill="none" stroke="${C.ink}" stroke-width="4.2" stroke-linecap="round"/>`;
  const ringBack = `<path d="M${cx - 92} ${f(cy + 14)}A92 30 0 0 1 ${cx + 92} ${f(cy + 14)}A64 16 0 0 0 ${cx - 64} ${f(cy + 14)}Z" fill="${C.coral}"/>`;
  const ringFront = `<path d="M${cx - 92} ${f(cy + 14)}A92 30 0 0 0 ${cx + 92} ${f(cy + 14)}L${cx + 64} ${f(cy + 14)}A64 16 0 0 1 ${cx - 64} ${f(cy + 14)}Z" fill="${C.peach}"/>
    <path d="M${cx - 80} ${f(cy + 24)}Q${cx} ${f(cy + 46)} ${cx + 80} ${f(cy + 24)}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="4" stroke-linecap="round"/>`;
  // 火烈鸟的脖子和头 (在游泳圈右边翘起来)
  const nod = 6 * Math.sin(ph * 2 + 1);
  const bird = `<g transform="translate(${cx + 78} ${f(cy + 10)}) rotate(${f(nod)})">
      <path d="M0 0Q22 -40 4 -70Q-8 -92 12 -100" fill="none" stroke="${C.peach}" stroke-width="13" stroke-linecap="round"/>
      <circle cx="14" cy="-100" r="11" fill="${C.peach}"/>
      <path d="M22 -104Q36 -100 34 -88Q30 -94 22 -95Z" fill="${C.ink}"/><path d="M22 -104Q30 -103 33 -96" fill="none" stroke="#fff" stroke-width="2"/>
      <circle cx="13" cy="-103" r="2.4" fill="${C.ink}"/></g>`;
  const drink = `<g transform="translate(${cx - 76} ${f(cy + 6)})"><path d="M-8 -20H8L4 0H-4Z" fill="#fff" opacity=".9"/><path d="M-6.5 -14H6.5L4 0H-4Z" fill="${C.butter}"/><path d="M2 -20 8 -34" stroke="${C.coral}" stroke-width="2"/><path d="M8 -34A12 12 0 0 1 -14 -30Z" fill="${C.mint}"/><circle cx="-6" cy="-21" r="3" fill="${C.coral}"/></g>`;
  const ball = (() => { const bx = 70, by = 214 + 4 * Math.sin(ph * 2 + 2), rr = 20, rot = 20 * Math.sin(ph);
    return `<g transform="translate(${bx} ${f(by)}) rotate(${f(rot)})"><circle r="${rr}" fill="#fff"/><path d="M0 -20A20 20 0 0 1 17.3 10L0 0Z" fill="${C.coral}"/><path d="M17.3 10A20 20 0 0 1 -17.3 10L0 0Z" fill="${C.sky}"/><path d="M-17.3 10A20 20 0 0 1 0 -20L0 0Z" fill="${C.butter}"/><circle r="4" fill="#fff"/></g>`; })();
  return `<rect width="400" height="300" fill="#bfe8f0"/>
    <rect width="400" height="96" fill="#e9f7f3"/>
    <path d="M0 96H400" stroke="#fff" stroke-width="10"/>
    ${Array.from({ length: 10 }, (_, i) => `<rect x="${i * 42 - 6}" y="101" width="38" height="10" rx="2" fill="#a8dfe9"/>`).join("")}
    <path d="M330 0q30 20 20 60q-14 -26 -40 -30q24 -6 20 -30z" fill="${C.mint}" opacity=".9"/><path d="M370 10q20 30 0 60q-6 -30 -30 -40q20 -4 30 -20z" fill="${C.mintDeep}" opacity=".9"/>
    <rect y="114" width="400" height="186" fill="${C.sky}"/>
    ${caustics}
    <circle cx="60" cy="48" r="22" fill="${C.butter}"/>
    ${ripples}${ball}
    <g transform="rotate(${f(tilt)} ${cx} ${f(cy + 14)})">${ringBack}${folio(o)}${ringFront}${drink}</g>${bird}`;
}

// ───────────────────────── G. 冰淇淋 Ice cream ─────────────────────────
function icecream(t) {
  const ph = TAU * 2 * t, p = Math.sin(ph);
  // 一圈里舔两下: 舔的时候甜筒凑到嘴边, 舌头伸出来; 其余时间开心地轻轻晃
  const lick = Math.max(0, Math.sin(TAU * 2 * t - 0.6)) ** 3;
  const o = { x: 236 + 2 * p, y: 262, s: 1.35, rot: 3 * p - 5 * lick, ay: 116, mood: lick > 0.3 ? "lick" : "bliss" };
  const legs = limb(34, 98, 95, 9, 90, 9).svg + limb(50, 98, 85, 9, 90, 9).svg + foot(32, 116, 0, 5) + foot(52, 116, 0, 5);
  const cone = { x: f(lerp(94, 70, lick)), y: f(lerp(90, 84, lick)) };
  const wob = 3 * Math.sin(ph + 0.8);
  const scoop = (cx, cy, r, col, drip) => `<path d="M${cx - r} ${cy}A${r} ${r} 0 1 1 ${cx + r} ${cy}Q${cx + r * 0.6} ${cy + 6} ${cx + r * 0.3} ${cy + 2 + drip}Q${cx} ${cy + 8} ${cx - r * 0.4} ${cy + 3}Q${cx - r * 0.8} ${cy + 7} ${cx - r} ${cy}Z" fill="${col}"/><ellipse cx="${cx - r * 0.35}" cy="${cy - r * 0.45}" rx="${r * 0.28}" ry="${r * 0.18}" fill="#fff" opacity=".45"/>`;
  const sprinkles = [[-6, -48, 30], [4, -52, -40], [10, -44, 70], [-2, -40, 10], [-10, -36, -60]].map(([x, y, r], i) => `<rect x="${x}" y="${y}" width="5" height="2" rx="1" fill="${[C.coral, C.sky, C.mint, C.lilac, C.paper][i]}" transform="rotate(${r} ${x} ${y})"/>`).join("");
  const coneSvg = `<g transform="translate(${cone.x} ${cone.y}) rotate(${f(-8 + wob * 0.5)})">
      <path d="M-13 0L0 38L13 0Z" fill="#e8b57f"/><path d="M-9 4 6 30M2 2 -6 26M10 6 -2 34M-12 6 4 28" stroke="#d09a62" stroke-width="1.5"/>
      ${scoop(0, -2, 15, C.mint, 6 + 2 * Math.sin(ph))}
      <g transform="rotate(${f(wob)} 0 -10)">${scoop(0, -20, 13.5, C.peach, 3)}
      <g transform="rotate(${f(wob * 1.6)} 0 -30)">${scoop(0, -36, 12, C.butter, 2)}${sprinkles}
      <circle cx="2" cy="-52" r="5" fill="${C.coral}"/><circle cx="0.5" cy="-53.5" r="1.4" fill="#fff" opacity=".6"/><path d="M3 -56Q6 -64 12 -66" stroke="${C.mintDeep}" stroke-width="1.8" fill="none"/></g></g></g>`;
  // 右手拿甜筒, 左手安安静静放在肚子上 (不扭)
  const armR = `<path d="M74 66Q88 74 ${f(+cone.x - 4)} ${f(+cone.y + 14)}" fill="none" stroke="${C.ink}" stroke-width="4.4" stroke-linecap="round"/>`;
  const armL = `<path d="M8 64Q2 78 18 80" fill="none" stroke="${C.ink}" stroke-width="4.4" stroke-linecap="round"/>`;
  // 小草帽
  const hat = `<g transform="rotate(${f(-6 + 2 * p)} 34 6)"><ellipse cx="34" cy="7" rx="27" ry="6" fill="#f3d38a"/><path d="M18 7Q19 -12 34 -12Q49 -12 50 7Z" fill="#f6dd9c"/><path d="M18.5 2Q34 6 49.5 2L50 7Q34 11 18 7Z" fill="${C.coral}"/></g>`;
  o.back = legs;
  o.front = armL + coneSvg + armR;
  o.top = hat;
  const hearts = [0, 0.5].map((off, i) => { const k = (t * 2 + off) % 1; return heart(318 + 14 * Math.sin(k * 7 + i), 150 - 70 * k, 1.6, i ? C.coral : C.peach, Math.sin(Math.PI * k)); }).join("");
  const sparkle = [0, 1, 2].map((i) => { const k = (t * 3 + i / 3) % 1; return star([170, 330, 360][i], [96, 70, 190][i], 7 * Math.sin(Math.PI * k), [C.butter, C.paper, C.butter][i]); }).join("");
  // 彩旗串
  const flags = Array.from({ length: 12 }, (_, i) => {
    const x = 6 + i * 34, y = 14 + 16 * Math.sin((Math.PI * i) / 11), sw = 4 * Math.sin(TAU * t + i * 0.7);
    return `<path d="M${x} ${f(y)}L${x + 22} ${f(y + 1)}L${f(x + 11 + sw)} ${f(y + 22)}Z" fill="${[C.lilac, C.butter, C.sky, C.mint, C.peach][i % 5]}"/>`;
  }).join("");
  // 冰淇淋小推车 (左边)
  const cart = `<g transform="translate(14 150)">
      <path d="M8 34H112" stroke="#d8cfe9" stroke-width="4"/>
      <path d="M14 34V2M106 34V2" stroke="#cfc6e2" stroke-width="4" stroke-linecap="round"/>
      <path d="M0 6Q60 -18 120 6V12H0Z" fill="${C.paper}"/>
      ${[0, 1, 2, 3, 4, 5].map((k) => `<path d="M${k * 20} 12Q${k * 20 + 10} 24 ${k * 20 + 20} 12Z" fill="${k % 2 ? C.paper : C.peach}"/><path d="M${k * 20} 12V6" stroke="${k % 2 ? C.paper : C.peach}"/>`).join("")}
      ${[0, 2, 4].map((k) => `<path d="M${k * 20} 6Q${k * 20 + 10} ${k === 2 ? -6 : -2} ${k * 20 + 20} 6V12H${k * 20}Z" fill="${C.peach}"/>`).join("")}
      <rect x="4" y="36" width="112" height="56" rx="10" fill="${C.paper}"/>
      <rect x="4" y="52" width="112" height="10" fill="${C.sky}"/><rect x="4" y="66" width="112" height="6" fill="${C.butter}"/>
      <circle cx="60" cy="48" r="0" />
      <g transform="translate(60 44)"><path d="M-6 0L0 14L6 0Z" fill="#e8b57f"/><circle cy="-2" r="6.5" fill="${C.peach}"/></g>
      <circle cx="26" cy="96" r="10" fill="${C.ink}"/><circle cx="26" cy="96" r="4" fill="#cfc6e2"/><circle cx="94" cy="96" r="10" fill="${C.ink}"/><circle cx="94" cy="96" r="4" fill="#cfc6e2"/>
      <path d="M116 50h14" stroke="#cfc6e2" stroke-width="4" stroke-linecap="round"/></g>`;
  // 蝴蝶: 绕一个小 8 字飞, 翅膀扇动
  const bx = 330 + 22 * Math.sin(TAU * t), by = 120 + 12 * Math.sin(TAU * 2 * t), flap = 0.35 + 0.65 * Math.abs(Math.sin(TAU * 6 * t));
  const butterfly = `<g transform="translate(${f(bx)} ${f(by)}) rotate(${f(10 * Math.cos(TAU * t))}) scale(1.5)">
      <g transform="scale(${f(flap)} 1)"><path d="M0 0Q-12 -14 -14 -4Q-14 4 0 0Z" fill="${C.lilac}"/><path d="M0 0Q12 -14 14 -4Q14 4 0 0Z" fill="${C.lilac}"/><path d="M0 0Q-9 10 -6 12Q0 10 0 0Z" fill="${C.peach}"/><path d="M0 0Q9 10 6 12Q0 10 0 0Z" fill="${C.peach}"/></g>
      <path d="M0 -6V7" stroke="${C.ink}" stroke-width="2.2" stroke-linecap="round"/></g>`;
  const flowers = [[22, 262, C.peach], [56, 276, C.butter], [300, 270, C.lilac], [344, 260, C.paper], [372, 280, C.peach], [150, 282, C.paper]].map(([x, y, col], i) => {
    const sw = 3 * Math.sin(TAU * t + i);
    return `<g transform="translate(${x} ${y}) rotate(${f(sw)})"><path d="M0 0V10" stroke="${C.mintDeep}" stroke-width="2"/>${[0, 72, 144, 216, 288].map((a) => `<circle cx="${f(4 * Math.cos(a * R))}" cy="${f(4 * Math.sin(a * R))}" r="3.4" fill="${col}"/>`).join("")}<circle r="2" fill="${col === C.butter ? C.coral : C.butter}"/></g>`;
  }).join("");
  return `<defs><linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe8ff"/><stop offset="1" stop-color="#fff3df"/></linearGradient></defs>
    <rect width="400" height="300" fill="url(#skyG)"/>
    <circle cx="350" cy="62" r="34" fill="#fff6cf" opacity=".6"/><circle cx="350" cy="62" r="22" fill="${C.butter}"/>
    <path transform="translate(${f(150 + 5 * Math.sin(TAU * t))} 52)" d="M0 20q4-16 22-10q8-16 28-6q18-4 18 16Z" fill="#fff"/>
    <path d="M-10 6Q200 50 410 6" fill="none" stroke="#b9acd9" stroke-width="1.5"/>${flags}
    <path d="M0 236Q120 214 240 228T400 220V300H0Z" fill="#a6e6c4"/>
    <path d="M0 250Q100 236 200 246T400 242V300H0Z" fill="${C.mint}"/>
    ${cart}
    ${sparkle}${hearts}${butterfly}
    <ellipse cx="236" cy="264" rx="50" ry="6" fill="${C.ink}" opacity=".1"/>
    ${folio(o)}
    ${flowers}`;
}

const SCENES = { hula, beach, disco, pool, icecream };
function render(name, t) {
  uid = 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="800" height="600">${SCENES[name](t)}</svg>`;
}

// ───────────────────────── 竖版 (手机整屏, 390 × 844) ─────────────────────────
// 同一个场景放大摆在中间偏下; 上面接一段天空 (留给标题, 两边放点装饰), 下面接一段地面 (留给按钮, 摆些小东西).
// k: 场景放大多少 (要让主角够大, 又不把两边的东西裁太多); top / bottom: 接上去的天空和地面的颜色 (= 场景最上 / 最下一行的颜色)
const PW = 390, PH = 844, SCENE_TOP = 250;
const shell = (x, y, col, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-7 3Q-8 -6 0 -8Q8 -6 7 3Z" fill="${col}"/><path d="M-4 2-2 -5M0 2V-6M4 2 2 -5" stroke="#fff" stroke-opacity=".6" stroke-width="1.2"/></g>`;
const starfish = (x, y, r, col, rot = 0) => `<path transform="translate(${x} ${y}) rotate(${rot})" d="${Array.from({ length: 10 }, (_, i) => { const a = (-90 + i * 36) * R, rr = i % 2 ? r * 0.45 : r; return `${i ? "L" : "M"}${f(rr * Math.cos(a))} ${f(rr * Math.sin(a))}`; }).join("")}Z" fill="${col}" stroke="${col}" stroke-width="3" stroke-linejoin="round"/>`;
const cloud = (x, y, k = 1) => `<path transform="translate(${f(x)} ${f(y)}) scale(${k})" d="M0 20q4-16 22-10q8-16 28-6q18-4 18 16Z" fill="#fff"/>`;
const bird = (x, y, t, k = 1) => { const w = 5 * Math.sin(TAU * 4 * t); return `<path transform="translate(${f(x)} ${f(y)}) scale(${k})" d="M-9 ${f(-w)}Q-4 -3 0 1Q4 -3 9 ${f(-w)}" fill="none" stroke="${C.ink}" stroke-opacity=".55" stroke-width="2.2" stroke-linecap="round"/>`; };
const twinkle = (pts, t, col = "#fff") => pts.map(([x, y, r], i) => star(x, y, r * (0.55 + 0.45 * Math.abs(Math.sin(TAU * 2 * t + i * 1.9))), col, 0.9)).join("");

const PORTRAIT = {
  hula: { k: 1.48, top: "#b9e0ff", bottom: "#fdecc6", extra: (t) => ({
    sky: cloud(-40 + 8 * Math.sin(TAU * t), -150, 1.2) + cloud(330 + 6 * Math.sin(TAU * t + 2), -110, 0.9) + bird(70 + 10 * Math.sin(TAU * t), -40, t) + bird(96 + 10 * Math.sin(TAU * t), -52, t, 0.8),
    ground: starfish(110, 330, 12, C.coral, 12) + shell(250, 322, C.peach, -10) + shell(300, 350, "#fff", 18) + starfish(330, 400, 9, C.butter, -20) + shell(80, 392, C.lilac, 8),
  }) },
  beach: { k: 1.3, top: "#bfdefc", bottom: C.sand, extra: (t) => {
    const gx = 60 + 260 * ((t * 1) % 1), gy = -30 + 8 * Math.sin(TAU * 2 * t); // 海鸥从左飞到右
    const flagW = 4 * Math.sin(TAU * 3 * t);
    const castle = `<g transform="translate(270 330)"><rect x="-30" y="-20" width="60" height="30" rx="3" fill="${C.sandDeep}"/><rect x="-36" y="-40" width="18" height="30" rx="2" fill="${C.sandDeep}"/><rect x="18" y="-40" width="18" height="30" rx="2" fill="${C.sandDeep}"/><rect x="-10" y="-52" width="20" height="40" rx="2" fill="${C.sandDeep}"/><path d="M-6 10V-6Q0 -12 6 -6V10Z" fill="#e8c27a"/><path d="M0 -52V-72" stroke="${C.ink}" stroke-width="1.6"/><path d="M0 -72L${f(16 + flagW)} -66L0 -60Z" fill="${C.coral}"/></g>`;
    const bucket = `<g transform="translate(110 340) rotate(-8)"><path d="M-14 -16H14L10 10H-10Z" fill="${C.sky}"/><path d="M-14 -16Q0 -34 14 -16" fill="none" stroke="${C.skyDeep}" stroke-width="2"/><rect x="-15" y="-19" width="30" height="5" rx="2.5" fill="${C.skyDeep}"/><path d="M22 10 34 -26" stroke="${C.coral}" stroke-width="3" stroke-linecap="round"/><path d="M30 -24q4 -10 10 -2l-3 6z" fill="${C.coral}"/></g>`;
    return { sky: cloud(-50, -170, 1.3) + cloud(300 + 6 * Math.sin(TAU * t), -140, 0.9) + bird(gx, gy, t, 1.3), ground: castle + bucket + starfish(190, 400, 11, C.coral, 15) + shell(60, 400, C.peach, -12) + shell(340, 390, "#fff", 20) };
  } },
  disco: { k: 1.5, top: "#2b2442", bottom: "#231d38", extra: (t) => ({
    sky: twinkle([[60, -150, 6], [330, -170, 7], [40, -60, 4], [360, -70, 5], [120, -200, 4], [290, -110, 4]], t, C.butter),
    ground: "",
  }) },
  pool: { k: 1.36, top: "#e9f7f3", bottom: C.sky, extra: (t) => {
    const dx = 300 + 10 * Math.sin(TAU * t), dy = 360 + 5 * Math.sin(TAU * 2 * t + 1);
    const duck = `<g transform="translate(${f(dx)} ${f(dy)}) rotate(${f(5 * Math.sin(TAU * 2 * t))})"><ellipse cx="0" cy="0" rx="20" ry="13" fill="${C.butter}"/><circle cx="12" cy="-14" r="10" fill="${C.butter}"/><path d="M20 -14l9 2 -9 4z" fill="${C.coral}"/><circle cx="14" cy="-17" r="1.8" fill="${C.ink}"/><path d="M-12 -2q6 6 14 0" fill="none" stroke="#f0c445" stroke-width="2.5" stroke-linecap="round"/></g>`;
    const ripplesBottom = Array.from({ length: 6 }, (_, i) => { const x = ((i * 80 + t * 80) % 480) - 40, y = 330 + (i % 3) * 30; return `<path d="M${f(x)} ${y}q8 -5 16 0t16 0" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2.4" stroke-linecap="round"/>`; }).join("");
    const towel = `<g transform="translate(70 -60) rotate(-6)"><rect x="-44" y="-16" width="88" height="32" rx="6" fill="${C.peach}"/><path d="M-44 -6H44M-44 6H44" stroke="#fff" stroke-width="4"/></g>`;
    const flops = `<g transform="translate(320 -50)"><ellipse cx="-10" cy="0" rx="8" ry="16" fill="${C.mint}" transform="rotate(-12 -10 0)"/><ellipse cx="10" cy="4" rx="8" ry="16" fill="${C.mint}" transform="rotate(10 10 4)"/><path d="M-14 -8-10 -2-6 -8M6 -4 10 2 14 -4" stroke="#fff" stroke-width="2" fill="none"/></g>`;
    return { sky: towel + flops + `<path d="M-20 -230q60 30 50 110q-24 -46 -76 -54q48 -12 26 -56z" fill="${C.mint}" opacity=".9"/>`, ground: ripplesBottom + duck };
  } },
  icecream: { k: 1.28, top: "#cfe8ff", bottom: C.mint, extra: (t) => {
    const by = -50 + 8 * Math.sin(TAU * t);
    const balloon = `<g transform="translate(330 ${f(by)}) scale(.85)"><path d="M-26 0A26 28 0 1 1 26 0Q20 18 8 30H-8Q-20 18 -26 0Z" fill="${C.lilac}"/><path d="M-9 -26Q-14 0 -8 30M9 -26Q14 0 8 30" stroke="${C.butter}" stroke-width="6" fill="none"/><path d="M-8 30 -6 40M8 30 6 40" stroke="#a9744d" stroke-width="1.5"/><rect x="-8" y="40" width="16" height="11" rx="2" fill="#c48a5e"/></g>`;
    const blanket = `<g transform="translate(110 360) rotate(-5)">${Array.from({ length: 4 }, (_, r) => Array.from({ length: 6 }, (_, c) => `<rect x="${-60 + c * 20}" y="${-30 + r * 15}" width="20" height="15" fill="${(r + c) % 2 ? "#fff" : C.peach}"/>`).join("")).join("")}<g transform="translate(30 -36)"><path d="M-18 0H18L14 20H-14Z" fill="#d9a074"/><path d="M-14 0Q0 -18 14 0" fill="none" stroke="#c48a5e" stroke-width="3"/></g></g>`;
    const bug = `<g transform="translate(${f(300 + 6 * Math.sin(TAU * t))} 330)"><circle r="7" fill="${C.coral}"/><path d="M0 -7V7" stroke="${C.ink}" stroke-width="1.2"/><circle cx="-3" cy="-1" r="1.4" fill="${C.ink}"/><circle cx="3" cy="2" r="1.4" fill="${C.ink}"/><circle cx="0" cy="-8" r="3" fill="${C.ink}"/></g>`;
    const flowers = [[40, 330, C.butter], [200, 410, C.peach], [350, 380, "#fff"], [260, 350, C.lilac]].map(([x, y, col], i) => `<g transform="translate(${x} ${y}) rotate(${f(3 * Math.sin(TAU * t + i))})"><path d="M0 0V10" stroke="${C.mintDeep}" stroke-width="2"/>${[0, 72, 144, 216, 288].map((a) => `<circle cx="${f(4 * Math.cos(a * R))}" cy="${f(4 * Math.sin(a * R))}" r="3.6" fill="${col}"/>`).join("")}<circle r="2" fill="${col === C.butter ? C.coral : C.butter}"/></g>`).join("");
    return { sky: cloud(-30, -180, 1.1) + balloon + bird(80, -30, t), ground: blanket + bug + flowers };
  } },
};

function renderPortrait(name, t) {
  uid = 0;
  TALL = true;
  const cfg = PORTRAIT[name];
  const k = cfg.k, ex = cfg.extra(t);
  const body = SCENES[name](t);
  TALL = false;
  // 场景坐标 → 竖屏: x 以 200 为中线放大 k 倍居中; y = 0 落在 SCENE_TOP
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PW} ${PH}" width="${PW * 2}" height="${PH * 2}">
    <g transform="translate(${PW / 2} ${SCENE_TOP}) scale(${k}) translate(-200 0)">
      <rect x="-300" y="-600" width="1000" height="602" fill="${cfg.top}"/>
      <rect x="-300" y="298" width="1000" height="700" fill="${cfg.bottom}"/>
      ${body}
      ${ex.sky}${ex.ground}
    </g></svg>`;
}

if (typeof module !== "undefined") module.exports = { render, renderPortrait, SCENES, PORTRAIT };
