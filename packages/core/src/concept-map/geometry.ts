/**
 * 画图谱用的几何小工具 (纯函数). 坐标单位是像素, 中心在 (0, 0).
 * SVG 里量不了字, 文字宽度按字数估: 中文按字号, 其他按字号的 0.58.
 */

export type Pt = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };

export const textWidth = (t: string, font: number) => [...t].reduce((w, ch) => w + (ch.charCodeAt(0) > 127 ? font : font * 0.58), 0);

export const centerOf = (r: Rect): Pt => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** 两个矩形是否重叠 (贴边不算) */
export const overlaps = (a: Rect, b: Rect) => !(a.x + a.w < b.x || a.x > b.x + b.w || a.y + a.h < b.y || a.y > b.y + b.h);

/** 按宽度 (px) 折行, 最多 max 行, 放不下的最后一行加「…」. 英文单词不拆开 */
export function wrap(text: string, width: number, font: number, max = 2) {
  const lines: string[] = [];
  let line = "";
  for (const ch of [...text]) {
    if (textWidth(line + ch, font) > width && line) {
      // 在这一行最后一个空格处断 (没有空格才硬断)
      const cut = /[A-Za-z0-9]/.test(ch) ? line.lastIndexOf(" ") : -1;
      if (cut > 0) {
        lines.push(line.slice(0, cut));
        line = line.slice(cut + 1) + ch;
      } else {
        lines.push(line.trimEnd());
        line = ch.trimStart();
      }
    } else line += ch;
  }
  if (line) lines.push(line);
  return lines.length > max ? [...lines.slice(0, max - 1), `${lines[max - 1].slice(0, -1)}…`] : lines;
}

/** 只有横竖两种方向的折线的 SVG path (卡片模式的连线), 拐角处圆一下 (半径不超过相邻两段的一半) */
export function elbow(pts: Pt[], radius = 8) {
  const p = pts.filter((q, i) => i === 0 || Math.hypot(q.x - pts[i - 1].x, q.y - pts[i - 1].y) > 0.5);
  let d = `M${p[0].x},${p[0].y}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]];
    const l1 = Math.hypot(b.x - a.x, b.y - a.y);
    const l2 = Math.hypot(c.x - b.x, c.y - b.y);
    const r = Math.min(radius, l1 / 2, l2 / 2);
    const s = { x: b.x + ((a.x - b.x) / l1) * r, y: b.y + ((a.y - b.y) / l1) * r };
    const e = { x: b.x + ((c.x - b.x) / l2) * r, y: b.y + ((c.y - b.y) / l2) * r };
    d += ` L${s.x},${s.y} Q${b.x},${b.y} ${e.x},${e.y}`;
  }
  const last = p[p.length - 1];
  return `${d} L${last.x},${last.y}`;
}

/** 折线上的一点: t = 0 起点, 1 终点 (按长度) */
export function along(pts: Pt[], t: number): Pt {
  const lens = pts.slice(1).map((q, i) => Math.hypot(q.x - pts[i].x, q.y - pts[i].y));
  let left = lens.reduce((s, l) => s + l, 0) * t;
  for (let i = 0; i < lens.length; i++) {
    if (left <= lens[i] || i === lens.length - 1) {
      const k = lens[i] ? Math.min(1, left / lens[i]) : 0;
      return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * k, y: pts[i].y + (pts[i + 1].y - pts[i].y) * k };
    }
    left -= lens[i];
  }
  return pts[0];
}

/** 一条弯线 (二次贝塞尔: 起点 a, 控制点 q, 终点 b): SVG path 和线上 t 处的点 */
export function curve(a: Pt, q: Pt, b: Pt) {
  return {
    d: `M${a.x},${a.y} Q${q.x},${q.y} ${b.x},${b.y}`,
    at: (t: number): Pt => ({ x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * q.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * q.y + t * t * b.y }),
  };
}

/**
 * 关系名互相避让: 按顺序试几个候选位置, 和已经放好的关系名不重叠就用它 (都重叠就用第一个).
 * 用法: const place = labelSpots(); place(候选点, 宽) → 位置
 */
export function labelSpots() {
  const taken: { x: number; y: number; w: number }[] = [];
  return (candidates: Pt[], w: number): Pt => {
    const free = (p: Pt) => taken.every((o) => Math.abs(o.x - p.x) > (o.w + w) / 2 || Math.abs(o.y - p.y) > 15);
    const spot = candidates.find(free) ?? candidates[0];
    if (w) taken.push({ ...spot, w });
    return spot;
  };
}
