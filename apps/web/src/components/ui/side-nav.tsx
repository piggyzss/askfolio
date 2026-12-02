/**
 * 页面左侧的分组导航 (设置页, 文档站): 几组链接, 每组上面一个等宽小写大写的组名; 当前一项铺一层淡紫底.
 * 某一项下面可以挂几个页内锚点 (anchors, 比如 Preferences 下面的 Ask / Learn), 当前项才显示, 左边一条细线.
 *
 * 和 LinkTabs 一样用链接 (当前是哪项记在地址里, 刷新 / 后退都停在原处), 由服务端按当前项只渲染那一块.
 * 窄屏放不下左栏: 页面自己在窄屏换成 LinkTabs (一排横向标签), 这个组件只在 md 以上显示.
 * 自己吸顶 (sticky), 页面不用再包一层; 它所在的格子要和内容一样高 (grid 默认就是).
 */

import Link from "next/link";

type Item = {
  id: string;
  label: string;
  href: string;
  anchors?: { id: string; label: string }[];
};

export function SideNav({
  label,
  groups,
  current,
  replace = true,
}: {
  /** 给读屏软件的名字 */
  label: string;
  groups: { label: string; items: Item[] }[];
  current: string;
  /**
   * 默认 true: 设置页的各项是同一页的几个视图, 不占浏览器历史、不跳回顶部.
   * 文档站传 false: 每一页是一篇独立的文章, 后退要能回到上一篇, 打开新的一篇从顶部开始
   */
  replace?: boolean;
}) {
  return (
    // 吸顶 (顶栏下面留 2rem): 点「Ask / Learn」这类页内跳转时整页往下滚, 左边的目录要留在原地 (2026-12-02 作者指出设置页会跟着跑)
    <nav aria-label={label} className="sticky top-[calc(var(--header-h)+2rem)] space-y-6">
      {groups.map((g) => (
        <div key={g.label}>
          <p className="px-3 font-mono text-xs tracking-[0.08em] text-graphite/80 uppercase">{g.label}</p>
          <ul className="mt-2 space-y-0.5">
            {g.items.map((item) => {
              const on = item.id === current;
              return (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    replace={replace}
                    scroll={!replace}
                    aria-current={on ? "page" : undefined}
                    className={`block rounded-xl px-3 py-2 text-sm transition-colors focus-ring ${
                      on ? "bg-brand-wash-strong text-ink" : "text-graphite hover:bg-brand-wash hover:text-ink"
                    }`}
                  >
                    {item.label}
                  </Link>
                  {on && item.anchors && (
                    <ul className="mt-0.5 ml-3 border-l border-line">
                      {item.anchors.map((a) => (
                        <li key={a.id}>
                          <a href={`#${a.id}`} className="block py-1.5 pl-4 text-sm text-graphite transition-colors hover:text-ink focus-ring">
                            {a.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
