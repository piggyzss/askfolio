# 上线前清单：账号、签名、发布渠道

> 状态：清单（2026-11-18 整理，2026-11-24 补全 App Store 部分，2026-11-25 改成按顺序的步骤）。还没排进 `architecture.md` 的计划表。2026-11-29 已用构建版本 7 提交审核，11/30 交了推荐提名；手动发布，定在 12/8。下面「现在要做的」是上架前后最要紧的事，做完就打勾。
> 办完一项就在前面打勾。价格和政策以各平台当时的要求为准。

## 现在要做的（2026-11-30 整理）

每一条都链到详细步骤；做完在这里打勾（下面章节里对应的那条一起打勾）。

**上架前，你在各个后台操作（最急）**

- [ ] **等审核结果**：2026-11-29 提交，一般 1–3 天；被拒了把原因发给 Claude。通过后停在「Pending Developer Release」，12/8 再点 Release（「二、7」）
- [ ] **审核期间线上后端一直在线**，平台模型的 key 和额度够用（「二、7」）
- [ ] **数据库换到有自动备份的档位（Flex），并恢复演练一次**（「二、5」的「还要做的」；步骤见 `docs/engineering/fault-drills.md`「数据库备份恢复演练」）。2026-11-30：已用 `mongodump` 手动导出一份（5.3 MB），**已升级到 Flex**；恢复演练排在 12/01（等第一份快照，见 `docs/plan/2026-12.md` 12/1）
- [x] **Sentry 报警规则**：花费熔断、花费 80%、短信被刷、短信发不出、每日 Agent 出错、出错率、健康检查（「二、5」的「还要做的」）。2026-11-30 建好：「后端关键事件（花费 / 短信 / 每日 Agent）」（askfolio-api，消息包含 L0402 / L0401 / L0510 / L0502 / L0503 / L0902）、三个项目各一条默认的「high priority issues」（新错误、错误变多、处理过的又出现）、Uptime 监控 `/health/ready`（每分钟一次，连续 3 次失败报警，规则「后端宕机（健康检查）」）；邮件已收到过测试
- [x] **网页的错误上报**：Sentry 建 `askfolio-web` 项目，Vercel 配 `NEXT_PUBLIC_SENTRY_DSN` 后重新部署（「二、5」的「还要做的」）。2026-11-30 建好 `askfolio-web`，Vercel 配了 DSN（Production + Preview），线上测试错误收到了
- [ ] **GitHub 加密钥 `EVAL_GEMINI_API_KEY`**：仓库 Settings → Secrets and variables → Actions → New repository secret，值是一个 Gemini 的 API key（可以和线上用的分开建一个，方便看花费）。没有它，改到检索的 PR 上的检索评测跑不起来
- [x] **Railway 设月度上限**：Usage → Set limits，10 美元发提醒邮件、20 美元硬上限（2026-11-30）。现在每月约 1.5 美元，在 Hobby 的 5 美元额度内
- [ ] **线上补记向量模型**：Railway 后端服务的终端（`railway ssh`）→ `python -m scripts.embedding_models --backfill gemini-embedding-001`（「五」最后；要等 2026-11-30 以后的部署：之前的镜像里没有 scripts/）
- [ ] **分享扩展重新打包**：用 Apple 账号登录跑 `eas build`，三个 profile 都要重打（「二、5」的「从别的 App 分享进来」）
- [ ] **真机测试清单**走一遍（「二、4」）
- [x] **存储上限和向量压缩上线后**（2026-11-30 的改动，部署以后做一次；2026-11-30 做完：276 个向量转成二进制，剩 0 个，App 里提问正常。Railway 的 `railway ssh` 被本机代理拦了，改成在本机连线上数据库跑，见 `docs/ideas/engineering/storage-limits.md` 最后一节）：Railway 后端服务的终端（`railway ssh`，见 `docs/ideas/engineering/storage-limits.md` 最后一节）→ `python -m scripts.pack_embeddings --apply`（把以前的向量转成省空间的格式）；Atlas → 集群 → Atlas Search，`child_embedding` 重建完变回 Ready；在 App 里问两三个问题，出处和以前一样。详见 `docs/ideas/engineering/storage-limits.md` 最后一节

**上架后第一天就要用，Claude 来做（方案写好了，等你看过再动手）**

- [ ] **反馈入口**：App「我」和网页「设置」里的「发送反馈」，自动带上版本、页面、错误码，Sentry 发邮件通知（`docs/ideas/engineering/feedback-and-admin.md` 第一节）
- [x] **复习记录**：每次复习的评分另存一条（现在会被覆盖），复习排期算法以后调个人参数要用（`docs/ideas/rag/behavior-signals.md` 第 1 步；不改界面，不用改隐私政策）。2026-11-30 做完（#25）：每复习一次往 `review_logs` 追加一条
- [ ] **其余行为信号**：点开了哪个出处、「没帮上忙」、「这题有问题」（同上第 2、3 步）。要先改隐私政策（中英文），你在 App Store Connect 的隐私标签里加「产品交互」；按钮样子先出方案给你挑
- [ ] **后台页**：每日面板、查一个用户（`feedback-and-admin.md` 第二节）。做好之前，每天照 `docs/release/operations.md` 去各个后台看

上线以后的日常（每天、每周、每月看什么，报警了怎么办）见 [`operations.md`](operations.md)。

## 线上地址

| | 地址 | 在哪管 |
|---|---|---|
| 网页 | https://askfolio.net | Vercel 的网页项目；连后端用的是它的环境变量 `ASKFOLIO_API_URL`。旧地址 `askfolio-opal.vercel.app` 整站 308 跳到这里（`apps/web/next.config.ts`，换域名的步骤见 `domain.md`） |
| 后端 | https://new-project-production-b62a.up.railway.app | Railway 的 `askfolio` 服务 → Settings → Networking（域名转发到 8080 端口；免费版不能绑自己的域名） |

- 检查后端活着没有：浏览器打开 `<后端地址>/health/ready`。回 Railway 的「Application not found」（响应头带 `x-railway-fallback: true`）= 域名在，但背后没有在跑的部署：看 Deployments 里最新一次是不是 Crashed / Removed，或者免费额度用完、项目被暂停了。

## 一、手机号登录（阿里云短信认证）

✅ 2026-11-18 线上验证通过（网页手机号登录收到短信并登录成功）。

代码：Day 11（`services/api/app/modules/auth/clients/sms.py`），手机 App 用的令牌登录是 Day 15。

- [x] 阿里云账号实名认证，账户里有余额（短信按条扣费）
- [x] 开通「号码认证服务」时勾选**短信认证产品**（我们用的是它的 `SendSmsVerifyCode` / `CheckSmsVerifyCode`）。一键登录（号码认证产品）现在用不到，开不开都行；图形认证、融合认证不用
- [x] 记下控制台里系统赠送的**签名名称**和**模板编号**（两者必须配套用，个人开发者不用自己申请）
- [x] 建 RAM 子账号，只授号码认证服务的权限，生成 AccessKey（不用主账号的 AccessKey）
- [x] 后端（Railway）环境变量：
  - `ASKFOLIO_SMS_PROVIDER=aliyun`
  - `ASKFOLIO_ALIYUN_ACCESS_KEY_ID` / `ASKFOLIO_ALIYUN_ACCESS_KEY_SECRET`
  - `ASKFOLIO_ALIYUN_SMS_SIGN_NAME` / `ASKFOLIO_ALIYUN_SMS_TEMPLATE_CODE`
  - `ASKFOLIO_TOKEN_SECRET`（手机 App 的令牌登录；生成方法见 `services/api/.env.example`）
- [x] 网页登录页的手机号表单：2026-11-28 起看后端开关（配了短信服务就显示），Vercel 上的 `NEXT_PUBLIC_FEATURE_PHONE` 不再用，可以删掉
- [x] 线上用自己的号码走一遍：网页登录、手机 App 登录

阿里云四项少配一项，后端启动就失败（`config.py` 的 `_aliyun_sms_complete`），不会带着半套配置上线。

## 二、苹果 App Store

> 通用的流程（两个账号各管什么、为什么要签名、Expo Go / 开发版 / 正式包、双重认证的坑）见 [`docs/learning/mobile/app-release.md`](../learning/mobile/app-release.md)。这里按**要做的先后顺序**排，办完一项打勾；文中的名词（EAS、`eas.json`、projectId、TestFlight……）在文档最后的「附：名词解释」里有说明。

### 0. 定下来的

- [x] **先上国外区，国内区以后再说**（2026-11-24）：App Store Connect 的「价格与销售范围」里先不勾中国大陆，其他地区照常上架。原因见下面「国内区」
- [x] **付费下载，首发 0.99 美元、第 4 周起 2.99 美元**（2026-11-24 定 0.99，2026-11-27 定以后涨到 2.99；怎么设价和排好涨价见 [`pricing.md`](pricing.md)，成本测算和订阅的打算见 [`../ideas/platform/pricing.md`](../ideas/platform/pricing.md)）：额度沿用现在的每日限制（每天 6 次免费回答、3 轮练习），用完了填自己的 API key
  - 为什么不按年给一个大额度：0.99 美元到手约 0.7 美元（苹果抽 15%，很多地区标价含增值税），能花在模型上的大约 0.5 美元，按实测单价（Gemini Flash-Lite：提问一次约 0.07–0.2 美分，练一轮约 1 美分）只够两三百次提问，比现在的每日限制低得多；而且一次付费、成本年年有，按年给额度第二年起没有收入
  - 为什么这样算得过来：每日限制给每个人的花费封了顶（每天用满的极端用户一年十几美元，平台每天还有总上限），大多数人用不满，一年在 0.5 美元上下
  - 几乎不用写代码：不用接内购、不用核实谁付过钱。上线后用 `scripts/llm_costs.py` 看真实的人均花费，再决定要不要改成订阅或终身额度
- [x] **网页和桌面端照旧免费、同一套每日限制，但网页版的 Learn 只给 App 用户**（在 App 里登录过一次就永久解锁，见 [`../account/app-unlock-qr-login.md`](../ideas/account/app-unlock-qr-login.md)）
- [x] **先用个人开发者账号**：商店里显示本人名字。以后注册了公司，可以把 App 转移到公司的开发者账号，现在用个人账号不会把路堵死
- [ ] **欧盟：第一版先不上，以后补**（2026-11-24 定在欧盟也卖、声明为「交易商」；2026-11-27 因为还没有地址证明，改成第一版先不上，完整步骤见 [`eu.md`](eu.md)）

### 1. 两个账号（本人办）

- [x] **Apple ID**：开了双重认证，名字和身份证一致，本人满 18 岁
- [x] **报名苹果开发者计划**：在 iPhone 上的「Apple Developer」App 里报名（比网页顺）。2026-11-24 报名
- [x] **付年费**：99 美元一年（国内 688 元；很多地区按当地货币标价，所以看到的不一定是 99）。在 App 里报名走的是 Apple ID 绑定的付款方式，国内可以用支付宝、微信支付或银联卡。2026-11-24 已付
- [x] **等苹果审核开通**：2026-11-26 已通过。
- [x] **Expo 账号**（免费，expo.dev）：已注册（一个个人账号 + 一个同名团队）
- [x] **电脑上装 eas-cli 并登录**：`npm install -g eas-cli`、`eas login`（2026-11-25）

### 2. 把项目关联到 EAS（不用等苹果）

- [x] **`eas init`**：在 Expo 上建项目，把 projectId 写进 `app.json`（只做一次，结果要提交）。2026-11-25 已关联：项目 `@doudou.look/askfolio`（个人账号下），projectId `e1ff5e09-7e51-4c7d-94c9-138cfb2364ed`。实际是跑 `eas device:create` 时顺带建的（没关联的项目，EAS 的命令会先帮你建）
- [x] **EAS 环境变量（production）**：正式包要连的线上地址。2026-11-28 确认：`EXPO_PUBLIC_API_URL=https://new-project-production-b62a.up.railway.app`（`/health/ready` 返回 200）、`EXPO_PUBLIC_WEB_URL=https://askfolio.net`（2026-11-29 从旧地址换过来，见 `domain.md` 第四节）
  - `EXPO_PUBLIC_API_URL=https://new-project-production-b62a.up.railway.app`
  - `EXPO_PUBLIC_WEB_URL=https://askfolio.net`
  - **只设一次**：值存在 EAS 服务器上这个项目的 production 环境里，以后每次 `eas build --profile production` 自动带上（`eas.json` 的 production 写了 `"environment": "production"`），不用每次发包重跑，换电脑也不用重配
  - **地址变了才改**：`eas env:set --environment production --name EXPO_PUBLIC_API_URL --value https://<新地址> --visibility plaintext`（`env:set` 有就改、没有就建；旧的 `env:update` 已不推荐）。改完要重新打包，已经装在用户手机上的版本还是旧地址
  - 用 `plaintext`：这两个值会打进 App 里，拆包能看到，本来就不是秘密
- [ ] **（可选）先打一个安卓的内测包走一遍流程**：`eas build --platform android --profile preview`，不需要苹果账号

### 3. 苹果开发者后台（开通以后）

- [x] 登记 Bundle ID `app.askfolio.mobile`，勾上「Sign in with Apple」能力（2026-11-26 第一次 `eas build` 时 EAS 替我们登记了，Apple 登录真机能用）。也可以不手动登记：第一次 `eas build` 时 EAS 会替你登记，之后到后台确认「Sign in with Apple」是开着的
- [x] 证书和描述文件：交给 EAS 自动管理（2026-11-26 起，凭证存在 Expo 的服务器上，换电脑不影响）（`eas build` 时按提示登录苹果账号，选 Yes），不用手动建

### 4. 打开发版，真机验证（开通以后）

具体命令和常见报错见 `apps/mobile/README.md` 的「打开发版」。

- [x] `eas device:create`：登记你的 iPhone（用手机打开它给的链接，装描述文件）。2026-11-26 已登记
- [x] `eas build --profile development --platform ios`：云端打开发版，装到手机上（第一次打开要在「设置 → 隐私与安全性」里打开开发者模式）。2026-11-26 打好（第一次失败：分享扩展和主 App 的 target 重名，改名后成功，见下面「从别的 App 分享进来」）
- [x] **通过 Apple 登录**：2026-11-27 真机试过，能用
- [x] **真机测试清单**：（2026-11-30 确认走完）见下面「真机测试清单」。开发版先走一遍；正式包上传后用 TestFlight 装上，连线上后端再走一遍（打 ★ 的是只有正式包才能确认的）

#### 真机测试清单

每次打正式包前走一遍。用一个新注册的测试账号，和审核员看到的一样。

**登录和账号**
- [x] 第一次打开：介绍页 → 登录页；海外地区的系统显示 Apple / Google 登录，最下面一行小字「GitHub · Phone (China)」
- [x] 通过 Apple 登录（新账号、退出后再登）；通过 Google 登录
- [x] 审核账号：「Phone (China)」→ 审核号码 → 「Get code」→ 填固定验证码，能登进去
- [x] 第一次登录后出现 AI 同意页；点「暂不同意」会退出登录，点「Agree and continue」进 App
- [x] 同意之后出现「A bit about you」：点一张身份卡，下面展开细分；用途可以多选（选中的胶囊变成自己的颜色）；「Done, let's go」进 App。另一个新账号试「Skip for now」；两种都是重新打开 App 后不再出现
- [x] 已经同意过 AI 的手机上用新账号登录：落到学习页后照样弹出「A bit about you」（2026-11-29 修过：以前会被登录后的跳转盖掉）
- [x] 扫码登录网页：App 右上角扫码图标扫网页登录页的二维码 → 确认 → 网页登进去；再用 iPhone 自带相机扫一次，直接打开 App 的确认页
- [x] 在 App 里登录过以后，网页上的 Learn 解锁
- [x] 退出登录；注销账号（用一个不要的测试号）：二次确认后删掉，回到登录页，再登录是新账号

**知识库和文档**
- [x] 新建知识库、改名字和描述、删除
- [x] 新建知识库的「What's it for?」默认选中「About you」里的第一项用途；编辑时显示这个知识库现在的用途，改了能存
- [x] 上传 PDF / Word / Markdown（从「文件」App 选），状态走到就绪；失败的能重试，能删除
- [x] 文档详情：PDF 直接显示，Markdown / Word 显示排好版的预览
- [x] 拍照扫描（线上开了才测）：系统扫描、从相册选、太糊时的提示、逐页改字、放进知识库
- [x] 从别的 App 分享进来：「文件」App、微信（「用其他应用打开」和「分享」）、邮件附件、Safari 下载；App 没开着和开着各一次；第一次可能要在分享菜单的「更多」里把「Save to Askfolio」加进来

**问答**
- [x] 提问：一边生成一边出字；可以中途停止
- [x] 引用的小角标点开原文，引用的段落被框出来
- [x] 追问（「那它和上一个有什么区别」这种）能接上上一轮
- [x] 跨几份文档的难题：能看到「查找过程」
- [x] 建议问题能点；问答历史能翻
- [x] 语音提问（Ask 输入框旁的麦克风）
- [x] Ask 输入框：胶囊和右边的发送圆钮一样高（48），麦克风在胶囊里；没字时发送键灰色，有字变紫

**学习**
- [x] 学习页：紫色大方块的 Start / Continue；右下角是「Library」方块（★ 正式包里没有「More ways」）
- [x] 一轮里三种题型都出现：快速检查、用自己的话讲（写得太短会追问一次）、闪卡
- [x] 语音作答：中文和英文各说一次；「中 / EN」切换；说完自动校对；拒绝麦克风权限时有提示
- [x] 中途退出，学习页显示「继续 3 / 10」，接着做
- [x] 一轮全对时的庆祝动画；做完的收获页；章节状态跟着变
- [x] 学习报告生成；从报告开自适应的一轮
- [ ] **1.0.1** 评分弹窗：新装的 App 做完一轮全对的练习，彩蛋收起后约 1 秒弹出系统的评分框（开发版每次都弹，TestFlight 永远不弹，正式版由苹果决定）；没全对的话第 3 轮做完、收获页出来后弹；同一个版本只弹一次
- [x] 偏好页改成「总是闪卡」和每轮 5 道，回学习页开一轮，确认生效（显示「1 / 5」）

**「我的」**
- [x] 头像：拍照、从相册选、移除；改昵称
- [x] 模型和用量：免费回答还剩几次；填自己的 key（保存并验证、删除）；temperature 和回答长度上限
- [x] 偏好页：回答长度、题型、每轮题数，改了网页上也跟着变
- [x] 偏好页最上面「About you」卡片：点进去改身份和用途，保存回来卡片跟着变；网页「设置 → 偏好」里看到的一样
- [x] 记忆页（偏好页最下面那张卡）能打开，「上次整理」显示相对时间（2026-11-29 修过：以前一打开就崩）
- [x] ★ 权限说明：第一次扫码 / 拍书页（相机）、第一次语音作答（麦克风、语音识别）时，系统弹窗里有说明文字（构建版本 5 因为缺这个被退回）
- [x] 隐私政策、用户协议、帮助与支持都能打开
- [x] ★ 没有回答语言、界面语言两行；系统是中文时界面也是英文

**额度和出错**
- [x] 免费回答用完（每天 6 次）、练习用完（每天 3 轮）时的提示，能引导去填自己的 key
- [x] 断网时的提示和「再试一次」；切到后台再回来，正在生成的回答和一轮练习不丢

**系统和设备**
- [x] 深色模式
- [x] iPad：整个 App 居中一栏，竖屏
- [x] 相机、麦克风、语音识别、相册的权限弹窗文字是英文，拒绝以后有提示
- [x] ★ 正式包连的是线上地址（不是本机）；崩溃上报（配了 Sentry 时）

### 5. 代码和线上配置

代码里已经做好的（2026-11-24）：

- [x] **注销账号**（审核指南 5.1.1(v)）：后端 `DELETE /me`，硬删这个用户的全部数据（`services/api/app/modules/auth/repositories/user_data.py`）；手机「我的」最下面、网页设置页「个人资料」最下面各一个入口，二次确认后删除并退出登录
- [x] **隐私政策 / 用户协议 / 帮助与支持**：网页 `/privacy`、`/terms`、`/support`（中英文，不用登录），手机「我的」里能点开；页脚链过去
- [x] **审核账号**：后端环境变量 `ASKFOLIO_REVIEW_PHONE` + `ASKFOLIO_REVIEW_CODE`（6 位数字，不能是 000000），这个号码不发短信、填固定验证码就能登录，其他号码不受影响
- [x] **第一次用 AI 前征得同意**（审核指南 5.1.2(i)）：登录后先看一页说明（`app/ai-consent.tsx`：发出去什么、发给谁、用来做什么 + 隐私政策链接），点「同意并继续」才进 App；「暂不同意」退出登录。发给谁变了就把 `features/consent/ai-consent.tsx` 的 `VERSION` 加一，所有人再问一次
- [x] **加密出口合规**：`app.json` 加了 `ITSAppUsesNonExemptEncryption: false`
- [x] **iPad**：支持，整个 App 在 iPad 上居中成一栏（最宽 640）；只竖屏、全屏（`requireFullScreen`，不参与分屏）
- [x] **语言**：第一版只有英文（2026-11-27 定：只上海外区），界面和回答语言的设置都先隐藏，中文和切换的代码留着（开关只有一个：后端 `ASKFOLIO_ANSWER_LANGUAGE_CHOICE`，网页和 App 都按 `GET /app/config` 的 `features.locale_switch` 显示）；`app.json` 声明开发语言 `en`、只支持 `en`（商店页只显示英文；中文的权限说明文字 `apps/mobile/locales/zh-Hans.json` 留着，以后恢复中文时在 `app.json` 的 `CFBundleLocalizations` 加回 `zh-Hans`、`locales` 加回这个文件）
- [x] **打包配置**：`apps/mobile/eas.json`（development / preview / production，production 的 build 号自动递增），`app.json` 版本 `1.0.0`
- [x] 正式包没配线上地址时一打开就报错（`src/config.ts`），不会悄悄连 localhost
- [x] **App 图标**：黄底 + 右上斜压一块天蓝 + 冲出画面的淡紫 Folio，平涂、不带星星（`apps/mobile/assets/icon.png` 1024×1024 不透明，源文件 `icon.svg`）
- [x] **海外用户的登录页**：系统地区不是中国大陆时，登录页换成「通过 Apple 登录」+「通过 Google 登录」+ 最下面一行小字「GitHub · 中国大陆手机号」（`app/login.tsx`）。真要支持海外号码，要换成国际短信（按条收费、各国规则不同），暂不做
- [x] **模型回复不是合法 JSON 时自动再问一次**（`app/llm/structured.py` 的 `JSON_ATTEMPTS`）
- [x] **手机 App 的崩溃上报**（Sentry，`apps/mobile/src/crash.ts`）：只在正式包里、配了 `EXPO_PUBLIC_SENTRY_DSN` 才开；只带用户 id
- [ ] **从别的 App 分享进来**（2026-11-25；打包这一半已完成：构建版本 7 带着分享扩展打成功并通过处理，剩真机测试）：加了 `expo-share-intent@9.0.0`，iOS 多了一个分享扩展（bundle id `app.askfolio.mobile.share-extension`）和 App Group（`group.app.askfolio.mobile`）。要做的：在本机跑一次 `eas build`（用 Apple 账号登录，不能只用 App Store Connect 的 API key：EAS 要用账号登录才能注册 App Group），开发版 / 预览版 / 正式版三个 profile 都要重新打；能力变了，旧的描述文件要重新生成。分享扩展在分享菜单里显示「Save to Askfolio」（2026-11-26 改：插件用 `iosShareExtensionName` 同时决定 target 名和显示名，叫「Askfolio」会和主 App 的 target 重名，EAS 把扩展的描述文件分给了主 App，打包失败）。真机要测：微信「用其他应用打开」和「分享」、邮件附件、Safari 下载、文件 App；安卓的微信和文件管理器；App 没开着（冷启动）和开着（热启动）各一次
- [x] **扫码登录网页 + 网页版的 Learn 只给 App 用户**（2026-11-24）：扫码登录网页（标签页右上角的扫码图标）用了相机模块 `expo-camera`，所以要打一次新的开发版 / 正式包

还要做的：

- [x] 隐私政策和同意页写的免费回答模型是 Google Gemini（2026-11-24 定：线上也用它）。以后换模型，三处一起改：`legal.ts`、`mobile.ts` 的 `aiConsent`、同意页的 `VERSION`
- [ ] 注销时撤销「通过 Apple 登录」的授权（苹果建议做）：要用开发者账号里生成的密钥调 Apple 的接口，有了开发者账号再做
- [x] 在 Sentry 建一个 React Native 项目，把 DSN 配进 EAS 环境变量 `EXPO_PUBLIC_SENTRY_DSN`（production）。2026-11-28 建好并配上：Sentry 组织 `youqudao`、项目 `askfolio-mobile`（平台选 Expo）。**不要运行 Sentry 页面推荐的 `@sentry/wizard`**：它会把 DSN 写死进代码、改 metro 配置、加源码映射上传，和现有做法冲突。DSN 在项目 Settings → Client Keys (DSN)，配进 EAS：`eas env:create（新版 CLI 叫 env:set）--environment production --name EXPO_PUBLIC_SENTRY_DSN --value "<DSN>" --visibility plaintext`
- [ ] （可选）崩溃堆栈对应回源码：在 Sentry 生成 Auth Token，配进 EAS 的 `SENTRY_AUTH_TOKEN`；`app.json` 的 `@sentry/react-native` 插件加上 `organization`（`youqudao`）和 `project`（`askfolio-mobile`）；删掉 `eas.json` 里的 `SENTRY_DISABLE_AUTO_UPLOAD`（没配密钥时必须留着，不然打包会失败）
- [x] **网页的错误上报**（2026-11-29 代码已接好：`apps/web/src/instrumentation.ts`、`instrumentation-client.ts`、`lib/sentry.ts`；只在线上、配了 DSN 才开，不带个人信息）：在 Sentry 同一个组织 `youqudao` 里新建一个项目，平台选 **Next.js**，名字 `askfolio-web`；**同样不要运行 `@sentry/wizard`**（它会改 `next.config.ts`、加源码映射上传）。把 Settings → Client Keys (DSN) 复制下来，在 Vercel 项目 → Settings → Environment Variables 加 `NEXT_PUBLIC_SENTRY_DSN`（Production 和 Preview 都勾），然后重新部署一次（`NEXT_PUBLIC_` 开头的变量是打包时写进去的，不重新部署不生效）。验证：打开线上网页，浏览器控制台里执行 `setTimeout(() => { throw new Error("sentry test") })`，一两分钟内 Sentry 的 Issues 里应该出现这一条，Environment 是 production（2026-11-30 做完，见上面「现在要做的」）
- [ ] **数据库换到有自动备份的档位，并恢复一次**（上架前必做，要你在 Atlas 上操作）：Atlas 免费档（M0）**没有自动备份**，要换到 Flex 或 M10 起，确认每天的快照在生成；然后把最近一个快照恢复到一个**新的临时集群**（绝不覆盖线上那个），用本地后端连上去抽查，记下恢复花了多久、快照是几小时前的，最后删掉临时集群（按小时收费）。一步一步的做法见 `docs/engineering/fault-drills.md`「数据库备份恢复演练」，结果也记在那里
- [x] **Sentry 报警规则**（上架前必做，要你在 Sentry 后台建）：后端出了要紧的事会往 Sentry 发一条带编号的事件（编号见 `services/api/app/core/logs.py`），但没有报警规则就只是躺在列表里，没人通知你。在后端的项目里 Alerts → Create Alert → Issues，建下面几条，通知发到你的邮箱：（2026-11-30 做完，见上面「现在要做的」）
  - **花费熔断**：消息包含 `L0402`（平台模型今天的花费到了上限，免费回答、练习和概念图暂停到 UTC 零点）→ 马上通知
  - **花费到 80%**：tag `log_event` 等于 `L0401` → 通知
  - **短信被刷**：tag `log_event` 等于 `L0510`（短信到了全平台每小时或每天的上限）→ 马上通知
  - **短信发不出去**：消息包含 `L0502` / `L0503`（短信账号出问题 / 发送失败）→ 通知
  - **每日学习 Agent 出错**：消息包含 `L0902` → 通知
  - **出错率**：任意新的错误（A new issue is created）→ 通知；同一个错误 1 小时内超过 20 次 → 马上通知。网页、手机两个项目各建一条同样的
  - **健康检查失败**：Sentry 的 Uptime Monitor（Alerts → Uptime）盯线上后端的 `/health/ready`，连续失败就通知。它不依赖后端自己报错：整个服务挂了、后端发不出任何事件时也能知道
  - 建好以后各触发一次试试（比如在开发环境把熔断预算调到很低），确认邮件收得到
- [ ] 邮箱登录：苹果不要求（要求的是有第三方登录就必须有 Apple 登录，已经有了），暂不做

线上要配的：

- [x] **Railway（后端）**（2026-11-28 都配好了）：`ASKFOLIO_APPLE_CLIENT_IDS=["app.askfolio.mobile"]`（Apple 登录，已试过能用）、`ASKFOLIO_REVIEW_PHONE` + `ASKFOLIO_REVIEW_CODE`（审核账号）；`ASKFOLIO_PHOTO_UPLOAD_ENABLED=true`（拍照扫描，2026-11-28 已开）
- [x] **入库内容审核**：Railway 配了 `ASKFOLIO_MODERATION_API_KEY`（OpenAI 审核接口，2026-11-27）
- [x] **Google 登录的同意屏幕改成「正式发布」**（2026-11-27 已发布；保存品牌信息时第一次报错，重试后成功）：在「测试中」（Testing）时只有测试名单里的 Gmail 能用 Google 登录，审核员和真实用户都会被拒。Google 登录用的 OAuth 客户端在 Google Cloud 项目 **229647716816**（客户端 ID 以 `229647716816-36dan6` 开头，网页本地和线上同一个；控制台里的项目名是「Askfolio」（2026-11-27 从「Meme」改的，只改了显示名）、项目 ID `gen-lang-client-0239021352`，是在 Google AI Studio 建 Gemini key 时自动生成的项目，Gemini 的计费也开在它上面；在项目下拉框里搜编号就能找到）。步骤：Google Auth Platform → Branding 填完（App name `Askfolio`、支持邮箱、主页 / 隐私政策 / 服务条款链接、授权域名 `askfolio-opal.vercel.app`（2026-11-28 加了 `askfolio.net`）；Logo 先不传，传了要等品牌验证）→ Audience →「Publish app」。只申请 openid / profile / email（非敏感），发布后不用 Google 审核。发布后用一个不在测试名单里的 Gmail 试一次网页和 App 的 Google 登录
- [x] **Google Cloud**（2026-11-27 已开计费）：平台 Gemini key 所在的项目开通计费（付费层：欧盟 / 英国 / 瑞士的用户只能用付费层，免费层的内容会被拿去改进产品），设一个每月预算提醒
- [x] **Vercel（网页）**：部署新版本，确认 `/privacy`、`/terms`、`/support` 不登录也能打开（2026-11-27：合进 main 自动部署，隐私页已经是最新的，含「学习笔记（记忆）」那条）
- [x] **审核账号里放好示例数据**：用审核账号登录线上，建一个示例知识库（两三份文档，处理完成），审核员一进来就有东西可点

### 6. App Store Connect（开通以后）

账号和钱：

- [x] **付费 App 协议**：「协议、税务和银行业务」（新版叫「Business」）里签「付费 App」协议（收费才需要，没签设不了价格）。2026-11-27 已签，状态 Processing，等它变成 Active 再设价格。新版界面没有单独的「联系人」一项，不用填
- [x] **银行账户**：本人名下的银行卡（国内银行卡可以），苹果按月结算。2026-11-27 填了招行借记卡：国家 China mainland、币种 CNY、开户人填拼音（姓在前）、类型 Individual、开户支行的 CNAPS 联行号；状态 Processing（24 小时内生效，期间不能再改）
- [x] **税务表格 W-8BEN**：非美国居民填它（中美税收协定，美国预扣税降低）；这笔收入在国内按规定报个税。2026-11-27 已生效（Active）：美国税务问卷「在美国有没有业务」选 No → W-8BEN 第 6a 项填身份证号；Part II 勾第 9 项（中国大陆税务居民），第 10 项按协定第 **7** 条（营业利润）、税率 **0**%、收入类型「Income from the sale of applications」、条件写「The beneficial owner does not have a permanent establishment in the United States.」；签名人显示 Apple ID 的中文名，没关系。另一张「U.S. Certificate of Foreign Status of Beneficial Owner」（苹果自己的境外身份声明）也已生效：类型 Individual/Sole proprietor，勾声明，Title 填 `Owner`
- [x] **国务院 810 号令（涉税信息报送）**：收款银行在中国大陆，Business 页的 Compliance 里要补身份证号（苹果要报给国内税务部门，不填可能影响打款）。2026-11-27 已填
- [x] **小型企业计划**：单独申请，抽成从 30% 降到 15%（一年收入不到 100 万美元都符合）。2026-11-27 已提交申请（已接受付费协议选 Yes；四道关联账号的题都选 No；勾收入声明），等苹果邮件通知结果
- [ ] **欧盟「交易商」信息**（DSA）：会公开显示在欧盟各国的 App Store 页面上。2026-11-27：联系方式填好了，但苹果要上传**地址证明**（写着名字 + 所填地址的正式文件：银行对账单、信用卡账单、水电燃气账单、租房合同；快递单不行），手头暂时没有。**2026-11-28 定：等招行信用卡第一张账单出来（几天内）再直接声明交易商、上传账单**，这期间 Business 页的 DSA 那一项先空着不提交；第一版的「价格与销售范围」先去掉欧盟 27 国，其他地区照常提审上架。如果 App Store Connect 因为没声明交易商身份不让提交审核，就先选「不是交易商 / 不在欧盟上架」，账单到了再改成交易商。以后补上欧盟照 [`eu.md`](eu.md) 做，简要是：
  1. 拿到地址证明（写着本人名字 + 所填地址，任选一份）：上海居住证（政府发的，最权威）；租房合同（承租人是本人、在租期内，传有双方姓名、地址、租期、签字的那几页）；招行信用卡第一张账单（账单日前消费一笔，确保会出账单）；去招行网点开借记卡的「资信证明 / 账户证明」并注明住址（当天能拿）。快递单、话费账单、在职证明不行
  2. Business 页 → DSA 那一项改成「I'm a trader」，联系方式照之前填的（电话用审核账号那个副号，邮箱用网页页脚的联系邮箱，地址只到楼号），证件语言选 **Chinese (Simplified)**，上传账单
  3. 苹果核实通过后，在「价格与销售范围」里勾上欧盟各国

  **之后补上难不难**：不难，不用重新打包、也不用重新提审 —— 交易商身份和销售范围都是 App Store Connect 里的设置，和 App 版本无关。花时间的只有两处：拿地址证明（有居住证或租房合同就是当天），苹果核实（一般几天）。勾上欧盟后大约 24 小时内在欧盟商店可见。唯一要注意：交易商的地址、电话、邮箱会公开显示在欧盟商店页上（电话用副号，邮箱用网页页脚的联系邮箱）
  - 地址：真实、能收到信的地址（苹果可能会要求证明材料）
  - 电话、邮箱：苹果会发验证码核对；建议用专门对外的邮箱（比如网页页脚那个联系邮箱）和一个能接听的号码，不用私人号码
  - 核实通过之前，App 在欧盟上不了架；其他地区不受影响

新建 App 和填材料：

- [x] **新建 App**：名字 Askfolio、主语言 English、Bundle ID `app.askfolio.mobile`、SKU（随便一个不重复的编号，比如 `askfolio-ios`）。2026-11-27 已建
- [x] **价格**：选 0.99 美元那一档；「价格与销售范围」先不勾中国大陆和**欧盟 27 国**（交易商的地址证明还没准备好，第一版不在欧盟上架）
- [x] **审核联系人**：姓名、电话、邮箱（只给苹果看）。支持页和隐私政策上的公开邮箱是网页页脚那个（`apps/web/src/lib/contact.ts`），想换成专门的支持邮箱就改这一处
- [x] **商店页文案**：名称、副标题、关键词、描述、类别、隐私政策和支持网址（草稿见下面）
- [x] **App 隐私（隐私标签）**：按下面的表勾
- [x] **年龄分级问卷**：照下面的说明答
- [x] **截图**：英文一套已做好（iPhone 6.9 英寸、iPad 13 英寸各 6 张）
- [x] **审核备注**：贴下面的英文，把审核账号的号码和验证码填进去

#### 要填的材料（草稿，可以直接贴）

觉得哪里不对再改。

| 项目 | English | 简体中文 |
|---|---|---|
| 名称（30 字以内） | Askfolio | Askfolio |
| 副标题（30 字以内） | Ask your docs, then practice | 就你的文档提问，再练一练 |
| 关键词（100 字符以内，逗号分隔） | `study,notes,flashcards,quiz,pdf,documents,ai tutor,learning,revision,knowledge base,reading,exam` | `学习,笔记,闪卡,刷题,文档,PDF,AI,知识库,复习,考试,阅读,问答,读书,背书` |
| 类别 | Education（主）、Productivity（次） | 教育（主）、效率（次） |
| 隐私政策网址 | `https://<网页地址>/privacy` | 同左 |
| 支持网址 | `https://<网页地址>/support` | 同左 |

描述（English）：

> Askfolio turns your own documents into a study companion.
>
> Upload notes, a book or a spec (PDF, Word, Markdown or plain text), then:
> • Ask questions and get answers that cite the exact passages they came from.
> • Practice section by section with quick checks, explain-it-in-your-own-words questions and flashcards. Folio grades your answers and follows up on what you missed.
> • See what you've mastered in a study report, and practice the gaps it points out.
>
> Answers are included every day, with no account setup beyond signing in. If you need more, add your own API key from Anthropic, OpenAI, Google, DeepSeek, Alibaba Cloud or OpenRouter.
>
> Your libraries are private. Delete a document, or your whole account, at any time.

描述（简体中文）：

> Askfolio 把你自己的文档变成学习伙伴。
>
> 上传笔记、一本书或一份说明（PDF、Word、Markdown 或纯文本），然后：
> • 就文档提问，回答会标出出自原文的哪一段。
> • 一节一节地练：快速检查、用自己的话讲、闪卡。Folio 批改你的回答，没答到的地方会追问。
> • 在学习报告里看掌握了哪些，按报告指出的薄弱处再练一轮。
>
> 每天都有回答额度，登录就能用；不够用的话，可以填入 Anthropic、OpenAI、Google、DeepSeek、阿里云或 OpenRouter 的 API key。
>
> 你的知识库只有你自己能看。随时可以删除文档，或者注销整个账号。

**App 隐私（隐私标签）**怎么勾（都选「与用户身份关联」「用于 App 功能」，**都不用于追踪**）：

| 数据类型 | 收集吗 | 说明 |
|---|---|---|
| 联系信息 → 电话号码 | 是 | 手机号登录 |
| 联系信息 → 姓名 | 是 | 第三方登录带来的名字、自己设的昵称 |
| 联系信息 → 电子邮件 | 否 | 不存邮箱 |
| 用户内容 → 照片或视频 | 是 | 自己上传的头像 |
| 用户内容 → 其他用户内容 | 是 | 上传的文档、提问、作答 |
| 用户内容 → 音频数据 | 否 | 语音由 Apple 的语音识别转文字，我们收不到录音 |
| 标识符 → 用户 ID | 是 | 账号 id |
| 使用数据 → 产品交互 | 是 | 每天用了几次回答（免费额度） |
| 诊断 → 崩溃数据 | 是 | App 崩溃时的报告（Sentry，`apps/mobile/src/crash.ts`） |
| 诊断 → 其他诊断数据 | 是 | 服务器出错时的日志（Sentry） |
| 位置、健康、财务、通讯录、浏览记录、搜索记录、敏感信息 | 否 | |

**年龄分级问卷**：暴力、色情、赌博、医疗这类全部选「无」；没有不受限制的网页浏览、没有用户之间互相看到的内容（知识库都是私有的）、没有广告。照实答，预计是最低一档。如果问卷里有「AI 生成内容 / 聊天助手」的问题，选「有」。

**截图**（2026-11-24 做好英文一套，在 `apps/mobile/store/screenshots/en/`）：
- [x] 6.9 英寸 iPhone（1320×2868）6 张：`iphone-1-learn` … `iphone-6-library`
- [x] 13 英寸 iPad（2064×2752）6 张：`ipad-1-learn` … `ipad-6-library`
- 每张上方一句英文标语 + App 截图，底色用 App 的粉彩。顺序：学习首页 → 提问（带出处）→ 讲解题的批改 → 学习报告 → 文档页 → 书架
- 截图来自电脑上的预览（同一套界面代码，没有手机状态栏），示例知识库是英文的「Biology 101」（三份生物笔记）
- [ ] 简体中文的商店页可以先用这套英文截图；以后要中文截图，换中文示例数据按同样的方法再出一套

**审核备注**（English，审核员看）：

> Askfolio is a study tool for the user's own documents.
>
> Demo account: on the sign-in screen tap "Continue with phone", enter phone number `<ASKFOLIO_REVIEW_PHONE>`, tap "Get code" and enter `<ASKFOLIO_REVIEW_CODE>`. No SMS is sent to this number; the code is fixed for review. Sign in with Apple also works.
>
> The demo account already has a library with sample documents. Things to try: Learn tab → Continue (practice questions with grading); Ask tab → ask a question (answers cite the source passages); Me → Delete account (erases all data).
>
> Answers are generated by third-party AI models; this is disclosed in the Privacy Policy and the user is asked for consent before first use.
>
> After sign-in and the AI consent screen, a one-page "A bit about you" form appears (role and goals, optional). Tap "Skip for now" to go straight in.

### 7. 打正式包、提交审核

- [x] `eas build --platform ios --profile production`：（2026-11-29 构建版本 7，从干净的工作区打）打正式包（build 号自动加一）。2026-11-27 已传了**构建版本 2**（TestFlight 里 Ready to Submit），但它是在后端部署那批改动之前打的，只拿来在 TestFlight 里试主流程；**提交审核用构建版本 3**（后端部署、Sentry DSN 配好之后打）。2026-11-28 构建版本 3 已打好并 `eas submit` 上传。注意：EAS 打包用的是工作区里的文件，这个包带进了另一个会话**还没提交**的改动（自己的拍书页相机代替系统文档扫描插件、`expo-updates` 远程更新和 `eas.json` 的更新渠道、「请更新」整屏提示）。提交审核前要确认这些改动已经提交并过了 CI，TestFlight 里重点测拍照扫描；没做完的话等提交后再打一个包
- [x] `eas submit --platform ios`：把包传到 App Store Connect（构建版本 7，2026-11-29）。2026-12-03 构建版本 8（1.0.0，带星星和加油包）已传；`eas.json` 的 submit 里写了 `ascAppId`，可以 `eas submit --platform ios --latest --non-interactive`
- [x] **TestFlight 内测**：自己先装上用一遍（内部测试员马上能装；外部测试员要先过一次 Beta 审核，通常一两天）
- [x] **提交审核**：一般 1–3 天出结果；被拒会写明是哪一条，改完回复或重新提交。2026-11-29 已用**构建版本 7**（main 3893619：关于你、记忆页修复、Ask 输入框、相机 / 麦克风的权限说明）提交；**2026-12-01 审核通过**，停在「Pending Developer Release」，12/8 手动点 Release（上架用的就是构建版本 7；之后的改动放进 1.0.1 另外送审）。**2026-12-03 改了**：星星和加油包要跟第一版一起上，`app.json` 改回 `1.0.0`，从 main 打构建版本 8（含 App 内购买），撤回构建版本 7（Developer Reject）后在同一个 1.0.0 版本下换成构建版本 8，连同三个加油包一起送审；原来记作 1.0.1 的改动（评分弹窗等）也跟着进了 1.0.0
- [ ] **审核期间线上后端（Railway）一直在线**，平台模型的 key 和额度要够用
- [x] 发布方式：**手动发布**（2026-11-29 定）。审核通过后停在「Pending Developer Release」，**12 月 8 日（周二）**再点 Release；为什么是这天、前后要做什么，见 [`marketing.md`](marketing.md)「定下来的时间安排」

容易被拒的几条（都已经提前防了，提交前再对一遍）：

- [x] **4.8**：提供了 GitHub / Google 登录，就必须同时提供 Apple 登录。代码已有，第 4 步真机要走通
- [x] **5.1.1(v)**：能在 App 里注销账号
- [x] **5.1.2(i)**：把数据发给第三方 AI 前明确征得同意
- [x] **2.1**：审核员登不进去、后端出错、没东西可点。审核账号、示例数据、线上稳定都要备好（第 5 步）
- [x] **3.1.1**：没有在 App 里卖额度、也没有引导去网页付钱（以后要卖额度，在 iPhone 上必须走苹果内购）。让用户填自己的 API key 一般没问题
- [x] **2.3.3**：截图是 App 真实的样子，不是纯宣传图

### 国内区（以后再做，现在不做）

国内区要过备案和生成式 AI 的监管，而且我们默认的平台模型是 Claude，这在国内区是硬障碍。要做的：

- [ ] **公司主体**：生成式 AI 的备案（自己的模型）和登记（调用已备案的模型）申请人基本都要营业执照；个人主体的 App 备案也一般不允许有「用户发内容、互动」的功能。规定上没写「个人不能办」，但材料和流程（安全负责人、内容安全制度、处置承诺）都是按单位设计的。可选：一人有限公司（最稳，每年代理记账一两千元）或个体工商户（更便宜，能不能用来登记要先问当地网信办）
- [ ] **App 备案（ICP 备案）**：2024 年起在中国大陆 App Store 上架要填备案号。后端在 Railway（境外），接入方式怎么填、要不要把服务放到国内，先问阿里云备案客服
- [ ] **生成式 AI 登记**：国内版的平台模型换成已备案的国内模型（通义千问、DeepSeek 这类，服务商目录里已支持），按调用已备案模型的方式到省网信办登记。调用没在国内备案的模型（Claude）基本不可行
- [ ] **AI 生成内容标识**（2025 年 9 月起施行的标识办法）：AI 生成的回答旁边显式标注，文件里也要有隐式标识
- [ ] **个人信息保护**：中文隐私政策、用户协议；首次打开弹隐私协议，同意后才收集信息；列明收集清单
- [ ] **软件著作权**：苹果不要求，备案和合作方常会问
- [ ] 苹果开发者账号换成公司账号（或者把 App 转移过去）

各省网信办的做法不完全一样，规定也在变，真要办之前找省网信办或备案代理确认。

## 三、桌面端：发布和更新

桌面窗口里加载的是线上网页（Day 14），所以**界面和功能随网页一起更新**，桌面安装包只有「外壳」变了才需要更新（Electron 版本、登录交接、菜单这些）。

发布：

- [ ] `apps/desktop/package.json` 的 `askfolio.url` 改成线上地址
- [ ] **Mac 签名 + 公证**：用苹果开发者账号的 Developer ID 证书。不签名，Mac 会提示「无法验证开发者」，普通用户打不开；自动更新在 Mac 上也要求签名
- [ ] **Windows 签名**（可以晚一点）：代码签名证书每年几百美元；不签名能装，但会弹 SmartScreen 警告
- [ ] 安装包放在 GitHub Releases 或阿里云 OSS + CDN（用户主要在国内选 OSS，GitHub 下载慢）
- [ ] 网页上加「下载桌面版」页面，按系统给出 Mac / Windows 的安装包

更新：

- [ ] 接 electron-updater：启动时查最新版本 → 后台下载 → 提示「重启以更新」
- [ ] 兜底：桌面窗口的 User-Agent 带版本号（`AskfolioDesktop/0.1.0`），外壳太旧时网页可以显示「请下载新版」

## 四、安卓

- [ ] **先在网站上提供 APK 下载**（最简单的起步）：EAS Build 打 APK，不经过商店
- [ ] Google Play（国外用户）：一次性 25 美元注册费
- [ ] 国内商店（华为、小米、OPPO、vivo、荣耀、腾讯应用宝，要分别注册提交），一般要准备：
  - [ ] **软件著作权证书（软著）**：自己申请一两个月，代理更快
  - [ ] **App 备案**（2023 年起国内上架的 App 都要，可在阿里云的备案系统办）
  - [ ] **隐私合规**：隐私政策、用户协议、个人信息收集清单；首次打开弹隐私协议，同意后才收集信息（商店会用工具检测）
  - [ ] 确认各家对个人开发者的限制（有的类别只给企业上架）
- [ ] **生成式 AI 的备案 / 登记**：和苹果国内区一样（见上面「二」里的「国内区」），基本要公司主体，并换成国内已备案的模型

## 五、手机 App 以后的更新

2026-11-28 接好了两样东西（要从下一个正式包开始才有：**第一版就得带上**，不然装了第一版的人永远收不到热更新，也没法被提醒升级）：

**热更新（EAS Update，`expo-updates`）**：只改了 JS 代码（界面、逻辑、文案）的修复，直接推到用户手机上，不用重新过商店审核。
- 怎么推：在 `apps/mobile` 下 `eas update --channel production --message "修了什么"`。用户下次打开 App 时在后台下载，**再下一次打开**才生效（不会在用的时候突然换掉界面）
- 推给谁：`app.json` 的 `runtimeVersion` 用 `appVersion` 策略，热更新只发给**版本号相同**的 App（1.0.0 的更新只给 1.0.0）。改了原生部分就要升版本号（`app.json` 的 `version`）、重新打包，旧版本不会收到不兼容的 JS
- 什么时候**不能**用热更新：新加原生依赖、改权限、改图标 / 启动画面、改 `app.json` 的插件 → 重新打包、重新提交商店
- 苹果的规矩（审核指南 2.5.2 / 3.3.1(B)）：热更新只能修 bug、做小改动，不能借它改掉 App 的主要用途或者加审核时没有的大功能。大功能照常走审核
- 推错了：`eas update:rollback`，或者再推一个修好的版本
- 三套打包配置各有一个频道（`eas.json` 的 `channel`：development / preview / production），推到哪个频道就只到哪种包

**最低版本门槛（`GET /app/config`）**：接口改得旧版 App 用不了时，在 Railway 设 `ASKFOLIO_MIN_APP_VERSION=1.0.2`（新版的版本号），比它旧的 App 一打开就整屏提示「该更新了」，按钮带去 App Store。平时不设（接口尽量只加不删，让旧版照常用）。问不到这个接口（没网）时不拦。
- 同一个接口还给出**所有界面开关**（`features`，2026-11-28 起网页和 App 都只看它）。改开关 = 改 Railway 的环境变量，网页最多 1 分钟后跟上，App 回到前台（隔 30 分钟）或下次打开时跟上，**不用重新部署网页、不用发版**：

| 开关 | 环境变量 | 不设时 |
|---|---|---|
| 拍照上传 | `ASKFOLIO_PHOTO_UPLOAD_ENABLED` | 只在开发环境开 |
| 手机号登录 | 配了短信服务（`ASKFOLIO_SMS_PROVIDER=aliyun` 等）就开 | 开发环境用假短信，也开 |
| 分享链接 | `ASKFOLIO_SHARE_LINKS_ENABLED` | 关 |
| 语言切换（界面中文 + 回答语言） | `ASKFOLIO_ANSWER_LANGUAGE_CHOICE` | 关 |
| 学习偏好里的追问开关 | `ASKFOLIO_FOLLOW_UP_SWITCH_ENABLED` | 关 |
| 网页「更多练法」（图谱、模拟卷、编程练习） | `ASKFOLIO_MORE_WAYS_ENABLED` | 只在开发环境开 |
| 设置页「连接」（MCP） | `ASKFOLIO_MCP_ENABLED` | 只在开发环境开 |
| 公共知识库（首页一组、目录页、手机切换抽屉的浏览卡） | `ASKFOLIO_PUBLIC_LIBRARIES_ENABLED` | 只在开发环境开（先在线上用 `scripts/public_libraries/first_batch.sh` 建库，再开） |
| 额度提示里的「升级 Pro」 | `ASKFOLIO_UPGRADE_OFFER_ENABLED` | 关（订阅和 `/upgrade` 页上线后再开，见 `docs/ideas/platform/quota-notice.md`） |

Vercel 上以前的 `NEXT_PUBLIC_FEATURE_*` 都不再用了，可以删掉。

**并发和成本相关的配置（2026-11-29 起，都在 Railway 后端服务上设；不设都能正常跑）**：

| 做什么 | 环境变量 | 不设时 | 什么时候改 |
|---|---|---|---|
| 全局模型闸门：所有实例加起来同一时刻最多几个平台模型请求 | `ASKFOLIO_LLM_GATE_LIMIT` | 20（0 = 不设闸门） | 按 Gemini 付费层的限速定：每分钟请求数 ÷ 60 × 平均回答秒数，再留余量 |
| 这个实例做什么 | `ASKFOLIO_ROLE` | `all`（接请求 + 跑后台） | 日活上千、要拆成两个服务时：一个 `api`、一个 `worker`（步骤见 `docs/engineering/scale-checklist.md`「怎么拆」） |
| 共享状态放 Redis | `ASKFOLIO_REDIS_URL` | 用 MongoDB | 阶段 3：在 Railway 加一个 Redis，把地址填进来 |
| 入库的简单活用便宜一档的模型 | `ASKFOLIO_LLM_LIGHT_MODEL` | 和平台模型一样 | 先跑评测确认建议问题质量不掉 |
| 便宜一档的模型自己的闸门名额 | `ASKFOLIO_LLM_GATE_LIGHT_LIMIT` | 和 `ASKFOLIO_LLM_GATE_LIMIT` 一样 | 开了便宜模型以后，按它的限速定 |
| 闸门满了时告诉前端几秒后再试（前端自动重试一次） | `ASKFOLIO_LLM_GATE_RETRY_AFTER_SECONDS` | 4 | 一般不用改 |
| 同样的输入多久之内直接复用上一次的回答 | `ASKFOLIO_ANSWER_CACHE_SECONDS` | 86400（一天；0 = 不缓存） | 一般不用改 |

`ASKFOLIO_FAKE_LLM_SECONDS`（压测用的假模型）线上不能设，设了服务拒绝启动。

**部署 2026-11-28 的代码健康这批以后，跑一次**：Railway 后端服务的终端（`railway ssh`）→ `python -m scripts.embedding_models --backfill gemini-embedding-001`（给以前的文本块补记向量模型；线上从 Day 6 起一直是这个模型），之后再跑不带参数的看一眼，应该全是 current。

---

## 附：名词解释

更完整的来龙去脉（为什么 iPhone 要签名、三种跑 App 的方式）见 [`docs/learning/mobile/app-release.md`](../learning/mobile/app-release.md)。

**苹果这边**

- **Apple Developer Program（苹果开发者计划）**：付费会员，一年一交。只有会员才能把 App 签上名装到别人手机上、才能上架。报名付钱之后还要等苹果审核开通。
- **Team（团队）**：开发者账号在苹果那边的身份。个人报名就是只有你一个人的团队。EAS 报「no team associated」= 这个 Apple ID 名下还没有开通的团队。
- **Bundle ID**：App 的唯一名字，我们的是 `app.askfolio.mobile`。证书、描述文件、商店里的 App 都靠它对上号，定了就不改。
- **证书和描述文件**：iPhone 只运行签过名的 App。证书证明「这个包是这个团队签的」，描述文件写明「这个 App 能装在哪些手机上，或者能上架」。手工管理很麻烦，所以交给 EAS 自动生成和保管。
- **UDID**：每台 iPhone 唯一的编号。开发版只能装在登记过 UDID 的手机上，`eas device:create` 就是在登记它。
- **App Store Connect**：管上架的网站（appstoreconnect.apple.com）：建 App、填文案和截图、定价格、签协议、提交审核、看销量。和开发者后台（developer.apple.com）是两个网站，用同一个账号登录。
- **TestFlight**：苹果的内测 App。正式包传上去以后，先装到自己（或测试的人）手机上试，不用登记 UDID，没问题再提交审核。
- **审核指南的编号**（4.8、5.1.1(v) 这些）：苹果《App Store 审核指南》的条款号。被拒时苹果会写明是哪一条，照着改。
- **版本号和 build 号**：版本号（`1.0.0`）是给用户看的；build 号是同一个版本打了第几次包，每次上传都必须比上次大。`eas.json` 的 production 设了自动递增，不用手动改。
- **付费 App 协议 / 银行账户 / W-8BEN**：想收钱，苹果要先和你签协议、知道往哪打钱、知道怎么扣税。W-8BEN 是美国的税表，证明你不是美国居民，按中美税收协定少扣税。
- **小型企业计划**：一年收入不到 100 万美元的开发者，苹果的抽成从 30% 降到 15%，要单独申请。
- **DSA 交易商**：欧盟《数字服务法》要求，在欧盟卖东西的人声明自己是不是「交易商」。收费 App 算交易商，地址、电话、邮箱会公开在欧盟的 App Store 页面上。

**Expo 这边**

- **Expo**：我们手机 App 用的开发框架（基于 React Native）。相机、安全存储、Apple 登录这些原生功能都有现成的模块。
- **Expo Go**：App Store 上现成的一个 App，里面预装了常用的原生模块。扫码就能跑我们的代码，不用打包也不用苹果账号；缺点是只能用它预装的模块（我们的语音作答就用不了）。
- **开发版（development build）**：自己打的、带上我们所有原生模块的「专属 Expo Go」。装一次，之后照样连电脑上的打包服务、改代码自动刷新；加了新的原生模块才要重打。
- **EAS（Expo Application Services）**：Expo 的云服务，我们用到三样：
  - **EAS Build**：在云端替我们打包（不用装 Xcode），顺便替我们向苹果申请、保管证书和描述文件；
  - **EAS Submit**：把打好的包传到 App Store Connect；
  - **EAS Update**：上架以后只改了 JS（界面、逻辑）时，直接推送到用户手机，不用重新过审核。
- **eas-cli（命令 `eas`）**：操作 EAS 的命令行工具：`eas login` 登录、`eas init` 关联项目、`eas device:create` 登记手机、`eas build` 打包、`eas submit` 提交、`eas env:create` 存环境变量。
- **`eas init` 和 projectId**：在 Expo 上给这个项目开一个「档案」，把档案号（projectId）写进 `app.json`。之后打包记录、证书、环境变量、提交、推送更新都挂在这个档案下。只做一次，结果要提交进 git。
- **`eas.json` 的三套配置（profile）**：`development` = 开发版（装在登记过的手机上，连电脑开发）；`preview` = 内测用的正式包；`production` = 上架用的包。`eas build --profile 名字` 选用哪一套。
- **EAS 环境变量（`EXPO_PUBLIC_…`）**：打包时写进 App 的配置，比如正式包要连的线上后端地址（`EXPO_PUBLIC_API_URL`）。存在 EAS 上，按 development / preview / production 分开，打哪套包就带上哪套的值。名字以 `EXPO_PUBLIC_` 开头的会被打进 App 里、别人拆包能看到，所以只放地址这类不保密的东西。
- **Metro**：`pnpm start`（`expo start`）启动的打包服务。开发时手机从它这里下载最新的代码；正式包不连它。

**其他**

- **Sentry 和 DSN**：Sentry 收集 App 崩溃和服务器出错的报告。DSN 是 Sentry 给每个项目的一个地址，App 把崩溃报告发到这里；不配就不上报。
- **Railway / Vercel**：我们的后端部署在 Railway，网页部署在 Vercel。上架前要在它们的后台把对应的环境变量配好。
