# Reddit 养号：每天怎么攒 karma

> 2026-12-01 写。个人 Reddit 号见 [`social-accounts.md`](social-accounts.md)（第三节有 Reddit 的规则和 shadowban 说明）。
> karma 是 Reddit 的社区积分：别人给你的帖子和评论点赞就会涨。很多版块对 karma 和账号年龄有门槛，不够的话发帖会被自动删掉。

## 目标

| 时间 | 做什么 | karma 目标 |
|---|---|---|
| 第 1 周 | 每天 2–3 条有内容的评论，主要在 r/LangChain 和学习类版块 | 20 以上 |
| 第 2 周 | 继续评论；开始在 r/SideProject 评论别人的作品 | 50 以上 |
| 上架前 | 按各版块的规则发「我做了这个，想听意见」的帖子 | 100 左右 |

**这段时间一条链接都不要发**，包括 askfolio.net。

## 要加入的版块

逐个打开，点版块名字旁边的 **Join**。加入后先读右边栏的 **Rules**（规则），重点看：能不能自我推广、对账号年龄和 karma 有没有要求、有没有固定的「每周分享帖」。

| 版块 | 去那里做什么 |
|---|---|
| [r/LangChain](https://www.reddit.com/r/LangChain) | 回答 LangGraph、RAG 问题，最能发挥经验的地方 |
| [r/LocalLLaMA](https://www.reddit.com/r/LocalLLaMA) | AI 最活跃的版块之一，讨论模型和工具 |
| [r/MachineLearning](https://www.reddit.com/r/MachineLearning) | 偏学术，规则很严，先只看不说 |
| [r/SideProject](https://www.reddit.com/r/SideProject) | 独立开发者交流，以后上架能在这里发 |
| [r/indiehackers](https://www.reddit.com/r/indiehackers) | 同上 |
| [r/GetStudying](https://www.reddit.com/r/GetStudying) | 学生聊学习方法，Askfolio 的目标用户在这里 |
| [r/studytips](https://www.reddit.com/r/studytips) | 同上 |

## 每天 10 分钟

1. 进一个版块，把排序从 **Hot** 改成 **New**（最新）或 **Rising**（正在升温）
2. 找发出来不到几小时、评论还少的帖子。早到的有用回答最容易被顶上去；在已经有几百条评论的热帖里回复，没人看得到
3. 写一条具体的评论

**什么样的评论能拿到 karma**

- 回答具体的问题，带上自己的经验。例如：「我做 RAG 时也遇到过检索结果不相关。帮助最大的是向量检索之后加一步重排序（reranking），再就是把切块调小。你现在的切块是多大？」
- 在学习类版块分享真实的学习方法，比如「用自己的笔记给自己出题，比反复读有效」。这是 Askfolio 的理念，但**不提 Askfolio**
- 有一点个人经历、有一点幽默

**不要做的**

- 「Great post!」「Thanks for sharing」这类空话：没有 karma，还像机器人
- 一天在同一个版块评论十几条
- 用 AI 生成一大段回复直接贴上：Reddit 用户对这种很敏感，会被踩
- 用别的号给自己点赞、帮腔：会被当成刷票封号

## 每周检查一次：评论有没有被「隐身」

karma 少的号，评论有时会被版块的自动审核悄悄删掉：自己看得到，别人看不到。

1. 开一个无痕窗口（不登录）
2. 打开自己的主页 `reddit.com/user/<用户名>`
3. 看评论还在不在。不在的话，那个版块可能对 karma 有门槛，先去门槛低的版块（r/LangChain、r/GetStudying）多评论

**「Removed by moderator」和「Removed by Reddit」不一样**：前者是版主按版规删的，看理由改就行；后者是 Reddit 全站的反垃圾系统删的，说明**账号本身被系统怀疑**，要马上用无痕窗口看主页：显示「This account has been banned」就是被封了，去 `reddit.com/appeal` 申诉（2026-12-02 吃过亏：老号很久没用、走代理 IP、一天里在同一个版块连发几条评论，第二天整个号被封）。

## 记录

每周记一次 karma，看涨得够不够快。

| 日期 | karma | 备注 |
|---|---|---|
| 2026-12-01 | 1 | 开始 |
| 2026-12-02 | — | **账号被全站封禁**（无痕打开主页显示 This account has been banned；前一天在 r/GetStudying 的两条评论显示 Removed by Reddit）。已申诉，等结果；**期间不注册新号**（会被当成规避封禁，新号连带封） |
