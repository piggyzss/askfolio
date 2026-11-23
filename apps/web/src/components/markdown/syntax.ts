/**
 * 回答文本的纯处理 (不涉及 React, 可以单独测试, 见 syntax.test.ts):
 *   引用 [n] 的识别 (渲染角标的 remark 插件和 "回答引用了哪些来源" 共用同一条规则)
 *   流式渲染时把 Markdown 切成顶层的块 (markdown.tsx 的 StreamingMarkdown)
 */

import { CITE_MARK } from "@askfolio/core/citations";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";

// Markdown 语法树的节点 (只用到这几个字段)
type MdNode = { type: string; value?: string; url?: string; children?: MdNode[] };

export const CITE_PREFIX = "#cite-";

// 普通文字里的 [n] 换成一个指向 "#cite-n" 的链接节点, 每换一个调一次 onCite.
// 代码 (code / inlineCode) 是别的节点类型, 不会进到这里; 已经是链接的文字也不再拆.
// 渲染用的插件和 citedNumbers 共用这一条规则 (CITE_MARK 在 @askfolio/core/citations, 和手机 App 同一条), 角标和来源列表不会对不上
function linkCitations(node: MdNode, onCite?: (n: number) => void) {
  if (!node.children) return;
  node.children = node.children.flatMap((child): MdNode[] => {
    if (child.type === "text" && child.value) return splitCitations(child.value, onCite);
    if (child.type !== "link") linkCitations(child, onCite);
    return [child];
  });
}

// remark 插件: 换出来的链接由 a 组件 (LinkOrCite) 渲染成角标
export function remarkCitations() {
  return (tree: MdNode) => linkCitations(tree);
}

function splitCitations(value: string, onCite?: (n: number) => void): MdNode[] {
  const out: MdNode[] = [];
  let last = 0;
  for (const m of value.matchAll(CITE_MARK)) {
    if (m.index > last) out.push({ type: "text", value: value.slice(last, m.index) });
    out.push({ type: "link", url: `${CITE_PREFIX}${m[1]}`, children: [{ type: "text", value: m[1] }] });
    onCite?.(Number(m[1]));
    last = m.index + m[0].length;
  }
  if (last < value.length) out.push({ type: "text", value: value.slice(last) });
  return out;
}

const parser = unified().use(remarkParse).use(remarkGfm);

/**
 * 回答里引用到的编号, 按第一次出现的顺序. 和渲染一样先解析成语法树 (只解析, 不渲染),
 * 所以代码块和行内代码里的 [1] (比如 arr[1]) 不算引用
 */
export function citedNumbers(text: string): number[] {
  const found = new Set<number>();
  linkCitations(parser.parse(text) as MdNode, (n) => found.add(n));
  return [...found];
}

/**
 * 把 Markdown 切成顶层的块 (段落, 标题, 代码块, 整个列表...), 只在 "空行" 处切, 而且:
 *   - 代码块 (``` 或 ~~~ 围起来的) 里面的空行不切
 *   - 空行后面是缩进, 列表项 (- * + 1.), 引用 (>) 的不切: 它们和前面属于同一个列表 / 引用,
 *     切开会变成两个列表 (编号重新开始, 间距也不对)
 * 切出来的块拼回去和原文一模一样 (块之间补回空行), 只是每块单独渲染.
 */
export function splitMarkdownBlocks(text: string): string[] {
  const lines = text.split("\n");
  const blocks: string[] = [];
  let current: string[] = [];
  let fence: string | null = null;
  lines.forEach((line, i) => {
    const marker = line.match(/^\s{0,3}(`{3,}|~{3,})/)?.[1];
    if (marker) {
      if (fence === null) fence = marker[0];
      else if (marker[0] === fence) fence = null;
    }
    const next = lines[i + 1];
    const continues = next !== undefined && /^(\s|[-*+]\s|\d+[.)]\s|>)/.test(next);
    if (fence === null && line.trim() === "" && current.length > 0 && !continues) {
      blocks.push(current.join("\n"));
      current = [];
    } else if (!(fence === null && line.trim() === "" && current.length === 0)) {
      current.push(line);
    }
  });
  if (current.length > 0) blocks.push(current.join("\n"));
  return blocks;
}

