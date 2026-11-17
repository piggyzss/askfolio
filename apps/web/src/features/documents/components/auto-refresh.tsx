"use client";

/**
 * 有文档还在处理时, 等它们处理完再让页面重新取数.
 *
 * 做法: 每 2 秒问一次很小的状态接口 (routes.api.documentStatus, 只返回文档状态的指纹),
 * 指纹和页面现在的不一样 (有文档处理完 / 失败了) 才 router.refresh().
 * 原来是每 2 秒直接 router.refresh(): 每次都在服务端重跑整页 (知识库, 文档列表, 模型设置), 再把整页传回来,
 * 而大多数时候什么都没变.
 *
 * router.refresh() 不是整页刷新: 它让 Next.js 在服务端重新渲染当前路由的 Server Components,
 * 把新的 RSC Payload 合并进页面, 客户端状态 (正在看的回答, 答到一半的一轮) 不丢.
 *
 * 这是最简单的 "异步任务进度" 方案: 轮询. 推送 (SSE) 更实时, 但连接要维护; 文档处理一般几秒, 轮询够用.
 */

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { routes } from "@/lib/routes";

export function AutoRefresh({ kbId, statusKey, active }: { kbId: string; statusKey: string; active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(async () => {
      const res = await fetch(routes.api.documentStatus(kbId), { cache: "no-store" }).catch(() => null);
      const body = res?.ok ? ((await res.json()) as { key?: string }) : null;
      // 取不到 (网络抖了, 刚被删了) 就等下一次; 变了才重新渲染整页
      if (body?.key !== undefined && body.key !== statusKey) router.refresh();
    }, 2000);
    return () => clearInterval(timer);
  }, [active, kbId, statusKey, router]);
  return null;
}
