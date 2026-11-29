/**
 * Learn 标签最下面「更多练法」(2026-11-26, 方案 B): 学习报告 / 知识点图谱 / 编程练习 / 模拟卷.
 * 以前这四个是知识库标题旁的一排按钮 (和分享、设置、删除挤在一起, 分不清哪个是干什么的); 它们都属于学习, 也都是付费功能,
 * 所以收进 Learn (整个 Learn 标签本来就只给 App 用户, 不另外标). 主角还是上面的「接着练」, 这里只是入口.
 * 两列白卡: 左边彩色小图块里一个线条图标, 名字 + 一句说明, 右边小箭头; 点了进各自的页面.
 * 线上只显示学习报告: 另外三项还没上线 (后端开关 features.more_ways).
 */

import Link from "next/link";
import { useT } from "@/components/layout/locale-provider";
import { panelClasses } from "@/components/ui/card";
import { BookIcon, ChevronRightIcon, CodeIcon, GraphIcon, SparkleIcon } from "@/components/ui/icons";
import { useFeatures } from "@/components/layout/features-provider";
import { routes } from "@/lib/routes";

export function MoreTools({ kbId }: { kbId: string }) {
  const t = useT().learn;
  const tg = useT().kb.graph;
  const moreWays = useFeatures().more_ways;
  const tools = [
    { href: routes.knowledgeBaseReport(kbId), name: t.report.open, note: t.tools.report, Icon: SparkleIcon, tile: "bg-art-lilac/25" },
    { href: routes.knowledgeBaseGraph(kbId), name: tg.open, note: t.tools.graph, Icon: GraphIcon, tile: "bg-art-sky/30" },
    { href: routes.knowledgeBaseCoding(kbId), name: t.coding.open, note: t.tools.coding, Icon: CodeIcon, tile: "bg-art-mint/30" },
    { href: routes.knowledgeBaseExams(kbId), name: t.exam.open, note: t.tools.exam, Icon: BookIcon, tile: "bg-cream" },
  ].filter((tool) => moreWays || tool.href === routes.knowledgeBaseReport(kbId));
  return (
    <section className="mt-9">
      <h3 className="text-sm font-medium text-ink">{t.tools.title}</h3>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {tools.map(({ href, name, note, Icon, tile }) => (
          <li key={href}>
            <Link href={href} className={`${panelClasses} group flex items-center gap-3 p-3.5 transition-colors hover:border-brand/30`}>
              <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-ink ${tile}`}>
                <Icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium text-ink">{name}</span>
                <span className="block truncate text-[13px] text-graphite">{note}</span>
              </span>
              <ChevronRightIcon className="size-4 text-graphite/60 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
