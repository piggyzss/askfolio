"use client";

/**
 * 从网页导入的入口: 一个白色次要按钮 (放在黑色 "Upload file" 左边, 或空状态拖放区下面), 点了弹出贴网址的小窗.
 * 小窗: 标题 + 一句能导入什么 + 网址输入框 + 黑色 Import + 一行小字说明规矩 (只进自己的知识库, 守网站的规则).
 *
 * 失败 (网站不允许, 要登录, 是 PDF...) 时提示留在小窗里, 网址也留着, 改一下再试;
 * 成功就关掉小窗: 新文档以 "Queued" 出现在列表里, 那就是反馈 (已经导入过的, 弹一条提示).
 * 只给主人显示 (和上传一样); 权限由后端判断.
 */

import { useState } from "react";
import { ErrorCode, errorMessage } from "@askfolio/core/api";
import { useT } from "@/components/layout/locale-provider";
import { Button, buttonClasses } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { WebPageIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { importWebPageAction } from "../actions";

export function WebImport({ kbId, size = "field" }: { kbId: string; /** field: 和搜索框并排 (h-9); sm: 空状态拖放区下面 */ size?: "field" | "sm" }) {
  const dict = useT();
  const t = dict.documents.webImport;
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; at: number } | null>(null);

  function close() {
    setOpen(false);
    setError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!url.trim()) return setError(t.emptyUrl);
    setBusy(true);
    setError(null);
    const r = await importWebPageAction(kbId, url);
    setBusy(false);
    if (!r.ok) {
      // 网页太大: 通用文案说的是 "文件", 这里换成网页的说法
      setError(r.error.code === ErrorCode.FILE_TOO_LARGE ? dict.errors.codes.webPage.too_large : errorMessage(r.error, dict));
      return;
    }
    setUrl("");
    setOpen(false);
    if (r.data.duplicate) setNotice({ text: r.data.duplicate, at: Date.now() });
  }

  return (
    <>
      {/* 窄屏工具栏放不下三样: 只留图标 (aria-label 照样读出 "Add web page") */}
      <button type="button" aria-label={t.button} onClick={() => setOpen(true)} className={buttonClasses("secondary", size)}>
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
              {error}
            </p>
          )}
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
