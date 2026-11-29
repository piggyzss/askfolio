# 专题 · 背压、信号量和分布式锁：并发多了以后服务怎么不被拖垮

> 通用知识：限制「同一时刻有多少个在跑」、在入口挡住过载、多个实例之间互斥、隔离不可信的工作。
> 共享状态（缓存、锁、名额放在哪）的实现见 [`caching-and-redis.md`](./caching-and-redis.md)；asyncio 的基础见 [`asyncio.md`](./asyncio.md)。
> 本项目的具体做法和参数见 `docs/codemap.md`、`docs/engineering/scale-checklist.md`。

---

## 第一部分 · 并发数、吞吐量、延迟

- **并发数（concurrency）**：同一时刻正在处理中的请求有多少个
- **吞吐量（throughput）**：每秒完成多少个请求
- **延迟（latency）**：一个请求从发出到完成用多久

三者的关系叫**利特尔法则（Little's law）**：

```
  concurrency = throughput × latency
```

例：每个请求要等下游 5 秒，下游最多同时接 20 个 → 吞吐量最多 20 ÷ 5 = 每秒 4 个。来得比这快的部分，只能排队或者拒绝。

调用慢的外部服务（例如大模型，一次回答 5–20 秒）时，压力主要不在 HTTP 本身，而在「同时有多少个调用在等」。

---

## 第二部分 · 背压：在入口挡住，而不是在内部堆积

**过载**：来的请求比下游处理得快。不管它的话，所有请求一起堆在下游门口，一起等到超时，结果谁都没拿到。

**背压（backpressure）**：下游扛不住时，把压力挡在入口。两种挡法：

| 做法 | 用户看到 | 适合 |
|---|---|---|
| 排队（queueing） | 等一会儿，然后正常拿到结果 | 等得起的：后台任务、短时间的突发 |
| 快速失败（fail fast） | 立刻收到「现在人多，稍后再试」 | 有人在等、等太久不如重试的 |

实际常用两者结合：**在门口排一小会儿，排不上就快速失败。** 排队的上限要比用户的耐心和客户端的超时短。

```
  request --> [ gate: N slots ] --> slow dependency
                  |
                full: wait up to T seconds, then reject (503 busy)
```

---

## 第三部分 · 信号量

**信号量（semaphore）**：一个有 N 个名额的计数器。进去前占一个名额，出来时还一个；名额占满了，后来的要等。

**单进程**：Python 自带 `asyncio.Semaphore`。

```python
limit = asyncio.Semaphore(4)

async def one(item):
    async with limit:          # at most 4 run at the same time
        await work(item)

await asyncio.gather(*(one(x) for x in items))
```

**多个实例**：每个实例一个本地信号量，限的是「每个实例 N 个」，总数随实例数变。要限总数，名额必须放在共享的地方（数据库或 Redis），「看还有没有空位 + 占一个」必须是一个原子操作（Redis 用 Lua 脚本，数据库用带条件的原子更新）。

**流式输出要注意**：名额要跟着整个流走，流结束（写完、出错、用户断开）时才还。用户断开时整个请求正在被取消，归还名额的那次 I/O 也可能被取消，要用 shield（例如 anyio 的 `CancelScope(shield=True)`）挡住。

---

## 第四部分 · 租约：持有者崩了怎么办

进程被杀、机器重启时，来不及归还名额或释放锁。如果名额永远不过期，这个名额就永远少了一个。

**租约（lease）**：每个名额、每把锁都带到期时刻。正常情况下主动归还；没还的到期自动作废。

- 到期时间要比最长的一次正常操作长，否则还在干活时就被别人当成崩了
- 长任务可以定期**续租（heartbeat）**：每隔租期的三分之一延长一次
- 续租只能证明「进程还活着」，证明不了「工作在推进」：卡住的工作要另外有超时

---

## 第五部分 · 优先级：用子名额给重要的留位置

有人在等的请求（前台）和没人在等的任务（后台）共用同一个下游时，后台任务一多就会挤占前台。

一个简单的做法：**后台先占一个「后台名额」，再占总名额**。后台名额是总数的一部分（例如一半），所以后台再多，总数里也总有给前台的位置。后台可以排得久一点，反正没人在等。

```
  foreground:  [ total: N ]
  background:  [ background: N/2 ] --> [ total: N ]
```

**怎么让深处的代码知道「我是后台」**：一层层传参数很麻烦。Python 的 **`ContextVar`**（上下文变量）跟着当前的异步任务走：在后台循环的入口设一次，之后这个任务里、以及它用 `create_task` 派生出的子任务里，不管隔了几层函数都读得到；别的请求读到的还是默认值，互不影响。

```python
_background = ContextVar("background", default=False)

@contextmanager
def background():
    token = _background.set(True)
    try:
        yield
    finally:
        _background.reset(token)
```

---

## 第六部分 · 重试：指数退避 + 随机抖动

失败后立刻重试，常常是在下游最难受的时候再补一刀。

- **指数退避（exponential backoff）**：第 1 次等 2 秒，第 2 次 4 秒，第 3 次 8 秒……设一个上限
- **随机抖动（jitter）**：等待时间乘上一个随机系数（例如 0.5–1.5）。一批同时被挡住的请求，不会每次都同时再来抢
- 区分**可重试**（超时、限流、5xx）和**不可重试**（参数错、文件坏了）：后者重试多少次都一样，不要浪费

---

## 第七部分 · 分布式锁

**分布式锁**：多个实例之间，同一时刻只许一个做某件事。

Redis 的写法：

```
  acquire:  SET lock:job owner-id NX PX 60000     -> OK = got it, nil = someone else has it
  release:  if GET lock:job == owner-id then DEL   (as one Lua script)
```

三个要点：

1. **NX**：键不存在才写，一条命令完成「看 + 占」
2. **必须有过期时间**：持有者崩了，锁到期自动释放，不会永远锁死
3. **释放时检查是不是自己的**：A 的锁已经过期、被 B 抢到，A 这时才醒来去删，不检查就会删掉 B 的锁

数据库的写法：「`_id` 不存在，或者已经过期」时写入自己（带条件的 upsert）；两个实例同时插入同一个 `_id`，唯一索引让后到的那个失败。

**锁不是万能的**：过期时间到了而持有者其实还活着（只是很慢）时，会有两个持有者同时干活。所以被保护的操作最好本身也是幂等的。

---

## 第八部分 · 定时任务在多个实例上：扫描锁 + 每项一把锁

每个实例都有一个「每小时看一次谁该处理了」的循环。开两个实例，就会同时扫两遍、同一个人处理两次。

```
  every hour, every instance:
    try lock "sweep"  --fail--> skip this round
      |
      for each due item (a few in parallel):
          try lock "item:{id}:{date}" --fail--> skip (someone else is on it)
              run, record progress
          unlock item
    unlock sweep
```

- **扫描锁**：同一时刻只有一个实例在扫；扫完就放开，下一轮谁先到谁扫（不需要固定的「主节点」）
- **每项一把锁**：同一项不会同时被两处处理（另一个实例、用户手动触发的「刷新」都算）
- **进度记在持久的地方**：做到一半崩了，下一轮从没做完的地方接着做
- 共享状态出错（Redis 连不上）时，这里应该**跳过这一轮**（fail closed），宁可晚一点也不要重复花钱；而缓存出错时是放行（fail open）。同样是「共享状态坏了」，处理方式取决于「放行的代价」

---

## 第九部分 · 幂等

**幂等（idempotent）**：同一个操作做一次和做很多次，结果一样。

任务队列一般是「至少投递一次」：任务可能被执行不止一次，甚至两次同时在跑。让写入本身幂等最可靠：

- 按自然键覆盖（upsert），而不是「先删后插」（两份同时跑时会插出两份）
- 用唯一索引兜底：重复的那次直接冲突失败
- 记下「做完了哪几步」，重来时跳过

---

## 第十部分 · 隔离不可信的工作：线程不行，要用子进程

解析用户上传的文件（PDF、Office）时，一个畸形文件可能让解析库死循环，或者吃光内存。

| | 线程 | 子进程 |
|---|---|---|
| 超时以后 | 只能「不再等它」，Python 没法从外面停掉线程，它会一直占着 CPU 和线程池的位置 | 直接 kill，操作系统收回它的 CPU 和内存 |
| 吃光内存 | 整个服务一起被系统杀掉 | 只死子进程；还可以给它设内存上限 |
| 代价 | 几乎没有 | 每次启动一个新进程（零点几秒） |

做法：

```python
proc = await asyncio.create_subprocess_exec(
    sys.executable, "-m", "pkg.parse_child", content_type,
    stdin=PIPE, stdout=PIPE, stderr=PIPE,
)
try:
    out, err = await asyncio.wait_for(proc.communicate(data), timeout)
finally:
    if proc.returncode is None:   # timed out or cancelled: kill, don't leave it running
        proc.kill()
        await proc.wait()
```

- 子进程里用 `resource.setrlimit(resource.RLIMIT_AS, ...)` 限制内存（Linux 有效，macOS 不支持）
- 子进程只 import 解析需要的东西（不读配置、不连数据库）：启动快，也不会因为配置问题失败
- 结果用简单的格式（一行 JSON）从标准输出传回来
- 只有危险的格式才进子进程；纯文本解码不会卡，直接在当前进程做

---

## 第十一部分 · 把接口和后台任务拆成两种进程

接口和后台任务跑在同一个进程里时，一下子来几十份大文件，解析和计算会和别人的请求抢 CPU 和内存。

常见做法：**同一个镜像，两种启动方式**，用一个环境变量（例如 `ROLE=api` / `ROLE=worker`）区分。

```
  load balancer --> [ api ] [ api ]          only serve requests
                        |
                        v  enqueue
                    [ job queue ]
                        ^  claim (with lease)
                    [ worker ] [ worker ]    only run background jobs
```

- 两边各自加实例：请求多加 api，上传高峰加 worker
- 队列领任务带租约，开几个 worker 都不会重复处理
- worker 也照常回健康检查，部署平台才知道它活着
- 只有一个实例时用 `ROLE=all` 两样都做，本地开发也是这样
