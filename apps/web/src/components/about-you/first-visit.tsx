"use client";

/**
 * 登录后第一次进来 (还没回答「关于你」, 也没跳过): 自动打开「先认识一下你」对话框.
 * 由 app/(site)/layout.tsx 在服务端判断要不要放; 回答、跳过、关掉 (= 跳过) 之后就不再出现.
 */

import type { LearnerProfile, LearnerProfileUpdate } from "@askfolio/core/api";
import { useState } from "react";
import type { ActionResult } from "@/lib/action-result";
import { AboutYouDialog } from "./about-you-dialog";

export function FirstVisitAboutYou({ save }: { save: (input: LearnerProfileUpdate) => Promise<ActionResult<LearnerProfile>> }) {
  const [open, setOpen] = useState(true);
  return <AboutYouDialog open={open} onClose={() => setOpen(false)} mode="first" save={save} />;
}
