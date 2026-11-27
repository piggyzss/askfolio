# 桌面端上线（以后做）

> 状态：⬜ 没做。2026-11-27 在 App Store Connect 新建 App 时提的：作者问桌面端要不要一起勾 macOS。定下来：**这次只勾 iOS，专心上手机版；桌面端等手机版上线稳定后，先走「官网下载 dmg」**。具体步骤在 [`docs/release/checklist.md`](../../release/checklist.md) 的「三、桌面端：发布和更新」，这里只记为什么这么选。

## 为什么新建 App 时不勾 macOS

App Store Connect 里一个 App 记录同时勾 iOS 和 macOS，意思是两个平台**共用这一个记录和同一个 Bundle ID**（`app.askfolio.mobile`）。我们的桌面端是另一套：Electron 外壳，Bundle ID `app.askfolio.desktop`，打出来是 dmg，对不上。以后真要上 Mac App Store，可以在 App 页面里再加 macOS 平台，现在不勾不耽误。

## 三条路

```
 +----------------------+   +----------------------+   +----------------------+
 | 1. iPad app on Mac   |   | 2. Website dmg       |   | 3. Mac App Store     |
 |  (Apple Silicon)     |   |  Developer ID sign   |   |  Electron + sandbox  |
 |  zero work           |   |  + notarize          |   |  separate review     |
 +----------------------+   +----------------------+   +----------------------+
       phone layout            same UI as website          most work
```

| 方式 | 怎么做 | 好处 | 代价 |
|---|---|---|---|
| ① iPad 版直接在 Mac 上跑 | 苹果芯片的 Mac 能从 Mac App Store 装 iPhone / iPad 版，默认开着（App Store Connect 的 Pricing and Availability 里能关） | 不用做任何事 | 界面是手机那一栏，大屏上不好看 |
| ② 官网放 dmg 下载（**先做这个**） | 用现在的开发者账号的 Developer ID 证书签名 → 交给苹果公证 → 放到网页上下载 | 不过 App Store 审核；窗口里加载的就是线上网页，界面和功能跟网页一起更新 | 要自己做下载页和自动更新 |
| ③ 上 Mac App Store | Electron 单独打 Mac App Store 版（沙盒、单独的描述文件），单独提审 | 用户在商店里能搜到 | 沙盒下的登录交接、文件访问都要重新试；审核也要单独过一次 |

选 ② 的理由：桌面端只是一个「外壳」，内容全是线上网页，不经过商店最省事；签名和公证用的是已经有的苹果开发者账号，不用再花钱。

## 到时候要注意

- `apps/desktop/package.json` 的 `askfolio.url` 现在还是 `http://localhost:3001`，打包前改成线上网页地址
- 第一版只上海外区，安装包放 **GitHub Releases** 就够了（清单里写的阿里云 OSS 是给国内用户的，以后上国内再说）
- 手机版上架后，看要不要在 Pricing and Availability 里关掉 ①：如果 ② 已经有了，Mac 用户看到两个版本会困惑
- Windows 签名证书每年要几百美元，可以晚一点；不签名能装，但会弹 SmartScreen 警告
