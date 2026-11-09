import { PageSkeleton } from "@/components/ui/skeleton";

// 服务端取数期间先显示页面轮廓 (Next.js 的 loading.tsx 约定, 自动包成 Suspense 边界)
export default function Loading() {
  return <PageSkeleton />;
}
