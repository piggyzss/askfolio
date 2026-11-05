"use client";

// 复制文档全文。点击后图标变成对勾 2 秒，告诉用户「已经复制好了」
import { useState } from "react";
import { Button } from "./button";
import { CheckIcon, CopyIcon } from "./icons";

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Button variant="ghost" size="sm" onClick={copy} aria-live="polite">
      {copied ? <CheckIcon className="size-4 text-ok" /> : <CopyIcon />}
      {copied ? "Copied" : "Copy"}
    </Button>
  );
}
