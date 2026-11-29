import { desktopPlatform } from "@/lib/desktop-server";
import type { Metadata } from "next";
import { Figtree, Source_Code_Pro, Special_Elite } from "next/font/google";
// 中文字体 MiSans (小米开源, 可免费商用): 按字符范围切成几百个小文件, 页面上出现中文时浏览器只下载用到的那几块.
// 从 node_modules 引入: 字体文件随网站一起打包部署, 运行时不请求第三方 CDN. 字重: 300 (小字) / 350 (正文) / 400 / 500
import "misans/lib/Normal/MiSans-Light.min.css";
import "misans/lib/Normal/MiSans-Normal.min.css";
import "misans/lib/Normal/MiSans-Regular.min.css";
import "misans/lib/Normal/MiSans-Medium.min.css";
// 首页中文大标题: 京华老宋体 (老式铅字印刷的宋体, 笔画边缘有油墨扩散的感觉; 只用这一处, 按字符切块, 只下载标题里用到的字).
// 标题里的英文 (askfolio.) 配打字机字体 Special Elite (下面的 next/font). 合起来是 "机打油墨" 的感觉
import "@chinese-fonts/jhlst/dist/京華老宋体v2_002/result.css";
import { FeaturesProvider } from "@/components/layout/features-provider";
import { LocaleProvider } from "@/components/layout/locale-provider";
import { HTML_LANG } from "@askfolio/core/i18n";
import { getFeatures } from "@/lib/features";
import { getLocale, getT } from "@/lib/i18n-server";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

// next/font 在**构建时**下载字体, 和网站一起部署, 运行时不再请求 Google;
// variable 把字体挂成 CSS 变量, globals.css 的 @theme 把它们接到 font-sans / font-mono.
const sans = Figtree({ subsets: ["latin"], variable: "--font-figtree" });
const mono = Source_Code_Pro({ subsets: ["latin"], variable: "--font-source-code" });
const typewriter = Special_Elite({ weight: "400", subsets: ["latin"], variable: "--font-typewriter" });

// 描述跟着界面语言走, 所以是 generateMetadata (每次请求按 cookie 取文案), 不是固定的 metadata
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: "Askfolio",
    description: t.common.meta.description,
    // iOS 主屏幕图标不认 SVG, 所以另有一张 PNG
    icons: {
      icon: { url: "/assets/logo.svg", type: "image/svg+xml" },
      apple: "/assets/apple-touch-icon.png",
    },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [locale, desktop, features] = await Promise.all([getLocale(), desktopPlatform(), getFeatures()]);
  return (
    // suppressHydrationWarning: THEME_SCRIPT 会在水合前给 <html> 加上 .dark, 和服务端渲染的 class 不一样, 这是预期的
    <html
      lang={HTML_LANG[locale]}
      // desktop-app: 桌面 App 的窗口里整体紧凑一档 (globals.css 把基准字号调小, rem 算的字号和间距一起缩)
      className={`${sans.variable} ${mono.variable} ${typewriter.variable} ${desktop ? "desktop-app" : ""}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col bg-canvas font-sans text-graphite antialiased">
        {/* 顶栏, 页脚在路由分组的布局里: 普通页面 (site) 有, 单独看文档的页面 (viewer) 没有. 见 components/layout/site-chrome.tsx */}
        <LocaleProvider locale={locale}>
          <FeaturesProvider features={features}>{children}</FeaturesProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
