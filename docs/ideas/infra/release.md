# 上线前清单：账号、签名、发布渠道

> 状态：清单（2026-11-18 整理）。还没排进 `architecture.md` 的计划表；代码大部分已经写好，缺的是账号、证书和线上配置。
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

## 二、苹果开发者账号

一个账号同时用于：iPhone App 上架、「通过 Apple 登录」、Mac 桌面端的签名和公证。

- [ ] 加入 Apple Developer Program：个人约 99 美元 / 年（国内 688 元），在「Apple Developer」App 里申请；公司账号要先申请邓白氏编码（D-U-N-S），周期更长，商店里显示公司名
- [ ] 后台给 `app.askfolio.mobile` 打开「Sign in with Apple」
- [ ] 后端配 `ASKFOLIO_APPLE_CLIENT_IDS=["app.askfolio.mobile"]`（验证代码 Day 15 已写好并测过，只差配置）
- [ ] 用 EAS Build 打一个我们自己的开发版 App，在真机上试 Apple 登录（Expo Go 里试不了：苹果的凭证是发给 Expo Go 的，后端会拒绝）
- [ ] TestFlight 内测 → 提交 App Store 审核
- [ ] 国内 App Store 上架同样要做 App 备案（见下面安卓部分）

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
- [ ] **生成式 AI 的备案要求要专门确认**：国内面向公众提供生成式 AI 服务有备案要求（《生成式人工智能服务管理暂行办法》），商店审核可能会问；我们调用第三方大模型，要备案什么、要不要备案，上架前查清楚

## 五、手机 App 以后的更新

- 只改了 JS 代码（界面、逻辑）：用 EAS Update 直接推到用户手机上，不用重新过商店审核
- 改了原生部分（新加原生依赖、权限、图标）：重新打包、重新提交商店
