"use client";

/**
 * 用户头像: 有图片地址就显示图片, 没有, 或者图片加载失败, 都显示名字的首字母.
 *
 * 为什么要处理 "加载失败": 头像来自 GitHub / Google 的 CDN, 不在我们的服务器上.
 * 网络访问不到这些域名时 (代理, 网络波动), 浏览器会显示一个 "裂开的图片" 图标 - 换成首字母.
 * 用普通 img 而不是 next/image: 不用为几个外部域名单独配置.
 */

import { useEffect, useRef, useState } from "react";

const SHAPE = "size-7 shrink-0 rounded-full border border-line";

export function Avatar({ src, name }: { src?: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);

  // 图片可能在 React 接管页面 (水合) 之前就已经失败了, 那时 onError 还没绑上, 不会触发.
  // 挂载后补查一次: 已经加载完却没有尺寸 = 失败了
  useEffect(() => {
    const img = ref.current;
    if (img?.complete && img.naturalWidth === 0) setFailed(true);
  }, []);

  if (src && !failed) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img ref={ref} src={src} alt="" onError={() => setFailed(true)} className={SHAPE} />;
  }
  return (
    <span aria-hidden="true" className={`${SHAPE} grid place-items-center bg-surface text-xs font-medium text-ink uppercase`}>
      {name.slice(0, 1) || "?"}
    </span>
  );
}
