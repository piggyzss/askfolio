"use client";

/**
 * Markdown 渲染成我们自己的样式. 两处在用:
 *   answer   回答 (模型输出的 Markdown) - 气泡里, 标题不需要很大
 *   document 文档抽屉里 Markdown 文档的 Preview - 像一篇文章, 标题有层次
 *   article  博客文章 (/blog, 我们自己写的): 站内链接在本页打开, 能显示 /assets/blog/ 下的配图
 *
 * 回答和文档是什么格式无关: 不管原文是 md, txt 还是以后的 PDF, 模型的回答都是 Markdown 风格的文本.
 *
 * - react-markdown: Markdown → React 元素. 不用 dangerouslySetInnerHTML, 也没装 rehype-raw,
 *   所以模型输出的 <script> 之类的原始 HTML 只会当成普通文字显示, 不会被执行 (防注入).
 * - remark-gfm: GitHub 风格的扩展 - 表格, 删除线, 任务列表, 裸链接自动变成链接.
 * - components: 每种元素映射到我们自己的样式, 不用浏览器默认样式, 也不用排版插件.
 *
 * 流式时 Markdown 经常是 "半截的" (比如代码块只出了开头那行 ```): 解析器会先按代码块显示,
 * 后面的字到了自然变完整, 不会报错或乱掉.
 *
 * 公式: 回答里的 LaTeX ($…$ 这些) 先转成普通文字 (CO₂, →, ²), 规则在 @askfolio/core/math, 和手机同一条;
 * 文档 Preview 不转 (那是用户自己的原文).
 *
 * 引用角标: 传了 cite 时, 正文里的 [1] [2] 变成调用方给的元素 (回答里是可点的小角标).
 * 由一个小的 remark 插件做: 只改普通文字, 代码块和行内代码里的 [1] (比如 arr[1]) 原样保留.
 * 回答下面的来源列表用 citedNumbers (syntax.ts) 数引用, 和插件是同一条规则.
 */

import { createContext, isValidElement, lazy, memo, Suspense, use } from "react";
import { plainMath } from "@askfolio/core/math";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { textLinkClasses } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { CITE_PREFIX, remarkCitations, splitMarkdownBlocks } from "./syntax";

type Variant = "answer" | "document" | "article";

// 标题: 回答气泡里比正文大一点就够了; 文档预览像文章, 一级标题最大, 二级标题上面多留一点空
const HEADINGS: Record<Variant, Components> = {
  answer: {
    h1: ({ children }) => <h3 className="text-[17px] font-medium text-ink">{children}</h3>,
    h2: ({ children }) => <h3 className="text-[17px] font-medium text-ink">{children}</h3>,
    h3: ({ children }) => <h4 className="text-[15px] font-medium text-ink">{children}</h4>,
    h4: ({ children }) => <h4 className="text-[15px] font-medium text-ink">{children}</h4>,
  },
  document: {
    h1: ({ children }) => <h1 className="text-2xl font-normal tracking-[-0.02em] text-ink">{children}</h1>,
    h2: ({ children }) => <h2 className="pt-4 text-xl font-medium tracking-[-0.01em] text-ink">{children}</h2>,
    h3: ({ children }) => <h3 className="pt-2 text-[17px] font-medium text-ink">{children}</h3>,
    h4: ({ children }) => <h4 className="text-[15px] font-medium text-ink">{children}</h4>,
  },
  // 文章: 标题写在页头 (frontmatter), 正文从二级标题开始; 二级标题前多留一段空, 一眼分出段落
  article: {
    h1: ({ children }) => <h2 className="pt-6 text-xl font-medium tracking-[-0.01em] text-ink">{children}</h2>,
    h2: ({ children }) => <h2 className="pt-6 text-xl font-medium tracking-[-0.01em] text-ink">{children}</h2>,
    h3: ({ children }) => <h3 className="pt-2 text-[17px] font-medium text-ink">{children}</h3>,
    h4: ({ children }) => <h4 className="text-[15px] font-medium text-ink">{children}</h4>,
  },
};

const components: Components = {
  // 强调只靠颜色 (规范: 不用粗体, 不用斜体)
  strong: ({ children }) => <strong className="font-medium text-ink">{children}</strong>,
  em: ({ children }) => <em className="text-ink not-italic">{children}</em>,
  ul: ({ children }) => <ul className="list-disc space-y-1 pl-5 marker:text-graphite/70">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal space-y-1 pl-5 marker:text-graphite/70">{children}</ol>,
  li: ({ children }) => <li className="pl-1">{children}</li>,
  a: ({ href, children }) => <LinkOrCite href={href}>{children}</LinkOrCite>,
  blockquote: ({ children }) => (
    <blockquote className="space-y-3 border-l-2 border-line-strong pl-3 text-graphite">{children}</blockquote>
  ),
  hr: () => <hr className="border-line" />,
  // 表格可能比气泡宽: 外面包一层横向滚动
  table: ({ children }) => (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-left text-sm [&_tr:last-child_td]:border-b-0">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-line bg-surface px-3 py-2 font-medium whitespace-nowrap text-ink">{children}</th>
  ),
  td: ({ children }) => <td className="border-b border-line px-3 py-2 align-top">{children}</td>,
  // 行内代码. 代码块里的 <code> 由下面的 pre 自己画, 这里只管行内的
  code: ({ className, children }) =>
    className ? (
      <code className={className}>{children}</code>
    ) : (
      <code className="rounded-md bg-ink/[0.06] px-1.5 py-0.5 font-mono text-[0.85em] text-ink">{children}</code>
    ),
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  // 模型给的图片地址不可信 (可能是追踪像素), 不显示
  img: () => null,
};

// 语法高亮按需下载: 第一次出现代码块时才去取 code-highlight.tsx (约 26 KB)
const CodeHighlight = lazy(() => import("./code-highlight"));

// 只有完整的网址才是链接 (新标签页打开). 文档里常见的相对链接 (./other.md#section) 在这里打不开, 只显示文字
function TextLink({ href, children }: { href?: string; children: React.ReactNode }) {
  return href && /^(https?:|mailto:)/.test(href) ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={textLinkClasses}>
      {children}
    </a>
  ) : (
    <span className="text-ink">{children}</span>
  );
}

// 代码块: 顶部一条浅色栏 (语言 + Copy), 下面代码可以横向滚动, 不折行
function CodeBlock({ children }: { children: React.ReactNode }) {
  const code = isValidElement<{ className?: string; children?: React.ReactNode }>(children) ? children.props : null;
  const text = String(code?.children ?? "").replace(/\n$/, "");
  const lang = /language-([\w+#-]+)/.exec(code?.className ?? "")?.[1];

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="flex items-center justify-between border-b border-line px-3 py-1.5">
        <span className="font-mono text-xs text-graphite">{lang ?? "code"}</span>
        <CopyButton text={text} subtle />
      </div>
      <pre className="overflow-x-auto px-4 py-3 font-mono text-[13px] leading-6 text-ink">
        {/* 高亮的代码还没下载完: 先显示不带颜色的, 到了再换上, 位置大小不变 */}
        <Suspense fallback={<code>{text}</code>}>
          <CodeHighlight code={text} lang={lang} />
        </Suspense>
      </pre>
    </div>
  );
}

// 博客文章是我们自己写的: 站内链接 (/blog/…, /support) 在本页打开, 外部链接新标签页;
// 图片只认自己网站 /assets/blog/ 下的 (别的地址照旧不显示)
function ArticleLink({ href, children }: { href?: string; children?: React.ReactNode }) {
  if (href?.startsWith("/")) {
    return (
      <a href={href} className={textLinkClasses}>
        {children}
      </a>
    );
  }
  return <TextLink href={href}>{children}</TextLink>;
}

function ArticleImage({ src, alt }: { src?: string | Blob; alt?: string }) {
  if (typeof src !== "string" || !src.startsWith("/assets/blog/")) return null;
  // 文章配图是静态文件, 尺寸各不相同: 用普通 <img> 按宽度铺满, 不走 next/image 的尺寸计算
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt ?? ""} loading="lazy" className="w-full rounded-2xl border border-line" />;
}

const BY_VARIANT: Record<Variant, Components> = {
  answer: { ...components, ...HEADINGS.answer },
  document: { ...components, ...HEADINGS.document },
  article: { ...components, ...HEADINGS.article, a: ArticleLink, img: ArticleImage },
};

// - 引用角标 -

type Cite = (n: number) => React.ReactNode;

// cite 用 context 传给 a 组件, 而不是每次渲染新建一个 a: components 里的函数变了, React 会把它当成另一种组件,
// 整棵链接子树卸载重建 (打字机每一帧都会来一次). 现在 components 是模块级常量, 只有 context 的值在变
const CiteContext = createContext<Cite | undefined>(undefined);

// 链接: 引用角标的占位链接交给 cite 渲染, 其余的是普通链接
function LinkOrCite({ href, children }: { href?: string; children: React.ReactNode }) {
  const cite = use(CiteContext);
  if (cite && href?.startsWith(CITE_PREFIX)) return cite(Number(href.slice(CITE_PREFIX.length)));
  return <TextLink href={href}>{children}</TextLink>;
}

const PLUGINS = [remarkGfm];
const CITE_PLUGINS = [remarkGfm, remarkCitations];

/**
 * 只渲染内容本身; 字号, 行高, 块之间的间距由外面的容器决定 (回答气泡和文档抽屉不一样).
 * cite: 传了就开启引用角标, 拿到编号返回要显示的元素 (这个组件不知道来源和路由)
 */
export function Markdown({ text, variant = "answer", cite }: { text: string; variant?: Variant; cite?: Cite }) {
  return (
    <CiteContext value={cite}>
      <ReactMarkdown remarkPlugins={cite ? CITE_PLUGINS : PLUGINS} components={BY_VARIANT[variant]}>
        {variant === "answer" ? plainMath(text) : text}
      </ReactMarkdown>
    </CiteContext>
  );
}

// 一块: 文字没变就不重新渲染 (memo). 写完的块一直是同一段文字, 所以只有正在写的最后一块每帧更新
const MarkdownBlock = memo(function MarkdownBlock({ text, cite }: { text: string; cite?: Cite }) {
  return <Markdown text={text} cite={cite} />;
});

/**
 * 流式回答用: 分块渲染. 回答越长, 整段每帧重新解析 Markdown 越慢 (打字机每秒刷新几十次),
 * 后半段会掉帧, 看起来像卡住. 分块后, 写完的块不再重新解析, 每帧只处理正在写的那一块.
 * 写完之后改回整段渲染 (Markdown): 结果和不分块完全一致, 只解析一次.
 * cite 要稳定 (useCallback), 否则 memo 不起作用.
 */
export function StreamingMarkdown({ text, cite }: { text: string; cite?: Cite }) {
  return splitMarkdownBlocks(text).map((block, i) => <MarkdownBlock key={i} text={block} cite={cite} />);
}
