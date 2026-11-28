/**
 * 「关于你」的选项 (三端共用; 和后端 app/modules/learner_profile/schemas.py 一一对应, 改一边要改另一边).
 *   身份 (role) → 细分 (detail): 选了身份才展开它的细分
 *   用途 (purpose): 注册时可多选 (第一项是新建知识库的默认用途); 每个知识库只选一个
 * 颜色是插画色的名字 (两端都有同名的粉彩): 身份是三张贴纸卡, 用途是胶囊 (选中整颗变成这个颜色).
 * 图标两端各用各的 (手机 Feather, 网页 components/ui/icons), 文案在 locales 的 learnerProfile.
 */

import type { components } from "./api/api-types";

export type LearnerRole = NonNullable<components["schemas"]["LearnerProfile"]["role"]>;
export type LearnerDetail = NonNullable<components["schemas"]["LearnerProfile"]["detail"]>;
export type Purpose = NonNullable<components["schemas"]["LearnerProfile"]["uses"]>[number];
export type LearnerProfile = components["schemas"]["LearnerProfile"];

type ArtColor = "sky" | "butter" | "mint" | "lilac";

export const ROLES: readonly { key: LearnerRole; color: ArtColor }[] = [
  { key: "student", color: "sky" },
  { key: "worker", color: "butter" },
  { key: "explorer", color: "mint" },
];

export const DETAILS: Record<LearnerRole, readonly LearnerDetail[]> = {
  student: ["middle_school", "high_school", "university", "graduate"],
  worker: ["developer", "designer", "product", "finance", "teacher", "healthcare", "other"],
  explorer: ["programming", "languages", "design", "business", "humanities", "other"],
};

export const PURPOSES: readonly { key: Purpose; color: ArtColor }[] = [
  { key: "exam", color: "butter" },
  { key: "interview", color: "sky" },
  { key: "learn", color: "mint" },
  { key: "work", color: "lilac" },
];

/** 新建知识库时默认选中的用途: 注册时选的第一项; 没选过就不预选 */
export function defaultPurpose(profile: Pick<LearnerProfile, "uses"> | null | undefined): Purpose | null {
  return profile?.uses?.[0] ?? null;
}

/** 换了身份: 原来的细分不属于新身份就清掉 */
export function detailFor(role: LearnerRole | null, detail: LearnerDetail | null): LearnerDetail | null {
  return role && detail && DETAILS[role].includes(detail) ? detail : null;
}
