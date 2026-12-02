/**
 * 星星 (额度) 和「已掌握」的奖章, 网页这一份. 形状在 @askfolio/core/star-art (手机同一份), 颜色是 tokens 的 art-star*.
 *   StarArt    大号插画, 带表情 (开心 / 惊喜 / 睡着)
 *   StarGlyph  小号 (跟着数字), 没有表情
 *   Medal      「已掌握」: 淡紫缎带 + 金色圆章里一个对勾. 星星只表示额度, 奖章只表示学会了
 */

import { BIG_STAR, MEDAL, SMALL_STAR, STAR_FACES, type StarMood } from "@askfolio/core/star-art";

const FACE_FILL = { ink: "fill-art-ink", white: "fill-white", cheek: "fill-art-peach" } as const;

export function StarArt({ className = "", mood = "happy", face = true }: { className?: string; mood?: StarMood; face?: boolean }) {
  const h = BIG_STAR.highlight;
  const s = BIG_STAR.shadow;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={`overflow-visible ${className}`}>
      <ellipse cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} className="fill-art-ink" opacity={s.opacity} />
      <path d={BIG_STAR.body} className="fill-art-star" />
      <path d={BIG_STAR.shade} className="fill-art-star-shade" opacity={BIG_STAR.shadeOpacity} />
      <ellipse cx={h.cx} cy={h.cy} rx={h.rx} ry={h.ry} className="fill-white" opacity={h.opacity} transform={`rotate(${h.rotate} ${h.cx} ${h.cy})`} />
      {face &&
        STAR_FACES[mood].map((p, i) =>
          p.kind === "ellipse" ? (
            <ellipse key={i} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} className={FACE_FILL[p.fill]} />
          ) : (
            <path key={i} d={p.d} strokeWidth={p.width} fill="none" strokeLinecap="round" className="stroke-art-ink" />
          ),
        )}
    </svg>
  );
}

export function StarGlyph({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path d={SMALL_STAR.edge} className="fill-art-star-edge" />
      <path d={SMALL_STAR.body} className="fill-art-star" />
      <path d={SMALL_STAR.shade} className="fill-art-star-shade" />
    </svg>
  );
}

export function Medal({ className = "size-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d={MEDAL.ribbonLeft} className="fill-art-lilac" />
      <path d={MEDAL.ribbonRight} className="fill-art-lilac-deep" />
      <circle {...MEDAL.outer} className="fill-art-star-shade" />
      <circle {...MEDAL.inner} className="fill-art-star" />
      <path d={MEDAL.check} strokeWidth={1.9} fill="none" strokeLinecap="round" strokeLinejoin="round" className="stroke-state-mastered" />
    </svg>
  );
}
