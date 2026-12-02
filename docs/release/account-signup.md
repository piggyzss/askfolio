# 注册账号：照着一步步做的清单

> 2026-11-30 写。按顺序来，最要紧的在前面。为什么这样分工、怎么养号、怎么避免被限流，见 [`social/social-accounts.md`](social/social-accounts.md)；注册完以后每天发什么，见 [`video-catalog.md`](video-catalog.md) 第九节和发布包（`scripts/publish-kit/build.py`）。
> 平台的菜单名常改，下面是写的时候的叫法，找不到就在设置里搜关键词。

## 零、开始之前（5 分钟）

- [ ] **头像**：品牌号都用 App 图标 `apps/mobile/assets/icon.png`
- [ ] **邮箱**
  - 品牌号用 `hello@askfolio.net`（验证邮件会转到你的 Gmail，见 [`domain.md`](domain.md)）
  - 个人号用一个单独的开发者邮箱，**不用私人邮箱**
  - 有的平台一个邮箱只能注册一个账号。`hello@` 用过一次的话，用 Gmail 的 `+` 写法，比如 `你的gmail+tiktok@gmail.com`，邮件照样收得到
- [ ] **安全**：每个账号都开两步验证，密码记进密码管理器

## 一、品牌号 Askfolio：今天必须注册的三个

所有平台统一这样填：

| 项 | 填什么 |
|---|---|
| 名字 | Askfolio |
| handle | `@askfolio`；被占了用 `@askfolio.app`，再不行 `@askfolioapp` |
| 简介 | `Upload your notes. Ask with sources. Practice with an AI agent that writes the questions. 📚` |
| 链接 | `https://askfolio.net` |

### 1. TikTok

- [ ] ⚠️ **先准备环境**：
  - 用一部**没插中国手机卡**的手机，系统地区设美国、语言设英语
  - 固定连一个美国节点，不要用免费的公共节点
  - **以后也一直在这个环境里用**，不要一会儿国内网络、一会儿海外网络。在国内网络下注册、使用的账号，常常发什么都是零播放
- [ ] 在 TikTok App 里注册，填好资料
- [ ] 设置 → Account → 切成 **Business account**（类目选 Education）。这样简介能放链接、能看数据；代价是只能用商用音乐库。我们的配乐都是自己做的，不受影响，**不要给视频加 TikTok 的热门歌曲**
- [ ] 从今天开始，每天刷 20–30 分钟学习类视频（#studytok、#studytips），点赞、关注几个同类账号、留几条真心的评论

### 2. Instagram（加 Threads）

- [ ] 可以用同一部手机，在 App 里注册，填好资料
- [ ] 设置 → 账号类型 → **Professional → Creator**（类目选 Education）
- [ ] 用这个账号开 **Threads**，名字一样
- [ ] 同样刷几天、互动几条，再开始发

### 3. YouTube

- [ ] 用 Google 账号登录 YouTube → 头像 →「创建频道」→ 选**用自定义名称**创建，名字填 Askfolio。这样建出来的是品牌账号，以后可以加管理员
- [ ] YouTube Studio → 设置 → 频道 → 功能资格 → **验证手机号**。不验证就不能上传自定义缩略图
- [ ] 把频道的 handle 设成 `@askfolio`，填好简介和链接

## 二、品牌号：只注册占名，暂时不用

- [ ] **X** `@askfolio`：头像和简介填好就行，以后只转发个人号的帖子
- [ ] **Reddit** `u/askfolio`：只注册下来，免得名字被抢，不用它发帖
- LinkedIn 先不开公司主页（有了正式公司或团队再说）

## 三、个人开发者账号

所有平台**用同一个 handle**，比如「你的名字或固定昵称 + builds」。简介写 `Indie developer. Building Askfolio`，加网站链接。

### 4. Reddit（最急）

- [ ] 注册
- [ ] 今天开始在 r/GetStudying、r/studytips、r/SideProject 正常评论，**不发链接、不提 Askfolio**
- 为什么急：新号直接发帖容易被隐藏（shadowban：帖子只有你自己看得到），要先攒几十到一百 karma（别人给你的点赞积分）

### 5. Product Hunt

- [ ] 用 X 或 Google 登录，填好 maker 资料
- [ ] 12/7 再预约 12/8 上线（文案见上架日的发布包 `launch-day.md`）
- 为什么今天就注册：新账号可能要等几天才能发布产品

### 6. X

- [ ] 注册，填好资料
- [ ] 关注几个独立开发者、学习类账号，开始正常互动
- 上架那天的主帖从这里发，并置顶

### 7. LinkedIn

- [ ] 已经有账号的话，头衔加上「Building Askfolio」

### 8. Hacker News

- [ ] news.ycombinator.com 注册：只要用户名和密码，一分钟
- [ ] 先正常看帖、评论几条；Show HN 放到上架以后（标题和第一条评论的草稿见 [`marketing.md`](marketing.md) 第八节）

### 9. Indie Hackers（可选）

- [ ] 用 X 登录，有空再填资料

## 四、注册完以后

- [ ] 把下面的表填好（主页链接），发给 Claude：填进网站页脚（`apps/web/src/lib/marketing.ts` 的 `SOCIAL`），再按实际情况改发布日历

| 平台 | 品牌号主页 | 个人号主页 |
|---|---|---|
| TikTok | | — |
| Instagram | | — |
| Threads | | — |
| YouTube | | — |
| X | | |
| Reddit | | |
| Product Hunt | — | |
| LinkedIn | — | |
| Hacker News | — | |

- [ ] 每个账号在固定的网络环境里养号一周（第一周每天只刷不发，或者最多发 1 条）
- [ ] 各平台的追踪链接（`marketing.md` 第一节）放进简介

**关于头几天的发布**：新注册的账号头一周最好只刷不发。如果是 11/30 前后才注册的，日历里 12/1（K9）、12/2（S3）这两条取消，品牌号从 12/8 上架那天发第一条；12/5 的 S1 看养号情况再定。
