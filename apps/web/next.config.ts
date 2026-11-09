import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Server Action 的请求体默认上限是 1MB, 超了 Next.js 直接拒绝, 根本到不了 FastAPI.
      // 后端上限 4MB (src/features/documents/upload-rules.ts), 这里留到 6MB (multipart 编码有额外开销), 让 413 由后端统一给出.
      bodySizeLimit: "6mb",
    },
  },
};

export default nextConfig;
