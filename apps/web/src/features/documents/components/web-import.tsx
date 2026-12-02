"use client";

/**
 * 从网页导入, 两种样子 (2026-12-02 作者定: 空知识库方案 A, 有文档时方案 1):
 *   WebImport      有文档时: 搜索框右边、黑色 Upload file 左边一个淡天蓝的次要按钮 (`Button variant="sky"` + 网页图标),
 *                  点了弹出贴网址的小窗 (标题 + 一句能导入什么 + 网址框 + 黑色 Import + 一行小字说明规矩)
 *   WebImportCard  空知识库: 和「上传文件」拖放区一样大的一张卡片, 网址直接在卡片上贴, 不用再点开小窗
 * 两种共用 useWebImport: 失败 (网站不允许, 要登录, 是 PDF...) 时提示留着, 网址也留着, 改一下再试;
 * 今天的次数用完 / 正文字数超了: 同一处提示, 后面补一句什么时候重置 / 这页有多少字 (core 的 limitNotice), 后端开着「升级」时带一个链接.
 * 今天还剩几个 (GET /import-quotas) 显示在 Import 附近: 用完之前就知道.
 * 成功: 新文档以 "Queued" 出现在列表里, 那就是反馈 (已经导入过的, 弹一条提示). 只给主人显示 (和上传一样); 权限由后端判断.
 */

import { useCallback, useEffect, useState } from "react";
import { type ErrorBody, ErrorCode, leftToday, limitNotice } from "@askfolio/core/api";
import { useFeatures } from "@/components/layout/features-provider";
import { useT } from "@/components/layout/locale-provider";
import { Button, buttonClasses } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { WebPageIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { UpgradeLink } from "@/components/ui/upgrade-link";
import { getImportQuotasAction, importWebPageAction } from "../actions";
import { useAiConsentGate } from "@/components/consent/ai-consent";

function useWebImport(kbId: string) {
  const dict = useT();
  const t = dict.documents.webImport;
  const { upgrade_offer } = useFeatures();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; upgrade: boolean } | null>(null);
  const [left, setLeft] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; at: number } | null>(null);

  const loadLeft = useCallback(() => {
    void getImportQuotasAction().then((q) => setLeft(q ? leftToday(q.web_imports, dict) : null));
  }, [dict]);

  function showError(e: Pick<ErrorBody, "code" | "details">) {
    // 网页太大: 通用文案说的是 "文件", 这里换成网页的说法
    setError(e.code === ErrorCode.FILE_TOO_LARGE ? { text: dict.errors.codes.webPage.too_large, upgrade: false } : limitNotice(e, dict, upgrade_offer));
  }

  const { ensure } = useAiConsentGate();
  /** 导入成功返回 true (调用方关小窗) */
  async function submit(e: React.FormEvent): Promise<boolean> {
    e.preventDefault();
    if (busy) return false;
    if (!url.trim()) {
      setError({ text: t.emptyUrl, upgrade: false });
      return false;
    }
    if (!(await ensure("upload"))) return false; // 第一次用 AI: 先弹同意 (components/consent)
    setBusy(true);
    setError(null);
    const r = await importWebPageAction(kbId, url);
    setBusy(false);
    if (!r.ok) {
      showError(r.error);
      loadLeft();
      return false;
    }
    setUrl("");
    loadLeft();
    if (r.data.duplicate) setNotice({ text: r.data.duplicate, at: Date.now() });
    return true;
  }

  return { t, url, setUrl, busy, error, setError, left, loadLeft, notice, submit };
}

type Form = ReturnType<typeof useWebImport>;

/** 网址框 + 出错的一句; 两种样子共用 */
function UrlField({ form, autoFocus = false }: { form: Form; autoFocus?: boolean }) {
  const { t, url, setUrl, busy, error } = form;
  return (
    <>
      <Input
        type="url"
        inputMode="url"
        autoComplete="url"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoFocus={autoFocus}
        aria-label={t.inputLabel}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "web-import-error" : undefined}
        placeholder={t.placeholder}
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        disabled={busy}
      />
      {error && (
        <p id="web-import-error" role="alert" className="text-sm text-danger">
          {error.text}
          {error.upgrade && <UpgradeLink />}
        </p>
      )}
    </>
  );
}

export function WebImport({ kbId }: { kbId: string }) {
  const form = useWebImport(kbId);
  const { t, busy, error, setError, left, loadLeft, notice, submit } = form;
  const [open, setOpen] = useState(false);

  function show() {
    setOpen(true);
    loadLeft();
  }

  function close() {
    setOpen(false);
    setError(null);
  }

  return (
    <>
      {/* 窄屏工具栏放不下三样: 只留图标 (aria-label 照样读出 "Add web page") */}
      <button type="button" aria-label={t.button} onClick={show} className={buttonClasses("sky", "field")}>
        <WebPageIcon />
        <span className="hidden sm:inline">{t.button}</span>
      </button>
      <Dialog open={open} onClose={close} title={t.title} description={t.description}>
        <form onSubmit={async (e) => (await submit(e)) && setOpen(false)} noValidate className="space-y-3">
          <UrlField form={form} autoFocus />
          {left && !error && <p className="text-right text-xs text-graphite">{left}</p>}
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? t.importing : t.submit}
          </Button>
          <p className="text-xs leading-relaxed text-graphite">{t.note}</p>
        </form>
      </Dialog>
      <Toast id={notice?.at} message={notice?.text} tone="info" />
    </>
  );
}

/** 空知识库: 和上传拖放区并排的一张卡片 (淡天蓝虚线框, 网页插画, 网址直接贴在卡片上) */
export function WebImportCard({ kbId }: { kbId: string }) {
  const form = useWebImport(kbId);
  const { t, busy, error, left, loadLeft, notice, submit } = form;
  useEffect(loadLeft, [loadLeft]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-art-sky bg-art-sky/10 px-6 py-10 text-center">
      <span aria-hidden="true" className="grid size-16 place-items-center rounded-2xl bg-art-sky/35 text-ink">
        <WebPageIcon className="size-7" />
      </span>
      <p className="mt-5 text-base font-medium text-ink">{t.title}</p>
      <p className="mt-1 max-w-xs text-sm text-graphite">{t.description}</p>
      <form onSubmit={submit} noValidate className="mt-6 w-full max-w-md text-left">
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <UrlField form={form} />
          </div>
          <Button type="submit" disabled={busy}>
            {busy ? t.importing : t.submit}
          </Button>
        </div>
        {left && !error && <p className="mt-2 text-center text-xs text-graphite">{left}</p>}
      </form>
      <Toast id={notice?.at} message={notice?.text} tone="info" />
    </div>
  );
}
