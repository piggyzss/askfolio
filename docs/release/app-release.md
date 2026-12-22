# iOS App 发布流程：Apple 账号、签名、EAS 构建与 TestFlight

> 用 Expo（React Native）做 iPhone App 时，从「代码写好了」到「装到手机上 / 上架」中间要走的流程。只写通用的做法；某个项目做到哪一步，记在那个项目自己的上线清单里。
> 学习重点：iPhone 只运行**签过名**的 App。苹果开发者账号负责「你是谁、能签名」，Expo / EAS 负责「替你打包、替你管证书」，两个账号互不依赖。

---

## 一、先认识这些名词

- **Apple ID**：普通的苹果账号（登录 iCloud、App Store 用的那个）。开发者账号建立在它上面。
- **Apple Developer Program（苹果开发者计划）**：付费会员，每年一次。只有会员能把 App 装到别人手机上、能上架。报名后要审核。
- **Team（团队）/ Team ID**：开发者账号在苹果那边的身份。个人报名就是只有你一个人的团队。签名、证书都挂在团队下面。
- **Bundle ID**：App 的唯一名字，倒写的域名形式，例如 `com.example.myapp`。证书、描述文件、App Store 上的 App 都靠它对应起来，定了以后基本不改。
- **证书（Certificate）**：证明「这个包是这个团队签的」的数字证书，私钥只在打包的机器（或 EAS）手里。
- **描述文件（Provisioning Profile）**：把「哪个团队的证书」「哪个 Bundle ID」「能装在哪些手机上（或者能上架）」绑在一起的一张许可。手机安装时会核对它。
- **UDID**：每台 iPhone 唯一的设备编号。测试用的包只能装在登记过 UDID 的手机上。
- **App Store Connect**：管理上架的网站：填 App 名字、截图、价格，提交审核，看销量。
- **TestFlight**：苹果的内测工具。包传上 App Store Connect 后，可以先发给测试的人装，不用登记 UDID。
- **Expo**：一套做 React Native App 的工具，大部分原生功能（相机、安全存储、登录）都包好了模块。
- **Expo Go**：App Store 上一个现成的 App，里面预装了 Expo 常用的原生模块。用它扫码就能跑你的 JS 代码，不用自己打包。
- **开发版（development build）**：自己打的一个「带上你项目所有原生模块的 Expo Go」。装一次，之后和 Expo Go 一样连电脑上的打包服务、改代码自动刷新。
- **EAS（Expo Application Services）**：Expo 的云服务：EAS Build（云端打包）、EAS Submit（提交到商店）、EAS Update（只改 JS 时直接推送到用户手机）。
- **eas-cli**：EAS 的命令行工具，命令是 `eas`。
- **projectId**：项目在 EAS 上的编号，`eas init` 时生成并写进 `app.json`。
- **Metro**：React Native 的打包服务（`expo start` 启动的就是它），把 JS 代码打成手机能下载的包。

---

## 二、全景：从代码到手机

```
 +-------------------+     +-------------------+
 |  Apple Developer  |     |   Expo account    |
 |  (paid, reviewed) |     |   (free)          |
 +---------+---------+     +---------+---------+
           |                         |
           |  team, certificates     |  eas login / eas init
           v                         v
        +-------------------------------------+
        |   EAS Build (cloud)                 |
        |   signs + builds the .ipa           |
        +------------------+------------------+
                           |
          +----------------+-----------------+
          v                                  v
 +-------------------+              +-------------------+
 | development build |              |  production build |
 | registered phones |              |  App Store /      |
 | + Metro on laptop |              |  TestFlight       |
 +-------------------+              +-------------------+
```

- 左上：苹果开发者账号决定「能不能签名」。没开通，打不出能装到 iPhone 上的包。
- 右上：Expo 账号决定「项目和打包记录、证书存在哪」。免费，随时能注册。
- 中间：EAS 在云端打包，顺便替你向苹果申请证书和描述文件。
- 下面两条路：开发版装在登记过的手机上，连电脑上的 Metro 开发；正式包传到 App Store Connect，走 TestFlight 或上架。

两个账号**互不依赖**：苹果还在审核时，Expo 账号、`eas init`、安卓打包都可以先做。

---

## 三、苹果开发者账号

### 1. 报名前准备

- 一个开了**双重认证**的 Apple ID，名字和身份证一致（苹果会核对），本人满 18 岁。
- 一台 iPhone：在「Apple Developer」App 里报名，比在网页上顺；可能要拍身份证照片验证身份。

### 2. 费用

- 官方价格是**每年 99 美元**。很多地区按当地货币标价，所以看到的数字不一定是 99：中国大陆是 688 元，欧元区是 98.99 欧元这一类的数。
- 在 App 里报名时，用的是这个 Apple ID 绑定的付款方式：国内的 Apple ID 可以用支付宝、微信支付或银联卡，不一定要 Visa。只有在网页上报名、或者 App 里付不了时，才需要能付美元的信用卡。
- 非营利组织、有资质的教育机构和政府机构可以申请免年费。

### 3. 怎么知道开通了

- 付完钱不等于开通，要等苹果审核（一般一两天，有时更久）。
- 开通的标志：苹果发来「Welcome to the Apple Developer Program」邮件；登录 developer.apple.com/account 能看到 Membership（会员）信息。
- 没开通时用 EAS 打 iOS 包，会报 `You have no team associated with your Apple account`（这个 Apple ID 名下没有开发者团队）。另一种可能是登录的 Apple ID 不是报名用的那个。

---

## 四、为什么 iPhone 上要「签名」

iPhone 不让来路不明的程序运行：每个 App 都必须带着苹果认可的签名，而且这个签名要允许它装在**这台**手机上。安装时，手机核对三件事：

1. 证书：这个包确实是某个开发者团队签的；
2. 描述文件：这个团队允许这个 Bundle ID 的 App，装在这些 UDID 的手机上（或者从 App Store 装）；
3. 手机自己的 UDID 在不在名单里。

所以：

- **Expo Go 不用你签名**：它是 Expo 公司签好、从 App Store 装的；你的代码只是它下载来跑的 JS。
- **开发版、内测包要签名**：要开发者账号，还要先登记测试手机的 UDID（`eas device:create`）。换新手机要重新登记、再打一次包。
- **上架的包**：走 App Store，用户手机都能装，不用登记 UDID。

证书和描述文件手工管理很繁琐（过期、吊销、换电脑丢私钥）。EAS 打包时可以替你生成、存在 Expo 的服务器上，下次打包直接复用，换电脑也不丢。

---

## 五、三种跑 App 的方式

| | Expo Go | 开发版 | 正式包（preview / production） |
|---|---|---|---|
| 要什么 | 手机装 Expo Go | 苹果开发者账号 + 登记手机 + 打一次包 | 苹果开发者账号 + 打包 |
| 代码从哪来 | 电脑上的 Metro，改了自动刷新 | 电脑上的 Metro，改了自动刷新 | 打进包里的，改了要重新打（或用 EAS Update 推送） |
| 能用哪些原生模块 | 只有 Expo Go 预装的那些 | 项目装了的全部 | 项目装了的全部 |
| 用来做什么 | 刚开始、只改界面和逻辑 | 日常开发，测原生功能 | 给别人装、上架 |

**什么时候必须重新打开发版**：只改 JS（界面、逻辑）不用；加了新的原生模块要。原生模块 = 有 iOS / 安卓原生代码的包（相机、语音识别、Apple 登录……），表现是在 `app.json` 的 `plugins` 里加了一项，或者装的包说明里写着「需要 development build」。

加了原生模块、手机上的开发版还是旧的时，一用到这个模块就报错（找不到原生模块）。稳妥的写法是先检查模块在不在（`requireOptionalNativeModule`），不在就提示用户更新 App，而不是让整个 App 崩掉。

### 原理：开发版和正式包为什么不一样、为什么正式包要经过 TestFlight

常见的困惑：手机上已经装了开发版，为什么测正式包还要再用 TestFlight 装一次？下面分四步讲。

**1. App 由两层组成：原生外壳 + JS 代码**

```
 +------------------------------------------+
 | Native shell (Swift / ObjC, compiled)    |  camera, Apple sign-in,
 |  - runs JS engine                        |  share extension...
 |  +------------------------------------+  |
 |  | JS bundle (our TS/React code)      |  |  screens, logic, API calls
 |  +------------------------------------+  |
 +------------------------------------------+
```

- **原生外壳**：要编译（`eas build` 做的就是这件事），原生能力（相机、Apple 登录、分享扩展）都在这一层。装到手机上以后就固定了，改它只能重新打包。
- **JS 代码**：我们写的界面和逻辑，跑在外壳里的 JS 引擎上。

开发版和正式包的区别，就在 **JS 代码从哪来**：

```
 development build                         production build
 +-------------+   load JS over Wi-Fi      +--------------------+
 | shell       | <---------- Metro (Mac)   | shell + JS bundle  |
 | (no JS)     |   save file -> refresh    | (packed inside)    |
 +-------------+                           +--------------------+
 API_URL = laptop backend                  API_URL = production backend
```

- 开发版：外壳里没有我们的代码，每次打开去电脑上的 Metro 拉最新的 JS，所以改了代码保存就刷新；离开电脑就用不了。连的一般是电脑上的本地后端，数据也在本地。
- 正式包：打包时把 JS 编译好放进 App，`EXPO_PUBLIC_…` 这类配置（比如线上后端地址）也在这时写死进去，所以不依赖电脑，连的是线上后端。

**2. 能装到哪里，由描述文件决定**

第四节说过，iPhone 只运行签过名的 App，描述文件写明「能装在哪」。它有两种，正好对应这两个版本：

```
 Development / ad hoc profile             App Store profile
 +--------------------------------+      +--------------------------------+
 | bundle id                      |      | bundle id                      |
 | allowed devices: [UDIDs]       |      | allowed devices: none listed   |
 | -> install directly            |      | -> only via App Store /        |
 |    (link / QR from expo.dev)   |      |    TestFlight (Apple re-signs) |
 +--------------------------------+      +--------------------------------+
```

- 开发用的描述文件里列着登记过的手机编号（`eas device:create` 就是往这个名单里加），所以能用链接直接装，但只能装在名单里的手机上（每年最多 100 台）。
- 上架用的描述文件不列手机，规定**只能经过苹果分发**：包传上去，苹果检查、重新签名后，通过 App Store 或 TestFlight 发到手机上。所以正式包没法用链接直接装。

**3. TestFlight 是「还没上架的 App Store」**

```
 eas build ──> .ipa ──eas submit──> App Store Connect ──> Apple processing
                                                              |
                                  +---------------------------+---------------+
                                  v                                           v
                         TestFlight (testers)                    App Store (everyone,
                         before review / quick                   after review)
```

TestFlight 和 App Store 发的是**同一个包、同一套签名**，只是给的人不同：TestFlight 只给指定的测试员（内部测试员不用等审核，处理完就能装），App Store 给所有人（要先过审核）。所以用 TestFlight 装到的，就是审核员和用户会拿到的那个包。要在线上环境准备数据、在真实条件下走一遍流程，就得用它。

**4. 为什么两个不能同时装**

iPhone 按 **Bundle ID** 认 App。开发版和正式包的 Bundle ID 一样，手机就当成同一个 App 的两个版本，后装的替换先装的。切回开发时，从 expo.dev 项目的 Builds 里找到开发版重新安装就行，不用重新打包。

想两个并存，可以给开发版单独一个 Bundle ID（比如 `<原来的 Bundle ID>.dev`）。代价是 Apple 登录、分享扩展、App Group 这些和 Bundle ID 绑定的能力都要再配一套。

---

## 六、Expo / EAS：iOS 构建、上传与 TestFlight

这一节是 Askfolio 日常发布 iOS 测试包时的操作手册。以下 EAS 命令均在仓库的 `apps/mobile` 目录执行；以后改完代码，需要把新版本发到 TestFlight，直接看本节即可。

### 1. 一次性准备

先进入 Expo App 目录，再执行：

```bash
cd apps/mobile
```

以下命令均以当前目录为 `apps/mobile` 为前提。

```bash
# 安装命令行工具（也可以一直使用 npx eas-cli@latest）
npm install -g eas-cli

# 登录 Expo 账号
eas login
eas whoami

# 关联 EAS 项目（只做一次；已有 projectId 不要重复 init）
eas init
```

- `eas login` 登录的是 **Expo 账号**，不是 Apple Account。
- iOS 云端构建还需要有效的 Apple Developer Program 会员和签名凭证。
- Askfolio 的 EAS 项目已经配置了 `projectId`，通常不需要再次执行 `eas init`。
- 项目配置位于 `apps/mobile/app.json` 和 `apps/mobile/eas.json`。从仓库根目录运行命令时，EAS 会根据项目配置识别 Expo App。

### 2. 首次构建或日常构建

Askfolio 的生产构建配置是 `production`：

```bash
npx eas-cli@latest build --platform ios --profile production
```

构建过程中：
1. 如果 EAS 需要 Apple 凭证，会引导登录 Apple Account、完成双重认证，并配置证书和 Provisioning Profile。
2. Askfolio 包含主 App 和 Save to Askfolio Share Extension 两个 iOS Target；首次配置签名时，两个 Target 都需要各自的 Provisioning Profile。
3. 构建成功后，EAS 会提供 Build 页面和构建产物信息。**Build 成功只代表 IPA 已构建，不代表已经上传到 TestFlight。**

### 3. 上传到 App Store Connect

构建成功后，在仓库根目录执行：

```bash
# 交互式选择要上传的构建
npx eas-cli@latest submit --platform ios

# 或直接提交最近一次成功构建
npx eas-cli@latest submit --platform ios --latest
```

- 首次提交时，按提示配置 App Store Connect API Key 等提交凭证。
- Askfolio 的 `eas.json` 已配置 App Store Connect App ID（`ascAppId`）。
- Submit 负责把构建包上传到 App Store Connect；它不会自动发布到 App Store，也不等于 TestFlight 已经可以安装。

### 4. 等待 Apple 处理并添加测试人员

打开 [App Store Connect](https://appstoreconnect.apple.com/)：

1. **Apps → Askfolio → TestFlight → iOS Builds**。
2. 在 Build Uploads 中查看上传状态。上传成功后，Apple 还需要处理构建包；处理完成后才会出现在可测试构建列表中。
3. 进入 **Internal Testing**，创建或选择测试组，把自己的 App Store Connect 团队成员账号添加为测试员。
4. 在测试组的 **Builds** 中添加刚处理完成的构建。
5. iPhone 安装 Apple 官方 **TestFlight** App，接受邀请，然后在 TestFlight 中安装 Askfolio。

内部测试面向 App Store Connect 团队成员，最多 100 人，通常不需要 Beta App Review。要邀请团队外的朋友，使用 **External Testing**：添加测试员邮箱或启用公开链接；首次外部测试构建通常需要通过 Beta App Review。

更详细的内部 / 外部测试组配置、测试信息和邀请文案，见同目录的 [TestFlight 操作说明](testflight.md)。

### 5. 后续更新版本

以后每次修改代码并准备发布新测试包，按下面两步执行：

```bash
# 1. 构建新版本
npx eas-cli@latest build --platform ios --profile production

# 2. 上传最新构建
npx eas-cli@latest submit --platform ios --latest
```

上传处理完成后，在 App Store Connect 的 TestFlight 页面把新 Build 分配给测试组。开启 Automatic Distribution 的测试组可以自动获得符合条件的新构建。

**每次更新都要区分两个版本字段：**

| 字段 | Expo / iOS 对应配置 | 作用 | 更新规则 |
|---|---|---|---|
| App Version | `apps/mobile/app.json` 的 `expo.version` / `CFBundleShortVersionString` | 用户看到的版本号，例如 `1.0.1` | 新版本发布时递增 |
| Build Number | iOS `CFBundleVersion` | 同一 App Version 下区分每次构建 | 每次上传新构建都必须递增 |

Askfolio 当前 `apps/mobile/eas.json` 使用 `appVersionSource: "remote"`，生产 profile 配置了 `autoIncrement: true`。因此 Build Number 由 EAS 远程管理并自动递增；不要为了递增 Build Number 手动改 `app.json` 的版本号。

当 App Store Connect 已经关闭某个版本号对应的 Pre-Release Train 时，单纯增加 Build Number 不够，必须提高 `expo.version`。例如当前版本为 `1.0.0`，新版本应改为：

```json
{
  "expo": {
    "version": "1.0.1"
  }
}
```

修改后再执行上面的构建和上传命令。

### 6. 常见上传错误

**90062 + 90186：版本号对应的 Train 已关闭**

典型提示：

- `CFBundleShortVersionString [1.0.0] ... must contain a higher version than ... [1.0.0]`
- `Invalid Pre-Release Train. The train version '1.0.0' is closed for new build submissions.`

原因：App Store Connect 已关闭 `1.0.0` 这个版本的提交通道。即使 Build Number 从 14 增加到 15，也不能继续向已关闭的 `1.0.0` Train 上传。

处理方式：
1. 把 `apps/mobile/app.json` 的 `expo.version` 从 `1.0.0` 提高到 `1.0.1`。
2. 重新执行生产构建。
3. 再执行 `eas submit --platform ios --latest`。
4. 等待 App Store Connect 处理新版本构建。

其他常见问题：
- **Build 成功但 TestFlight 没有构建**：确认是否执行了 `eas submit`；再检查 App Store Connect 的 Build Uploads 和处理状态。
- **上传成功但暂时不能测试**：等待 Apple Processing 完成，再把构建添加到 Internal / External Testing 测试组。
- **Bundle ID 不匹配**：检查 `apps/mobile/app.json` 的 `ios.bundleIdentifier` 是否与 App Store Connect 中的 App 一致；不要随意更改已发布 App 的 Bundle ID。

### 7. 开发版（仅日常开发需要）

如果需要连接电脑上的 Metro、实时调试 JS，才需要单独构建 development build：

```bash
eas device:create
eas build --profile development --platform ios
```

登记设备是为了安装 development / ad hoc 包；TestFlight 的 production 包不需要逐台登记 UDID。

---

## 七、打包时登录苹果账号

`eas build` 第一次打 iOS 包，会让你登录苹果账号，好替你生成证书和描述文件：

1. **Apple ID 和密码**：密码只用来和苹果验证，存在本机的「钥匙串」里，不会传到 EAS 的服务器。
2. **双重认证**，问验证码从哪里收：
   - `device`：验证码应该弹到登录了同一个 Apple ID 的 iPhone / iPad / Mac 上。**命令行登录时常常不弹**。这时自己生成一个：iPhone「设置 → 最上面你的名字 → 登录与安全 → 获取验证码」，Mac「系统设置 → 你的名字 → 登录与安全 → 获取验证码」，几分钟内填进去。
   - `sms`：发短信到 Apple ID 绑定的手机号，比较稳。
   - 报 `Invalid code`：填了旧的码（每重新选一次都会换一个新码），或者过期了。重新选一次，填最新的。
3. **选团队**：选你的开发者团队。问要不要生成证书、描述文件，都选 Yes，交给 EAS 管理。

---

## 八、本机编译（不用 EAS）

也可以不用云端，在自己的 Mac 上编译安装：`npx expo run:ios --device`（手机用数据线连 Mac）。

- 要装**完整的 Xcode**（App Store 下载，十几 GB）。只装「命令行工具」不够，会报 `xcodebuild requires Xcode, but active developer directory … is a command line tools instance`。装好后用 `sudo xcode-select -s /Applications/Xcode.app` 让命令行用它，`xcodebuild -version` 能打出版本号就对了。
- 签名同样要开发者团队。免费的个人团队能签一些简单的 App，但用了「通过 Apple 登录」这类能力的 App 签不了，7 天后也会失效。
- 会在项目里生成 `ios/` 原生工程。用 Expo 时一般不提交它（放进 `.gitignore`），配置只改 `app.json`，下次重新生成。

云端和本机怎么选：没有 Xcode、不想管证书，用 EAS；经常改原生代码、要离线调试，用本机。

---

## 九、换一台电脑要重做什么

- 代码、`app.json`（包括 projectId）、`eas.json`：都在 git 里，不用管。
- `eas login`：重新登录 Expo 账号。
- 苹果账号：下次打包时重新登录一次（密码在旧电脑的钥匙串里，不会跟过来）。
- 证书、描述文件：交给 EAS 管理的话在 Expo 服务器上，不用迁移；本机手工管理的话要从旧电脑导出证书私钥（这是 EAS 省掉的麻烦）。
- 手机上的开发版：不用重装，连新电脑的 Metro 就行（手机和电脑同一个 Wi-Fi）。

---

## 十、常见报错

- `command not found: eas`：没装 eas-cli（`npm install -g eas-cli`）。
- `You have no team associated with your Apple account`：这个 Apple ID 还没有开通的开发者账号（审核中），或者登录的不是报名用的那个 Apple ID。
- 双重认证 `device` 选了没收到验证码：在设备的「登录与安全」里自己生成，或改选 `sms`。
- `Invalid code`：验证码旧了或过期了，重新选一次，填最新的。
- `xcodebuild requires Xcode`：只有命令行工具，没装完整的 Xcode（只有本机编译才需要）。
- 手机上看不到刚写的界面：还在跑旧的 JS。在 `expo start` 的终端里按 `r` 重新加载；装的是打包好、不连电脑的版本，就要重新打包或推送更新。
- 新功能一用就报「找不到原生模块」：加了原生模块，但手机上的开发版是之前打的，重新打一次开发版。
