import Link from "next/link";
import { routes } from "@/lib/routes";

// 字标, 顶栏和页脚共用
export function Wordmark() {
  return (
    <Link href={routes.home} className="text-lg font-semibold tracking-[-0.02em] text-ink">
      <span className="text-mark-lilac">a</span>sk<span className="text-mark-butter">f</span>oli
      <span className="text-mark-sky">o</span>
      <span className="text-brand">.</span>
    </Link>
  );
}
