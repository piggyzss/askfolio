# TestFlight：自己先装、再发给朋友试用

> 2026-12-01 写。用审核通过的**构建版本 7**（和 12/8 上架的是同一个包）。TestFlight 是什么、为什么正式包要经过它，见 [`../learning/mobile/app-release.md`](../learning/mobile/app-release.md)；上架节点见 [`marketing.md`](marketing.md)。

**前提**：要登录 App Store Connect。如果开发者账号正在 Apple 的账号恢复审核中，**等恢复了再登**，中途登录可能取消恢复请求、重新计时。登录时用 Mac 的 Safari、关掉代理（直连）。

## 内部测试和外部测试

| | 内部测试 | 外部测试 |
|---|---|---|
| 给谁 | 开发者团队里的成员（最多 100 人） | 任何人：朋友、同学、潜在用户（最多 1 万人） |
| 要不要审核 | 不用，处理完马上能装 | 第一个包要过一次 **Beta 审核**（已过正式审核的包通常很快，有时几小时） |
| 怎么邀请 | 对方先被加进 App Store Connect 团队（Users and Access） | 填邮箱，或者发**公开链接** |
| 用来 | 自己装上测 | 「TestFlight 朋友群」 |

## 一、内部测试：自己先装上

**App Store Connect**（appstoreconnect.apple.com）→ **Apps → Askfolio → TestFlight**

- [ ] 左边栏 **Internal Testing** 旁的 **＋** → 建群组 `Me`
- [ ] **Testers → ＋** → 勾选自己
- [ ] **Builds → ＋** → 选**构建版本 7**
- [ ] 勾上 **Automatic Distribution**（以后传新包自动发给这个群组）

**iPhone**

- [ ] App Store 下载 **TestFlight**（苹果官方，国区也有）
- [ ] 用开发者账号登录 TestFlight，或点邀请邮件里的 **View in TestFlight**
- [ ] **Accept → Install**
- [ ] 按 [`checklist.md`](checklist.md)「真机测试清单」走一遍主流程，问题记下来

## 二、外部测试：发给朋友

**App Store Connect → TestFlight**

- [ ] 左边栏 **External Testing** 旁的 **＋** → 建群组 `Friends`
- [ ] **Builds → ＋** → 选**构建版本 7**
- [ ] 填 **Test Information**（第一次才要填）：

| 栏目 | 填 |
|---|---|
| What to Test | `Thanks for trying Askfolio! Please upload a few of your own notes (PDF, Word or Markdown), ask some questions, and try a practice round. Tell me anything that feels confusing or broken.` |
| Beta App Description | `Askfolio turns your notes into a tutor: upload documents, ask questions with cited answers, and practice with an AI agent that writes questions from your own material.` |
| Feedback Email | `hello@askfolio.net` |
| Privacy Policy URL | `https://askfolio.net/privacy` |
| Marketing URL | `https://askfolio.net` |
| 审核用的登录信息 | 和正式审核时填的测试账号一样 |

- [ ] **Submit for Review**
- [ ] 审核通过后：群组里 **Public Link → Enable**，人数上限设 **30**，复制 `testflight.apple.com/join/...` 链接

## 三、发给朋友的话

中文：

```
我做的 App「Askfolio」快上架了，想请你帮忙先试用几天 🙏
1. 先在 App Store 下载「TestFlight」
2. 点这个链接安装 Askfolio：<链接>
3. 上传几份你自己的笔记或资料，问几个问题，再做一轮练习
有任何不顺手、看不懂、出错的地方，直接告诉我就好～
12/8 正式上架那天，如果方便的话再帮我在 App Store 下载正式版、留个评分 ❤️
```

英文：

```
I'm about to launch my app, Askfolio, and would love for you to try it first 🙏
1. Install "TestFlight" from the App Store
2. Open this link to install Askfolio: <link>
3. Upload a few of your own notes, ask some questions, and try a practice round
Tell me anything that feels confusing or broken!
It goes live on the App Store on Dec 8. If you can, please download it there and leave a rating ❤️
```

## 四、之后几天

- 测试员在 TestFlight 里截图反馈，在 **App Store Connect → TestFlight → Feedback** 看
- **小问题**记进 1.0.1；**严重问题**（崩溃、丢数据、付费用不了）再评估要不要在上架前换包（换包要重新审核，会影响 12/8）
- TestFlight 里的 App 对测试员免费；**测试员不能在 TestFlight 里留 App Store 评价**，所以 12/8 请他们装正式版再评分
- TestFlight 的包 90 天后过期，上架后大家改用 App Store 的版本

## 进度

| 日期 | 做了什么 |
|---|---|
| | |
