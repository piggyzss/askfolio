/**
 * 文档站目录页每一页卡片上的小图块 (2026-12-02 作者选的方案 A): 一个产品自己的线性图标 + 一块淡色底.
 * 按页面的 slug 挑; 以后新加的页没登记时用一本书.
 */

import type { ComponentType } from "react";
import { BoltIcon, ChatIcon, CodeIcon, DocsIcon, LinkIcon, SettingsIcon, SparkleIcon } from "@/components/ui/icons";

type IconProps = { className?: string };

const ICONS: Record<string, { Icon: ComponentType<IconProps>; tile: string }> = {
  introduction: { Icon: SparkleIcon, tile: "bg-art-lilac/30" },
  mcp: { Icon: LinkIcon, tile: "bg-art-sky/35" },
  "mcp-setup": { Icon: BoltIcon, tile: "bg-art-mint/35" },
  "mcp-tools": { Icon: CodeIcon, tile: "bg-art-peach/35" },
  "mcp-prompts": { Icon: ChatIcon, tile: "bg-cream" },
  "mcp-tokens": { Icon: SettingsIcon, tile: "bg-ink/[0.06]" },
};

export function PageIcon({ slug }: { slug: string }) {
  const { Icon, tile } = ICONS[slug] ?? { Icon: DocsIcon, tile: "bg-art-lilac/30" };
  return (
    <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center rounded-xl text-ink ${tile}`}>
      <Icon className="size-5" />
    </span>
  );
}
