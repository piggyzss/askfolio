# 压测

回答两个问题：**一个实例能同时扛多少个提问**，以及**模型那边扛不住时，用户看到什么**。

模型换成假的（`ASKFOLIO_FAKE_LLM_SECONDS`，只许在开发环境设）：每次回答花 N 秒、一段一段地吐字，不联网、不花钱。
真模型压测既花钱，又会先撞上服务商的限速，测出来的是服务商的上限，不是我们自己的。

## 怎么跑

```bash
cd services/api
# 0. 压测服务器: 单独的库, 不碰开发数据; 额度和全平台上限都调高 (不然测的是额度, 不是并发)
srv() { env -u ASKFOLIO_EMBEDDING_API_KEY -u ASKFOLIO_LLM_API_KEY \
  ASKFOLIO_ENVIRONMENT=development ASKFOLIO_DB_NAME=askfolio_load \
  ASKFOLIO_FAKE_LLM_SECONDS=$1 ASKFOLIO_LLM_GATE_LIMIT=$2 \
  ASKFOLIO_FREE_TURNS_PER_DAY=100000 ASKFOLIO_FREE_TURNS_PER_DAY_WEB=100000 \
  ASKFOLIO_PLATFORM_DAILY_TURN_CAP=10000000 ASKFOLIO_PLATFORM_DAILY_TOKEN_BUDGET=100000000000 \
  ASKFOLIO_ASK_AGENT=off ASKFOLIO_SMS_PROVIDER=fake \
  uv run uvicorn app.main:app --port 8012 --log-level warning; }

srv 0.05 20      # 1. 很快的假模型: 准备阶段 (文档入库也要调模型出建议问题)
uv run python -m loadtest.ask_load --phase setup --users 200
# 停掉, 换成 5 秒的假模型
srv 5 20         # 2. 闸门 20 个名额
uv run python -m loadtest.ask_load --phase load --waves 10,25,50,100,200
srv 5 0          # 3. 关掉闸门: 看我们自己的进程本身能扛多少
uv run python -m loadtest.ask_load --phase load --waves 50,100,200
```

注意：密钥变量要 `env -u` 去掉，不能设成空字符串。设成 `ASKFOLIO_EMBEDDING_API_KEY=` 会被当成「有 key，内容是空的」，文档全部处理失败。

## 结果（2026-11-29，本机 Apple M5 Max，单个 uvicorn 进程，本地 MongoDB，假模型每次 5 秒）

**关掉闸门：我们自己的进程**

| 同时提问 | 成功 | 首字 p50 | 首字 p95 | 写完 p50 |
|---:|---:|---:|---:|---:|
| 50 | 50 | 330ms | 340ms | 5.3s |
| 100 | 100 | 533ms | 588ms | 5.4s |
| 200 | 200 | 1539ms | 1794ms | 6.4s |

- 200 个流同时在写，一个都没失败；但首字从 0.3 秒涨到 1.5 秒。涨的这部分是每个请求开头的固定开销（查权限、扣额度、占名额、检索），在同一个进程里排队
- 所以**一个实例舒服的范围大约是同时 100 个回答**。按 `docs/engineering/scale-checklist.md` 开头的估算（同时在等模型的约占在线人数的 25%），大约是同时在线 400 人、日活 4000 人左右。再多就开第二个实例（`ASKFOLIO_ROLE=api`，多开几个）
- 线上的机器比本机慢、数据库在网络另一头，实际数字会小一些：上线后用同样的脚本对着预发环境再测一次

**闸门 20 个名额：模型扛不住时**

| 同时提问 | 成功 | 被挡回（503「人多，稍后再试」） | 首字 p50 | 首字 p95 |
|---:|---:|---:|---:|---:|
| 10 | 10 | 0 | 288ms | 296ms |
| 25 | 25 | 0 | 297ms | 6.5s |
| 50 | 40 | 10 | 5.4s | 5.9s |
| 100 | 40 | 60 | 5.4s | 5.5s |
| 200 | 45 | 155 | 5.4s | 10.5s |

- 20 个名额、每个回答 5 秒 = 每秒 4 个回答。门口最多排 8 秒（`llm_gate_wait_seconds`），所以一波里能成功的大约是「先进去的 20 个 + 8 秒内轮到的 20 个」= 40 个左右
- 其余的在 8 秒时直接收到「人多，稍后再试」：**没有一个请求是慢慢等到超时的**，服务也没有被拖垮。这就是闸门要的效果（背压）
- 线上的闸门数应该按模型服务商给的限速定（每分钟请求数 ÷ 60 × 平均回答秒数，再留余量），不是越大越好
