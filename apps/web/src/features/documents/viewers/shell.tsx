"use client";

/**
 * 查看器的共用外壳: 所有格式都是同样的两个视图, 同样的顶栏. 各个查看器只提供 "Preview 显示什么".
 *
 *   顶栏    左边切换视图, 右边「Open in new tab」(只在 Preview 时) + 复制
 *   Preview 看文档的样子 (渲染后的 Markdown, Word 的排版, PDF 阅读器), 由查看器传进来
 *   Indexed 被索引的那份文字 (规范文本): Askfolio 检索, 引用的就是它, 引用的高亮也只在这里
 *
 * 视图名按概念起, 不按格式起: 同一个概念不同格式用同一个词, 用户只记两个.
 * 从引用点过来 (有高亮) 时默认打开 Indexed: 只有规范文本里能找回字符位置.
 */

import { useState } from "react";
import { buttonClasses } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { ExternalLinkIcon } from "@/components/ui/icons";
import { Segmented } from "@/components/ui/segmented";
import { TextView, validRange } from "./text-view";
import type { Range } from "./types";

type View = "preview" | "indexed";

export function ViewerShell({
  text,
  highlight,
  footer,
  preview,
  openHref,
  indexedBanner,
}: {
  text: string;
  highlight?: Range;
  /** Indexed 视图下面的一行说明 (比如 "只显示了前面一部分"); 用规范文本做预览的格式自己在 Preview 里也放一份 */
  footer?: React.ReactNode;
  preview: React.ReactNode;
  /** 「Open in new tab」打开哪里: PDF 是原文件, 其他格式是单独的文档查看页 */
  openHref: string;
  /** Indexed 视图上方的一行 (PDF: "高亮的这段在第 N 页"), 拿到切回 Preview 的函数 */
  indexedBanner?: (showPreview: () => void) => React.ReactNode;
}) {
  const range = validRange(text, highlight);
  const [view, setView] = useState<View>(range ? "indexed" : "preview");

  return (
    <>
      <div className="sticky top-0 z-10 flex min-h-11 items-center justify-between gap-3 border-b border-line bg-canvas py-1.5 pr-1.5 pl-3 md:pl-4">
        <Segmented
          label="View"
          size="xs"
          options={[
            { value: "preview", label: "Preview" },
            {
              value: "indexed",
              label: "Indexed",
              hint: "The text Askfolio searches and cites. Citations are highlighted here.",
            },
          ]}
          value={view}
          onChange={setView}
        />
        {/* 手机上两个都只留图标 (顶栏放不下几段文字), 文字只给读屏软件 */}
        <span className="flex items-center gap-0.5">
          {view === "preview" && (
            <a href={openHref} target="_blank" rel="noopener" className={buttonClasses("ghost", "sm")}>
              <ExternalLinkIcon />
              <span className="sr-only sm:not-sr-only">Open in new tab</span>
            </a>
          )}
          <CopyButton text={text} />
        </span>
      </div>
      {view === "preview" ? (
        preview
      ) : (
        <>
          {indexedBanner?.(() => setView("preview"))}
          <TextView text={text} range={range} />
          {footer}
        </>
      )}
    </>
  );
}

/** 单独的文档查看页里 (没有顶栏, 只有预览): 预览内容放在一张圆角卡片上, 周围是深色 */
export function StandaloneCard({ children }: { children: React.ReactNode }) {
  return <div className="overflow-clip rounded-2xl bg-surface">{children}</div>;
}
