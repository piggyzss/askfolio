/**
 * 面板顶部的标题栏: 左边标题 (旁边可贴小标签 / ⓘ), 右边一点辅助信息或操作, 下面一条细线.
 * 标题栏本身不画底色: 知识库工作区在两块标题栏后面垫了一层光晕 (kb-workspace.tsx), 要透出来.
 * 和 SectionHeader 的区别: SectionHeader 在面板外面, 自带说明行, 占的高度多;
 * 这个在面板里面, 只有一行 - 用在知识库工作区, 两块面板要在第一屏里完整露出来.
 */
export function PanelHeader({
  leading,
  title,
  badges,
  aside,
}: {
  /** 标题前面的东西 (问答标题栏左边的侧栏开关) */
  leading?: React.ReactNode;
  title: string;
  badges?: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-13 shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-2.5">
      <div className="flex min-w-0 items-center gap-1.5">
        {leading}
        <h2 className="flex items-center gap-2 text-base font-medium text-ink">
          {title}
          {badges}
        </h2>
      </div>
      {aside}
    </div>
  );
}
