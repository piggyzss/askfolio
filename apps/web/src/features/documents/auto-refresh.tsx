"use client";

/**
 * 有文档还在处理时, 每 2 秒让页面重新取一次数.
 *
 * router.refresh() 不是整页刷新: 它让 Next.js 在服务端重新渲染当前路由的
 * Server Components, 把新的 RSC Payload 合并进页面, 客户端状态 (比如表单里选的文件) 不丢.
 *
 * 这是最简单的 "异步任务进度" 方案: 轮询. Day 4 做流式问答时会用 SSE,
 * 到时可以对比两者的取舍 - 轮询简单, 无状态, 浪费一些请求; 推送实时, 但连接要维护.
 */

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function AutoRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => router.refresh(), 2000);
    return () => clearInterval(timer);
  }, [active, router]);
  return null;
}
