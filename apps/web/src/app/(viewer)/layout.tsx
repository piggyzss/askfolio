/**
 * 单独看文档的页面 (抽屉里的「Open in new tab」): 没有站点的顶栏和页脚, 只有中间的文档,
 * 周围是深色 (像浏览器的 PDF 阅读器), 注意力都在文档上.
 * 深色背景两种模式都一样 (viewer-backdrop token), 文档本身跟着主题走.
 */

export default function ViewerLayout({ children }: { children: React.ReactNode }) {
  return <div className="flex-1 bg-viewer-backdrop px-3 py-3 md:px-6 md:py-8">{children}</div>;
}
