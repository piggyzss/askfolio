# 学习链路评测

> `uv run python -m eval.learn.run` 生成; 调真模型.
> 每项的含义见 eval/learn/run.py 开头.
> 本次: 27 次调用, 输入 46595 / 输出 4189 token.

## 汇总

```json
{
  "sections": {
    "heading_ok": 1.0,
    "model_ok": 1.0,
    "model_used": 1.0
  },
  "questions": {
    "parsed": 1.0,
    "grounded": 0.9,
    "seconds": 5.7
  },
  "grading": {
    "accuracy": 1.0,
    "confusion": {
      "missing": {
        "missing": 5
      },
      "right": {
        "right": 5
      },
      "wrong": {
        "wrong": 3
      }
    },
    "follow_ups": 5,
    "follow_up_leak_free": 0.8
  }
}
```

## 1. 切节

| 文档 | 字数 | 按标题 | 去掉标题后 (方法) | 模型分的节 |
|---|---|---|---|---|
| architecture.md | 4009 | 6 ✓ | 5 ✓ (model) | Askfolio 全景与 / 系统的两条核心链路 / 系统的五层架构与分层原则 / 检索链路的数据结构与两层 / 十天学习计划与骨架演进 |
| auth.md | 13095 | 9 ✓ | 8 ✓ (model) | 插曲概述与前后流程差异 / 接入 NextAuth  / 常见的注册登录原理与机制 / NextAuth 接入与 / 文件分工与首页导航设计 / 核心设计决定与安全考量 |
| day02.md | 15302 | 11 ✓ | 9 ✓ (model) | Day 02 链路 A  / 一次上传的完整生命周期与 / 数据建模与集合操作顺序 / MongoDB 索引实测 / 任务状态机的四个核心机制 / 多集合写入顺序与 wor |
| day05.md | 8682 | 10 ✓ | 6 ✓ (model) | Day 05 · 链路  / 第二部分 · 切分：Sp / 第三部分 · 存储：两个 / 第四部分 · Compo / 第五部分 · 模型切换： / 第六部分 · 上线与后续 |
| errors.md | 4256 | 5 ✓ | 6 ✓ (model) | 插曲与背景：为什么要统一 / 错误码的设计与编排规则 / 统一的错误响应格式与后端 / 前端错误码的使用与文案映 / 特殊状态处理：没有可用文 / 自测题与踩坑记录 |
| prompt.md | 9120 | 12 ✓ | 6 ✓ (model) | 一次大模型请求的组成部分 / 项目提示词的逐行解析 / 编写 Prompt 的核 / 案例分析：解决线上回答缺 / Prompt 的迭代方法 / 常见误区与自测参考 |
| rag.md | 6424 | 8 ✓ | 6 ✓ (model) | 专题介绍与 RAG 解决 / RAG 的两条全貌链路 / 链路 A：上传一份文档的 / 链路 B：提问与问答的详 / 完整流程总结与代码位置 / 排查方法、未来计划与自测 |
| sse.md | 19883 | 6 ✓ | 9 ✓ (model) | SSE 专题概述与基础概 / SSE 工作原理与线上格 / 为什么问答场景不用 Ev / 流读取与解析的具体实现 / EventSource  / 主流产品的流式传输实现调 |

## 2. 出题

| # | 题型 | 题目 | 出处在原文里 |
|---|---|---|---|
| 0 | choice | 为什么直接把所有文档塞进 prompt 的做法行不通？ | ✗ |
| 1 | explain | 为什么要把一份文档切成大小不同的两层（父块和子块）？ | ✓ |
| 2 | card | RAG 中为什么要固定使用 Embedding 模型而不让用户随意更换？ | ✓ |
| 3 | choice | 在向量检索阶段，相似度低于多少的子块会被直接丢掉？ | ✓ |
| 4 | explain | 在上下文组装阶段，为什么最初设置 3000 token 的预算会导致模型回答“文档中没有直接说明”？ | ✓ |
| 5 | card | 为什么后端原有的 `LLMNotConfiguredError` 和 `LLMUnavailable | ✓ |
| 6 | choice | 本文中 7 位错误码的组成结构是什么？ | ✓ |
| 7 | explain | 统一后的错误响应格式包含哪几个核心字段？它们分别有什么用途？ | ✓ |
| 8 | card | 为什么文案表采用 `Record<ErrorCode, ...>` 类型并在后端新增错误码后会触发前 | ✓ |
| 9 | choice | 当页面已经禁用了提问框时，为什么后端在处理请求时还要再检查一次？ | ✓ |

## 3. 批改和追问

| 用例 | 应得 | 模型 | 讲到了 / 漏了 |
|---|---|---|---|
| two-levels-right | right | right |  /  |
| two-levels-missing | missing | missing | 你提到了子块切得小，检索时找得准。 / 父块的作用及其优势 |
| ↳ 追问 | | | 那么配合子块使用的父块，在这个过程中起到了什么作用呢？ |
| two-levels-wrong | wrong | wrong |  / 为什么用子块检索而用父块阅读 |
| vectors-right | right | right |  /  |
| vectors-missing | missing | missing | 你正确指出了电脑需要算数，并用 Embedding 模型把文字变成了数字。 / 向量比较的是什么内容 |
| ↳ 追问 | | | 文字变成向量后，它们在空间里比较的是彼此的什么？ |
| compose-missing | missing | missing | 你提到了将子块换成父块且去重。 / 上下文的筛选规则以及排列编号方式 |
| ↳ 追问 | | | 选出父块并控制在总量之内后，还要对这些父块进行什么处理才能交给模型？ |
| compose-wrong | wrong | wrong |  / 子块如何转换为父块并去重，如何按分数限制总量，以及如何按原文顺序排列和编号 |
| error-code-right | right | right |  /  |
| error-code-wrong | wrong | wrong |  /  |
| error-fields-right | right | right |  /  |
| error-fields-missing | missing | missing | 你正确说明了 code 字段的用途。 / message 字段的用途和面向的对象。 |
| ↳ 追问 | | | 那么 `message` 字段又是用来做什么、面向谁的呢？ |
| pure-composer-right | right | right |  /  |
| pure-composer-missing | missing | missing | 你提到了纯函数可以不连数据库和模型进行单独测试。 / 回归评估为什么需要纯函数。 |
| ↳ 追问 | | | 这种可重复对比如何支持阶段 C 的回归评估？ |

**泄露答案的追问**：
- pure-composer-missing: 说出了 ['可重复', '回归评估']
