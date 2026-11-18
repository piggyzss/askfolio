/** 入口: 按登录状态转到欢迎页或学习首页 (这两个都有自己的地址, 根地址只负责分流) */

import { Redirect } from "expo-router";
import { useSession } from "@/auth/session";

export default function Index() {
  return <Redirect href={useSession().status === "signedIn" ? "/learn" : "/welcome"} />;
}
