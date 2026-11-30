# 每日待办

> 2026-11-30 开始。每天一节，新的一天加在最上面；做完打勾，没做完的挪到第二天并注明。
> 来源：上线清单 [`checklist.md`](checklist.md) 开头的「现在要做的」、发布日历 [`video-catalog.md`](video-catalog.md)、每日维护 [`operations.md`](operations.md)、学习笔记 [`../learning/README.md`](../learning/README.md)。
> 每天分四块：**上线和运维**（要你在后台操作的）、**发布**（社交媒体）、**开发**（Claude 做，你看）、**学习**（一个主题，约 1 小时）。

---

## 12/01（周二）

**上线和运维**

- [ ] **数据库恢复演练**（约 1 小时，Atlas 第一份快照在 11/30 升级 Flex 后约 24 小时生成）：Atlas → 集群 → Backup 看到快照 → 新建临时 M10 集群 `restore-drill` → 恢复到它（**绝不选线上那个**）→ 本地后端连上去看 `/health/ready` 和集合条数 → 记下「恢复花了多久、快照是几小时前的」→ **删掉 `restore-drill`**。步骤见 [`../engineering/fault-drills.md`](../engineering/fault-drills.md)「数据库备份恢复演练」；做的时候叫 Claude 一步步带
- [ ] **确认向量索引压缩生效**（#22 部署以后）：Atlas → Atlas Search，`child_embedding` 是 Ready；Railway 日志里 #22 部署之后没有新的 `L0211`
- [ ] **看一眼审核状态**：App Store Connect → Askfolio → 审核状态（11/29 提交）

**发布**（时间都是美国东部，北京时间 +13 小时）

- [ ] **K9 Study Advent**：12/01 19:00 ET = **北京 12/02 08:00**。按 `apps/mobile/store/publish/2026-12-01-K9/post.md` 在 TikTok、Instagram Reels、YouTube Shorts 定时发布，X 单独发一条；文案末尾带 *Askfolio is coming soon to the App Store.*
- [ ] **顺手把 12/02 的 S3 也排好**：12/02 19:00 ET = 北京 12/03 08:00，`apps/mobile/store/publish/2026-12-02-S3/post.md`
- [ ] 发出后：Reels 10 分钟内转到 Stories；头一小时回复评论（北京早上 8 点，起床后看一眼）

**开发**（Claude 做，做完你看）

- [ ] 让用户事先知道有存储上限：上传页说明、用户协议、App Store 文案（11/30 开工）
- [ ] 复习记录：每次复习的评分另存一条（11/30 开工）

**学习**（约 1 小时）：LangGraph 的运行时

- 读 [`../learning/agent/langgraph-runtime.md`](../learning/agent/langgraph-runtime.md) 第一、二部分：图的执行过程怎么推给页面（流式、`get_stream_writer`），出错了重试放在哪一层（节点级 `RetryPolicy` 和调用级重试）
- 对照代码看：`services/api/app/modules/learn/graph/adaptive.py` 的 `decide`（报进度、节点重试）、`learn/rounds/services/events.py`（进度怎么送到页面）
- 读完做文末「自测」的前两题，答不上来的问 Claude

---

## 11/30（周一）

- [x] Atlas 从免费档升级到 Flex（每天自动快照）
- [x] 存储上限上线（#19）；线上 276 个向量转成二进制，App 里提问正常
- [x] 修向量索引的判断（#22）
- [x] Sentry：网页项目 `askfolio-web` 接上、后端关键事件报警、宕机健康检查（Uptime）
- [x] Railway 月度上限：10 美元提醒、20 美元硬上限
