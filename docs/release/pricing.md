# 定价和调价：操作步骤

> 照着做的步骤。为什么这样定价、成本怎么算的、以后的订阅打算，见 [`../ideas/platform/pricing.md`](../ideas/platform/pricing.md)。
> 上架的其他步骤见 [`checklist.md`](checklist.md)，商店页文案见 [`app-store-listing.md`](app-store-listing.md)。

**定下来的**（2026-11-27）：付费下载，**首发 0.99 美元，上线 4 周后涨到 2.99 美元**；每日免费额度见第四节。

---

## 一、上架前：先把抽成降到 15%

1. App Store Connect →「协议、税务和银行业务」：签「付费 App」协议，填银行账户和税务表格（W-8BEN）。**没签协议设不了价格**
2. 申请**小型企业计划**（App Store Small Business Program）：在 developer.apple.com 搜这个名字，按页面提交。一年收入不到 100 万美元都符合，批下来以后抽成从 30% 降到 15%
   - 不申请：0.99 美元到手约 0.69；申请了：约 0.84
   - 批下来要几天到几周，**越早申请越好**，批之前卖出的照 30% 算

## 二、上架时：设首发价，同时排好涨价

App Store Connect → 选 Askfolio →「价格与销售范围」（Pricing and Availability）：

1. **基准国家或地区**：选「美国」，价格选 **0.99 美元**那一档。其他国家和地区苹果会按汇率自动换成当地的价格档，不用一个个设
2. **销售范围**：全选，**去掉中国大陆**
3. **排好涨价**：在「价格表」（Price Schedule）里点「添加价格变动」→ 开始日期选 **2027 年 1 月 12 日** → 价格选 **2.99 美元**。苹果会在那天自动改价，不用记着回来改。
   （原定「上线后第 4 周」；2026-11-29 定 12/8 上架后，挪到 1/12：圣诞到新年是装 App 的高峰，让这段时间的新用户都拿首发价，见 [`marketing.md`](marketing.md)「定下来的时间安排」）
4. **宣传文本**（Promotional Text，改了不用重新审核）写上首发价，营造「早买划算」：

   ```
   Launch price: $0.99 for the first weeks. Turn your notes, PDFs and docs into answers with sources, practice questions and a study report.
   ```

   2026-11-30 起每人有存储上限（30 份文档 / 约 1,500 页），买断制要让买的人事先知道。建议把上面这句换成带上限的版本（157 个字符，没超 170；苹果按字符数算，空格和标点都算）：

   ```
   Launch price: $0.99 for the first weeks. Turn your notes, PDFs and docs into answers with sources and practice. Holds up to 30 documents (about 1,500 pages).
   ```

   涨价那天把这句换回 [`app-store-listing.md`](app-store-listing.md) 里的原文（那里也有带上限的版本）
5. **官网的价格**：在 Vercel 的环境变量里设 `NEXT_PUBLIC_LAUNCH_PRICE_UNTIL` = 上面排的涨价那一天（`2027-01-12`），再设 `NEXT_PUBLIC_APP_STORE_URL` = 带 `ct=website` 的 App Store 链接，重新部署一次。过了那一天，官网自动只显示 2.99，不用记着回来改（`apps/web/src/lib/marketing.ts`）

说明：
- 买断制的 App 没有苹果的「首发优惠」功能（那是订阅才有的），所谓首发价就是先标低价、到时候改价
- 涨价只影响新用户，已经买过的人不受影响，也不会被再收一次钱
- 改价随时能撤回或改日期：在价格表里删掉那条变动就行

## 三、上线后每天花 2 分钟看的东西

| 看什么 | 在哪儿看 | 什么时候要动 |
|---|---|---|
| 平台模型每天花多少 | `cd services/api && uv run python -m scripts.llm_costs --days 1`（读线上数据库要先把 `ASKFOLIO_MONGO_URL` 指到线上，或者在 Railway 的 shell 里跑） | 连续几天超过 1.5 美元：先看是不是有人在刷（`--user` 看单个用户），再考虑调第四节的额度 |
| Google 的账单 | Google Cloud 控制台 → 结算 → 预算和提醒：设一个**每月 20 美元**的预算，到 50% / 90% / 100% 发邮件 | 收到 90% 的提醒 |
| 卖了多少份 | App Store Connect →「趋势」（Trends） | 第 4 周涨价前看一眼：卖得好可以按计划涨；几乎没人买，先别涨，回头看商店页和截图 |
| 平台每日预算有没有被花完 | 后端日志里的 L0402（花到 80% 的警告）和 `PLATFORM_BUDGET_EXHAUSTED` | 一周出现两次以上：说明用的人多了，调高 `ASKFOLIO_PLATFORM_DAILY_TOKEN_BUDGET`（同时确认收入跟得上） |

**能不能盈利，一个月算一次**：这个月的收入（App Store Connect 的「付款和财务报告」）减去 Google 账单和服务器费用（Railway、Vercel）。只看模型成本的话，每卖出一份 0.99 的大约能覆盖一个普通用户三个月，2.99 的能覆盖八个月左右（算法见 ideas 里那份）。

## 四、成本的几道闸（在 Railway 的环境变量里调，改完自动重新部署）

| 环境变量 | 现在的值 | 管什么 |
|---|---|---|
| `ASKFOLIO_FREE_TURNS_PER_DAY` | 6 | 在手机 App 里登录过的人，每天免费问答几次（网页、桌面、手机通用） |
| `ASKFOLIO_FREE_TURNS_PER_DAY_WEB` | 3 | 只用网页、没在 App 里登录过的人每天几次；用完时提示「在 App 里登录一次就是每天 6 次」 |
| `ASKFOLIO_LEARN_FREE_ROUNDS_PER_DAY` | 3 | 每人每天免费练几轮（网页的 Learn 只给 App 用户） |
| `ASKFOLIO_PHOTO_PAGES_PER_DAY` | 10 | 每人每天能识别几页照片（单独计数，不占问答次数） |
| `ASKFOLIO_PLATFORM_DAILY_TOKEN_BUDGET` | 5000000 | 全平台每天最多花多少 token（约 1.5–3 美元），花完了免费的部分暂停到 UTC 零点；填了自己 key 的人不受影响 |
| `ASKFOLIO_PLATFORM_DAILY_TURN_CAP` | 500 | 全平台每天最多多少次免费问答 |
| `ASKFOLIO_MAX_DOCUMENTS_PER_USER` | 30 | 每人最多存几份文档（所有知识库加起来）；超了只拦新上传，已有的照常用（2026-11-30） |
| `ASKFOLIO_MAX_CHUNKS_PER_USER` | 3000 | 每人最多存多少个子块（约 1,500 页，一页约 2 个子块）。数据库的成本主要看它；为什么这样定、各档位的成本估算见 `docs/ideas/engineering/storage-limits.md` |

不设就用上面的默认值（写在 `services/api/app/core/config.py`）。调低额度要谨慎：已经买了 App 的人会觉得变少了，优先调全平台的那两个。

## 五、一个月后：要不要做订阅

看一个数：**买了 App 的人里，一周有三天以上用满免费额度的占多少**。
- 占得多（比如超过一成）：大家愿意为更多用量付钱，做免费下载 + 订阅 Pro（打算和要做的事见 ideas 那份第四节）
- 占得少：保持买断，额度够用，把精力放在拉新上
