/**
 * 区块标题: 标题 (旁边可贴小标签, 比如数量) + 说明 + 这个区块的操作 (比如上传按钮).
 * 首页的 "你的知识库" "公开知识库" 和知识库页的 "Documents" 共用.
 */
export function SectionHeader({
  title,
  badges,
  description,
  actions,
}: {
  title: string;
  badges?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <h2 className="flex items-center gap-2.5 text-xl font-medium tracking-[-0.01em] text-ink">
          {title}
          {badges}
        </h2>
        {description && <p className="mt-1 text-sm text-graphite">{description}</p>}
      </div>
      {actions}
    </div>
  );
}
