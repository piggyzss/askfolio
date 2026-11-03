import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import Link from "next/link";
import { Hairline } from "@/components/ui/hairline";
import "./globals.css";

// 全站只有两种字体：Plus Jakarta Sans 负责一切文字，JetBrains Mono 只给数字型元信息。
// next/font 在**构建时**下载字体，和网站一起部署，运行时不再请求 Google；
// variable 把字体挂成 CSS 变量，globals.css 的 @theme 把它们接到 font-sans / font-mono。
const sans = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: "Askfolio",
  description: "Turn your documents into answers.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body className="flex min-h-screen flex-col bg-canvas font-sans text-graphite antialiased">
        <header className="mx-auto w-full max-w-5xl px-6 md:px-10">
          <div className="flex h-16 items-center justify-between">
            {/* 字标：askfolio + 品牌色句点 */}
            <Link href="/" className="text-lg font-semibold tracking-[-0.03em] text-ink">
              askfolio<span className="text-brand">.</span>
            </Link>
            <span className="font-mono text-xs text-graphite/70">Day 03</span>
          </div>
          <Hairline />
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-14 md:px-10 md:py-20">{children}</main>

        <footer className="mx-auto w-full max-w-5xl px-6 pb-10 md:px-10">
          <Hairline />
          <div className="flex flex-wrap justify-between gap-2 pt-6 text-sm text-graphite/70">
            <span>Turn your documents into answers.</span>
            <span className="font-mono text-xs">Next.js · FastAPI · MongoDB</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
