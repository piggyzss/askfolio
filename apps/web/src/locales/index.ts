/**
 * 两种语言的文案. en.ts 是基准: 它的形状就是 Dictionary 类型, zh.ts 必须一模一样 (少键 / 多键 TypeScript 都报错).
 * 值可以是字符串, 也可以是函数 (要拼数字, 名字的句子). 两份都会打进浏览器端的包: 文案不大, 换语言时不用再请求.
 */

import type { Locale } from "@/lib/i18n";
import { en } from "./en";
import { zh } from "./zh";

/**
 * 把英文文案的类型 "放宽": 只看形状 (有哪些键, 函数收什么参数), 不看具体的英文字.
 * 不放宽的话, en 里 `(n) => n === 1 ? "document" : "documents"` 的返回类型是 "document" | "documents",
 * 中文返回 "个文档" 就会报错
 */
type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => infer R
    ? (...args: A) => Widen<R>
    : T extends object // 对象和数组 (映射类型作用在元组上仍是同样长度的元组)
      ? { [K in keyof T]: Widen<T[K]> }
      : T;

export type Dictionary = Widen<typeof en>;
export const DICTIONARIES: Record<Locale, Dictionary> = { en, zh };
