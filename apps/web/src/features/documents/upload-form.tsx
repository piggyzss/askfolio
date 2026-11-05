"use client";

/**
 * 上传入口，两种外观、同一个 Server Action：
 *   button   文档区块右上角的主按钮（有文档时）
 *   dropzone 空状态的拖放区（还没有文档时）：插图 + 标题 + 格式标签 + 主按钮（新知识库的分步引导见 app/kb/[id]/page.tsx 的 Tour）
 *
 * 两种都是「透明的原生 file input 铺满整个区域」：点击、拖放都由浏览器原生处理，不用自己写拖放逻辑。
 * 选中文件就直接提交，省掉一个「确认上传」按钮。
 */

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Tag } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { FileIcon, UploadIcon } from "@/components/ui/icons";
import { Toast } from "@/components/ui/toast";
import { TourStep, type TourStepProps } from "@/components/ui/tour";
import { UPLOAD_EXTENSIONS, UPLOAD_HINT, UPLOAD_RULES } from "./upload-rules";
import { type UploadState, uploadDocumentAction } from "./actions";

// 拖拽状态挂在 input 上：它铺满整个区域、在最上层，进出事件不会被子元素打断
function FileInput({ onDragChange }: { onDragChange?: (over: boolean) => void }) {
  const { pending } = useFormStatus();
  return (
    <input
      type="file"
      name="file"
      accept={UPLOAD_RULES.accept}
      disabled={pending}
      aria-label={`Upload a file: ${UPLOAD_HINT}`}
      className="absolute inset-0 z-10 cursor-pointer opacity-0 disabled:cursor-progress"
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      onDragEnter={() => onDragChange?.(true)}
      onDragLeave={() => onDragChange?.(false)}
      onDrop={() => onDragChange?.(false)}
    />
  );
}

function ButtonTrigger() {
  const { pending } = useFormStatus();
  return (
    // 外观和 <Button variant="primary" size="sm"> 一致：上传是这个区块的主操作
    <label className={`relative has-focus-visible:ring-2 has-focus-visible:ring-brand/40 ${buttonClasses("primary", "sm")}`}>
      <FileInput />
      <UploadIcon className={`size-4 ${pending ? "animate-pulse" : ""}`} />
      {pending ? "Uploading…" : "Upload files"}
    </label>
  );
}

function DropzoneTrigger({ guide }: { guide?: TourStepProps }) {
  const { pending } = useFormStatus();
  const [over, setOver] = useState(false);
  const active = over || pending;

  return (
    // 悬停和可点击卡片同一种反馈（半透明品牌蓝）；文件拖到上方时再深一档：「松手就会上传」
    <label
      className={`relative flex cursor-pointer flex-col items-center rounded-xl border border-dashed px-6 pt-10 pb-8 text-center transition-colors duration-200 has-focus-visible:ring-3 has-focus-visible:ring-brand/20 ${
        over ? "border-brand bg-brand/[0.08]" : "border-line-strong bg-surface hover:border-brand/50 hover:bg-brand/[0.04]"
      }`}
    >
      <FileInput onDragChange={setOver} />

      {/* 插图：两张错开的文件卡片，标着支持的格式；拖到上方时卡片散开 */}
      <span aria-hidden="true" className="relative mb-6 h-16 w-24">
        {UPLOAD_EXTENSIONS.slice(0, 2).map((ext, i) => (
          <span
            key={ext}
            className={`absolute top-0 left-1/2 flex h-16 w-12 flex-col items-center justify-between rounded-md border py-2 shadow-composer transition-transform duration-300 ${
              i === 0
                ? `z-10 border-brand/20 bg-surface text-brand ${active ? "-translate-x-[105%] -rotate-12" : "-translate-x-[92%] -rotate-6"}`
                : `border-line bg-canvas text-graphite ${active ? "translate-x-[5%] rotate-12" : "-translate-x-[8%] rotate-6"}`
            }`}
          >
            <FileIcon className="size-4" />
            <span className="font-mono text-[10px] font-medium tracking-wide">{ext}</span>
          </span>
        ))}
      </span>

      <span className="text-base font-medium text-ink">
        {pending ? "Uploading…" : over ? "Release to upload" : "Drop a file here to add it"}
      </span>
      <span className="mt-1 text-sm text-graphite">or choose one from your computer</span>
      <span className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
        {UPLOAD_EXTENSIONS.map((ext) => (
          <Tag key={ext}>{ext}</Tag>
        ))}
        <span className="ml-0.5 font-mono text-xs text-graphite">up to {UPLOAD_RULES.maxSize}</span>
      </span>

      {/* 看起来是按钮，其实整个区域都能点（file input 铺满） */}
      <span className="mt-6 flex justify-center">
        <MaybeGuide guide={guide}>
          <span className={buttonClasses("primary", "sm")}>
            <UploadIcon className={`size-4 ${pending ? "animate-pulse" : ""}`} />
            {pending ? "Uploading…" : "Choose file"}
          </span>
        </MaybeGuide>
      </span>

    </label>
  );
}

// 有引导就让气泡指向按钮（在按钮右侧）；没有就原样渲染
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
  guide,
}: {
  kbId: string;
  variant?: "button" | "dropzone";
  /** 拖放区的分步引导（页面的 Tour 里的一步），指向 Choose file 按钮 */
  guide?: TourStepProps;
}) {
  // bind 把 kbId 预先塞进 action 的第一个参数。
  // 它会被序列化进表单请求里 —— 所以服务端不能信任它，FastAPI 那边会再校验归属。
  const [state, formAction] = useActionState<UploadState, FormData>(uploadDocumentAction.bind(null, kbId), {});

  return (
    <form action={formAction}>
      {variant === "button" ? <ButtonTrigger /> : <DropzoneTrigger guide={guide} />}
      {/* 结果用弹出提示显示，不放在按钮下面占位置 —— 那样会把整个区块挤得对不齐 */}
      <Toast id={state.at} message={state.error ?? state.notice} tone={state.error ? "danger" : "info"} />
    </form>
  );
}
