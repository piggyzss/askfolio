"use server";

/**
 * 登录 / 退出的 Server Actions. 服务端组件 (登录页, 顶栏) 和客户端组件 (登录弹窗) 都能调用.
 *
 * 属于 "身份" 这件事, 所以和其他鉴权代码放在 lib/auth/ 下, 而不是放在某个页面旁边.
 * 手机号登录多一个 "发验证码" (直接调后端); 用验证码登录仍然走 Auth.js (见 config.ts 的 phone).
 */

import { AuthError } from "next-auth";
import { cookies, headers } from "next/headers";
import { createQrLogin, getQrLogin, sendPhoneCode } from "./backend";
import { PhoneSignInError, signIn, signOut } from "./config";
import { QR_COOKIE, QR_COOKIE_MAX_AGE, deviceLabel, newPkce, packCookie, qrLink, verifierFor } from "./qr";
import { safeRedirect } from "./redirect";
import { ApiError, ErrorCode } from "@askfolio/core/api";
import { routes } from "@/lib/routes";

type SignInProvider = "github" | "google";

export async function signInAction(provider: SignInProvider, redirectTo: string) {
  // redirectTo 是客户端传来的 (会被序列化进请求), 不能信任 - 和登录页的 callbackUrl 走同一道检查
  const target = safeRedirect(redirectTo, (await headers()).get("host"));
  await signIn(provider, { redirectTo: target });
}

/** 发验证码的结果. 失败时带错误码 (表单按它显示文案) 和要等多少秒 (发太频繁时). */
export type SendCodeResult = { ok: true; resendAfter: number } | { ok: false; code: ErrorCode; retryAfter?: number };

export async function sendPhoneCodeAction(phone: string): Promise<SendCodeResult> {
  // 按 IP 限制发送次数要知道是谁在发. 这段代码跑在 Vercel 上, Vercel 会覆盖客户端自己填的 x-forwarded-for
  // (防伪造); x-vercel-forwarded-for 是同一个值, 但以后在 Vercel 前面再加一层代理也不会被改, 优先用它.
  // 本地开发没有这两个头, 拿不到 IP 就不按 IP 限 (后端只按号码和全平台限)
  const h = await headers();
  const forwarded = h.get("x-vercel-forwarded-for") ?? h.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || h.get("x-real-ip");
  try {
    const sent = await sendPhoneCode(phone, ip ?? null);
    return { ok: true, resendAfter: sent.resend_after };
  } catch (e) {
    if (!(e instanceof ApiError)) return { ok: false, code: ErrorCode.PHONE_SIGN_IN_UNAVAILABLE };
    const retryAfter = typeof e.details.retry_after === "number" ? e.details.retry_after : undefined;
    return { ok: false, code: e.code, retryAfter };
  }
}

/**
 * 用验证码登录. 成功时 signIn 会跳转到 redirectTo (抛出 Next.js 的重定向, 不能吞掉);
 * 失败时返回错误码, 表单留在原地显示原因.
 */
export async function phoneSignInAction(phone: string, code: string, redirectTo: string): Promise<{ error: ErrorCode }> {
  const target = safeRedirect(redirectTo, (await headers()).get("host"));
  try {
    await signIn("phone", { phone, code, redirectTo: target });
  } catch (e) {
    if (e instanceof PhoneSignInError) return { error: Number(e.code) as ErrorCode };
    if (e instanceof AuthError) return { error: ErrorCode.PHONE_SIGN_IN_UNAVAILABLE };
    throw e; // 成功时的重定向
  }
  return { error: ErrorCode.PHONE_SIGN_IN_UNAVAILABLE }; // 走不到: 成功一定会重定向
}

/** 扫码登录: 换一个新二维码. verifier 放进 httpOnly cookie, 只把二维码的内容交给浏览器 (流程见 qr.ts) */
export async function startQrLoginAction(): Promise<{ id: string; link: string; expiresIn: number } | null> {
  const { verifier, challenge } = newPkce();
  try {
    const created = await createQrLogin(challenge, deviceLabel((await headers()).get("user-agent")));
    (await cookies()).set(QR_COOKIE, packCookie(created.id, verifier), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: QR_COOKIE_MAX_AGE,
    });
    return { id: created.id, link: qrLink(created.id), expiresIn: created.expires_in };
  } catch (e) {
    if (e instanceof ApiError) return null; // 后端不可用: 二维码区域显示「暂时不可用」
    throw e;
  }
}

export type QrPoll = "pending" | "scanned" | "rejected" | "expired" | "failed";

/**
 * 扫码登录: 问一次状态. App 确认了就直接登录 (signIn 抛出跳转, 不会返回);
 * 否则返回现在的状态, 浏览器过一两秒再问.
 */
export async function pollQrLoginAction(id: string, redirectTo: string): Promise<QrPoll> {
  let found;
  try {
    found = await getQrLogin(id);
  } catch (e) {
    if (e instanceof ApiError) return "failed";
    throw e;
  }
  if (found.status !== "approved") return found.status;
  const jar = await cookies();
  const verifier = verifierFor(jar.get(QR_COOKIE)?.value, id);
  if (!found.code || !verifier) return "failed"; // 不是这个浏览器发起的 (cookie 对不上)
  jar.delete(QR_COOKIE);
  const target = safeRedirect(redirectTo, (await headers()).get("host"));
  try {
    await signIn("qr", { code: found.code, verifier, redirectTo: target });
  } catch (e) {
    if (e instanceof AuthError) return "failed";
    throw e; // 成功时的重定向
  }
  return "failed"; // 走不到: 成功一定会重定向
}

export async function signOutAction() {
  await signOut({ redirectTo: routes.home });
}
