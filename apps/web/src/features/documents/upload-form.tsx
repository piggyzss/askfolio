"use client";

/**
 * 上传入口, 两种形态, 同一个 Server Action:
 *   button   带文字的 "Upload" 小胶囊, 宽屏侧栏标题栏的右边; 悬停时下方弹出格式说明.
 *            配合 PanelDrop (panel-drop.tsx): 文件拖到整个侧栏都能上传
 *   icon     只有图标的圆形按钮, 窄屏文档抽屉里搜索框的右边 (抽屉顶上已经有标题和关闭按钮)
 *   dropzone 还没有文档时, 文档面板里的整块拖放区: 第一次进来一眼就知道从哪里开始
 *            (新知识库的分步引导见 app/kb/[id]/page.tsx 的 Tour, 各步在 documents-panel.tsx 和 kb-workspace.tsx)
 *
 * 都是 "透明的原生 file input 铺满整个区域": 点击, 拖放都由浏览器原生处理, 不用自己写拖放逻辑.
 * 选中文件就直接提交, 省掉一个 "确认上传" 按钮.
 */

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Tag } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { UploadArt } from "@/components/illustrations/scenes";
import { UploadIcon } from "@/components/ui/icons";
import { Toast } from "@/components/ui/toast";
import { TourStep, type TourStepProps } from "@/components/ui/tour";
import { UPLOAD_EXTENSIONS, UPLOAD_HINT, UPLOAD_RULES } from "./upload-rules";
import { type UploadState, uploadDocumentAction } from "./actions";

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

// 上传按钮都用 Button 的样式, 不另写一套颜色:
//   拖放区里的 Choose file: primary (黑色, 和首页的 New 一样) - 整块区域里唯一的按钮, 要醒目
//   侧栏标题栏的 Upload, 窄屏抽屉里搜索框右边的圆形按钮: brand (品牌紫实心 + 白色字 / 图标)
// 带文字的是小胶囊 (sm), 只有图标的是和搜索框一样高的圆 (icon).
// panelDrop: 这个按钮配了 PanelDrop (宽屏侧栏), 说明里顺带告诉用户可以拖到整个侧栏上
function ButtonTrigger({ withText, panelDrop }: { withText: boolean; panelDrop: boolean }) {
  const { pending } = useFormStatus();
  return (
    // 悬停 (或键盘聚焦) 按钮时, 下方弹出格式说明; 气泡往左展开 (bottom-end) - 按钮在侧栏 / 抽屉的右边缘
    <Tooltip
      placement="bottom-end"
      wide
      className="shrink-0"
      content={
        <>
          {pending ? "Uploading…" : `Upload a file. ${UPLOAD_HINT}.`}
          {!pending && panelDrop && " You can also drop files anywhere on this panel."}
        </>
      }
    >
      {(tipId) => (
        <label
          className={buttonClasses(
            "brand",
            withText ? "sm" : "icon",
            "relative cursor-pointer has-focus-visible:ring-3 has-focus-visible:ring-brand/30",
          )}
        >
          <FileInput describedBy={tipId} />
          <UploadIcon className={`${withText ? "size-3.5" : "size-[18px]"} ${pending ? "animate-pulse" : ""}`} />
          {withText && (pending ? "Uploading…" : "Upload")}
        </label>
      )}
    </Tooltip>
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
          <span className={buttonClasses("primary", "sm")}>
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
  variant?: "button" | "icon" | "dropzone";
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
      {/* 拖放区只出现在空知识库: 传完第一个文件, 让服务端把文档侧栏设成展开 (见 actions.ts) */}
      {variant === "dropzone" && <input type="hidden" name="openSidebar" value="1" />}
      {variant === "dropzone" ? (
        <DropzoneTrigger guide={guide} />
      ) : (
        <ButtonTrigger withText={variant === "button"} panelDrop={id !== undefined} />
      )}
      {/* 结果用弹出提示显示, 不在页面上占位置 */}
      <Toast id={state.at} message={state.error ?? state.notice} tone={state.error ? "danger" : "info"} />
    </form>
  );
}
