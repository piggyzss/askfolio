# 上线前清单：账号、签名、发布渠道

> 状态：清单（2026-11-18 整理，2026-11-24 补全 App Store 部分）。还没排进 `architecture.md` 的计划表；缺的是账号、证书、线上配置，以及 App Store 上架要补的几处代码（见「二、2」）。
> 办完一项就在前面打勾。价格和政策以各平台当时的要求为准。

## 一、手机号登录（阿里云短信认证）

✅ 2026-11-18 线上验证通过（网页手机号登录收到短信并登录成功）。

代码：Day 11（`services/api/app/sms.py`），手机 App 用的令牌登录是 Day 15。

- [x] 阿里云账号实名认证，账户里有余额（短信按条扣费）
- [x] 开通「号码认证服务」时勾选**短信认证产品**（我们用的是它的 `SendSmsVerifyCode` / `CheckSmsVerifyCode`）。一键登录（号码认证产品）现在用不到，开不开都行；图形认证、融合认证不用
- [x] 记下控制台里系统赠送的**签名名称**和**模板编号**（两者必须配套用，个人开发者不用自己申请）
- [x] 建 RAM 子账号，只授号码认证服务的权限，生成 AccessKey（不用主账号的 AccessKey）
- [x] 后端（Railway）环境变量：
  - `ASKFOLIO_SMS_PROVIDER=aliyun`
  - `ASKFOLIO_ALIYUN_ACCESS_KEY_ID` / `ASKFOLIO_ALIYUN_ACCESS_KEY_SECRET`
  - `ASKFOLIO_ALIYUN_SMS_SIGN_NAME` / `ASKFOLIO_ALIYUN_SMS_TEMPLATE_CODE`
  - `ASKFOLIO_TOKEN_SECRET`（手机 App 的令牌登录；生成方法见 `services/api/.env.example`）
- [x] 网页（Vercel）环境变量：`NEXT_PUBLIC_FEATURE_PHONE=on`（不设，线上登录页不显示手机号表单）
- [x] 线上用自己的号码走一遍：网页登录、手机 App 登录

阿里云四项少配一项，后端启动就失败（`config.py` 的 `_aliyun_sms_complete`），不会带着半套配置上线。

## 二、苹果 App Store

**定下的路线（2026-11-24）：先上国外区，国内区以后再说。** App Store Connect 的「价格与销售范围」里先不勾中国大陆，其他地区照常上架。原因见下面的「国内区」。

### 1. 你要提前准备的（本人办）

- [ ] **Apple ID**：开好双重认证，名字用身份证上的真实姓名（开发者账号会核对）；本人满 18 岁
- [ ] **一台 iPhone**：在「Apple Developer」App 里报名（比网页报名顺），可能要拍身份证照片验证身份
- [ ] **付年费 99 美元（国内 688 元）**：在 App 里报名时，走的是这个 Apple ID 绑定的付款方式，国内的 Apple ID 可以用**支付宝、微信支付或银联卡**，不一定要 Visa。只有在网页上报名、或者 App 里付不了时，才需要一张能付美元的信用卡（Visa / Mastercard）
- [ ] **Expo 账号**（免费，expo.dev）：云端打包和提交用；免费版每月有打包次数限制，排队慢一点
- [ ] **联系方式**：App Store Connect 的「审核联系人」要填姓名、电话、邮箱（只给苹果看）；支持页和隐私政策上的公开邮箱现在是网页页脚那个（`apps/web/src/lib/contact.ts`），想换成专门的支持邮箱就改这一处
- [ ] **欧盟「交易商」身份**（DSA）：在欧盟上架要声明是不是交易商。个人、免费、不赚钱的 App 选「非交易商」；选交易商的话，地址和电话会公开显示
- [ ] 免费 App **不用**签付费协议，也不用填银行和税务信息（以后要收费再填）

### 2. 账号和证书

- [ ] 加入 Apple Developer Program：**先用个人账号**。商店里显示本人名字。以后注册了公司，可以把 App 转移到公司的开发者账号，现在用个人账号不会把路堵死
- [ ] 开发者后台登记 Bundle ID `app.askfolio.mobile`，打开「Sign in with Apple」
- [ ] 证书和描述文件交给 EAS 自动管理（`eas build` 时按提示登录苹果账号），不用手动建
- [ ] App Store Connect 里新建 App：名字 Askfolio、主语言（英文或简体中文）、Bundle ID、SKU（随便一个不重复的编号，比如 `askfolio-ios`）

### 3. 代码和配置

已经做好的（2026-11-24）：

- [x] **注销账号**（审核指南 5.1.1(v)）：后端 `DELETE /me`，硬删这个用户的全部数据（`services/api/app/repositories/user_data.py`）；手机「我的」最下面、网页设置页「个人资料」最下面各一个入口，二次确认后删除并退出登录
- [x] **隐私政策 / 用户协议 / 帮助与支持**：网页 `/privacy`、`/terms`、`/support`（中英文，不用登录），手机「我的」里能点开；页脚链过去
- [x] **审核账号**：后端环境变量 `ASKFOLIO_REVIEW_PHONE` + `ASKFOLIO_REVIEW_CODE`（6 位数字，不能是 000000），这个号码不发短信、填固定验证码就能登录，其他号码不受影响
- [x] **加密出口合规**：`app.json` 加了 `ITSAppUsesNonExemptEncryption: false`
- [x] **iPad**：支持，整个 App 在 iPad 上居中成一栏（最宽 640）；只竖屏、全屏（`requireFullScreen`，不参与分屏）
- [x] **打包配置**：`apps/mobile/eas.json`（development / preview / production，production 的 build 号自动递增），`app.json` 版本 `1.0.0`
- [x] 正式包没配线上地址时一打开就报错（`src/config.ts`），不会悄悄连 localhost
- [x] **第一次用 AI 前征得同意**（审核指南 5.1.2(i)，2025 年 11 月加的）：登录后先看一页说明（`app/ai-consent.tsx`：发出去什么、发给谁、用来做什么 + 隐私政策链接），点「同意并继续」才进 App；「暂不同意」退出登录。同意记在本机，发给谁变了就把 `features/consent/ai-consent.tsx` 的 `VERSION` 加一，所有人再问一次
- [x] **语言**：默认英文，系统是中文才用中文（网页、手机一样）；`app.json` 声明开发语言 `en`、支持 `en` 和 `zh-Hans`，权限说明文字有中文版（`apps/mobile/locales/zh-Hans.json`）。App Store Connect 的主语言选 English

还要做的：

- [x] **App 图标**：黄底 + 右上斜压一块天蓝 + 冲出画面的淡紫 Folio，平涂、不带星星（`apps/mobile/assets/icon.png` 1024×1024 不透明，源文件 `icon.svg`；`app.json` 的 `icon`）
- [ ] 隐私政策和同意页写的免费回答模型是 Google Gemini（2026-11-24 定：线上也用它）；以后换模型，三处一起改：`legal.ts`、`mobile.ts` 的 `aiConsent`、同意页的 `VERSION`
- [ ] 注销时撤销「通过 Apple 登录」的授权（苹果建议做）：要用开发者账号里生成的密钥调 Apple 的接口，有了开发者账号再做
- [x] **海外用户的登录页**：阿里云短信认证只支持中国大陆 +86 号码。系统地区不是中国大陆时，登录页换成「通过 Apple 登录」（黑色主按钮，安卓上换成 Google）+「通过 Google 登录」（白色，彩色 G 标志）+ 最下面一行小字「GitHub · 中国大陆手机号」（方案 L2，`app/login.tsx`）。真要支持海外号码，要换成国际短信（阿里云国际短信或 Twilio Verify），按条收费、各国规则不同，暂不做
- [ ] **邮箱登录**：苹果不要求（要求的是有了第三方登录就必须有 Apple 登录，已经有了）。iPhone 用户都有 Apple ID，暂不做；以后网页上真有人需要，再做「邮箱 + 验证码」

线上要配的（有了开发者账号以后）：

- [ ] Railway（后端）：`ASKFOLIO_APPLE_CLIENT_IDS=["app.askfolio.mobile"]`、`ASKFOLIO_REVIEW_PHONE`、`ASKFOLIO_REVIEW_CODE`
- [ ] Vercel（网页）：部署新版本，确认 `/privacy`、`/terms`、`/support` 不登录也能打开
- [ ] EAS 环境变量（production）：`eas env:create --environment production --name EXPO_PUBLIC_API_URL --value https://<Railway 的地址>`，`EXPO_PUBLIC_WEB_URL` 同理（网页线上地址）
- [ ] 用审核账号登录线上，建一个示例知识库（两三份文档，处理完成），审核员一进来就有东西可点

### 4. App Store Connect 要填的材料

文案草稿（可以直接贴，觉得哪里不对再改）：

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
> A few free answers are included every day. You can also add your own API key from Anthropic, OpenAI, Google, DeepSeek, Alibaba Cloud or OpenRouter.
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
> 每天有几次免费回答；也可以填入 Anthropic、OpenAI、Google、DeepSeek、阿里云或 OpenRouter 的 API key。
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

### 5. 提交流程

- [ ] 用 EAS Build 打开发版，真机上走通 Apple 登录（Expo Go 里试不了：苹果的凭证是发给 Expo Go 的，后端会拒绝）
- [ ] `eas build --platform ios --profile production` → `eas submit --platform ios`
- [ ] TestFlight 内测（外部测试员要先过一次 Beta 审核，通常一两天）
- [ ] 提交审核（一般 1–3 天出结果；被拒会写明是哪一条，改完回复或重新提交）
- [ ] 审核通过后选手动 / 自动 / 定时发布
- [ ] 审核期间线上后端（Railway）必须一直在线，平台模型的 key 和额度要够用

容易被拒的几条（提前防）：

- **4.8**：提供了 GitHub / Google 登录，就必须同时提供 Apple 登录。代码已有，真机要走通
- **5.1.1(v)**：账号注销。已经做了
- **5.1.2(i)**：把数据发给第三方 AI 前要明确征得同意。还没做（见上面「还要做的」）
- **2.1**：审核员登不进去或者后端出错。审核账号和线上稳定都要备好
- **3.1.1**：以后要是对免费额度以外的回答收费，在 iPhone 上必须走苹果内购，不能在 App 里引导去网页付钱。让用户填自己的 API key 一般没问题
- **2.3.3**：截图要是 App 真实的样子，不能只放宣传图

### 6. 国内区（以后再做，现在不做）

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
- [ ] **生成式 AI 的备案 / 登记**：和苹果国内区一样（见上面「二、6. 国内区」），基本要公司主体，并换成国内已备案的模型

## 五、手机 App 以后的更新

- 只改了 JS 代码（界面、逻辑）：用 EAS Update 直接推到用户手机上，不用重新过商店审核
- 改了原生部分（新加原生依赖、权限、图标）：重新打包、重新提交商店
