import Link from "next/link";
import { routes } from "@/lib/routes";

// 字标：askfolio + 品牌色句点。顶栏和页脚共用
export function Wordmark() {
  return (
    <Link href={routes.home} className="text-lg font-semibold tracking-[-0.02em] text-ink">
      askfolio<span className="text-brand">.</span>
    </Link>
  );
}
