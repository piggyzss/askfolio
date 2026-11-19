"use server";

/**
 * Learn 的 Server Actions: 浏览器里的 Learn 标签通过它们调后端 (后端的 app/routers/learn.py).
 * 浏览器不直接碰 FastAPI: 和别的功能一样经过 Next.js 服务端 (带上登录用户和服务间密钥).
 *
 * 不抛错, 返回 { ok, data } 或 { ok: false, error }: 学习里的失败大多是预期内的
 * (今天的免费轮数用完了, 模型这次的输出用不了, 连点了两下), 要留在页面上说清楚, 让用户重试,
 * 而不是冒泡到错误边界把整个页面换成错误页.
 */

import {
  answerLearnRound,
  fixDictation,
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

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: Pick<ErrorBody, "code" | "details" | "retryable"> };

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
