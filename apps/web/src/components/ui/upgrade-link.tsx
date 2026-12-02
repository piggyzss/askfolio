"use client";

import Link from "next/link";
import { useT } from "@/components/layout/locale-provider";
import { routes } from "@/lib/routes";
import { textLinkClasses } from "./button";

/** 上限提示那句话后面的「升级 Pro」(core 的 limitNotice 说要带时才放). 前面自带一个空格, 跟在句子后面用 */
export function UpgradeLink() {
  return (
    <>
      {" "}
      <Link href={routes.upgrade} className={textLinkClasses}>
        {useT().errors.limits.upgrade}
      </Link>
    </>
  );
}
