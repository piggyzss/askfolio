# 星星：每天的免费额度 · 里程碑奖励 · 加油包

> 状态：🟡 都做了，包括 App 内购买（2026-12-02，分支 `stars`，开关 `features.stars` 线上关着，见最后「做了什么」）；等真机用 TestFlight 买一次、和 1.0 一起送审。现行数字和理由见 [`../../release/stars-policy.md`](../../release/stars-policy.md)。星星和加油包要接 App 内购买、必须打新包，放进上架后的 1.0.1；里程碑分享卡见 [`../learn/milestone-share.md`](../learn/milestone-share.md)。
> 设计稿（还没清理，开发时对照用）：worktree `askfolio-stars` 的 `design-drafts/out/`，定稿出自 v2 / v3 / v4 / v5 几轮，见下面每一节标的编号。

## 为什么要做

- **现在的免费额度看不懂**：每天 6 次问答、3 轮练习、10 页照片是三个分开的计数，用户不知道还剩多少、哪个先用完
- **换成一种「星星」**：问答、练习、拍照都花星星，余额一个数字就看清楚
- **加油包**：用户多是考前、面试前集中用一阵子，按月订阅不划算；用完了买一包，比订阅更容易让人付钱，也接住 [`pricing.md`](pricing.md) 里说的「会亏的重度用户」。和以后的订阅不冲突
- **签到不做**：签到等于变相的连续打卡，和「不做连续天数」的决定冲突（见 design-log 2026-12-02）。改成**达成里程碑奖励星星**：奖励的是「学会了」，不是「打开了 App」

## 规则（数字是初稿，上线前按成本再算一次）

| 项 | 初稿 |
|---|---|
| 每天送 | 20 颗，0 点回满（不累积） |
| 问一次 | 1 颗 |
| 练一轮（10 题） | 4 颗 |
| 拍照识别一页 | 1 颗 |
| 先扣哪个 | 先用每天送的，再用买的 |
| 买的星星 | 不过期 |
| 里程碑奖励 | 答满 100 题 +20；练熟一份资料 +10；其余门槛见 `milestone-share.md` |
| 加油包 | 小加油 100 颗 $0.99 · 考试周 350 颗 $2.99（最划算）· 冲刺季 800 颗 $5.99 |

成本对照（`pricing.md` 第一节）：问一次约 0.001–0.003 美元，练一轮约 0.005–0.01 美元，所以 1 : 4 的比例接近真实成本；0.99 美元的包苹果抽成后约 0.84 美元，100 颗的成本远低于它。
**不能做的**：不用星星奖励评分或分享（苹果规定不能用奖励换评分，奖励分享也容易被审核挑出来）。

## 界面定稿

| 地方 | 定稿 | 稿子 |
|---|---|---|
| 星星的样子 | 和 Folio 一个画风的胖圆角五角星，左亮右暗两种黄（平涂）；大号带表情（开心 / 惊喜 / 睡着），小号只有形状跟着数字 | v2 `1-star.png`（X1） |
| 「金星」改名 | 学习里的掌握状态「金星」改叫「**已掌握**」，图标换成淡紫缎带 + 金色圆章里一个对勾；星星永远只表示额度，奖章永远表示掌握 | v2 `1-star.png` |
| 余额放在哪 | **只在「我的」最上面**一块奶油黄方块：今天还剩几颗（大数字 / 20）+ **实心品牌紫进度条**（不带滑块）+「0 点回满 · 还有几小时」；细线下面一行「买的 120 · 不过期」和「加油包 ›」；右上角一颗开心的大星星探出方块 | v2 `2-balance.png`（B2）+ v4 `E-meter.png`（E1） |
| 快用完时 | 提问、练习页平时什么都不显示；剩 3 颗以下在提问框上方浮出一颗白色小胶囊「今天还剩 3 颗 · 加油包」 | v2 `2-balance.png` |
| 星星抽屉 | 点「我的」的方块弹出：奶油黄头部（总数 + 送的 / 买的两颗小胶囊）→「怎么花」三行（彩色小图块 + 几颗）→「怎么多拿」两行（小圆环进度 + 金色奖励胶囊）→ 加油包 | v2 `3-sheet-intro.png`（D） |
| 第一次介绍 | 更新后第一次打开弹一次：Folio 和星星站在一起 + 三行（每天送 20 颗 / 怎么花 / 达成里程碑还能多拿） | v2 `3-sheet-intro.png`（I） |
| 用完时 | 抽屉：淡紫场景里星星睡着了（月亮、z），「星星在休息，0 点回满 20 颗」+ 倒计时小胶囊 +「看看加油包」/「明天再来」；不用难过的表情 | v2 `6-packs.png`（O） |
| 加油包 | 上半截品牌紫托着一堆星星（中间一颗惊喜脸），下面纸色面板滑上来；每包一行（68 高）：星星 + 等宽数量 + 名字 / 省多少 / 用途 + **淡紫价格小胶囊**；推荐那包整行淡紫底 + 紫框 +「最划算」 | v4 `G-packs.png`（G1）+ v5 `K-price.png`（K2） |

## 要做的事

1. **后端**：三个计数合成一个余额（每日送的 + 买的两本账）；每个动作按上表扣；里程碑达成时加星星（同一个里程碑只给一次）；`GET /app/config` 里加开关，先关着
2. **App 内购买**：消耗型商品，建议用 RevenueCat（省掉验票）；后端收到购买记录再加星星；隐私政策、用户协议加购买条款
3. **手机端**：上表的界面；文案进 `packages/core/src/locales/`；星星插画进网页插画（`components/illustrations`）再 `pnpm gen:art`
4. **「金星」改名**：网页、手机、文案、token 名（`state-star` / `progress-star`）一起改
5. **网页**：余额和用完时的提示照样显示，加油包按钮换成「在 App 里买」

## 做了什么（2026-12-02，分支 `stars`）

```
 ask / start a round / read a photo
          │
          ▼
 settings/services/stars.py  spend(n)
   gift      quota "stars:<user>:<UTC date>"   (20 a day; web-only users 10; refills at midnight)
   rewarded  star_wallets.rewarded             (milestones; never expire)
   bought    star_wallets.bought               (star packs; never expire; spent last)
   each step is one conditional $inc; failure → refund every book
          │ not enough
          ▼
 same error codes as before (old apps understand them), details.quota.kind = "stars"

 iPhone buys a pack (StoreKit 2, expo-iap)
   → POST /me/stars/purchases {signed JWS}
   → clients/app_store.py verifies Apple's signature (production or sandbox)
   → star_purchases: one row per transactionId (globally unique)
   → grant "bought"; only then the app calls finishTransaction
```

**后端**
- 开关 `ASKFOLIO_STARS_ENABLED`（`features.stars`，默认只在开发环境开）。关着时完全是原来的三个计数
- 花多少、送多少、奖励多少都在 `config.py`，现行数字和理由在 `docs/release/stars-policy.md`
- 里程碑奖励按档加大（练熟一份资料 30，答满 100 题 50…），记在 `learn_milestones.reward`，同时 `star_grants` 记一笔（不会加两次）
- 加油包：`POST /me/stars/purchases` 验苹果签名（`app-store-server-library`，根证书在 `app/assets/apple/`），同一笔交易只加一次，别人的交易拿来也领不了（409）
- 接口：`GET /me/stars`、`GET /me/learn/milestones/next`、`POST /me/stars/purchases`
- 测试：`tests/test_stars.py`（16 个）+ 里程碑送星星 1 个

**手机**（都截图看过，网页预览）
- 「我的」最上面星星方块（B2 + E1）：今天赠送的还剩几颗 + 紫色进度条，细线下「奖励 n · 购买 n · 不过期」
- 星星抽屉（D）、用完时（O）、第一次介绍（I）、加油包页面（G1 + K2，价格用 App Store 的本地价格）
- 快用完时右上角的小胶囊（N2b，四个标签页都有）；真不够时直接弹「星星在休息」
- 庆祝页「+50 颗星星」；「金星」改名「已掌握」，状态胶囊换成奖章（网页、手机）

**网页 / 桌面**：设置页「模型和用量」里的星星卡；顶栏快用完时的小胶囊（N2b）；里程碑弹窗的「+50 颗星星」；星星不够时的提示句；隐私政策加「购买记录」、用户协议加「星星和加油包」。

**和定稿不一样的**
- 三份叫「赠送 / 奖励 / 购买」（定稿只有「送的 / 买的」两份）
- 抽屉里「练熟一份资料」用奖章，不画进度圆环（每份资料各有一个，抽屉里放不下）
- 网页 / 桌面没有星星抽屉：小胶囊点了去设置页

**还没做**
1. 花星星的按钮上标出花几颗（「开始练习 · 4 ★」「拍照上传 · 每页 1 ★」）
2. 退款：接 App Store Server Notifications，退款时把那一包的星星扣回来
3. 安卓的购买（Google Play）
