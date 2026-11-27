"""把一个网页安全、合法地变成一份 Markdown 文档 (网页文档导入, docs/ideas/rag/web-docs-source.md).

三个文件, 各管一件事:
  rules.py    网站让不让存: robots.txt、noai / noarchive、文本和数据挖掘保留 (TDM), 许可证 —— 纯函数, 有测试
  fetch.py    怎么安全地请求: 只许 http/https、拒绝内网地址 (防 SSRF)、每一跳都检查、大小和超时上限
  extract.py  网页 → 正文 Markdown (去掉导航、页脚、脚本), GitHub 的文件地址换成原始文件

page.py 把三件事串起来: fetch_page(url) → FetchedPage (标题、Markdown、最终网址、许可证), 不能导入时抛 WebImportError(原因).
"""

from app.rag.web.page import FetchedPage, WebImportError, fetch_page

__all__ = ["FetchedPage", "WebImportError", "fetch_page"]
