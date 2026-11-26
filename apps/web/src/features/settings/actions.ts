"use server";

/**
 * 设置页的 Server Actions: 保存 / 删除自己的 key, 切换 "先用免费额度还是自己的 key",
 * 回答偏好和模型参数 (改了就存, 没有保存按钮), 个人资料 (昵称, 头像).
 *
 * key 的路径: 浏览器表单 → 这里 (Next.js 服务端) → FastAPI. 浏览器从不直接和 FastAPI 说话,
 * 保存之后任何地方都只回传最后 4 位, 明文 key 不会再出现在页面上.
 */

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import type { ConfirmResult } from "@/components/ui/confirm-dialog";
import {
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
  saveLlmCredential,
  setNickname,
  updateLlmPreference,
  uploadAvatar,
} from "@/lib/api/client";
import type { AnswerPreferences, GenerationSettings, LlmSettings, ProfileSettings } from "@/lib/api/client";
import { avatarSrc } from "@/lib/auth/avatar";
import { signIn, signOut, updateSession } from "@/lib/auth/config";
import { BIND_COOKIE, BIND_COOKIE_MAX_AGE, type BindProvider, packBind } from "@/lib/auth/bind";
import { getUserId } from "@/lib/auth/session";
import { ErrorCode, errorMessage, isApiError } from "@askfolio/core/api";
import { getT } from "@/lib/i18n-server";
import { routes } from "@/lib/routes";

type CredentialFormState = { error?: string };

type ProviderId = LlmSettings["providers"][number]["id"];

// 这些错误是用户能自己解决的 (key 错了, 换服务商没填 key, 服务商暂时忙), 留在表单里显示
const FORM_ERRORS = [
  ErrorCode.USER_LLM_REJECTED,
  ErrorCode.API_KEY_REQUIRED,
  ErrorCode.VALIDATION_FAILED,
  ErrorCode.LLM_UNAVAILABLE,
  ErrorCode.CREDENTIALS_NOT_CONFIGURED,
];

export async function saveCredentialAction(
  _prev: CredentialFormState,
  formData: FormData,
): Promise<CredentialFormState> {
  const provider = String(formData.get("provider") ?? "") as ProviderId;
  const model = String(formData.get("model") ?? "").trim();
  const apiKey = String(formData.get("api_key") ?? "").trim();
  const t = await getT();
  if (!model) return { error: t.settings.ownKey.modelRequired };

  try {
    // key 留空 = 沿用已存的那把 (只换模型时不用重新粘贴)
    await saveLlmCredential({ provider, model, ...(apiKey ? { api_key: apiKey } : {}) });
  } catch (e) {
    // 在设置页上就不说 "去设置页检查" 了, 直接说要检查什么
    if (isApiError(e, ErrorCode.USER_LLM_REJECTED))
      return { error: t.settings.ownKey.keyRejected };
    if (isApiError(e, ...FORM_ERRORS)) return { error: errorMessage(e, t) };
    throw e;
  }
  revalidatePath(routes.settings);
  return {};
}

// 出错时返回 { error } 而不是抛出: 抛出会让整个设置页变成错误页, 返回的话弹窗 / 开关旁边就地提示
export async function removeCredentialAction(): Promise<ConfirmResult> {
  try {
    await deleteLlmCredential();
  } catch (e) {
    if (isApiError(e)) return { error: errorMessage(e, await getT()) };
    throw e;
  }
  revalidatePath(routes.settings);
}

export async function setPreferOwnKeyAction(_prev: CredentialFormState, formData: FormData): Promise<CredentialFormState> {
  try {
    await updateLlmPreference({ prefer_own_key: formData.get("prefer") === "own" });
  } catch (e) {
    if (isApiError(e)) return { error: errorMessage(e, await getT()) };
    throw e;
  }
  revalidatePath(routes.settings);
  return {};
}

// 回答偏好 / 模型参数: 每次整组传 (后端整组替换). 出错时返回错误文字, 由控件旁边显示
export async function saveAnswerAction(answer: AnswerPreferences): Promise<string | null> {
  return savePatch({ answer });
}

export async function saveGenerationAction(generation: GenerationSettings): Promise<string | null> {
  return savePatch({ generation });
}

async function savePatch(patch: Parameters<typeof updateLlmPreference>[0]): Promise<string | null> {
  try {
    await updateLlmPreference(patch);
  } catch (e) {
    if (isApiError(e)) return errorMessage(e, await getT());
    throw e;
  }
  revalidatePath(routes.settings);
  return null;
}

// - 个人资料: 改完把新的名字和头像写回登录会话 (页面顶部的头像读的是会话), 再刷新整个布局 -

export type ProfileResult = { profile: ProfileSettings } | { error: string };

export async function saveNicknameAction(nickname: string): Promise<ProfileResult> {
  return saveProfile(() => setNickname(nickname.trim() || null));
}

// 图片在浏览器里已经裁成正方形、缩到 256px (profile-form.tsx), 这里原样转给后端; 格式和大小由后端把关
export async function uploadAvatarAction(formData: FormData): Promise<ProfileResult> {
  const file = formData.get("file");
  if (!(file instanceof Blob)) return { error: (await getT()).settings.profile.unsupported };
  return saveProfile(() => uploadAvatar(file));
}

export async function resetAvatarAction(): Promise<ProfileResult> {
  return saveProfile(resetAvatar);
}

async function saveProfile(save: () => Promise<ProfileSettings>): Promise<ProfileResult> {
  let profile: ProfileSettings;
  try {
    profile = await save();
  } catch (e) {
    if (isApiError(e)) return { error: errorMessage(e, await getT()) };
    throw e;
  }
  await updateSession({ user: { name: profile.user.name, image: avatarSrc(profile.user.avatar) } });
  revalidatePath(routes.home, "layout");
  return { profile };
}

/**
 * 注销账号: 后端删掉全部数据, 然后退出登录回首页 (signOut 会 redirect, 弹窗随页面一起没了).
 * 删完不退出的话, 会话 cookie 还在, 但用户已经不存在了: 下一次读资料会得到「登录失效」.
 */
export async function deleteAccountAction(): Promise<ConfirmResult> {
  try {
    await deleteAccount();
  } catch (e) {
    if (isApiError(e)) return { error: errorMessage(e, await getT()) };
    throw e;
  }
  await signOut({ redirectTo: routes.home });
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

export type BindCodeResult = { ok: true; resendAfter: number } | { ok: false; error: string };

export async function sendBindCodeAction(phone: string): Promise<BindCodeResult> {
  try {
    const sent = await sendBindPhoneCode(phone);
    return { ok: true, resendAfter: sent.resend_after };
  } catch (e) {
    if (isApiError(e)) return { ok: false, error: errorMessage(e, await getT()) };
    throw e;
  }
}

export async function bindPhoneAction(phone: string, code: string): Promise<{ error: string } | null> {
  try {
    await bindPhone(phone, code);
  } catch (e) {
    if (isApiError(e)) return { error: errorMessage(e, await getT()) };
    throw e;
  }
  revalidatePath(routes.settings);
  return null;
}

export async function unbindAction(provider: SignInMethod["provider"]): Promise<ConfirmResult> {
  try {
    await unbindSignInMethod(provider);
  } catch (e) {
    if (isApiError(e)) return { error: errorMessage(e, await getT()) };
    throw e;
  }
  revalidatePath(routes.settings);
}

// - 个人访问令牌 (「连接」标签): 列表由页面在服务端取 -

export type CreateTokenResult = { ok: true; token: string } | { ok: false; error: string };

/** 生成令牌: 原文只在返回里出现这一次, 组件显示出来让用户复制 */
export async function createTokenAction(name: string): Promise<CreateTokenResult> {
  try {
    const created = await createAccessToken(name);
    revalidatePath(routes.settings);
    return { ok: true, token: created.token };
  } catch (e) {
    if (isApiError(e)) return { ok: false, error: errorMessage(e, await getT()) };
    throw e;
  }
}

export async function revokeTokenAction(id: string): Promise<ConfirmResult> {
  try {
    await revokeAccessToken(id);
  } catch (e) {
    if (isApiError(e)) return { error: errorMessage(e, await getT()) };
    throw e;
  }
  revalidatePath(routes.settings);
}

// - 记忆 (「记忆」标签): 列表由页面在服务端取, 改完 revalidate -

async function memoryStep(run: () => Promise<unknown>): Promise<{ error: string } | null> {
  try {
    await run();
  } catch (e) {
    if (isApiError(e)) return { error: errorMessage(e, await getT()) };
    throw e;
  }
  revalidatePath(routes.settings);
  return null;
}

export async function setMemoryEnabledAction(enabled: boolean) {
  return memoryStep(() => setMemoryEnabled(enabled));
}

export async function editMemoryAction(id: string, text: string) {
  return memoryStep(() => editMemory(id, text));
}

export async function forgetMemoryAction(id: string): Promise<ConfirmResult> {
  return (await memoryStep(() => forgetMemory(id))) ?? undefined;
}

export async function forgetAllMemoriesAction(): Promise<ConfirmResult> {
  return (await memoryStep(() => forgetAllMemories())) ?? undefined;
}

export async function consolidateMemoriesAction() {
  return memoryStep(() => consolidateMemories());
}

