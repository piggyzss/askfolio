/**
 * 知识库卡片: 首页「公共知识库」一组、还没有知识库时的「示例想法」、没有学习数据时的自己的知识库都用这一个组件
 * (放在 components/: 知识库和公共知识库两个功能都用; 自己的知识库有学习数据时换成 features/learn 的 LibraryProgressCard).
 * footer: 真实知识库是文档数 / 页数, 示例想法是几个示例文件名.
 * art: 换掉文件夹插画 (公共知识库是一本书): tile 是左上角图块里的, watermark 是右下角的淡水印.
 * badges: 图块下面的一排小标签 (示例想法的 Idea); 以后的 tags 也放这里. 不传就没有这一排.
 *
 * 配色见下面的 paletteOf: 有文档固定紫色, 空的知识库两种颜色搭配.
 *
 * 外壳也由组件负责, 调用方只说 "点了做什么":
 *   传 href    → 链接 (打开知识库)
 *   传 onClick → 按钮 (示例想法: 打开新建弹窗)
 * 两种外壳看起来完全一样.
 */

import Link from "next/link";
import { FolderArt } from "@/components/illustrations/scenes";
import type { ArtColor } from "@/components/illustrations/parts";
import { ArrowRightIcon } from "@/components/ui/icons";

const SHELL =
  "group relative flex h-full w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface-soft p-5 text-left shadow-card " +
  "transition-colors duration-200 hover:border-brand/50 hover:bg-brand-wash-soft focus-ring";

// 配色. 卡片上的图块和插画 (包括右上角的水印) 用同一组颜色; 卡片底色只用白色, 颜色只留给插画, 不然一排卡片会很花:
//   有文档: 固定紫色 (文件夹插着纸)
//   空的:   两种颜色搭配 - 文件夹一种, 探头的 Folio 一种, 按名字从下面几组里挑
//           (哈希, 不用 Math.random: 服务端和浏览器渲染结果要一样; 同一个知识库每次看到都是同一组)
const FILLED: Palette = { folder: "lilac", folio: "lilac" };
const EMPTY_PAIRS: Palette[] = [
  { folder: "lilac", folio: "butter" },
  { folder: "lilac", folio: "peach" },
  { folder: "lilac", folio: "sky" },
  { folder: "peach", folio: "sky" },
  { folder: "peach", folio: "mint" },
  { folder: "sky", folio: "mint" },
];
type Palette = { folder: ArtColor; folio: ArtColor };

export function paletteOf(name: string, docs: number): Palette {
  if (docs > 0) return FILLED;
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return EMPTY_PAIRS[Math.abs(h) % EMPTY_PAIRS.length];
}

export const TILE: Record<ArtColor, string> = {
  lilac: "bg-art-lilac/30",
  butter: "bg-cream",
  peach: "bg-art-peach/35",
  mint: "bg-art-mint/35",
  sky: "bg-art-sky/35",
};

type Props = {
  title: string;
  badges?: React.ReactNode;
  description?: string;
  footer: React.ReactNode;
  /** 底部右边的小字 (日期) */
  meta?: React.ReactNode;
  /** 文件夹里插几张纸 */
  docs: number;
  /** 换掉文件夹插画 (图块里的 + 水印), 图块底色 */
  art?: { tile: React.ReactNode; watermark: React.ReactNode; tileClass: string };
} & ({ href: string; onClick?: never } | { onClick: () => void; href?: never });

export function KnowledgeBaseCard({ title, badges, description, footer, meta, docs, art, href, onClick }: Props) {
  const { folder, folio } = paletteOf(title, docs);
  const content = (
    <>
      {/* 外层可能是按钮, 按钮里只能放行内元素, 所以这里全用 span */}
      {/* 上半段撑满卡片宽度 (-mx-5 -mt-5 抵消卡片的内边距), 下边框就是横贯整张卡片的分隔线 */}
      <span className="relative -mx-5 -mt-5 flex flex-1 flex-col overflow-hidden border-b border-line px-5 pt-5 pb-4">
        {/* 水印: 同一张插画放大, 调淡, 微微倾斜, 放在上半段的右下角, 下半截被分隔线 "截断" - 像盒子藏在分隔线后面.
            卡片底色保持白色, 颜色只来自插画本身; 悬停时水印里的纸也会往上抽 */}
        <span aria-hidden="true" className="pointer-events-none absolute -right-3 -bottom-9 w-40 rotate-[-16deg] opacity-(--art-watermark)">
          {art ? art.watermark : <FolderArt count={docs} color={folder} folio={folio} className="w-full" />}
        </span>
        {/* 没有描述时名字和图块垂直居中, 不然名字贴在顶上, 下面空一截 */}
        <span className={`relative flex gap-4 ${description ? "" : "items-center"}`}>
          <span aria-hidden="true" className={`grid size-14 shrink-0 place-items-center rounded-2xl ${art ? art.tileClass : TILE[folder]}`}>
            {art ? art.tile : <FolderArt count={docs} color={folder} folio={folio} className="mt-1.5 w-11" />}
          </span>
          <span className={`min-w-0 ${description ? "pt-1" : ""}`}>
            <span className="block truncate text-lg font-medium tracking-[-0.01em] text-ink">{title}</span>
            {description && <span className="mt-0.5 line-clamp-2 text-sm leading-5 text-graphite">{description}</span>}
          </span>
        </span>
        {badges && <span className="relative mt-3.5 flex flex-wrap gap-1.5">{badges}</span>}
      </span>

      <span className="relative flex items-center gap-3 pt-3.5">
        <span className="min-w-0 flex-1">{footer}</span>
        {meta && (
          <span className="font-mono text-xs text-graphite transition-transform duration-200 group-hover:-translate-x-6">{meta}</span>
        )}
        <ArrowRightIcon className="absolute right-0 size-4 -translate-x-1 text-brand opacity-0 transition duration-200 group-hover:translate-x-0 group-hover:opacity-100" />
      </span>
    </>
  );

  return href ? (
    <Link href={href} className={SHELL}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={SHELL}>
      {content}
    </button>
  );
}
