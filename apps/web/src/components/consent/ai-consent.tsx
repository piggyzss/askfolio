"use client";

/**
 * 网页的 AI 使用同意 (2026-12-02 定稿 W2, 规则和版本号在 @askfolio/core/consent): 不拦着浏览,
 * 第一次真正用到 AI (发问、开练习、上传、生成报告) 时弹窗; 同意后接着做刚才那件事, 关掉就这次不做.
 * 同意记在账号上 (手机或电脑同意一次, 两边都算). 由 app/(site)/layout.tsx 在服务端问一次账号, 把结果和保存动作交进来.
 *
 *   const { ensure } = useAiConsentGate();
 *   if (!(await ensure("ask"))) return;   // 没同意过: 弹窗, 等用户点; 同意过: 立刻 true
 *   given()                               // 同步问一句 (表单的 onSubmit 里要当场决定拦不拦)
 *
 * 没登录 / 不在 Provider 里 (公开页面): 一律放行, 由后端照常处理.
 */

import type { AiAction } from "@askfolio/core/consent";
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { SignInArt } from "@/components/illustrations/scenes";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FileIcon, SendIcon, ShieldIcon } from "@/components/ui/icons";
import { routes } from "@/lib/routes";

type Ensure = (action: AiAction) => Promise<boolean>;
type GateValue = { ensure: Ensure; given: () => boolean };
const Gate = createContext<GateValue>({ ensure: async () => true, given: () => true });

export function useAiConsentGate(): GateValue {
  return useContext(Gate);
}

// 三行说明的小图块: 方块底色 token (和手机同意页同一组颜色)
const ROWS = [
  { Icon: FileIcon, tile: "bg-tile-butter" },
  { Icon: SendIcon, tile: "bg-tile-sky" },
  { Icon: ShieldIcon, tile: "bg-tile-mint" },
] as const;

export function AiConsentProvider({ given, agree, children }: { given: boolean; agree: () => Promise<unknown>; children: React.ReactNode }) {
  // 用 ref 记: 同意后马上重新提交表单时, onSubmit 里读到的要已经是「同意了」(state 要等下一次渲染才变)
  const ok = useRef(given);
  const [asking, setAsking] = useState<AiAction | null>(null);
  const [busy, setBusy] = useState(false);
  const resolve = useRef<((v: boolean) => void) | null>(null);

  const ensure = useCallback<Ensure>(
    (action) => {
      if (ok.current) return Promise.resolve(true);
      resolve.current?.(false); // 上一次还没答又点了一次: 那一次当作取消
      setAsking(action);
      return new Promise<boolean>((r) => (resolve.current = r));
    },
    [],
  );
  const value = useMemo(() => ({ ensure, given: () => ok.current }), [ensure]);

  const finish = (v: boolean) => {
    resolve.current?.(v);
    resolve.current = null;
    setAsking(null);
  };

  return (
    <Gate.Provider value={value}>
      {children}
      <ConsentDialog
        action={asking}
        busy={busy}
        onClose={() => finish(false)}
        onAgree={async () => {
          setBusy(true);
          // 存不下也放行: 下次再问一次而已
          await agree().catch(() => undefined);
          setBusy(false);
          ok.current = true;
          finish(true);
        }}
      />
    </Gate.Provider>
  );
}

function ConsentDialog({ action, busy, onClose, onAgree }: { action: AiAction | null; busy: boolean; onClose: () => void; onAgree: () => void }) {
  const t = useT().consent;
  return (
    <Dialog open={action !== null} onClose={onClose} title={t.dialog.title} description={t.dialog.sub} art={<SignInArt className="w-40" />}>
      <ul className="-mt-2 divide-y divide-line">
        {t.items.map((item, i) => {
          const { Icon, tile } = ROWS[i];
          return (
            <li key={item.title} className="flex gap-3 py-3">
              <span className={`grid size-8 shrink-0 place-items-center rounded-lg text-art-ink ${tile}`}>
                <Icon className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{item.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-graphite">{item.body}</p>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={onClose}>
          {t.dialog.notNow}
        </Button>
        <Button className="flex-[2]" disabled={busy} onClick={onAgree}>
          {t.dialog.agree[action ?? "ask"]}
        </Button>
      </div>
      <p className="mt-3 text-center">
        <a href={routes.privacy} target="_blank" rel="noreferrer" className="text-sm text-brand hover:underline">
          {t.policy}
        </a>
      </p>
    </Dialog>
  );
}
