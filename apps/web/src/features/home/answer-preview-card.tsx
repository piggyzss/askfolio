"use client";

/**
 * 首页预览卡片本体 (客户端组件): 场景数据 + 流式动画的循环.
 * 卡片四周的装饰插画在 answer-preview.tsx (服务端渲染), 不进这个客户端包.
 *
 * 播放的内容: 一问一答 + 引用来源, 循环播放 "流式回答" 的动画 -
 * 和真实的问答 (SSE 一段一段推过来) 是同一种观感. 内容是示例, 每轮换一组 (SCENES: 产品, AI, 前端, 后端, 设计, 产品管理),
 * 让人一眼看出 "什么领域的文档都能问".
 *
 *   完整显示一会儿 → 淡出 → 问题气泡出现 → "正在思考" 三个点 → 回答一段段流出来 (光标跟着走,
 *   引用角标在文字流到时出现) → 来源一个个出现 → 停留 → 淡出, 重来
 *
 * 首屏 (包括服务端渲染, 没有 JS 时) 直接是完整的卡片, 挂载后过一会儿才开始循环, 所以不会一打开就闪一下空白.
 * 还没流出来的文字照样渲染, 只是透明: 占位不变, 卡片高度不会随着打字跳动.
 * 系统开了 "减少动态效果" 就不播, 一直是完整状态.
 */

import { useEffect, useRef, useState } from "react";
import { BookIcon, SparkleIcon } from "@/components/ui/icons";
import { SourceChip } from "@/components/ui/source-chip";
import { TypingDots } from "@/components/ui/typing-dots";

type Segment = { text: string; ink?: boolean } | { cite: number };
type Scene = { kb: string; docs: number; question: string; answer: Segment[]; sources: [string, string] };

// 每轮换一组, 覆盖不同的行业 / 岗位
const SCENES: Scene[] = [
  {
    kb: "Product handbook",
    docs: 12,
    question: "What's the refund policy for annual plans?",
    answer: [
      { text: "Annual plans can be refunded in full within " },
      { text: "30 days", ink: true },
      { text: " of purchase" },
      { cite: 1 },
      { text: ". After that, unused months become " },
      { text: "account credit", ink: true },
      { cite: 2 },
      { text: "." },
    ],
    sources: ["billing-faq.md", "terms-2026.md"],
  },
  {
    kb: "ML research notes",
    docs: 18,
    question: "Which embedding model did we pick for search?",
    answer: [
      { text: "We switched to the " },
      { text: "small embedding model", ink: true },
      { cite: 1 },
      { text: ": recall within 2% of the large one at " },
      { text: "a fifth of the cost", ink: true },
      { cite: 2 },
      { text: "." },
    ],
    sources: ["embed-eval.md", "costs.md"],
  },
  {
    kb: "Frontend guide",
    docs: 24,
    question: "How should a new page fetch its data?",
    answer: [
      { text: "Fetch in a " },
      { text: "Server Component", ink: true },
      { text: " with async/await" },
      { cite: 1 },
      { text: ". Fetch on the client only for " },
      { text: "live updates", ink: true },
      { text: ", like polling" },
      { cite: 2 },
      { text: "." },
    ],
    sources: ["data-fetching.md", "polling.md"],
  },
  {
    kb: "API runbook",
    docs: 9,
    question: "What do we do when the job queue backs up?",
    answer: [
      { text: "Check " },
      { text: "worker health", ink: true },
      { text: " on the dashboard first" },
      { cite: 1 },
      { text: ". If leases keep expiring, " },
      { text: "scale to 4 workers", ink: true },
      { text: " before retrying" },
      { cite: 2 },
      { text: "." },
    ],
    sources: ["queue-runbook.md", "scaling.md"],
  },
  {
    kb: "Design system",
    docs: 31,
    question: "When should I use the primary button?",
    answer: [
      { text: "Only for the " },
      { text: "main action", ink: true },
      { text: " of a section, one per block" },
      { cite: 1 },
      { text: ". Everything else uses the " },
      { text: "secondary or ghost", ink: true },
      { text: " style" },
      { cite: 2 },
      { text: "." },
    ],
    sources: ["buttons.md", "layout-rules.md"],
  },
  {
    kb: "PM playbook",
    docs: 15,
    question: "How do we prioritize the roadmap?",
    answer: [
      { text: "Each idea is scored by " },
      { text: "reach × impact ÷ effort", ink: true },
      { cite: 1 },
      { text: ", and the top ten are reviewed with engineering " },
      { text: "every quarter", ink: true },
      { cite: 2 },
      { text: "." },
    ],
    sources: ["priorities.md", "planning.md"],
  },
];

// 流式进度按 "单位" 计: 每个字符算 1, 每个引用角标算 1
const totalOf = (answer: Segment[]) => answer.reduce((n, s) => n + ("cite" in s ? 1 : s.text.length), 0);

type Frame = { scene: number; question: boolean; thinking: boolean; shown: number; sources: number; visible: boolean };
const FULL: Frame = { scene: 0, question: true, thinking: false, shown: totalOf(SCENES[0].answer), sources: 2, visible: true };
// 重置时保持 visible: false: 先在看不见的时候把内容清空 (并换成下一组场景), 再淡入, 不会看到内容 "闪一下再消失"
const empty = (scene: number): Frame => ({ scene, question: false, thinking: false, shown: 0, sources: 0, visible: false });

// ref: 卡片元素. 卡片滚出屏幕或标签页切到后台时, 播完这一轮就停下, 回来再接着播 - 看不见就不白白重渲染
function useStreamingLoop(ref: React.RefObject<HTMLElement | null>) {
  const [frame, setFrame] = useState<Frame>(FULL);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !ref.current) return;
    let cancelled = false;
    // 同一时刻只有一个计时器在等, 记住它就够了 (卸载时清掉)
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wait = (ms: number) => new Promise<void>((r) => (timer = setTimeout(r, ms)));
    const set = (patch: Partial<Frame>) => !cancelled && setFrame((f) => ({ ...f, ...patch }));

    // 暂停: 看不见时, 在下一轮开始前挂起, 直到重新可见 (wake)
    let onScreen = true;
    let wake: (() => void) | undefined;
    const check = () => !document.hidden && onScreen && wake?.();
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      check();
    });
    io.observe(ref.current);
    document.addEventListener("visibilitychange", check);
    const whenVisible = () =>
      document.hidden || !onScreen ? new Promise<void>((r) => (wake = r)) : Promise.resolve();

    (async () => {
      for (let round = 1; !cancelled; round++) {
        const scene = round % SCENES.length;
        const total = totalOf(SCENES[scene].answer);
        await wait(3200); // 完整状态停留
        await whenVisible();
        if (cancelled) return;
        set({ visible: false });
        await wait(500);
        if (cancelled) return;
        setFrame(empty(scene));
        await wait(400); // 等里面各元素的淡出过渡在看不见时走完
        set({ visible: true });
        await wait(300);
        set({ question: true });
        await wait(700);
        set({ thinking: true });
        await wait(1100);
        set({ thinking: false });
        // 像 SSE 一样: 每次推过来一小段 (1-4 个字符), 间隔不均匀
        for (let n = 0; n < total && !cancelled; ) {
          n = Math.min(total, n + 1 + Math.floor(Math.random() * 4));
          set({ shown: n });
          await wait(35 + Math.random() * 55);
        }
        for (let i = 1; i <= 2; i++) {
          await wait(260);
          set({ sources: i });
        }
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      io.disconnect();
      document.removeEventListener("visibilitychange", check);
    };
  }, [ref]);

  return frame;
}

export function AnswerPreviewCard() {
  const ref = useRef<HTMLDivElement>(null);
  const f = useStreamingLoop(ref);
  const scene = SCENES[f.scene];
  const total = totalOf(scene.answer);
  const streaming = f.shown > 0 && f.shown < total;
  const fade = `transition-opacity duration-500 ${f.visible ? "opacity-100" : "opacity-0"}`;

  return (
    // 高度: 桌面上撑满右栏 (和左栏上下对齐). 手机上跟着内容走, 不预留最高那组的高度 -
    // 换下一组是在淡出看不见的时候, 卡片高度变了只会挪动卡片下面的内容 (在第一屏之外), 不会看到卡片跳
    <div ref={ref} className="flex h-full flex-col rounded-2xl border border-line bg-surface/85 p-5 shadow-composer-focus backdrop-blur-xl md:p-6">
      <div className="flex items-center justify-between border-b border-line pb-4">
        <span className={`flex items-center gap-2 text-sm font-medium text-ink ${fade}`}>
          <BookIcon className="size-4 text-graphite" />
          {scene.kb}
        </span>
        <span className={`font-mono text-xs text-graphite ${fade}`}>{scene.docs} docs</span>
      </div>

      <div className={`flex flex-1 flex-col ${fade}`}>
        <div className="mt-5 flex justify-end">
          <p
            className={`max-w-[85%] rounded-2xl rounded-br-md bg-canvas px-4 py-2.5 text-sm text-ink transition duration-300 ${
              f.question ? "translate-y-0 opacity-100" : "translate-y-1.5 opacity-0"
            }`}
          >
            {scene.question}
          </p>
        </div>

        <div className={`mt-4 flex gap-3 transition-opacity duration-300 ${f.question ? "opacity-100" : "opacity-0"}`}>
          <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg gradient-soft text-ink">
            <SparkleIcon />
          </span>
          <div className="relative">
            {f.thinking && (
              <span className="absolute top-2 left-0 flex gap-1">
                <TypingDots className="size-1.5 bg-graphite" />
              </span>
            )}
            <p className="text-sm leading-relaxed text-graphite">
              <StreamedText answer={scene.answer} shown={f.shown} caret={streaming} />
            </p>
          </div>
        </div>

        <div className="mt-auto flex flex-wrap gap-2 pt-5 pl-9">
          {scene.sources.map((name, i) => (
            <SourceChip
              key={name}
              index={i + 1}
              name={name}
              className={`transition duration-300 ${i < f.sources ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * 按进度渲染回答: 已经流出来的部分正常显示, 后面的部分透明占位; 光标插在分界处 (零宽, 不挤动文字).
 * 光标外层必须是普通的 inline 元素: inline-block 夹在单词中间会变成一个换行点, 单词被提前折到下一行, 流的时候整行跳来跳去
 */
function StreamedText({ answer, shown, caret }: { answer: Segment[]; shown: number; caret: boolean }) {
  let offset = 0;
  const caretEl = (
    <span className="relative">
      <span className="absolute top-0 left-0.5 h-[1.1em] w-px animate-pulse bg-brand" />
    </span>
  );

  return answer.map((seg, i) => {
    const start = offset;
    if ("cite" in seg) {
      offset += 1;
      const on = shown > start;
      return (
        <sup key={i} className={`ml-0.5 font-mono text-[0.7em] text-brand transition-opacity duration-200 ${on ? "" : "opacity-0"}`}>
          {seg.cite}
          {caret && shown === start + 1 && caretEl}
        </sup>
      );
    }
    offset += seg.text.length;
    const cut = Math.max(0, Math.min(seg.text.length, shown - start));
    const atBoundary = caret && cut > 0 && shown <= offset;
    return (
      <span key={i} className={seg.ink ? "text-ink" : undefined}>
        {seg.text.slice(0, cut)}
        {atBoundary && caretEl}
        {cut < seg.text.length && <span className="opacity-0">{seg.text.slice(cut)}</span>}
      </span>
    );
  });
}
