/**
 * 插画的零件: 所有场景插画 (scenes.tsx) 都由这几样拼出来, 风格才统一.
 *
 *   Folio     吉祥物: 一张有表情的纸, 它是 askfolio 的 "文档" 本身
 *   Paper     一张纸, 代表用户的文档
 *   Sparkle   四角星, 点缀用
 *   Dot       小圆点, 点缀用
 *   Bubble    对话气泡
 *
 * 都是 SVG 的 <g>, 在外层 <svg viewBox> 里按坐标摆放.
 */

type Place = { x?: number; y?: number; scale?: number; rotate?: number };

export type { Place };
export function place({ x = 0, y = 0, scale = 1, rotate = 0 }: Place, cx: number, cy: number) {
  return `translate(${x} ${y}) scale(${scale}) rotate(${rotate} ${cx} ${cy})`;
}

/** calm: 平静的一字嘴 (Learn 里 "还没开始" 的文档) */
export type Mood = "happy" | "sad" | "wow" | "calm";

const FILL = {
  lilac: "fill-art-lilac",
  butter: "fill-art-butter",
  peach: "fill-art-peach",
  mint: "fill-art-mint",
  sky: "fill-art-sky",
  coral: "fill-art-coral",
} as const;
/** 所有点缀色 (星星, 圆点, 气泡) */
export type SparkColor = keyof typeof FILL;
/** "主体" 用的五种颜色 (Folio, 纸的色带, 知识库强调色); coral 只做点缀 */
export type ArtColor = Exclude<SparkColor, "coral">;

export const TINT: Record<ArtColor, { light: string; mid: string }> = {
  lilac: {
    light: "fill-[color-mix(in_srgb,var(--color-art-lilac)_var(--art-tint-light),var(--color-surface))]",
    mid: "fill-[color-mix(in_srgb,var(--color-art-lilac)_var(--art-tint-mid),var(--color-surface))]",
  },
  butter: {
    light: "fill-[color-mix(in_srgb,var(--color-art-butter)_var(--art-tint-light),var(--color-surface))]",
    mid: "fill-[color-mix(in_srgb,var(--color-art-butter)_var(--art-tint-mid),var(--color-surface))]",
  },
  peach: {
    light: "fill-[color-mix(in_srgb,var(--color-art-peach)_var(--art-tint-light),var(--color-surface))]",
    mid: "fill-[color-mix(in_srgb,var(--color-art-peach)_var(--art-tint-mid),var(--color-surface))]",
  },
  mint: {
    light: "fill-[color-mix(in_srgb,var(--color-art-mint)_var(--art-tint-light),var(--color-surface))]",
    mid: "fill-[color-mix(in_srgb,var(--color-art-mint)_var(--art-tint-mid),var(--color-surface))]",
  },
  sky: {
    light: "fill-[color-mix(in_srgb,var(--color-art-sky)_var(--art-tint-light),var(--color-surface))]",
    mid: "fill-[color-mix(in_srgb,var(--color-art-sky)_var(--art-tint-mid),var(--color-surface))]",
  },
};

// 放在 group/folio 里时, 悬停这个容器 Folio 的细节会动一下 (表情不换): 嘴巴放大一点, 眼睛略睁大, 腮红变深.
// 用具名的 group, 别处 (知识库卡片等) 普通的 group 悬停不会牵动它
const LIVELY = "[transform-box:fill-box] origin-center transition-transform duration-200 ease-out";

// 很淡的一档 (Learn 首页文档卡片上的 Folio): 身体是 40% 粉彩色 + 卡片底色, 折角 65%.
// 颜色从 style 里的 --folio 取, 一条类名管五种颜色
const PALE_BODY = "fill-[color-mix(in_srgb,var(--folio)_40%,var(--color-surface))]";
const PALE_FOLD = "fill-[color-mix(in_srgb,var(--folio)_65%,var(--color-surface))]";

/**
 * 吉祥物 Folio, 自身尺寸 84 × 100 (含脚下的影子).
 * tone: full 粉彩原色 (默认) / soft 淡一点, 眼睛也淡 (空知识库卡片里探头的那个) / pale 很淡 (Learn 首页的文档卡片)
 */
export function Folio({
  mood = "happy",
  color = "lilac",
  tone = "full",
  blink = false,
  ...at
}: Place & {
  mood?: Mood;
  color?: ArtColor;
  tone?: "full" | "soft" | "pale";
  /** 隔几秒眨一下眼 (动画插画里用) */
  blink?: boolean;
}) {
  const soft = tone === "soft";
  const body = tone === "pale" ? PALE_BODY : soft ? TINT[color].light : FILL[color];
  const ink = soft ? "fill-art-ink/70" : "fill-art-ink";
  const inkStroke = soft ? "stroke-art-ink/70" : "stroke-art-ink";
  return (
    <g transform={place(at, 42, 48)} style={tone === "pale" ? ({ "--folio": `var(--color-art-${color})` } as React.CSSProperties) : undefined}>
      <ellipse cx="42" cy="98" rx="26" ry="3" className="fill-art-ink/10" />
      <path d="M16 4H54L76 26V84Q76 92 68 92H16Q8 92 8 84V12Q8 4 16 4Z" className={body} />
      {tone === "pale" ? (
        <path d="M54 4V18Q54 26 62 26H76Z" className={PALE_FOLD} />
      ) : color === "lilac" && !soft ? (
        <path d="M54 4V18Q54 26 62 26H76Z" className="fill-art-lilac-deep" />
      ) : (
        <>
          <path d="M54 4V18Q54 26 62 26H76Z" className={body} />
          <path d="M54 4V18Q54 26 62 26H76Z" className={soft ? "fill-art-ink/8" : "fill-art-ink/15"} />
        </>
      )}
      <circle cx="23" cy="60" r="4.5" className="fill-art-peach/80 transition-[fill] duration-200 group-hover/folio:fill-art-peach" />
      <circle cx="61" cy="60" r="4.5" className="fill-art-peach/80 transition-[fill] duration-200 group-hover/folio:fill-art-peach" />
      {[32, 52].map((cx) => (
        <g key={cx} className={`${LIVELY} group-hover/folio:scale-y-110`}>
          <g className={blink ? "origin-center animate-blink [transform-box:fill-box]" : undefined}>
            <ellipse cx={cx} cy="49" rx="3.8" ry={mood === "wow" ? 5.8 : 5} className={ink} />
            <circle cx={cx + 1.3} cy="46.8" r="1.3" className="fill-white" />
          </g>
        </g>
      ))}
      {mood === "sad" && (
        <path d="M27 41.5 35 38.5M57 41.5 49 38.5" className={`fill-none ${inkStroke}`} strokeWidth="2.4" strokeLinecap="round" />
      )}
      {mood === "wow" ? (
        <ellipse cx="42" cy="63" rx="3.2" ry="3.8" className={`${ink} ${LIVELY} group-hover/folio:scale-125`} />
      ) : mood === "calm" ? (
        <path d="M37 62H47" className={`fill-none ${inkStroke} ${LIVELY} group-hover/folio:scale-x-125`} strokeWidth="3" strokeLinecap="round" />
      ) : (
        <path
          d={mood === "happy" ? "M36 60Q42 66 48 60" : "M36 65Q42 59 48 65"}
          className={`fill-none ${inkStroke} ${LIVELY} group-hover/folio:scale-125`}
          strokeWidth="3"
          strokeLinecap="round"
        />
      )}
    </g>
  );
}

/** 一张纸: w × h, 圆角 rx */
export function Paper({
  w = 60,
  h = 76,
  rx = 6,
  color = "sky",
  lines = 4,
  ...at
}: Place & { w?: number; h?: number; rx?: number; color?: ArtColor; lines?: number }) {
  return (
    <g transform={place(at, w / 2, h / 2)}>
      <rect width={w} height={h} rx={rx} className="fill-art-paper stroke-art-rule" strokeWidth="1.5" />
      <rect x="10" y="11" width={w * 0.45} height="7" rx="3.5" className={FILL[color]} />
      {Array.from({ length: lines }, (_, i) => (
        <rect key={i} x="10" y={27 + i * 10} width={i === lines - 1 ? w * 0.4 : w - 20} height="4" rx="2" className="fill-art-rule" />
      ))}
    </g>
  );
}

/** 四角星: 中心 (x, y), 半径 r */
export function Sparkle({ x, y, r = 8, color = "butter" }: { x: number; y: number; r?: number; color?: SparkColor }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${r})`}
      d="M0-1C.14-.26.26-.14 1 0 .26.14.14.26 0 1-.14.26-.26.14-1 0-.26-.14-.14-.26 0-1Z"
      className={FILL[color]}
    />
  );
}

export function Dot({ x, y, r = 3, color = "lilac" }: { x: number; y: number; r?: number; color?: SparkColor }) {
  return <circle cx={x} cy={y} r={r} className={FILL[color]} />;
}

/** 对话气泡: 左上角在 (x, y), 尾巴在左下 (flip 时在右下) */
export function Bubble({
  x,
  y,
  w,
  h,
  color = "lilac",
  flip = false,
  children,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  color?: SparkColor;
  flip?: boolean;
  children?: React.ReactNode;
}) {
  const tx = flip ? x + w - 22 : x + 22;
  const tail = flip
    ? `M${tx - 12} ${y + h - 2}L${tx + 10} ${y + h + 12}L${tx + 2} ${y + h - 2}Z`
    : `M${tx + 12} ${y + h - 2}L${tx - 10} ${y + h + 12}L${tx - 2} ${y + h - 2}Z`;
  return (
    <g>
      <path d={tail} className={FILL[color]} />
      <rect x={x} y={y} width={w} height={h} rx={Math.min(h / 2, 12)} className={FILL[color]} />
      {children}
    </g>
  );
}
