"use server";

/**
 * Learn 的 Server Actions: 浏览器里的 Learn 标签和学习报告页通过它们调后端 (后端的 app/modules/learn/router.py).
 * 浏览器不直接碰 FastAPI: 和别的功能一样经过 Next.js 服务端 (带上登录用户和服务间密钥).
 *
 * 不抛错, 返回 { ok, data } 或 { ok: false, error }: 学习里的失败大多是预期内的
 * (今天的免费轮数用完了, 模型这次的输出用不了, 连点了两下), 要留在页面上说清楚, 让用户重试,
 * 而不是冒泡到错误边界把整个页面换成错误页.
 */

import { revalidatePath } from "next/cache";
import {
  createCodingExercise,
  submitCode,
  type CodingResult,
  refreshToday,
  reviewCard,
  type ReviewAnswer,
  type ReviewOutcome,
  createExam,
  type ExamBlueprint,
  readExamBlueprint,
  submitExam,
  answerLearnRound,
  fixDictation,
  generateReport,
  getLearnOverview,
  getLearnRound,
  getLearnSection,
  type LearnAnswer,
  type LearnOverview,
  type LearnRound,
  type LearnRoundCreate,
  type LearnSectionDetail,
  saveLearnPreference,
  startLearnRound,
} from "@/lib/api/client";
import { type ErrorBody, isApiError, toErrorBody } from "@askfolio/core/api";
import { getLocale } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";

// 失败时只带错误码和细节, 文案由浏览器按当前语言拼 (errorMessage)
export type ActionError = Pick<ErrorBody, "code" | "details" | "retryable">;
export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ActionError };

async function attempt<T>(run: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (e) {
    // 后端的错误带着错误码 (前端按它显示文案); 其他的 (网络断了) 按内部错误处理, 也能重试
    const body = isApiError(e) ? e.body : toErrorBody(null, 500);
    return { ok: false, error: { code: body.code, details: body.details, retryable: body.retryable } };
  }
}

export async function loadOverviewAction(kbId: string): Promise<ActionResult<LearnOverview>> {
  return attempt(() => getLearnOverview(kbId));
}

export async function loadSectionAction(kbId: string, sectionId: string): Promise<ActionResult<LearnSectionDetail>> {
  return attempt(() => getLearnSection(kbId, sectionId));
}

export async function startRoundAction(kbId: string, input: LearnRoundCreate): Promise<ActionResult<LearnRound>> {
  return attempt(() => startLearnRound(kbId, input));
}

export async function answerAction(roundId: string, input: LearnAnswer): Promise<ActionResult<LearnRound>> {
  return attempt(() => answerLearnRound(roundId, input));
}

export async function loadRoundAction(roundId: string): Promise<ActionResult<LearnRound>> {
  return attempt(() => getLearnRound(roundId));
}

export async function savePreferenceAction(
  kbId: string,
  preference: LearnRoundCreate["preference"] & string,
): Promise<ActionResult<unknown>> {
  return attempt(() => saveLearnPreference(kbId, preference));
}

/** 语音作答说完后的校对: 失败时原样返回 (校对只是锦上添花, 不能挡住作答) */
export async function fixDictationAction(roundId: string, text: string): Promise<string> {
  const result = await attempt(() => fixDictation(roundId, text));
  return result.ok ? result.data.text : text;
}

/** 生成一份学习报告 (后端算数字, 平台模型写两三句点评, 存一份快照), 成功后刷新报告页 */
export async function generateReportAction(kbId: string): Promise<ActionResult<null>> {
  const result = await attempt(async () => {
    await generateReport(kbId, await getLocale());
    return null;
  });
  if (result.ok) revalidatePath(routes.knowledgeBaseReport(kbId));
  return result;
}

// - 按样卷出题 -

export async function readBlueprintAction(kbId: string, sampleDocId: string): Promise<ActionResult<ExamBlueprint>> {
  return attempt(async () => readExamBlueprint(kbId, sampleDocId, await getLocale()));
}

export async function createExamAction(
  kbId: string,
  blueprint: ExamBlueprint,
  sampleDocId: string,
): Promise<ActionResult<{ id: string }>> {
  return attempt(async () => {
    const exam = await createExam(kbId, blueprint, sampleDocId, await getLocale());
    revalidatePath(routes.knowledgeBaseExams(kbId));
    return { id: exam.id };
  });
}

export async function submitExamAction(
  kbId: string,
  examId: string,
  answers: Record<string, string>,
): Promise<ActionResult<null>> {
  const result = await attempt(async () => {
    await submitExam(examId, answers);
    return null;
  });
  if (result.ok) {
    revalidatePath(routes.exam(kbId, examId));
    revalidatePath(routes.knowledgeBaseExams(kbId));
  }
  return result;
}

// - 间隔重复复习 (复习页一张一张交) 和每日计划 -

export async function reviewCardAction(cardId: string, body: ReviewAnswer): Promise<ActionResult<ReviewOutcome>> {
  return attempt(() => reviewCard(cardId, body));
}

/** 首页「今天」的刷新: 今天的三步 (整理记忆 → 算到期 → 写提醒) 重新做一遍 */
export async function refreshTodayAction(): Promise<ActionResult<null>> {
  const result = await attempt(async () => {
    await refreshToday();
    return null;
  });
  if (result.ok) revalidatePath(routes.home);
  return result;
}

// - 编程题: 出一道 (跳到它的页面), 交代码 (沙箱里跑测试) -

export async function createCodingAction(kbId: string): Promise<ActionResult<{ id: string }>> {
  return attempt(async () => ({ id: (await createCodingExercise(kbId)).id }));
}

export async function submitCodeAction(exerciseId: string, code: string): Promise<ActionResult<CodingResult>> {
  return attempt(() => submitCode(exerciseId, code));
}

