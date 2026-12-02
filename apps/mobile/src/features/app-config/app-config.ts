/**
 * 后端给的「App 配置」(GET /app/config, 不用登录): 最低版本, 哪些功能开着 (features: 所有界面开关都在这里,
 * 网页读同一份; 改开关只改后端配置, 不用重新发版).
 * App 一打开问一次, 之后每次回到前台、离上次超过 30 分钟再问一次 (改了线上开关, 不用等用户杀掉 App 重开).
 *
 * 问不到 (没网、后端出错) 时是 null, 各处按「不拦、照常显示」处理: 配置只是兜底,
 * 不能因为一次请求失败就把人挡在外面, 或者把功能藏起来.
 */

import type { components } from "@askfolio/core/api";
import { isOlderVersion } from "@askfolio/core/app-version";
import { useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { getAppConfig } from "@/api/client";
import { APP_VERSION } from "@/config";

type AppConfig = components["schemas"]["AppConfig"];
type Features = components["schemas"]["Features"];

/** 问到之前 (或问不到) 用的值: 和第一版上线时一样. 已经上线的功能当成开着, 没上线的当成关着 */
const BEFORE_KNOWN: Features = {
  photo_upload: true, // 真关着的话, 点进去会看到「暂时不可用」
  phone_sign_in: true,
  share_links: false,
  locale_switch: false,
  follow_up_switch: false,
  more_ways: false,
  mcp: false,
  public_libraries: false,
  // 手机上先不显示「升级 Pro」(iPhone App 里不能链到网页付款, 要等 App 内购买), 这一项手机不读; 写在这里是因为类型要求每项都有
  upgrade_offer: false,
  milestones: false,
  stars: false,
};

const REFRESH_MS = 30 * 60 * 1000;

let config: AppConfig | null = null;
let fetchedAt = 0;
const listeners = new Set<() => void>();

async function refresh() {
  fetchedAt = Date.now();
  try {
    config = await getAppConfig();
    listeners.forEach((l) => l());
  } catch {
    // 问不到就保留上一次的 (第一次就是 null): 不拦、照常显示
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 根布局里调一次: 打开时问, 回到前台时 (隔够 30 分钟) 再问 */
export function useAppConfigRefresh() {
  useEffect(() => {
    void refresh();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && Date.now() - fetchedAt > REFRESH_MS) void refresh();
    });
    return () => sub.remove();
  }, []);
}

export function useAppConfig(): AppConfig | null {
  return useSyncExternalStore(subscribe, () => config);
}

/** 这个版本太旧了, 要先更新 */
export function useUpdateRequired(): boolean {
  return isOlderVersion(APP_VERSION, useAppConfig()?.min_app_version);
}

/** 功能开关 (问到之前用 BEFORE_KNOWN) */
export function useFeatures(): Features {
  return useAppConfig()?.features ?? BEFORE_KNOWN;
}
