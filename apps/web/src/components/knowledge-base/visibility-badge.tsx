"use client";

// 知识库的可见性标签 (锁 = 私有, 地球 = 公开): 知识库页的标题旁、知识库卡片上都用
// 客户端组件 (文案要 useT()), 服务端组件里照样能直接渲染

import { useT } from "@/components/layout/locale-provider";
import { Badge } from "@/components/ui/badge";
import { GlobeIcon, LockIcon } from "@/components/ui/icons";
import type { Visibility } from "@/lib/api/client";

export function VisibilityBadge({ visibility }: { visibility: Visibility }) {
  const t = useT().ui.visibility;
  return visibility === "public" ? <Badge icon={<GlobeIcon />}>{t.public}</Badge> : <Badge icon={<LockIcon />}>{t.private}</Badge>;
}
