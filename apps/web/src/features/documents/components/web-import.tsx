"use client";

/**
 * 从网页导入的入口: 一个白色次要按钮 (放在黑色 "Upload file" 左边, 或空状态拖放区下面), 点了弹出贴网址的小窗.
 * 小窗: 标题 + 一句能导入什么 + 网址输入框 + 黑色 Import + 一行小字说明规矩 (只进自己的知识库, 守网站的规则).
 *
 * 失败 (网站不允许, 要登录, 是 PDF...) 时提示留在小窗里, 网址也留着, 改一下再试;
 * 今天的次数用完 / 正文字数超了: 同一处提示, 后面补一句什么时候重置 / 这页有多少字 (core 的 limitNotice), 后端开着「升级」时带一个链接.
 * 打开小窗时取一次今天还剩几个 (GET /import-quotas), 在按钮上方显示「今天还剩 47 / 50」: 用完之前就知道.
 * 成功就关掉小窗: 新文档以 "Queued" 出现在列表里, 那就是反馈 (已经导入过的, 弹一条提示).
 * 只给主人显示 (和上传一样); 权限由后端判断.
 */

import { useState } from "react";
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

export function WebImport({ kbId, size = "field" }: { kbId: string; /** field: 和搜索框并排 (h-9); sm: 空状态拖放区下面 */ size?: "field" | "sm" }) {
  const dict = useT();
  const t = dict.documents.webImport;
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const { upgrade_offer } = useFeatures();
  const [error, setError] = useState<{ text: string; upgrade: boolean } | null>(null);
  const [left, setLeft] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; at: number } | null>(null);

  function show() {
    setOpen(true);
    setLeft(null);
    void getImportQuotasAction().then((q) => setLeft(q ? leftToday(q.web_imports, dict) : null));
  }

  function close() {
    setOpen(false);
    setError(null);
  }

  function showError(e: Pick<ErrorBody, "code" | "details">) {
    // 网页太大: 通用文案说的是 "文件", 这里换成网页的说法
    setError(e.code === ErrorCode.FILE_TOO_LARGE ? { text: dict.errors.codes.webPage.too_large, upgrade: false } : limitNotice(e, dict, upgrade_offer));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!url.trim()) return setError({ text: t.emptyUrl, upgrade: false });
    setBusy(true);
    setError(null);
    const r = await importWebPageAction(kbId, url);
    setBusy(false);
    if (!r.ok) return showError(r.error);
    setUrl("");
    setOpen(false);
    if (r.data.duplicate) setNotice({ text: r.data.duplicate, at: Date.now() });
  }

  return (
    <>
      {/* 窄屏工具栏放不下三样: 只留图标 (aria-label 照样读出 "Add web page") */}
      <button type="button" aria-label={t.button} onClick={show} className={buttonClasses("secondary", size)}>
        <WebPageIcon />
        <span className={size === "field" ? "hidden sm:inline" : undefined}>{t.button}</span>
      </button>
      <Dialog open={open} onClose={close} title={t.title} description={t.description}>
        <form onSubmit={submit} noValidate className="space-y-3">
          <Input
            type="url"
            inputMode="url"
            autoComplete="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoFocus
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
