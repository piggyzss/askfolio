"use client";

/**
 * 扫码登录: 二维码 + 状态. 用已经登录的手机 App 扫, 在手机上确认后这个浏览器就登录了 (流程见 lib/auth/qr.ts).
 *
 * 每 1.5 秒问一次状态 (Server Action). App 确认后那一次 Action 直接登录并跳转, 这里什么都不用做.
 * 已经登录的人也能用 (Learn 的解锁页): 登录后网页就换成 App 里那个账号.
 *
 * 只在宽屏上要码、轮询 (md 以上): 手机浏览器上扫自己屏幕上的码没有意义, 调用方在窄屏上也把它藏起来.
 * 二维码自己画成 SVG (qrcode 只用来算出黑白方块). 两种模式都是浅底深色块 (page / page-ink, 和 Word 预览的纸同一套):
 * 深色模式下跟着变成「深底浅块」的反色码, 很多扫码器认不出.
 */

import QRCode from "qrcode";
import { useCallback, useEffect, useMemo, useState } from "react";
import { usePolling } from "@/lib/use-polling";
import { pollQrLoginAction, startQrLoginAction, type QrPoll } from "@/lib/auth/actions";
import { useT } from "@/components/layout/locale-provider";
import { Button } from "@/components/ui/button";
import { Rich } from "@/components/ui/rich";

const POLL_MS = 1500;

type State = { at: "loading" } | { at: "unavailable" } | { at: "live"; id: string; link: string; status: QrPoll };

export function QrSignIn({ redirectTo, hint = true }: { redirectTo: string; hint?: boolean }) {
  const t = useT().auth.qr;
  const [state, setState] = useState<State>({ at: "loading" });

  const start = useCallback(async () => {
    setState({ at: "loading" });
    const created = await startQrLoginAction();
    setState(created ? { at: "live", id: created.id, link: created.link, status: "pending" } : { at: "unavailable" });
  }, []);

  useEffect(() => {
    if (window.matchMedia("(min-width: 48rem)").matches) void start();
  }, [start]);

  // 等待中 / 已扫码时轮询; 其他状态停下, 等用户点「刷新」
  const id = state.at === "live" ? state.id : null;
  const open = state.at === "live" && (state.status === "pending" || state.status === "scanned");
  usePolling(
    async () => {
      if (!id) return;
      const status = await pollQrLoginAction(id, redirectTo);
      setState((s) => (s.at === "live" && s.id === id ? { ...s, status } : s));
    },
    POLL_MS,
    !!id && open,
  );

  const status = state.at === "live" ? state.status : null;
  const message =
    state.at === "unavailable"
      ? t.unavailable
      : status === "scanned"
        ? t.scanned
        : status === "rejected"
          ? t.rejected
          : status === "expired"
            ? t.expired
            : status === "failed"
              ? t.failed
              : null;
  const dead = state.at === "unavailable" || status === "rejected" || status === "expired" || status === "failed";

  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative rounded-2xl border border-line bg-page p-3">
        {state.at === "live" ? (
          <QrImage value={state.link} faded={status !== "pending"} label={t.image} />
        ) : (
          <div className="size-40 rounded-xl bg-page-ink/[0.04]" aria-hidden />
        )}
      </div>
      <p className="mt-4 text-base font-medium text-ink">{t.title}</p>
      <p className="mt-1 min-h-5 max-w-xs text-sm text-balance text-graphite" role="status">
        {message ?? (hint ? <Rich text={t.hint} em="text-ink" /> : null)}
      </p>
      {dead && (
        <Button variant="secondary" size="sm" className="mt-3" onClick={() => void start()}>
          {t.refresh}
        </Button>
      )}
    </div>
  );
}

function QrImage({ value, faded, label }: { value: string; faded: boolean; label: string }) {
  const { size, cells } = useMemo(() => {
    const code = QRCode.create(value, { errorCorrectionLevel: "M" });
    const n = code.modules.size;
    const dark: [number, number][] = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (code.modules.get(x, y)) dark.push([x, y]);
    return { size: n, cells: dark };
  }, [value]);
  return (
    <svg
      viewBox={`-2 -2 ${size + 4} ${size + 4}`}
      className={`size-40 text-page-ink transition-opacity duration-300 ${faded ? "opacity-15" : ""}`}
      role="img"
      aria-label={label}
      // 二维码的内容本来就是公开的 (谁都能扫): 放在属性上, e2e 测试从这里读
      data-qr-link={value}
      shapeRendering="crispEdges"
    >
      <path fill="currentColor" d={cells.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join("")} />
    </svg>
  );
}
