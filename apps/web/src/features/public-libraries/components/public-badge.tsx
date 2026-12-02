// 「公共 · MIT」小标记: 等宽小字, 淡天蓝底 (和手机设计稿一样). 公共库的页面头部、来源卡片、列表里都用.
// 文字由调用方传 (t.publicLibraries.badge(license)): 服务端和客户端组件都能用

export function PublicBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex shrink-0 rounded-full bg-art-sky/35 px-2 py-0.5 font-mono text-[11px] tracking-[0.04em] text-ink uppercase">
      {label}
    </span>
  );
}
