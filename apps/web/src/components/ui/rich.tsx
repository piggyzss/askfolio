/**
 * 带强调的一段文案: 文案里用 *星号* 包住要强调的词, \n 换行 (文案放在 packages/core/src/locales, 不写 JSX).
 * 强调的样子由调用方给 (标题里是品牌紫 text-brand, 灰色正文里是墨色 text-ink).
 * slots: 文案里的 {名字} 换成一段 JSX (比如首页大标题里的彩色字标 {askfolio})
 */

import { Fragment } from "react";

export function Rich({ text, em = "text-ink", slots = {} }: { text: string; em?: string; slots?: Record<string, React.ReactNode> }) {
  return text.split("\n").map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {line.split(/\*([^*]+)\*/).map((part, j) =>
        j % 2 === 1 ? (
          // 强调的是一个短语 (随时练习, upload your files): 不在它中间折行
          <span key={j} className={`whitespace-nowrap ${em}`}>
            {part}
          </span>
        ) : (
          <Fragment key={j}>
            {part.split(/\{(\w+)\}/).map((piece, k) => (k % 2 === 1 ? <Fragment key={k}>{slots[piece]}</Fragment> : piece))}
          </Fragment>
        ),
      )}
    </Fragment>
  ));
}
