// 全站用到的线性图标, 集中在这里, 页面里不手写 SVG 路径
type IconProps = { className?: string };
const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

/** 三个横排的点: 「更多操作」菜单的按钮 */
export const MoreIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M6 12h.01M12 12h.01M18 12h.01" strokeWidth={2.6} />
  </svg>
);
export const CloseIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
export const TrashIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
  </svg>
);
export const PlusIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const MinusIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M5 12h14" />
  </svg>
);
/** 四个角往外: 「回到全图」(缩放到刚好看到全部) */
export const FitIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4" />
  </svg>
);
export const SettingsIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
    <circle cx="16" cy="6" r="2" />
    <circle cx="10" cy="12" r="2" />
    <circle cx="18" cy="18" r="2" />
  </svg>
);
export const EditIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
    <path d="M13.5 6.5l4 4" />
  </svg>
);
export const InfoIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base} strokeWidth={1.75}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 7.5v.01" />
  </svg>
);
/** 退出登录: 方形门框的左半边 (像 "[") + 从中间出去的箭头; 外轮廓接近方形, 和顶栏其他图标同样的分量 */
export const SignOutIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M12 5H7a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h5M10 12h11M17.5 8.5 21 12l-3.5 3.5" />
  </svg>
);
export const FileIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base} strokeWidth={1.75}>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5M9 13h6M9 17h4" />
  </svg>
);
export const HistoryIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base} strokeWidth={1.75}>
    <path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" />
    <path d="M3 3v5h5M12 7v5l3 2" />
  </svg>
);
export const BookIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base} strokeWidth={1.75}>
    <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
  </svg>
);
// 文档站入口 (顶栏): 翻开的书. 合上的书 BookIcon 已经代表知识库, 这里换一个
export const DocsIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base} strokeWidth={1.75}>
    <path d="M2 4.5h6a4 4 0 0 1 4 4V21a3 3 0 0 0-3-3H2zM22 4.5h-6a4 4 0 0 0-4 4V21a3 3 0 0 1 3-3h7z" />
  </svg>
);
// 编程题: 尖括号
export const CodeIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="m8 7-5 5 5 5M16 7l5 5-5 5" />
  </svg>
);
// 知识点图谱: 三个点连成的小图
export const GraphIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <circle cx="6" cy="6" r="2.5" />
    <circle cx="18" cy="9" r="2.5" />
    <circle cx="9" cy="18" r="2.5" />
    <path d="M8.3 7 15.6 8.4M7 8.4l1.4 7.2M16.3 11 10.8 16.3" />
  </svg>
);
// Learn 的题型: 闪电 = Quick check, 两张叠着的卡 = Flashcards (Explain it 用 EditIcon)
export const BoltIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M13 3 5 14h6l-1 7 8-11h-6z" />
  </svg>
);
export const PlayIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
  </svg>
);
export const CardsIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <rect x="7" y="7" width="13" height="13" rx="2.5" />
    <path d="M16 7V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h1" />
  </svg>
);
export const UploadIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
  </svg>
);
// 从网页导入: 浏览器窗口 (顶栏两个小圆点) 里一个向下的箭头 = 把网页存进来. 手机端同一个形状在 apps/mobile/src/ui/web-page-icon.tsx
export const WebPageIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base} strokeWidth={2}>
    <rect x="2" y="3" width="20" height="18" rx="3" />
    <path d="M2 8h20M5.5 5.5h.01M8.5 5.5h.01M12 11v6M9 14l3 3 3-3" />
  </svg>
);
// 在新标签页打开: 圆角方框里一个指向右上的箭头. 方框的大小, 圆角和复制图标 (CopyIcon) 一样, 两个放在一起不显得一大一小
export const ExternalLinkIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <rect x="4" y="4" width="16" height="16" rx="2" />
    <path d="M9 15l6-6M10 9h5v5" />
  </svg>
);
export const EyeIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="2.75" />
  </svg>
);
export const RetryIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M20.5 12a8.5 8.5 0 1 1-2.5-6l2.5 2.5" />
    <path d="M20.5 3.5v5h-5" />
  </svg>
);
/** 奖章: 「关于你」的用途「升学考试」(和手机端 Feather 的 award 同形) */
export const AwardIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <circle cx="12" cy="8" r="6" />
    <path d="M8.5 13 7 22l5-3 5 3-1.5-9" />
  </svg>
);
/** 对话气泡: 「关于你」的用途「求职面试」(和手机端 Feather 的 message-circle 同形) */
export const ChatIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z" />
  </svg>
);
export const SearchIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.4-4.4" />
  </svg>
);
// 分享: 两节相扣的链条 (分享链接)
export const LinkIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />
  </svg>
);
export const CopyIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
  </svg>
);
export const CheckIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);
export const ChevronLeftIcon = ({ className = "size-3.5" }: IconProps) => (
  <svg className={className} {...base} strokeWidth={2}>
    <path d="M15 18l-6-6 6-6" />
  </svg>
);
export const ChevronDownIcon = ({ className = "size-3.5" }: IconProps) => (
  <svg className={className} {...base} strokeWidth={2}>
    <path d="M6 9l6 6 6-6" />
  </svg>
);
export const ChevronRightIcon = ({ className = "size-3.5" }: IconProps) => (
  <svg className={className} {...base} strokeWidth={2}>
    <path d="M9 18l6-6-6-6" />
  </svg>
);
export const ArrowUpIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base} strokeWidth={2.25}>
    <path d="M12 19V5M5 12l7-7 7 7" />
  </svg>
);
export const ArrowRightIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base} strokeWidth={2}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);
export const SparkleIcon = ({ className = "size-3.5" }: IconProps) => (
  <svg className={className} {...base} strokeWidth={2}>
    <path d="M12 3c.5 4.5 3.5 7.5 9 9-5.5 1.5-8.5 4.5-9 9-.5-4.5-3.5-7.5-9-9 5.5-1.5 8.5-4.5 9-9z" />
  </svg>
);
export const MailIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m3.5 7 8.5 6 8.5-6" />
  </svg>
);
export const SunIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
  </svg>
);
// 语言切换: 一个 "文" 和一个 "A" (常见的翻译 / 语言图标)
export const LanguageIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M4 5h8M8 3v2M10.5 5c-.8 3.2-3 5.8-6 7.2M5.5 8.5c1 1.6 2.6 2.9 4.5 3.7" />
    <path d="m12 21 4.5-10L21 21M13.5 17.5h6" />
  </svg>
);
export const MoonIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </svg>
);
export const MicIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
  </svg>
);

/** 发出去: 纸飞机 (AI 使用同意「发给谁」) */
export const SendIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M21 3 10 14" />
    <path d="M21 3 14 21l-4-7-7-4z" />
  </svg>
);
/** 盾牌 (AI 使用同意「用来做什么」: 不用于广告和追踪) */
export const ShieldIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z" />
  </svg>
);

/** 拍照 (星星弹窗「拍照识别」) */
export const CameraIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <path d="M4 8h3l1.5-2h7L17 8h3v11H4z" />
    <circle cx="12" cy="13" r="3.2" />
  </svg>
);
/** 时钟 (星星「还有 6:25 回满」) */
export const ClockIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </svg>
);
/** 手机 (「在 iPhone App 里…」) */
export const PhoneIcon = ({ className = "size-4" }: IconProps) => (
  <svg className={className} {...base}>
    <rect x="7" y="3" width="10" height="18" rx="2.5" />
    <path d="M11 17.5h2" />
  </svg>
);
