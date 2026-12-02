import type { NextConfig } from "next";

/**
 * 旧地址：Vercel 送的默认域名。2026-11-28 换成 askfolio.net 之后，访问旧地址的所有请求都 308 跳到新域名的同一路径（路径和参数原样带上）。
 * 为什么不删掉旧地址：手机 App 构建版本 3 里写死的是它（App 打开 旧地址/mobile/sign-in 走 GitHub / Google 登录），
 * 跳转以后老版本也能登录；GitHub 的回调只登记新域名。
 * 只认这一个域名：Vercel 每次部署生成的预览地址（*-xxx.vercel.app）不跳，照常能看。
 * 写在这里而不是 middleware：middleware 不经过 /api/auth 和静态文件，这里对所有路径都生效。
 */
const OLD_HOST = "askfolio-opal.vercel.app";
const NEW_ORIGIN = "https://askfolio.net";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: OLD_HOST }],
        destination: `${NEW_ORIGIN}/:path*`,
        permanent: true, // 308：浏览器和搜索引擎记住新地址；308 不会把 POST 改成 GET
      },
    ];
  },
  // 博客文章 (content/blog/*.md) 和文档站 (content/docs/**/*.md) 是页面在运行时用 fs 读的, 构建时的依赖追踪看不出来:
  // 明确打进服务端的包, 否则部署到 Vercel 后读不到 (本地 dev 不受影响). 几篇 Markdown 很小, 对所有路由都带上
  outputFileTracingIncludes: { "/**": ["./content/blog/**/*", "./content/docs/**/*"] },
  // 共享包 (packages/core, packages/tokens) 发布的是 TypeScript 源码, 不先编译: 由 Next 顺手编译它
  transpilePackages: ["@askfolio/core", "@askfolio/tokens"],
  experimental: {
    serverActions: {
      // Server Action 的请求体默认上限是 1MB, 超了 Next.js 直接拒绝, 根本到不了 FastAPI.
      // 后端上限 4MB (src/features/documents/upload-rules.ts), 这里留到 6MB (multipart 编码有额外开销), 让 413 由后端统一给出.
      bodySizeLimit: "6mb",
    },
  },
};

export default nextConfig;
