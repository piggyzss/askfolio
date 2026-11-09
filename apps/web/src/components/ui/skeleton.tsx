/**
 * 加载占位 (骨架屏): 页面在服务端取数时先显示内容的大致轮廓, 而不是一片空白或者 "点了没反应".
 *   Skeleton      一块灰色占位, 尺寸由调用方用 className 给
 *   PageSkeleton  详情页 (知识库页) 的通用轮廓: 返回链接 → 页面头部 → 一个内容块 → 列表
 * 各路由的 loading.tsx 只是引用这里的组件.
 */

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-full bg-ink/[0.06] motion-reduce:animate-none ${className}`} />;
}

export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading">
      <Skeleton className="h-4 w-16" />
      <div className="mt-8">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="mt-4 h-9 w-2/3 max-w-md" />
        <Skeleton className="mt-4 h-4 w-1/2 max-w-sm" />
      </div>
      <Skeleton className="mt-8 h-28 w-full rounded-2xl" />
      <Skeleton className="mt-14 h-6 w-36" />
      <div className="mt-5 space-y-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-16 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
