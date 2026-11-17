"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/layout/locale-provider";
import { UploadIcon } from "@/components/ui/icons";
import { UPLOAD_RULES } from "../utils/upload-rules";

/**
 * 整块面板都能接住拖进来的文件 (配合搜索框右边的 UploadForm, 用 formId 找到它).
 * 平时完全透明, 不挡任何点击; 只有页面上正拖着文件时, 才在面板上盖一层 "Drop to upload".
 * 文件放下后交给表单里那个 name="file" 的 input, 再提交 - 和点按钮选文件走同一条路.
 */
export function PanelDrop({ formId }: { formId: string }) {
  const [dragging, setDragging] = useState(false);
  const [over, setOver] = useState(false);
  const t = useT().documents.upload;

  // 拖着文件进出窗口: 进出子元素也会触发 dragenter / dragleave, 用计数判断是不是真的离开了窗口
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes("Files") ?? false;
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth += 1;
      setDragging(true);
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const end = () => {
      depth = 0;
      setDragging(false);
      setOver(false);
    };
    // 文件没落在上传区 (落在页面别处): 拦下来, 不然浏览器会直接打开这个文件, 离开当前页面
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      if (!(e.target instanceof HTMLInputElement && e.target.type === "file")) e.preventDefault();
      // 晚一拍再收起: 落在下面那个 input 上时, 浏览器要先把文件交给它 (触发 change), 不能在这之前把它卸掉
      setTimeout(end);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    window.addEventListener("dragend", end);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
      window.removeEventListener("dragend", end);
    };
  }, []);

  function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const form = document.getElementById(formId) as HTMLFormElement | null;
    const target = form?.elements.namedItem("file");
    if (form && target instanceof HTMLInputElement && e.currentTarget.files?.length) {
      target.files = e.currentTarget.files;
      form.requestSubmit();
    }
    e.currentTarget.value = "";
  }

  if (!dragging) return null;
  return (
    <div
      className={`absolute inset-0 z-30 grid place-items-center rounded-2xl border-2 border-dashed transition-colors ${
        over ? "border-brand bg-brand-wash-strong" : "border-brand/40 bg-surface/95"
      }`}
    >
      <span className="pointer-events-none flex flex-col items-center gap-2 text-sm font-medium text-brand">
        <UploadIcon className="size-5" />
        {over ? t.release : t.dropFiles}
      </span>
      {/* 没有 name: 不进表单数据, 只负责接住文件 */}
      <input
        type="file"
        accept={UPLOAD_RULES.accept}
        aria-hidden="true"
        tabIndex={-1}
        title=""
        className="absolute inset-0 cursor-copy opacity-0"
        onChange={onChange}
        onDragEnter={() => setOver(true)}
        onDragLeave={() => setOver(false)}
      />
    </div>
  );
}
