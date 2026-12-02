"use client";

/**
 * 上传入口, 两种形态, 同一个 Server Action:
 *   button   搜索框右边的 "Upload file" 按钮 (墨黑, 和搜索框一样高); 悬停时下方弹出格式说明.
 *            配合 PanelDrop (panel-drop.tsx): 文件拖到整块文档面板都能上传
 *   dropzone 还没有文档时, 文档面板里的整块拖放区: 第一次进来一眼就知道从哪里开始.
 *            里面的 "Upload file" 按钮宽度跟着文字走
 *
 * 都是 "透明的原生 file input 铺满整个区域": 点击, 拖放都由浏览器原生处理, 不用自己写拖放逻辑.
 * 选中文件就直接提交, 省掉一个 "确认上传" 按钮.
 */

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { useT } from "@/components/layout/locale-provider";
import { Tag } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { UploadArt } from "@/components/illustrations/scenes";
import { UploadIcon } from "@/components/ui/icons";
import { Toast } from "@/components/ui/toast";
import { storageLimitHint, UPLOAD_EXTENSIONS, UPLOAD_RULES, uploadHint } from "../utils/upload-rules";
import { type UploadState, uploadDocumentAction } from "../actions";
import { routes } from "@/lib/routes";
import { useAiConsentGate } from "@/components/consent/ai-consent";

// 拖拽状态挂在 input 上: 它铺满整个区域, 在最上层, 进出事件不会被子元素打断
function FileInput({ onDragChange, describedBy }: { onDragChange?: (over: boolean) => void; describedBy?: string }) {
  const { pending } = useFormStatus();
  const t = useT().documents.upload;
  return (
    <input
      type="file"
      name="file"
      accept={UPLOAD_RULES.accept}
      disabled={pending}
      aria-label={t.inputLabel(uploadHint(t))}
      aria-describedby={describedBy}
      // 空 title: 不然鼠标停在上面时浏览器会弹出原生提示 "未选择任何文件" (input 铺满整个区域, 到处都会弹)
      title=""
      // file: 是 input 里面原生的 "选择文件" 按钮 (::file-selector-button): 浏览器不把 input 的 cursor 用到它上面,
      // 要单独设. 圆形按钮只有 36px 宽, 整块都落在这个原生按钮上, 不设就没有小手
      className="absolute inset-0 z-10 cursor-pointer opacity-0 file:cursor-pointer disabled:cursor-progress disabled:file:cursor-progress"
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      onDragEnter={() => onDragChange?.(true)}
      onDragLeave={() => onDragChange?.(false)}
      onDrop={() => onDragChange?.(false)}
    />
  );
}

// 上传按钮都用 Button 的样式, 不另写一套颜色, 都是 primary (墨黑胶囊, 深色模式淡紫): 是这一页的主操作.
//   搜索框右边的 (field: h-9, 和搜索框一样高), 拖放区里的 (sm, 宽度跟着文字走)
// panelDrop: 这个按钮配了 PanelDrop, 说明里顺带告诉用户可以拖到整块面板上
function ButtonTrigger({ panelDrop }: { panelDrop: boolean }) {
  const { pending } = useFormStatus();
  const t = useT().documents.upload;
  return (
    // 悬停 (或键盘聚焦) 按钮时, 下方弹出格式说明; 按钮在搜索框右边, 靠近面板的右边缘, 气泡往左展开
    <Tooltip
      placement="bottom-end"
      wide
      className="shrink-0"
      content={
        <>
          {pending ? t.uploading : t.tooltip(uploadHint(t), storageLimitHint(t))}
          {!pending && panelDrop && t.tooltipPanelDrop}
        </>
      }
    >
      {(tipId) => (
        <label
          className={buttonClasses("primary", "field", "relative cursor-pointer has-focus-visible:ring-3 has-focus-visible:ring-brand/30")}
        >
          <FileInput describedBy={tipId} />
          <UploadLabel pending={pending} />
        </label>
      )}
    </Tooltip>
  );
}

// 还没有文档时撑满 Documents 卡片 (卡片四周留 p-4 / md:p-6); 圆角比卡片小一档
function DropzoneTrigger() {
  const { pending } = useFormStatus();
  const [over, setOver] = useState(false);
  const active = over || pending;
  const t = useT().documents.upload;

  return (
    <label
      className={`group relative flex flex-1 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-10 text-center transition-colors duration-200 has-focus-visible:ring-3 has-focus-visible:ring-brand/20 ${
        over ? "border-brand bg-brand-wash-strong" : "border-line-strong hover:border-brand/50 hover:bg-brand-wash"
      }`}
    >
      <FileInput onDragChange={setOver} />

      <UploadArt active={active} className="mb-3 w-32" />

      <span className="text-sm font-medium text-ink">
        {pending ? t.uploading : over ? t.release : t.dropHere}
      </span>
      <span className="mt-0.5 text-xs text-graphite">{t.chooseFromComputer}</span>
      <span className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
        {UPLOAD_EXTENSIONS.map((ext) => (
          <Tag key={ext}>{ext}</Tag>
        ))}
        <span className="ml-0.5 font-mono text-xs text-graphite">{t.upTo(UPLOAD_RULES.maxSize, UPLOAD_RULES.maxDocuments, UPLOAD_RULES.maxPages)}</span>
      </span>

      {/* 整个区域都能点 (file input 铺满), 这里只是看起来像按钮 */}
      <span className="mt-5 flex justify-center">
        <span className={buttonClasses("primary", "sm")}>
          <UploadLabel pending={pending} />
        </span>
      </span>
    </label>
  );
}

/** 按钮里的图标 + 文字: 上传中图标呼吸, 文字换成 Uploading… */
function UploadLabel({ pending }: { pending: boolean }) {
  const t = useT().documents.upload;
  return (
    <>
      <UploadIcon className={`size-4 ${pending ? "animate-pulse" : ""}`} />
      {pending ? t.uploading : t.button}
    </>
  );
}

export function UploadForm({
  kbId,
  variant = "button",
  id,
}: {
  kbId: string;
  variant?: "button" | "dropzone";
  /** form 的 id: PanelDrop 靠它找到这个表单, 把拖进来的文件交给它提交 */
  id?: string;
}) {
  // bind 把 kbId 预先塞进 action 的第一个参数.
  // 它会被序列化进表单请求里 - 所以服务端不能信任它, FastAPI 那边会再校验归属.
  const { ensure, given } = useAiConsentGate();
  const [state, formAction] = useActionState<UploadState, FormData>(uploadDocumentAction.bind(null, kbId), {});
  const dict = useT();

  return (
    // 拖放区撑满父元素 (文档面板里列表的位置): form 也要能伸展
    <form
      id={id}
      action={formAction}
      // 第一次用 AI (新加的文档要发去审核、建索引): 先弹同意 (components/consent); 同意了重新提交, 没同意就清掉选的文件
      onSubmit={(e) => {
        if (given()) return;
        e.preventDefault();
        const form = e.currentTarget;
        void ensure("upload").then((ok) => (ok ? form.requestSubmit() : form.reset()));
      }}
      className={variant === "dropzone" ? "flex flex-1 flex-col" : undefined}
    >
      {variant === "dropzone" ? (
        <DropzoneTrigger />
      ) : (
        <ButtonTrigger panelDrop={id !== undefined} />
      )}
      {/* 结果用弹出提示显示, 不在页面上占位置 */}
      <Toast
        id={state.at}
        message={state.error ?? state.notice}
        tone={state.error ? "error" : "info"}
        action={state.upgrade ? { label: dict.errors.limits.upgrade, href: routes.upgrade } : null}
      />
    </form>
  );
}
