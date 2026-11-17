"use client";

/**
 * 手机号验证码登录: 填号码 → 获取验证码 (之后倒计时, 到点才能重发) → 填验证码 → 登录.
 *
 * 发验证码和登录都是 Server Action (lib/auth/actions.ts): 浏览器不直接碰后端, 也看不到服务间密钥.
 * 登录成功时 Server Action 会让浏览器跳到 redirectTo; 失败时返回错误码, 这里按错误码显示原因.
 * 第一次用这个号码登录时, 后端会自动建账号 (所以不分 "注册" 和 "登录").
 */

import { useEffect, useId, useState, useTransition } from "react";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/input";
import { errorMessage } from "@/lib/api/errors";
import { phoneSignInAction, sendPhoneCodeAction } from "@/lib/auth/actions";

// 和后端 models._normalize_phone 同一条规则 (后端会再检查一遍): 去掉空格和横线后是 1 开头的 11 位
const MOBILE = /^1[3-9]\d{9}$/;
const normalize = (value: string) => value.replace(/[\s-]/g, "").replace(/^\+?86(?=1\d{10}$)/, "");

const FIELD =
  "flex h-11 items-center rounded-xl border border-line-strong bg-surface transition focus-within:border-brand focus-within:ring-3 focus-within:ring-brand/15";
const BARE_INPUT = "h-full min-w-0 flex-1 bg-transparent px-3.5 text-sm text-ink outline-none placeholder:text-graphite/60";

export function PhoneSignInForm({ redirectTo }: { redirectTo: string }) {
  const t = useT();
  const p = t.auth.phone;
  const id = useId();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  // 还要等几秒才能重发 (0 = 现在就能发)
  const [wait, setWait] = useState(0);
  const [sending, startSending] = useTransition();
  const [signingIn, startSigningIn] = useTransition();

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const number = normalize(phone);

  function sendCode() {
    if (!MOBILE.test(number)) {
      setError(p.invalidPhone);
      return;
    }
    setError(null);
    startSending(async () => {
      const result = await sendPhoneCodeAction(number);
      if (result.ok) {
        setSent(true);
        setWait(result.resendAfter);
      } else {
        setError(errorMessage({ code: result.code, details: { retry_after: result.retryAfter } }, t));
        if (result.retryAfter && result.retryAfter <= 120) setWait(result.retryAfter);
      }
    });
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startSigningIn(async () => {
      // 成功时这里不会返回: Server Action 直接让浏览器跳转
      const result = await phoneSignInAction(number, code, redirectTo);
      setError(errorMessage({ code: result.error, details: {} }, t));
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
      <label htmlFor={`${id}-phone`} className="sr-only">
        {p.label}
      </label>
      <div className={FIELD}>
        <span className="border-r border-line pr-3 pl-3.5 font-mono text-sm text-graphite">{p.prefix}</span>
        <input
          id={`${id}-phone`}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={20}
          placeholder={p.placeholder}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className={BARE_INPUT}
        />
        <button
          type="button"
          onClick={sendCode}
          disabled={sending || wait > 0}
          className="mr-1.5 shrink-0 rounded-full px-3 py-1.5 text-sm text-brand transition hover:bg-brand-wash disabled:text-graphite/70 disabled:hover:bg-transparent focus-ring"
        >
          {wait > 0 ? p.resendIn(wait) : p.getCode}
        </button>
      </div>

      <label htmlFor={`${id}-code`} className="sr-only">
        {p.codeLabel}
      </label>
      <div className={FIELD}>
        <input
          id={`${id}-code`}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder={p.codePlaceholder}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          className={`${BARE_INPUT} font-mono tracking-[0.2em] placeholder:font-sans placeholder:tracking-normal`}
        />
      </div>

      <Button type="submit" size="lg" className="w-full" disabled={!MOBILE.test(number) || code.length !== 6 || signingIn}>
        {p.submit}
      </Button>

      {error ? (
        <FormError>{error}</FormError>
      ) : (
        <p className="text-sm text-graphite" aria-live="polite">
          {sent ? p.sent : p.newAccount}
        </p>
      )}
    </form>
  );
}
