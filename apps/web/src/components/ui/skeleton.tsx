"use client";

/**
 * 加载占位 (骨架屏): 页面在服务端取数时先显示内容的大致轮廓, 而不是一片空白或者 "点了没反应".
 *   Skeleton      一块灰色占位, 尺寸由调用方用 className 给
 *   PageSkeleton  知识库页的轮廓: 返回链接 → 标题 → 概况 → 三个标签 → 一整块卡片
 * 各路由的 loading.tsx 只是引用这里的组件. 客户端组件只是为了用 useT() 取 "Loading" 的文案.
 */

import { useT } from "@/components/layout/locale-provider";

// 形状: pill 胶囊 (一行字, 默认) / tile 小圆角方块 (文件图块). 用参数选, 不让调用方在 className 里写圆角:
// 两个圆角类同时写, 生效的是 CSS 里排在后面的那个, 不一定是调用方的 (之前的大椭圆就是这么来的)
const SHAPES = { pill: "rounded-full", tile: "rounded-lg" };

export function Skeleton({ shape = "pill", className = "" }: { shape?: keyof typeof SHAPES; className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse bg-ink/[0.06] motion-reduce:animate-none ${SHAPES[shape]} ${className}`} />;
}

export function PageSkeleton() {
  // 和知识库页的版式一一对应 (间距也一样), 取到数据后内容落在原位:
  // 返回链接 → 标题 → 概况一行 → 三个标签 (下面一条底线) → 一块白色卡片, 卡片里是搜索框和几行列表的轮廓.
  // 大块的内容区不画成一整块灰色 (圆角大了像个大椭圆), 而是白卡片里放几条细的占位, 和真实内容的样子接近
  const t = useT().ui;
  return (
    <div role="status" aria-label={t.loading}>
      <Skeleton className="-mt-1 h-4 w-14 md:-mt-4" />
      <div className="mt-5">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="mt-3 h-4 w-72 max-w-full" />
      </div>
      <div className="mt-7 flex gap-6 border-b border-line pb-3">
        {["w-20", "w-8", "w-12"].map((w) => (
          <Skeleton key={w} className={`h-4 ${w}`} />
        ))}
      </div>
      <div className="mt-6 rounded-2xl border border-line bg-surface p-4 shadow-card md:p-6">
        <Skeleton className="h-9 w-full" />
        <div className="mt-5 space-y-5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton shape="tile" className="size-9" />
              <Skeleton className={`h-3.5 ${["w-40", "w-56", "w-32", "w-48"][i]}`} />
              <Skeleton className="ml-auto h-5 w-16" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
