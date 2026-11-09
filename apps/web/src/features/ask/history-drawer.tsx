"use client";

/**
 * 问答历史: Ask 面板标题栏右边的 "History" 按钮, 点开从右侧滑出抽屉, 里面按对话的样子列出以前问过的问题.
 *
 * 为什么主区域只放当前这一问, 历史收进抽屉: 这不是聊天产品, 每次提问都是独立的一问一答;
 * 把所有问答往下堆, 页面会像聊天记录一样越滚越长, 提问框和文档反而被挤走.
 *
 * 按时间倒序: 最新的在最上面, 打开就能看到刚问过的. 按天分组, 每天开头一条写着日期的分隔线;
 * 每一条下面是时间, 以后有了引用 (Day 6) 再加上来源文档的小胶囊 (SourceChip), 点开文档抽屉.
 *
 * 数据: 每次打开抽屉现取最新的一页 (见 actions.ts), 更早的点最下面的 "Show earlier questions" 再取,
 * 接在后面. 后端本来就按时间倒序给 (最新的在前), 原样显示.
 */

import { useRef, useState } from "react";
import { Drawer } from "@/components/ui/drawer";
import { HistoryIcon } from "@/components/ui/icons";
import { formatDay, formatTime, plural } from "@/lib/format";
import { textLinkClasses } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import type { AskHistoryItem } from "@/lib/api/client";
import { loadHistoryAction } from "./actions";
import { AnswerText, Exchange } from "./exchange";

// items 是从新到旧 (显示顺序); total 是全部条数, 已有的比它少就说明后面还有更早的
type Loaded = { items: AskHistoryItem[]; total: number };

export function HistoryDrawer({ kbId }: { kbId: string }) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  // 每次打开记一个编号: 快速关了又开时, 先发出的那次请求晚回来, 不能盖掉新的结果
  const requestRef = useRef(0);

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

  // 取更早的一页, 接在最后面. 失败时抛出去, 由列表显示提示
  async function loadEarlier() {
    if (!loaded) return;
    const page = await loadHistoryAction(kbId, loaded.items.at(-1)?.id);
    setLoaded({ items: [...loaded.items, ...page.items], total: page.total });
  }

  return (
    <>
      <button
        type="button"
        onClick={show}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-sm text-graphite transition hover:bg-ink/5 hover:text-ink focus-ring"
      >
        <HistoryIcon />
        History
      </button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="History"
        meta={loaded && plural(loaded.total, "question")}
      >
        {failed ? (
          <Note>Couldn&apos;t load your history. Close this and try again.</Note>
        ) : !loaded ? (
          <Note>Loading…</Note>
        ) : loaded.items.length === 0 ? (
          <Note>Questions you ask will show up here.</Note>
        ) : (
          <HistoryList
            items={loaded.items}
            hasEarlier={loaded.items.length < loaded.total}
            onLoadEarlier={loadEarlier}
          />
        )}
      </Drawer>
    </>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="px-6 py-10 text-center text-sm text-graphite">{children}</p>;
}

function HistoryList({
  items,
  hasEarlier,
  onLoadEarlier,
}: {
  items: AskHistoryItem[];
  hasEarlier: boolean;
  onLoadEarlier: () => Promise<void>;
}) {
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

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
          const day = formatDay(item.created_at);
          // 和上一条 (更新的那条) 不是同一天 (第一条也算): 先画一条日期分隔线
          const newDay = i === 0 || day !== formatDay(items[i - 1].created_at);
          return (
            <li key={item.id}>
              {newDay && <DayDivider day={day} />}
              <Exchange
                question={item.question}
                footer={
                  <p className="flex flex-wrap items-center gap-x-2 text-xs text-graphite">
                    <span className="font-mono">{formatTime(item.created_at)}</span>
                    {item.status === "stopped" && <span>· Stopped before the answer finished.</span>}
                    <span className="ml-1">
                      <CopyButton text={item.answer} subtle />
                    </span>
                  </p>
                }
              >
                <AnswerText text={item.answer} />
              </Exchange>
            </li>
          );
        })}
      </ol>
      {hasEarlier && (
        <p className="mt-8 text-center text-xs text-graphite">
          {failed && <span className="mr-2">Couldn&apos;t load them.</span>}
          <button type="button" onClick={earlier} disabled={loading} className={textLinkClasses}>
            {loading ? "Loading…" : failed ? "Try again" : "Show earlier questions"}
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
