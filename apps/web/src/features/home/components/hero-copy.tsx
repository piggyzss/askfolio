import { WordmarkLetters } from "@/components/layout/wordmark";
import { Eyebrow } from "@/components/ui/eyebrow";
import { Rich } from "@/components/ui/rich";
import { getT } from "@/lib/i18n-server";

/**
 * 首页首屏左边的文案, 登录前后共用 (2026-12-02 作者选的方案 v3; 以前两边各一套, 看着像两个产品):
 *   眉标 → 小号灰色的问句「Too much to read?」→ 大字「Just ask askfolio.」(彩色字标)
 *   → 一行「It turns your notes into a」+ 品牌紫小标签「tutor.」(微微倾斜, 像贴上去的) → 说明 (几种来源, 含网页) → actions
 * 只有按钮不一样, 由外面传: 没登录是「App Store 下载」+「在网页上用」+ 一行小字, 登录后是「新建知识库」.
 * 右边各自保留 (没登录: 手机里的循环短片; 登录后: 问答预览卡).
 * data-hero / data-hero-title / data-lead 是中文排版的钩子 (globals.css 末尾: 大标题换「机打油墨」字体, 介绍段细一档).
 */
export async function HeroCopy({ actions }: { actions: React.ReactNode }) {
  const t = (await getT()).home.hero;
  return (
    <div data-hero>
      <Eyebrow>{t.eyebrow}</Eyebrow>
      <h1 data-hero-title className="mt-3.5 font-normal text-ink md:mt-5">
        <span className="block text-xl leading-tight font-light tracking-[-0.02em] text-graphite md:text-[1.875rem]">{t.question}</span>
        <span className="mt-1.5 block text-[clamp(2.25rem,9.5vw,2.75rem)] leading-[1.06] tracking-[-0.04em] md:mt-2.5 md:text-[clamp(2.75rem,4.8vw,3.5rem)]">
          <Rich text={t.answer} slots={{ askfolio: <WordmarkLetters /> }} />
        </span>
      </h1>
      {/* tutor 放进品牌紫的小标签: 整句最想让人记住的词 */}
      <p className="mt-3 text-xl leading-snug font-light tracking-[-0.02em] text-ink md:mt-4 md:text-[1.875rem]">
        <Rich text={t.tagline} em="inline-block -rotate-3 rounded-xl bg-brand px-3 pt-0.5 pb-1.5 font-medium text-on-fill md:px-3.5" />
      </p>
      {/* text-balance: 几行一样长, 最后一行不会只剩一两个词 */}
      <p
        data-lead
        className="mt-5 max-w-[22rem] text-[15px] leading-[1.7] font-light text-balance text-graphite md:mt-7 md:max-w-[28rem] md:text-[17px] md:leading-[1.75]"
      >
        <Rich text={t.lead} />
      </p>
      <div className="mt-7 md:mt-8">{actions}</div>
    </div>
  );
}
