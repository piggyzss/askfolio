/**
 * 站点的外壳: 顶栏 + 内容区 + 页脚. 普通页面 (app/(site)/ 下的路由, 以及 404 页) 都套这一层.
 *
 * 不放在根布局 (app/layout.tsx) 里: 单独看文档的页面 (app/(viewer)/) 不要顶栏和页脚,
 * 只有中间的文档, 周围是深色 (像浏览器的 PDF 阅读器). 两种页面用路由分组 (site) / (viewer) 分开,
 * 分组名带括号, 不出现在网址里.
 */

import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/** search: 顶栏的搜索框 (features/search 的 GlobalSearch, 由 app/(site)/layout.tsx 传进来: components 不能引用 features) */
export function SiteChrome({ children, search }: { children: React.ReactNode; search?: React.ReactNode }) {
  return (
    <>
      <SiteHeader search={search} />

      {/* overflow-x-clip: 有些装饰 (首页的光晕, 渐隐遮罩) 故意伸出内容区, 不能因此出现横向滚动条.
          裁剪放在这一层全宽的容器上, 不放在 main 上: main 是限宽的内容容器 (max-w-5xl),
          在它上面裁, 宽屏上光晕会在内容区右边缘被一刀切断; 在这里裁, 只在真正的页面边缘裁.
          用 clip 不用 hidden: hidden 会让它变成滚动容器, 里面的 sticky 就失效了 */}
      <div className="flex flex-1 flex-col overflow-x-clip">
        {/* 手机上上下留白收紧: 第一屏放下尽量多的内容 */}
        <main className="mx-auto w-full max-w-5xl flex-1 px-6 pt-6 pb-10 md:px-10 md:pt-12 md:pb-14">{children}</main>
      </div>

      <SiteFooter />
    </>
  );
}
