"use server";

/**
 * 设置页的 Server Actions: 保存 / 删除自己的 key, 切换 "先用免费额度还是自己的 key",
 * 回答偏好和模型参数 (改了就存, 没有保存按钮), 个人资料 (昵称, 头像).
 *
 * key 的路径: 浏览器表单 → 这里 (Next.js 服务端) → FastAPI. 浏览器从不直接和 FastAPI 说话,
 * 保存之后任何地方都只回传最后 4 位, 明文 key 不会再出现在页面上.
 *
 * 都返回 ActionResult (lib/action-result.ts), 文案由浏览器按错误码拼:
 * 抛出会让整个设置页变成错误页, 返回的话弹窗 / 开关旁边就地提示.
 */

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import {
  setAiConsent,
  consolidateMemories,
  editMemory,
  forgetAllMemories,
  forgetMemory,
  setMemoryEnabled,
  createAccessToken,
  revokeAccessToken,
  bindPhone,
  sendBindPhoneCode,
  type SignInMethod,
  unbindSignInMethod,
  deleteAccount,
  deleteLlmCredential,
  resetAvatar,
  saveLearnSettings,
  saveLearnerProfile,
  saveLlmCredential,
  setNickname,
  updateLlmPreference,
  uploadAvatar,
} from "@/lib/api/client";
import type { AnswerPreferences, GenerationSettings, LearnSettings, LlmSettings, ProfileSettings } from "@/lib/api/client";
import type { LearnerProfile, LearnerProfileUpdate } from "@askfolio/core/api";
import { avatarSrc } from "@/lib/auth/avatar";
import { signIn, signOut, updateSession } from "@/lib/auth/config";
import { BIND_COOKIE, BIND_COOKIE_MAX_AGE, type BindProvider, packBind } from "@/lib/auth/bind";
import { getUserId } from "@/lib/auth/session";
import { ErrorCode } from "@askfolio/core/api";
import { AI_CONSENT_VERSION } from "@askfolio/core/consent";
import { type ActionResult, attempt, attemptVoid, fail } from "@/lib/action-result";
import { clientIp } from "@/lib/client-ip";
import { routes } from "@/lib/routes";

type ProviderId = LlmSettings["providers"][number]["id"];

// 这些错误是用户能自己解决的 (key 错了, 换服务商没填 key, 服务商暂时忙), 留在表单里显示; 其余的抛给错误边界
const FORM_ERRORS = [
  ErrorCode.USER_LLM_REJECTED,
  ErrorCode.API_KEY_REQUIRED,
  ErrorCode.VALIDATION_FAILED,
  ErrorCode.LLM_UNAVAILABLE,
  ErrorCode.CREDENTIALS_NOT_CONFIGURED,
];

/** 表单 (useActionState) 的状态: 还没提交过是 null */
export type CredentialFormState = ActionResult | null;

export async function saveCredentialAction(_prev: CredentialFormState, formData: FormData): Promise<CredentialFormState> {
  const provider = String(formData.get("provider") ?? "") as ProviderId;
  const model = String(formData.get("model") ?? "").trim();
  const apiKey = String(formData.get("api_key") ?? "").trim();
  // 没填模型: 浏览器按 details.field 显示「请填模型」
  if (!model) return fail(ErrorCode.VALIDATION_FAILED, { field: "model" });

  // key 留空 = 沿用已存的那把 (只换模型时不用重新粘贴)
  const result = await attemptVoid(
    () => saveLlmCredential({ provider, model, ...(apiKey ? { api_key: apiKey } : {}) }),
    FORM_ERRORS,
  );
  if (result.ok) revalidatePath(routes.settings);
  return result;
}

/** 调一次后端, 成功了让设置页重新取数 */
async function saveAndRefresh(run: () => Promise<unknown>): Promise<ActionResult> {
  const result = await attemptVoid(run);
  if (result.ok) revalidatePath(routes.settings);
  return result;
}

export async function removeCredentialAction(): Promise<ActionResult> {
  return saveAndRefresh(deleteLlmCredential);
}

export async function setPreferOwnKeyAction(_prev: CredentialFormState, formData: FormData): Promise<CredentialFormState> {
  return saveAndRefresh(() => updateLlmPreference({ prefer_own_key: formData.get("prefer") === "own" }));
}

// 回答偏好 / 模型参数: 每次整组传 (后端整组替换). 出错时由控件旁边显示
export async function saveAnswerAction(answer: AnswerPreferences): Promise<ActionResult> {
  return saveAndRefresh(() => updateLlmPreference({ answer }));
}

export async function saveGenerationAction(generation: GenerationSettings): Promise<ActionResult> {
  return saveAndRefresh(() => updateLlmPreference({ generation }));
}

// 学习设置 (题型, 每轮题数): 整组传. 不用刷新页面: 只有设置页自己显示它, 本地状态已经是新的
export async function saveLearnSettingsAction(learn: LearnSettings): Promise<ActionResult> {
  return attemptVoid(() => saveLearnSettings(learn));
}

// 关于你 (身份 + 主要用途): 首页的「先认识一下你」和设置页的「关于你」共用. 全空 = 跳过.
// 刷新设置页: 「关于你」那张卡显示的是服务端取的
export async function saveLearnerProfileAction(input: LearnerProfileUpdate): Promise<ActionResult<LearnerProfile>> {
  const result = await attempt(() => saveLearnerProfile(input));
  if (result.ok) revalidatePath(routes.settings);
  return result;
}

// 用 AI 之前的同意 (弹窗点「同意」): 记在账号上, 手机上也算. 版本号在 @askfolio/core/consent
export async function agreeAiConsentAction(): Promise<ActionResult<unknown>> {
  return attempt(() => setAiConsent(AI_CONSENT_VERSION));
}

// - 个人资料: 改完把新的名字和头像写回登录会话 (页面顶部的头像读的是会话), 再刷新整个布局 -

export type ProfileResult = ActionResult<ProfileSettings>;

// null = 不自定义昵称 (规则见 @askfolio/core/user 的 nicknameToSave)
export async function saveNicknameAction(nickname: string | null): Promise<ProfileResult> {
  return saveProfile(() => setNickname(nickname?.trim() || null));
}

// 图片在浏览器里已经裁成正方形、缩到 256px (profile-form.tsx), 这里原样转给后端; 格式和大小由后端把关
export async function uploadAvatarAction(formData: FormData): Promise<ProfileResult> {
  const file = formData.get("file");
  if (!(file instanceof Blob)) return fail(ErrorCode.VALIDATION_FAILED);
  return saveProfile(() => uploadAvatar(file));
}

export async function resetAvatarAction(): Promise<ProfileResult> {
  return saveProfile(resetAvatar);
}

async function saveProfile(save: () => Promise<ProfileSettings>): Promise<ProfileResult> {
  const result = await attempt(save);
  if (!result.ok) return result;
  const { user } = result.data;
  await updateSession({ user: { name: user.name, image: avatarSrc(user.avatar) } });
  revalidatePath(routes.home, "layout");
  return result;
}

/**
 * 注销账号: 后端删掉全部数据, 然后退出登录回首页 (signOut 会 redirect, 弹窗随页面一起没了).
 * 删完不退出的话, 会话 cookie 还在, 但用户已经不存在了: 下一次读资料会得到「登录失效」.
 */
export async function deleteAccountAction(): Promise<ActionResult> {
  const result = await attemptVoid(deleteAccount);
  if (!result.ok) return result;
  await signOut({ redirectTo: routes.home });
  return result; // 走不到: signOut 一定会跳转
}

// - 登录方式 (账号绑定): 列表由页面在服务端取, 这里改完 revalidate 一下, 页面重新拿 -

/** 绑定 GitHub / Google: 写一个签过名的短期 cookie「当前用户要绑这一家」, 再走一次授权 (流程见 lib/auth/bind.ts) */
export async function startBindAction(provider: BindProvider) {
  const uid = await getUserId();
  if (!uid) return;
  (await cookies()).set(BIND_COOKIE, await packBind(uid, provider, Date.now(), process.env.AUTH_SECRET ?? ""), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: BIND_COOKIE_MAX_AGE,
  });
  await signIn(provider, { redirectTo: routes.settings });
}

export async function sendBindCodeAction(phone: string): Promise<ActionResult<{ resendAfter: number }>> {
  // 带上浏览器的 IP: 后端按 IP 限制发短信 (防刷), 和登录发码一样 (lib/client-ip.ts)
  const ip = await clientIp();
  return attempt(async () => ({ resendAfter: (await sendBindPhoneCode(phone, ip)).resend_after }));
}

export async function bindPhoneAction(phone: string, code: string): Promise<ActionResult> {
  return saveAndRefresh(() => bindPhone(phone, code));
}

export async function unbindAction(provider: SignInMethod["provider"]): Promise<ActionResult> {
  return saveAndRefresh(() => unbindSignInMethod(provider));
}

// - 个人访问令牌 (「连接」标签): 列表由页面在服务端取 -

/** 生成令牌: 原文只在返回里出现这一次, 组件显示出来让用户复制 */
export async function createTokenAction(name: string): Promise<ActionResult<{ token: string }>> {
  const result = await attempt(async () => ({ token: (await createAccessToken(name)).token }));
  if (result.ok) revalidatePath(routes.settings);
  return result;
}

export async function revokeTokenAction(id: string): Promise<ActionResult> {
  return saveAndRefresh(() => revokeAccessToken(id));
}

// - 记忆 (「记忆」标签): 列表由页面在服务端取, 改完 revalidate -

export async function setMemoryEnabledAction(enabled: boolean): Promise<ActionResult> {
  return saveAndRefresh(() => setMemoryEnabled(enabled));
}

export async function editMemoryAction(id: string, text: string): Promise<ActionResult> {
  return saveAndRefresh(() => editMemory(id, text));
}

export async function forgetMemoryAction(id: string): Promise<ActionResult> {
  return saveAndRefresh(() => forgetMemory(id));
}

export async function forgetAllMemoriesAction(): Promise<ActionResult> {
  return saveAndRefresh(forgetAllMemories);
}

export async function consolidateMemoriesAction(): Promise<ActionResult> {
  return saveAndRefresh(consolidateMemories);
}
