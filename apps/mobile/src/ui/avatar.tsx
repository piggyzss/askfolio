/**
 * 用户头像 (圆形), 和网页的 components/ui/avatar.tsx 同一套规则:
 *   图片  第三方的图片地址, 或者自己上传的 (带令牌去后端取)
 *   没有  默认头像: 浅灰圆底 + 浅紫色带表情的 Folio (ui/marks.tsx 的 DefaultAvatar)
 * 图片加载失败 (网络不通, 令牌刚好过期) 也退回默认头像.
 */

import type { SignedInUser } from "@askfolio/core/api";
import { useEffect, useState } from "react";
import { Image } from "react-native";
import { uploadedAvatarSource } from "@/api/client";
import { radius, ui } from "@/theme";
import { DefaultAvatar } from "./marks";

type Avatar = NonNullable<SignedInUser["avatar"]>;

export function UserAvatar({ avatar, size }: { avatar: Avatar | null | undefined; size: number }) {
  const [failed, setFailed] = useState(false);
  const key = avatar?.kind === "upload" ? `u${avatar.version}` : avatar?.kind === "url" ? avatar.url : null;
  useEffect(() => setFailed(false), [key]); // 换了一张图: 重新给它一次加载的机会

  const source =
    avatar?.kind === "upload" ? uploadedAvatarSource(avatar.version ?? 0) : avatar?.kind === "url" && avatar.url ? { uri: avatar.url } : null;
  if (!source || failed) return <DefaultAvatar size={size} />;
  return (
    <Image
      source={source}
      onError={() => setFailed(true)}
      style={{ width: size, height: size, borderRadius: radius.pill, backgroundColor: ui.brandWashStrong }}
    />
  );
}
