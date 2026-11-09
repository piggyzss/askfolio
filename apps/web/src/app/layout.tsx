import type { Metadata } from "next";
import { Figtree, Source_Code_Pro } from "next/font/google";
import { OverlayScrollbar } from "@/components/layout/overlay-scrollbar";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

// next/font 在**构建时**下载字体, 和网站一起部署, 运行时不再请求 Google;
// variable 把字体挂成 CSS 变量, globals.css 的 @theme 把它们接到 font-sans / font-mono.
const sans = Figtree({ subsets: ["latin"], variable: "--font-figtree" });
const mono = Source_Code_Pro({ subsets: ["latin"], variable: "--font-source-code" });

export const metadata: Metadata = {
  title: "Askfolio",
  description: "Turn your documents into answers.",
  // iOS 主屏幕图标不认 SVG, 所以另有一张 PNG
  icons: {
    icon: { url: "/assets/logo.svg", type: "image/svg+xml" },
    apple: "/assets/apple-touch-icon.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: THEME_SCRIPT 会在水合前给 <html> 加上 .dark, 和服务端渲染的 class 不一样, 这是预期的
    <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col bg-canvas font-sans text-graphite antialiased">
        <SiteHeader />

        {/* 手机上上下留白收紧: 第一屏放下尽量多的内容.
            overflow-x-clip: 有些装饰 (首页的光晕, 渐隐遮罩) 故意伸出页面边缘, 不能因此出现横向滚动条.
            用 clip 不用 hidden: hidden 会让 main 变成滚动容器, 里面的 sticky 就失效了 */}
        <main className="mx-auto w-full max-w-5xl flex-1 overflow-x-clip px-6 pt-6 pb-14 md:px-10 md:pt-12 md:pb-24">
          {children}
        </main>

        <SiteFooter />
        {/* 全站的竖向滚动条: 浮在内容上, 滚动时才出现 */}
        <OverlayScrollbar />
      </body>
    </html>
  );
}
