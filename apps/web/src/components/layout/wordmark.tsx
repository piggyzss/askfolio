import Link from "next/link";
import { routes } from "@/lib/routes";

// 字标, 顶栏和页脚共用. inverse: 放在紫色顶栏上 (桌面 App), 整个字标用顶栏上的字色 (彩色字母在紫底上看不清)
export function Wordmark({ inverse = false }: { inverse?: boolean }) {
  return (
    <Link href={routes.home} className={`text-lg font-semibold tracking-[-0.02em] ${inverse ? "text-on-titlebar" : "text-ink"}`}>
      {inverse ? "askfolio." : <WordmarkLetters />}
    </Link>
  );
}

/** 字标的几个字母和颜色 (a / f / 最后一个 o 彩色, 句点品牌紫): 字体和字号跟着外面走, 首页大标题里也用它 */
export function WordmarkLetters() {
  return (
    <span className="whitespace-nowrap">
      <span className="text-mark-lilac">a</span>sk<span className="text-mark-butter">f</span>oli
      <span className="text-mark-sky">o</span>
      <span className="text-brand">.</span>
    </span>
  );
}
