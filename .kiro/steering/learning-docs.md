---
inclusion: fileMatch
fileMatchPattern: ['docs/log/day*.md']
---

# 每日学习日志的开头

每篇 `docs/log/dayNN.md` 的标题下面，必须有一段引用块作为当天总览，包含「开发内容」和「学习重点」两行：

```markdown
# Day 02 · 链路 A 的前半段：上传 + 异步任务状态机

> 先读 [`docs/architecture.md`](../architecture.md)，再读这篇。
> 日期：2026-10-22 ｜ 阶段 A ｜ 加厚第 4、5 层
> 开发内容：文档上传（知识库详情页 + 4 个文档接口）、用 MongoDB 实现的任务队列 + 后台 worker、从 OpenAPI 生成前端类型
> 学习重点：理解任务队列 + 状态机
```

- **开发内容**：今天做出了什么功能，一句话，用顿号分隔几项，不写文件名。
- **学习重点**：今天最核心的一个概念，一句话。
- 两行都不能留空。
