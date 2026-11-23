/**
 * 上手阶段: 只有「还没有任何文档」的时候才出引导.
 *   0      一个知识库都没有: 引导新建 (学习 / 提问 / 知识库页)
 *   1      有知识库, 但一份文档都没有: 引导上传; 新建完知识库会跳到知识库页, 那里显示三步进度 + 上传方块
 *   null   有文档了: 各页按自己的样子显示, 不再出引导 (空的知识库只放上传方块)
 */

export type OnboardingStep = 0 | 1 | null;

export function onboardingStep(libraries: { document_count: number }[]): OnboardingStep {
  if (libraries.length === 0) return 0;
  if (libraries.every((l) => l.document_count === 0)) return 1;
  return null;
}
