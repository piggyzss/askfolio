/**
 * 里程碑分享卡的画面 (docs/ideas/learn/milestone-share.md 的定稿): 1080×1350 的竖图, 英文.
 *   S1 数量类 (答满 n 题 / 练满 n 天): 白底, 右上一团浅蓝, 一叠打了勾的题卡 + Folio 惊喜脸, 大数字 + 浅蓝面板三个累计数
 *   S2 掌握类 (一份资料全部练熟): 夜色底, 知识点星团, 大数字 + 一条满格的进度
 * 画图片的引擎是 next/og (satori): 只认 flex 布局和内联样式, 有两个以上子元素的 div 都要写 display: flex.
 * 卡上不放星星 (星星是额度, 不是成绩), 也不印资料名.
 * 尺寸按设计稿 (432×540) 写, 乘 U 放大.
 */
import { colors } from "@askfolio/tokens";
import type { ReactNode } from "react";
import { CARD_ART } from "./art";

export const W = 1080;
export const H = 1350;
const U = 2.5;
const L = colors.light;
const NIGHT = colors.dark.canvas;

export type Card = {
  kind: "answers" | "days" | "document";
  count: number; // 主数字
  answers: number;
  sections: number; // 掌握了几节
  documents: number;
  days: number;
  month: string; // "2026-12"
};

/** 插画色按比例混进白色 (和手机端 tint() 一样: 平涂, 不用渐变) */
function tint(hex: string, p: number, base = "#ffffff"): string {
  const ch = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [a, b] = [ch(hex), ch(base)];
  return "#" + a.map((v, i) => Math.round(v * p + b[i] * (1 - p)).toString(16).padStart(2, "0")).join("");
}
const SKY = tint(L.artSky, 0.45);
const SKY_SOFT = tint(L.artSky, 0.2);

const svg = (s: string) => `data:image/svg+xml;base64,${Buffer.from(s).toString("base64")}`;
const num = (n: number) => n.toLocaleString("en-US");
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const monthLabel = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1] ?? ""} ${m.slice(0, 4)}`;

function At({ x, y, children, rotate = 0 }: { x: number; y: number; children: ReactNode; rotate?: number }) {
  return (
    <div style={{ position: "absolute", left: x * U, top: y * U, display: "flex", ...(rotate ? { transform: `rotate(${rotate}deg)` } : {}) }}>
      {children}
    </div>
  );
}
const Art = ({ name, w }: { name: keyof typeof CARD_ART; w: number }) => {
  const s = CARD_ART[name];
  const [, , vw, vh] = (s.match(/viewBox="([^"]+)"/)?.[1] ?? "0 0 1 1").split(" ").map(Number);
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={svg(s)} width={w * U} height={(w * U * vh) / vw} alt="" />;
};

function Wordmark({ light }: { light: boolean }) {
  const ink = light ? "#ffffff" : L.ink;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 * U }}>
      <div style={{ display: "flex", fontSize: 15 * U, fontWeight: 500, color: ink }}>
        <span style={{ color: light ? L.artLilac : L.markLilac }}>a</span>
        <span>sk</span>
        <span style={{ color: light ? L.artButter : L.markButter }}>f</span>
        <span>oli</span>
        <span style={{ color: light ? L.artSky : L.markSky }}>o</span>
        <span style={{ color: L.brand }}>.</span>
      </div>
      <span style={{ fontSize: 13 * U, color: light ? colors.dark.graphite : L.graphite }}>askfolio.net</span>
    </div>
  );
}

function Sheet({ x, y, rotate, band }: { x: number; y: number; rotate: number; band: string }) {
  return (
    <At x={x} y={y} rotate={rotate}>
      <div
        style={{
          width: 120 * U, height: 150 * U, borderRadius: 14 * U, background: "#ffffff",
          boxShadow: `0 ${6 * U}px ${18 * U}px rgba(46,44,69,0.10)`, display: "flex", flexDirection: "column", position: "relative",
        }}
      >
        <div style={{ height: 16 * U, borderRadius: `${14 * U}px ${14 * U}px 0 0`, background: band }} />
        {[80, 64, 72, 50].map((w, i) => (
          <div key={i} style={{ height: 6 * U, width: w * U, borderRadius: 9 * U, background: L.track, margin: `${(i ? 10 : 16) * U}px ${14 * U}px 0` }} />
        ))}
        <div
          style={{
            position: "absolute", right: 12 * U, bottom: 12 * U, width: 28 * U, height: 28 * U, borderRadius: 99 * U,
            background: L.artMint, display: "flex", alignItems: "center", justifyContent: "center",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            width={16 * U}
            height={16 * U}
            alt=""
            src={svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${L.artInk}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`)}
          />
        </div>
      </div>
    </At>
  );
}

function Eyebrow({ text, color, dot }: { text: string; color: string; dot?: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 * U }}>
      {dot ? <div style={{ width: 7 * U, height: 7 * U, borderRadius: 99, background: L.brand }} /> : null}
      <span style={{ fontFamily: "Mono", fontSize: 11 * U, letterSpacing: 0.08 * 11 * U, color }}>{text}</span>
    </div>
  );
}

/** S1: 答满 n 题 / 练满 n 天 */
export function CountCard(c: Card) {
  const isDays = c.kind === "days";
  const label = isDays ? "days of practice" : "questions answered";
  const cols: [number, string, string][] = isDays
    ? [[c.answers, "questions", "answered"], [c.sections, "sections", "mastered"], [c.documents, "documents", "studied"]]
    : [[c.sections, "sections", "mastered"], [c.documents, "documents", "studied"], [c.days, "days", "of practice"]];
  return (
    <div style={{ width: W, height: H, display: "flex", position: "relative", background: L.page, fontFamily: "Figtree", color: L.ink, overflow: "hidden" }}>
      <div style={{ position: "absolute", right: -60 * U, top: -60 * U, width: 300 * U, height: 300 * U, borderRadius: 999 * U, background: SKY }} />
      <Sheet x={216} y={26} rotate={-12} band={L.artPeach} />
      <Sheet x={272} y={18} rotate={8} band={L.artButter} />
      <Sheet x={238} y={44} rotate={-2} band={L.artLilac} />
      <At x={186} y={98}><Art name="folio_lilac_wow" w={78} /></At>
      <At x={394} y={30}><Art name="sparkle_lilac" w={14} /></At>
      <At x={180} y={60}><Art name="sparkle_sky" w={12} /></At>
      <At x={34} y={34}>
        <div style={{ display: "flex", alignItems: "center", height: 28 * U, padding: `0 ${12 * U}px`, borderRadius: 99 * U, background: SKY_SOFT }}>
          <Eyebrow text={`MILESTONE · ${monthLabel(c.month)}`} color={L.ink} dot />
        </div>
      </At>
      <At x={34} y={214}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontFamily: "Mono", fontSize: 86 * U, lineHeight: 1.05, letterSpacing: -0.03 * 86 * U }}>{num(c.count)}</span>
          <span style={{ fontSize: 24 * U, marginTop: 2 * U }}>{label}</span>
        </div>
      </At>
      <div
        style={{
          position: "absolute", left: 24 * U, right: 24 * U, top: 362 * U, background: SKY_SOFT, borderRadius: 22 * U,
          display: "flex", padding: `${18 * U}px 0`,
        }}
      >
        {cols.map(([n, a, b], i) => (
          <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", padding: `0 ${18 * U}px`, borderLeft: i ? `${U}px solid ${L.line}` : "none" }}>
            <span style={{ fontFamily: "Mono", fontSize: 26 * U }}>{num(n)}</span>
            <span style={{ fontSize: 13 * U, lineHeight: 1.4, color: L.graphite, marginTop: 4 * U }}>{a}</span>
            <span style={{ fontSize: 13 * U, lineHeight: 1.4, color: L.graphite }}>{b}</span>
          </div>
        ))}
      </div>
      <At x={34} y={490}><Wordmark light={false} /></At>
    </div>
  );
}

/** 星团: 按种子摆的一团彩色小点 (知识点图谱的样子), 数量跟着掌握的节数, 最多 80 */
function cluster(points: number, seed: number): string {
  const w = 400, h = 270;
  let s = seed % 2147483647 || 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const cols = [L.artLilac, L.artButter, L.artMint, L.artSky, L.artPeach];
  const pts = Array.from({ length: points }, (_, i) => {
    const a = rnd() * Math.PI * 2, r = Math.pow(rnd(), 0.6) * Math.min(w, h) * 0.46;
    return [w / 2 + Math.cos(a) * r * 1.15, h / 2 + Math.sin(a) * r * 0.85, cols[i % 5], 2 + rnd() * 5] as const;
  });
  const lines = pts
    .filter((_, i) => i % 3 === 0 && i < points - 1)
    .map((p, i) => {
      const q = pts[(i * 7 + 5) % points];
      return `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="#ffffff" stroke-opacity="0.12"/>`;
    })
    .join("");
  const dots = pts.map(([x, y, c, r]) => `<circle cx="${x}" cy="${y}" r="${r * 2.6}" fill="${c}" opacity="0.18"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${lines}${dots}</svg>`;
}

/** S2: 一份资料的每一节都练熟了 */
export function MasteryCard(c: Card) {
  const points = Math.max(24, Math.min(80, c.sections * 2));
  return (
    <div style={{ width: W, height: H, display: "flex", position: "relative", background: NIGHT, fontFamily: "Figtree", color: "#ffffff", overflow: "hidden" }}>
      <At x={34} y={34}><Eyebrow text={`MILESTONE · FULLY MASTERED · ${monthLabel(c.month)}`} color={L.artLilac} /></At>
      <At x={16} y={70}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={svg(cluster(points, c.count * 31 + c.sections * 7 + c.answers))} width={400 * U} height={270 * U} alt="" />
      </At>
      <div style={{ position: "absolute", left: 34 * U, right: 34 * U, top: 344 * U, display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 10 * U }}>
          <span style={{ fontFamily: "Mono", fontSize: 56 * U, lineHeight: 1 }}>{num(c.count)}</span>
          <span style={{ fontSize: 20 * U, lineHeight: 1.2, color: colors.dark.graphite, marginBottom: 2 * U }}>{c.count === 1 ? "section, mastered" : "sections, all mastered"}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 * U, marginTop: 14 * U, fontSize: 14 * U, color: colors.dark.graphite }}>
          <span>One document</span>
          <div style={{ flex: 1, height: 6 * U, borderRadius: 9 * U, background: L.artButter }} />
          <span style={{ fontFamily: "Mono", color: L.artButter }}>100%</span>
        </div>
        <span style={{ fontSize: 14 * U, color: colors.dark.graphite, marginTop: 14 * U }}>
          {`${num(c.answers)} questions answered · ${num(c.days)} days of practice`}
        </span>
      </div>
      <At x={34} y={490}><Wordmark light /></At>
    </div>
  );
}
