/** 所有查看器共用的参数: 登记表 (index.ts) 里的每个查看器都接受同样的输入, 文档抽屉才能不管格式, 一样地调用 */

/** 原文里的一段 (字符区间, 和后端的 char_start / char_end 一致): 从回答的引用点过来时, 被引用的那一段 */
export type Range = { from: number; to: number };

export type ViewerProps = {
  docId: string;
  /** 规范文本: 后端解析出来, 被切分, 被检索的那份文字 */
  text: string;
  /** 只有 PDF: 第 i 页从规范文本的第几个字开始 */
  pages?: number[] | null;
  highlight?: Range;
  /** 内容下面的一行说明 (比如 "只显示了前面一部分") */
  footer?: React.ReactNode;
  /** 在单独的文档查看页里 (而不是抽屉里): 只显示预览, 没有顶栏 (不能切换, 不能复制, 没有「Open in new tab」) */
  standalone?: boolean;
};

export type Viewer = (props: ViewerProps) => React.ReactNode;
