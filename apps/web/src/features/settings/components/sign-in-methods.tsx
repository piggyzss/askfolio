"use client";

/**
 * 设置页「个人资料」: 登录方式 (账号绑定). 一种一行: 已绑定的显示「已绑定」+ 解绑; 没绑的显示「绑定」.
 *   手机号   就地展开一个小表单: 号码 → 获取验证码 → 填码 → 绑定
 *   GitHub / Google  走一次授权 (Server Action 写好签名 cookie 再跳转, 流程见 lib/auth/bind.ts), 回来还是同一个人
 *   Apple    只能在 iPhone App 里登录, 网页上只显示、能解绑, 不能绑
 * 只剩一种时不能解绑 (后端也会拦). 授权回来的结果 (绑上了 / 属于别人 / 已经有一个) 在列表上方说一句.
 * 桌面 App 的窗口里不能直接授权 (Google 不允许在 App 内嵌的网页里登录): 那里只给一句提示.
 */

import { useEffect, useState } from "react";
import { errorMessage } from "@askfolio/core/api";
import { normalizePhone } from "@askfolio/core/phone";
import { GitHubMark, GoogleMark } from "@/components/auth/sign-in-buttons";
import { useT } from "@/components/layout/locale-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, ConfirmSubject } from "@/components/ui/confirm-dialog";
import { panelClasses } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { SignInMethod } from "@/lib/api/client";
import { BIND_RESULT_COOKIE, type BindResult } from "@/lib/auth/bind";
import { desktopBridge } from "@/lib/desktop";
import { useFeatures } from "@/components/layout/features-provider";
import { canUnlink, signInRows } from "@askfolio/core/user";
import { bindPhoneAction, sendBindCodeAction, startBindAction, unbindAction } from "../actions";

type Provider = SignInMethod["provider"];

export function SignInMethods({ methods, result }: { methods: SignInMethod[]; result: BindResult | null }) {
  const t = useT().settings.signIn;
  const [removing, setRemoving] = useState<Provider | null>(null);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [inDesktop, setInDesktop] = useState(false);
  useEffect(() => {
    setInDesktop(Boolean(desktopBridge()));
    // 授权回来的结果只显示这一次
    document.cookie = `${BIND_RESULT_COOKIE}=; path=/; max-age=0`;
  }, []);

  const phoneSignIn = useFeatures().phone_sign_in;
  const bound = new Map(methods.map((m) => [m.provider, m]));
  // 显示哪几行、能不能解绑: 规则在 @askfolio/core/user (手机一样; 网页能绑手机号 (开着时) / GitHub / Google, Apple 只能在 iPhone 上绑)
  const rows = signInRows([...bound.keys()], phoneSignIn ? ["phone", "github", "google"] : ["github", "google"]);
  const name = (p: Provider) => (p === "phone" ? (bound.get(p) ? t.phone(bound.get(p)!.label) : t.phoneUnlinked) : t[p]);
  const only = !canUnlink(methods);

  return (
    <div>
      {result && (
        <Alert className="mb-4" tone={result === "ok" ? "info" : "danger"}>
          {t.results[result]}
        </Alert>
      )}
      <ul className={`${panelClasses} divide-y divide-line overflow-hidden`}>
        {rows.map((p) => (
          <li key={p} className="px-5 py-3.5">
            <div className="flex items-center gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-canvas text-ink">
                {p === "github" ? <GitHubMark /> : p === "google" ? <GoogleMark /> : <ProviderInitial p={p} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-ink">{name(p)}</span>
                {bound.has(p) && (
                  <span className="block text-xs text-graphite">{only ? t.onlyOne : t.linked}</span>
                )}
              </span>
              {bound.has(p) ? (
                !only && (
                  <Button variant="ghost-danger" size="sm" onClick={() => setRemoving(p)}>
                    {t.unlink}
                  </Button>
                )
              ) : p === "phone" ? (
                !phoneOpen && (
                  <Button variant="secondary" size="sm" onClick={() => setPhoneOpen(true)}>
                    {t.link}
                  </Button>
                )
              ) : p === "github" || p === "google" ? (
                !inDesktop && (
                  <Button variant="secondary" size="sm" onClick={() => void startBindAction(p)}>
                    {t.link}
                  </Button>
                )
              ) : null}
            </div>
            {p === "phone" && phoneOpen && !bound.has(p) && <PhoneBind onDone={() => setPhoneOpen(false)} />}
          </li>
        ))}
      </ul>
      {inDesktop && <p className="mt-2.5 text-sm text-graphite">{t.desktopHint}</p>}
      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        tone="danger"
        title={removing ? t.confirmTitle(name(removing)) : ""}
        description={
          <>
            <ConfirmSubject>{removing ? name(removing) : ""}</ConfirmSubject> {t.confirmBody}
          </>
        }
        action={() => unbindAction(removing!)}
      />
    </div>
  );
}

function ProviderInitial({ p }: { p: Provider }) {
  // 手机号、Apple 没有现成的标志: 用首字母 (Apple 的标志按品牌规范不能随便画)
  return <span className="font-mono text-xs text-graphite">{p === "phone" ? "+86" : "A"}</span>;
}

/** 绑定手机号: 号码 → 获取验证码 → 填码 → 绑定. 发码、核对都和登录同一套 (限次数) */
function PhoneBind({ onDone }: { onDone: () => void }) {
  const t = useT();
  const s = t.settings.signIn;
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    const r = await sendBindCodeAction(normalizePhone(phone));
    setBusy(false);
    if (r.ok) setSent(true);
    else setError(errorMessage(r.error, t));
  }

  async function bind() {
    setBusy(true);
    setError(null);
    const r = await bindPhoneAction(normalizePhone(phone), code.trim());
    setBusy(false);
    if (r.ok) onDone();
    else setError(errorMessage(r.error, t));
  }

  return (
    <div className="mt-3 space-y-2.5 pl-11">
      <div className="flex gap-2">
        <Input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder={t.auth.phone.placeholder}
          inputMode="tel"
          aria-label={t.auth.phone.label}
          className="flex-1"
        />
        <Button variant="secondary" size="field" disabled={busy || !phone.trim()} onClick={() => void send()}>
          {t.auth.phone.getCode}
        </Button>
      </div>
      {sent && (
        <div className="flex gap-2">
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={t.auth.phone.codePlaceholder}
            inputMode="numeric"
            aria-label={t.auth.phone.codeLabel}
            className="flex-1"
          />
          <Button size="field" disabled={busy || !code.trim()} onClick={() => void bind()}>
            {s.linkPhone}
          </Button>
        </div>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
      <Button variant="ghost" size="sm" onClick={onDone}>
        {s.cancel}
      </Button>
    </div>
  );
}
