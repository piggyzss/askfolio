"use client";

/**
 * 上传入口, 两种形态, 同一个 Server Action:
 *   button   深紫色小胶囊 "Upload", 悬停时下方弹出格式说明 (宽屏左栏标题栏右边, 窄屏文档抽屉顶上).
 *            宽屏配合 PanelDrop: 文件拖到整个左栏都能上传
 *   dropzone 还没有文档时, 文档面板里的整块拖放区: 第一次进来一眼就知道从哪里开始
 *            (新知识库的分步引导见 app/kb/[id]/page.tsx 的 Tour)
 *
 * 都是 "透明的原生 file input 铺满整个区域": 点击, 拖放都由浏览器原生处理, 不用自己写拖放逻辑.
 * 选中文件就直接提交, 省掉一个 "确认上传" 按钮.
 */

import { useActionState, useEffect, useId, useState } from "react";
import { useFormStatus } from "react-dom";
import { Tag } from "@/components/ui/badge";
import { UploadArt } from "@/components/illustrations/scenes";
import { UploadIcon } from "@/components/ui/icons";
import { Toast } from "@/components/ui/toast";
import { TourStep, type TourStepProps } from "@/components/ui/tour";
import { UPLOAD_EXTENSIONS, UPLOAD_HINT, UPLOAD_RULES } from "./upload-rules";
import { type UploadState, uploadDocumentAction } from "./actions";

// 上传按钮的样子: 深紫色实心小胶囊. 标题栏的 Upload 和空状态拖放区里的 Choose file 共用
const UPLOAD_PILL =
  "inline-flex h-8 items-center gap-1.5 rounded-full bg-brand px-3 text-sm font-medium text-on-fill transition hover:bg-brand/85";

// 拖拽状态挂在 input 上: 它铺满整个区域, 在最上层, 进出事件不会被子元素打断
function FileInput({ onDragChange, describedBy }: { onDragChange?: (over: boolean) => void; describedBy?: string }) {
  const { pending } = useFormStatus();
  return (
    <input
      type="file"
      name="file"
      accept={UPLOAD_RULES.accept}
      disabled={pending}
      aria-label={`Upload a file: ${UPLOAD_HINT}`}
      aria-describedby={describedBy}
      // 空 title: 不然鼠标停在上面时浏览器会弹出原生提示 "未选择任何文件" (input 铺满整个区域, 到处都会弹)
      title=""
      className="absolute inset-0 z-10 cursor-pointer opacity-0 disabled:cursor-progress"
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      onDragEnter={() => onDragChange?.(true)}
      onDragLeave={() => onDragChange?.(false)}
      onDrop={() => onDragChange?.(false)}
    />
  );
}

// panelDrop: 这个按钮配了 PanelDrop (宽屏左栏), 说明里顺带告诉用户可以拖到整个面板上
function ButtonTrigger({ panelDrop }: { panelDrop: boolean }) {
  const { pending } = useFormStatus();
  const tipId = useId();
  return (
    // 悬停 (或键盘聚焦) 按钮时, 下方直接弹出格式说明; 气泡往左展开 - 按钮在面板右边缘
    <span className="group/up relative">
      <label className={`${UPLOAD_PILL} relative cursor-pointer has-focus-visible:ring-3 has-focus-visible:ring-brand/30`}>
        <FileInput describedBy={tipId} />
        <UploadIcon className={`size-3.5 ${pending ? "animate-pulse" : ""}`} />
        {pending ? "Uploading…" : "Upload"}
      </label>
      <span
        role="tooltip"
        id={tipId}
        className="pointer-events-none absolute top-full right-0 z-30 mt-2 w-64 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs leading-relaxed font-normal text-graphite opacity-0 shadow-composer transition-opacity duration-150 group-focus-within/up:opacity-100 group-hover/up:opacity-100"
      >
        {UPLOAD_HINT}.{panelDrop && " You can also drop files anywhere on this panel."}
      </span>
    </span>
  );
}

// 放在文档面板里 (宽屏左栏只有 18rem), 所以比整页宽的拖放区收得紧: 小一号的插画, 圆角比面板小一档
function DropzoneTrigger({ guide }: { guide?: TourStepProps }) {
  const { pending } = useFormStatus();
  const [over, setOver] = useState(false);
  const active = over || pending;

  return (
    <label
      className={`group relative flex flex-1 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 pt-7 pb-6 text-center transition-colors duration-200 has-focus-visible:ring-3 has-focus-visible:ring-brand/20 ${
        over ? "border-brand bg-brand-wash-strong" : "border-line-strong hover:border-brand/50 hover:bg-brand-wash"
      }`}
    >
      <FileInput onDragChange={setOver} />

      <UploadArt active={active} className="mb-3 w-32" />

      <span className="text-sm font-medium text-ink">
        {pending ? "Uploading…" : over ? "Release to upload" : "Drop a file here to add it"}
      </span>
      <span className="mt-0.5 text-xs text-graphite">or choose one from your computer</span>
      <span className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
        {UPLOAD_EXTENSIONS.map((ext) => (
          <Tag key={ext}>{ext}</Tag>
        ))}
        <span className="ml-0.5 font-mono text-xs text-graphite">up to {UPLOAD_RULES.maxSize}</span>
      </span>

      {/* 整个区域都能点 (file input 铺满), 这里只是看起来像按钮 */}
      <span className="mt-5 flex justify-center">
        <MaybeGuide guide={guide}>
          <span className={`${UPLOAD_PILL} px-3.5`}>
            <UploadIcon className={`size-4 ${pending ? "animate-pulse" : ""}`} />
            {pending ? "Uploading…" : "Choose file"}
          </span>
        </MaybeGuide>
      </span>
    </label>
  );
}

// 有引导就让气泡指向按钮 (在按钮右侧, 伸到问答面板上); 没有就原样渲染
function MaybeGuide({ guide, children }: { guide?: TourStepProps; children: React.ReactNode }) {
  return guide ? (
    <TourStep {...guide} side="right">
      {children}
    </TourStep>
  ) : (
    children
  );
}

export function UploadForm({
  kbId,
  variant = "button",
  id,
  guide,
}: {
  kbId: string;
  variant?: "button" | "dropzone";
  /** form 的 id: PanelDrop 靠它找到这个表单, 把拖进来的文件交给它提交 */
  id?: string;
  /** 拖放区的分步引导 (页面的 Tour 里的一步), 指向 Choose file 按钮 */
  guide?: TourStepProps;
}) {
  // bind 把 kbId 预先塞进 action 的第一个参数.
  // 它会被序列化进表单请求里 - 所以服务端不能信任它, FastAPI 那边会再校验归属.
  const [state, formAction] = useActionState<UploadState, FormData>(uploadDocumentAction.bind(null, kbId), {});

  return (
    // 拖放区撑满父元素 (文档面板里列表的位置): form 也要能伸展
    <form id={id} action={formAction} className={variant === "dropzone" ? "flex flex-1 flex-col" : undefined}>
      {variant === "button" ? <ButtonTrigger panelDrop={id !== undefined} /> : <DropzoneTrigger guide={guide} />}
      {/* 结果用弹出提示显示, 不在页面上占位置 */}
      <Toast id={state.at} message={state.error ?? state.notice} tone={state.error ? "danger" : "info"} />
    </form>
  );
}

/**
 * 整块面板都能接住拖进来的文件 (配合 variant="button" 的 UploadForm, 用 formId 找到它).
 * 平时完全透明, 不挡任何点击; 只有页面上正拖着文件时, 才在面板上盖一层 "Drop to upload".
 * 文件放下后交给表单里那个 name="file" 的 input, 再提交 - 和点按钮选文件走同一条路.
 */
export function PanelDrop({ formId }: { formId: string }) {
  const [dragging, setDragging] = useState(false);
  const [over, setOver] = useState(false);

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
        {over ? "Release to upload" : "Drop files here"}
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
