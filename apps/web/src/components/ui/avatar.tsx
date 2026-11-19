"use client";

/**
 * 用户头像. src 有两种 (见 lib/auth/avatar.ts):
 *   图片地址   GitHub / Google 的图片, 或者自己上传的 (/api/me/avatar?v=3)
 *   没有       默认头像: 浅灰圆底上一个浅紫色的 Folio (折角文档 + 浅一点的紫色表情)
 * 图片加载失败也显示默认头像: GitHub / Google 的 CDN 不在我们的服务器上, 网络访问不到时会显示 "裂开的图片".
 * 用普通 img 而不是 next/image: 不用为几个外部域名单独配置.
 */

import { useEffect, useRef, useState } from "react";

const SIZE = { sm: "size-7", md: "size-10", lg: "size-20" } as const;
export type AvatarSize = keyof typeof SIZE;

export function Avatar({ src, size = "sm" }: { src?: string | null; size?: AvatarSize }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);

  // 图片可能在 React 接管页面 (水合) 之前就已经失败了, 那时 onError 还没绑上, 不会触发.
  // 挂载后补查一次: 已经加载完却没有尺寸 = 失败了
  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth === 0) setFailed(true);
  }, []);
  // 换了一张图 (设置页里刚上传): 重新给它一次加载的机会
  useEffect(() => setFailed(false), [src]);

  if (src && !failed) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img ref={ref} src={src} alt="" onError={() => setFailed(true)} className={`${SIZE[size]} shrink-0 rounded-full border border-line object-cover`} />;
  }
  return <DefaultAvatar size={size} />;
}

/** 没有照片时的默认头像: 浅灰圆底 + 浅紫色的 Folio (折角文档, 表情用浅一点的紫, 不用黑). 颜色深浅模式都一样 */
function DefaultAvatar({ size }: { size: AvatarSize }) {
  return (
    <span aria-hidden="true" className={`${SIZE[size]} grid shrink-0 place-items-center rounded-full bg-avatar-bg`}>
      <svg viewBox="0 0 40 48" className="w-[46%]" data-testid="default-avatar">
        <path d="M6 1.5h19l13.5 13.5V42a4.5 4.5 0 0 1-4.5 4.5H6A4.5 4.5 0 0 1 1.5 42V6A4.5 4.5 0 0 1 6 1.5z" className="fill-avatar-paper" />
        <path d="M25 1.5V11a4 4 0 0 0 4 4h9.5" className="fill-avatar-fold" />
        <circle cx="14.5" cy="27" r="2" className="fill-avatar-face" />
        <circle cx="24.5" cy="27" r="2" className="fill-avatar-face" />
        <path d="M15 32.6c2.7 2.3 6.3 2.3 9 0" fill="none" strokeWidth="2.2" strokeLinecap="round" className="stroke-avatar-face" />
      </svg>
    </span>
  );
}
