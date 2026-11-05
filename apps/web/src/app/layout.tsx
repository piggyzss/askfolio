import type { Metadata } from "next";
import { Figtree, Source_Code_Pro } from "next/font/google";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import "./globals.css";

// 全站只有两种字体：Figtree 负责一切文字（几何感、圆润，大字号用常规字重也好看），
// Source Code Pro 只给数字型元信息。
// next/font 在**构建时**下载字体，和网站一起部署，运行时不再请求 Google；
// variable 把字体挂成 CSS 变量，globals.css 的 @theme 把它们接到 font-sans / font-mono。
const sans = Figtree({ subsets: ["latin"], variable: "--font-figtree" });
const mono = Source_Code_Pro({ subsets: ["latin"], variable: "--font-source-code" });

export const metadata: Metadata = {
  title: "Askfolio",
  description: "Turn your documents into answers.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body className="flex min-h-screen flex-col bg-canvas font-sans text-graphite antialiased">
        <SiteHeader />

        <main className="mx-auto w-full max-w-5xl flex-1 px-6 pt-10 pb-20 md:px-10 md:pt-12 md:pb-24">{children}</main>

        <SiteFooter />
      </body>
    </html>
  );
}
