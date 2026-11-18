"use client";

/**
 * 问答历史: Ask 卡片右上角的 "History" 按钮, 点开从右侧滑出抽屉, 里面按对话的样子列出以前问过的问题.
 *
 * 为什么主区域只放当前这一问, 历史收进抽屉: 这不是聊天产品, 每次提问都是独立的一问一答;
 * 把所有问答往下堆, 页面会像聊天记录一样越滚越长, 提问框和文档反而被挤走.
 *
 * 按时间倒序: 最新的在最上面, 打开就能看到刚问过的. 按天分组, 每天开头一条写着日期的分隔线;
 * 每一条下面是引用的来源文档 (点了打开文档抽屉, 高亮被引用的那段) 和时间.
 *
 * 数据: 每次打开抽屉现取最新的一页 (见 actions.ts), 更早的点最下面的 "Show earlier questions" 再取,
 * 接在后面. 后端本来就按时间倒序给 (最新的在前), 原样显示.
 */

import { useRef, useState } from "react";
import { Drawer } from "@/components/ui/drawer";
import { HistoryIcon } from "@/components/ui/icons";
import { formatDay, formatFullDate, formatTime } from "@askfolio/core/format";
import { useLocale, useT } from "@/components/layout/locale-provider";
import { Button, textLinkClasses } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import type { AskHistoryItem } from "@/lib/api/client";
import { loadHistoryAction } from "../actions";
import { CitedSources } from "./citations";
import { AnswerText, Exchange } from "./exchange";

// items 是从新到旧 (显示顺序); total 是全部条数, 已有的比它少就说明后面还有更早的
type Loaded = { items: AskHistoryItem[]; total: number };

export function HistoryDrawer({ kbId, kbName }: { kbId: string; kbName: string }) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  // 每次打开记一个编号: 快速关了又开时, 先发出的那次请求晚回来, 不能盖掉新的结果
  const requestRef = useRef(0);
  const t = useT().ask.history;

  async function show() {
    const request = ++requestRef.current;
    setOpen(true);
    setLoaded(null);
    setFailed(false);
    try {
      const page = await loadHistoryAction(kbId);
      if (request === requestRef.current) setLoaded({ items: page.items, total: page.total });
    } catch {
      if (request === requestRef.current) setFailed(true);
    }
  }

  // 取更早的一页, 接在最后面. 失败时抛出去, 由列表显示提示.
  // 和 show 共用编号: 取的过程中抽屉关了又开 (列表已经换成新取的), 晚回来的这一页不能接到新列表后面
  async function loadEarlier() {
    if (!loaded) return;
    const request = requestRef.current;
    const page = await loadHistoryAction(kbId, loaded.items.at(-1)?.id);
    if (request === requestRef.current) setLoaded({ items: [...loaded.items, ...page.items], total: page.total });
  }

  return (
    <>
      <Button variant="ghost" size="compact" onClick={show}>
        <HistoryIcon />
        {t.button}
      </Button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={t.title}
        // 和其他抽屉一样: 一行大标题 + 一行元信息. 元信息说清楚 "哪个知识库, 有多少, 最近一次是什么时候";
        // 数量和时间来自已经取到的第一页, 不多请求; 还没取到时先只显示知识库
        meta={<HistoryMeta kbName={kbName} total={loaded?.total} latest={loaded?.items[0]?.created_at} />}
      >
        {failed ? (
          <Note>{t.loadFailed}</Note>
        ) : !loaded ? (
          <Note>{t.loading}</Note>
        ) : loaded.items.length === 0 ? (
          <Note>{t.empty}</Note>
        ) : (
          <HistoryList
            kbId={kbId}
            items={loaded.items}
            hasEarlier={loaded.items.length < loaded.total}
            onLoadEarlier={loadEarlier}
          />
        )}
      </Drawer>
    </>
  );
}

// 列表是从新到旧, 第一条就是最近一次提问
function HistoryMeta({ kbName, total, latest }: { kbName: string; total?: number; latest?: string }) {
  const t = useT().ask.history;
  const locale = useLocale();
  return (
    <>
      <span className="min-w-0 truncate">{kbName}</span>
      {total !== undefined && (
        <>
          <span aria-hidden>·</span>
          <span>{t.count(total)}</span>
        </>
      )}
      {latest && (
        <>
          <span aria-hidden>·</span>
          <span>
            {t.lastAsked} <span className="font-mono">{formatFullDate(latest, locale)}</span>
          </span>
        </>
      )}
    </>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="px-6 py-10 text-center text-sm text-graphite">{children}</p>;
}

function HistoryList({
  kbId,
  items,
  hasEarlier,
  onLoadEarlier,
}: {
  kbId: string;
  items: AskHistoryItem[];
  hasEarlier: boolean;
  onLoadEarlier: () => Promise<void>;
}) {
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const t = useT().ask.history;
  const locale = useLocale();

  // 更早的接在下面, 眼前的内容不会被推走, 不用另外处理滚动位置
  async function earlier() {
    setLoading(true);
    setFailed(false);
    try {
      await onLoadEarlier();
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="px-5 py-6 md:px-6">
      <ol className="space-y-8">
        {items.map((item, i) => {
          const day = formatDay(item.created_at, locale);
          // 和上一条 (更新的那条) 不是同一天 (第一条也算): 先画一条日期分隔线
          const newDay = i === 0 || day !== formatDay(items[i - 1].created_at, locale);
          return (
            <li key={item.id}>
              {newDay && <DayDivider day={day} />}
              <Exchange
                question={item.question}
                footer={
                  // 点来源: 文档抽屉叠在历史抽屉上面打开, 关掉它就回到历史里原来的位置
                  <div className="space-y-2.5">
                    <CitedSources text={item.answer} sources={item.sources} kbId={kbId} />
                    <p className="flex flex-wrap items-center gap-x-2 text-xs text-graphite">
                      <span className="font-mono">{formatTime(item.created_at, locale)}</span>
                      {item.status === "stopped" && <span>· {t.stopped}</span>}
                      <span className="ml-1">
                        <CopyButton text={item.answer} subtle />
                      </span>
                    </p>
                  </div>
                }
              >
                <AnswerText text={item.answer} sources={item.sources} kbId={kbId} />
              </Exchange>
            </li>
          );
        })}
      </ol>
      {hasEarlier && (
        <p className="mt-8 text-center text-xs text-graphite">
          {failed && <span className="mr-2">{t.earlierFailed}</span>}
          <button type="button" onClick={earlier} disabled={loading} className={textLinkClasses}>
            {loading ? t.loading : failed ? t.tryAgain : t.showEarlier}
          </button>
        </p>
      )}
    </div>
  );
}

// 一天的开头: 两边细线, 中间直接写完整日期 (不加底色和边框)
function DayDivider({ day }: { day: string }) {
  return (
    <p className="mb-6 flex items-center gap-4 text-xs font-medium text-graphite">
      <span className="h-px flex-1 bg-line" />
      {day}
      <span className="h-px flex-1 bg-line" />
    </p>
  );
}
