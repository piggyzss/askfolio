import type { SocialId } from "@/lib/marketing";

/**
 * 页脚的社交媒体图标: 第三方品牌标志 (样式规范允许手写, 不进 icons.tsx), 画成单色线条和全站图标一致.
 * 名字给屏幕阅读器和悬停提示用 (品牌名, 不翻译).
 */
export const SOCIAL_NAMES: Record<SocialId, string> = {
  tiktok: "TikTok",
  instagram: "Instagram",
  youtube: "YouTube",
  x: "X",
  linkedin: "LinkedIn",
};

const PATHS: Record<SocialId, React.ReactNode> = {
  tiktok: <path d="M14 4v10.5a3.5 3.5 0 1 1-3-3.46M14 4c.5 2.5 2.5 4 5 4" />,
  instagram: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="5" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="M17 7v.01" />
    </>
  ),
  youtube: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="4" />
      <path d="M10.5 9.5v5l4-2.5z" />
    </>
  ),
  x: <path d="M5 5l14 14M19 5L5 19" />,
  linkedin: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M8 11v5M8 8v.01M12 16v-5M12 13a2 2 0 0 1 4 0v3" />
    </>
  ),
};

export function SocialIcon({
  id,
  className = "size-4",
}: {
  id: SocialId;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {PATHS[id]}
    </svg>
  );
}
