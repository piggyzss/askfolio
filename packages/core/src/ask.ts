/**
 * 提问页的规则 (网页和手机共用).
 *
 * 建议问题: 从文档里出的 (文档索引时生成、检索验证过, 后端 documents/index/services/suggestions.py), 三个一组;
 * 还没有 (没配模型, 或者模型出的题都没通过检索验证) 时用通用的几组 (文案 locales 的 ask.suggestions).
 * 「换一批」在组之间轮换.
 */

/** 建议问题分成三个一组; 没有从文档里出的就用通用的几组 */
export function suggestionGroups(questions: string[], fallback: string[][], size = 3): string[][] {
  if (!questions.length) return fallback;
  const groups: string[][] = [];
  for (let i = 0; i < questions.length; i += size) groups.push(questions.slice(i, i + size));
  return groups;
}

/** 第 n 组 (「换一批」点了几次; 换到最后一组再回到第一组) */
export function suggestionGroup(groups: string[][], n: number): string[] {
  return groups.length ? groups[n % groups.length] : [];
}
