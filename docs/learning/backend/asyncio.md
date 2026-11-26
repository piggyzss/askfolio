# 专题 · Python asyncio：协程、Task 和事件循环

> 通用知识：Python 异步编程的基本机制，重点是 `asyncio.create_task`。
> 本项目怎么用（lifespan 启动 worker、心跳续租）只在「本项目的例子」里简单提，细节见 [`docs/log/day06.md`](../../log/day06.md) 第六部分。
> 事件循环处理一次请求的流程，见 [`base.md`](./base.md) 开头。

---

## 第一部分 · 这是哪一层的知识

- **通用概念（后端 / 编程）**：事件循环、协程、并发、非阻塞 I/O。不属于某一门语言，Node.js、Go、Rust 里都有对应的东西。
- **Python 的具体实现**：`async` / `await` 语法和标准库 `asyncio`（`create_task`、`gather`、`wait`、`sleep`、`to_thread`……）。本文讲的是这一层。
- **FastAPI**：跑在 asyncio 之上。`async def` 写的路由由事件循环调度，lifespan 也是一个协程。FastAPI 没有发明这套机制，只是用了它。

学习顺序：先懂事件循环和协程的概念，再看 asyncio 的用法，最后看框架怎么用它。

---

## 第二部分 · 协程和 Task

**协程（coroutine）**：调用一个 `async def` 函数得到的对象。

```python
async def fetch(): ...

c = fetch()     # 只是得到一个协程对象，函数体一行都还没执行
```

协程只是「一段待执行的工作」。不 `await` 它，也不交给事件循环，它就什么都不做。

**Task**：交给事件循环去调度的协程。

```python
t = asyncio.create_task(fetch())   # 交给事件循环安排执行，这一行立刻返回
```

`create_task` 的意思是：「这段工作你帮我安排着跑，我不等它，我接着往下走」。返回的 Task 对象是这项工作的把手，之后可以：

- `await t`：等它结束，拿到返回值（它抛的异常也会在这里抛出来）
- `t.done()`：看它结束了没有
- `t.cancel()`：取消它（它会在下一个 `await` 处收到 `CancelledError`）

**`await` 和 `create_task` 的区别**

```python
await fetch()                       # 现在就执行，等它做完，才走下一行
t = asyncio.create_task(fetch())    # 安排它在后台执行，马上走下一行
```

想「同时」做两件事，就要用 `create_task`（或 `gather` 等）。连续写两个 `await`，它们是一个接一个执行的。

---

## 第三部分 · 事件循环怎么同时跑好几个 Task

只有**一个线程**。事件循环**轮流**执行各个 Task：

- 一个 Task 跑到 `await`（等数据库、等网络、`sleep`）时，主动把控制权让出来，事件循环就去跑别的 Task；
- 它等的东西好了，再切回来，从 `await` 那一行接着跑。

所以多个 Task 是**交替推进**，不是真的同时在算。这对「大部分时间在等 I/O」的程序（Web 服务、调用模型 API）很划算：等待的时间被用来处理别的事。

**两个推论**

1. **只有 `await` 的地方才会切换。** 一段不含 `await` 的代码会一口气跑完，中间不会被打断。
2. **CPU 密集的代码会卡住所有人。** 比如解析一个大 PDF 要算 5 秒，这 5 秒里没有 `await`，事件循环上的其他 Task（包括所有 API 请求）都得等着。解决办法是把它放到线程里：`await asyncio.to_thread(parse, data)`，或者放到独立的进程里。

---

## 第四部分 · 常见用法

**同时做几件事，等它们全部完成**

```python
a, b = await asyncio.gather(fetch_a(), fetch_b())
```

**一边干活，一边定期做别的事**

```python
task = asyncio.create_task(work())
while True:
    done, _ = await asyncio.wait({task}, timeout=20)   # 最多等 20 秒
    if done:
        return task.result()       # 做完了：拿结果（work 抛的异常也在这里抛出）
    do_something_periodic()        # 20 秒到了还没做完：先去做点别的，再回来等
```

`asyncio.wait` 带 `timeout` 时，超时**不会**取消 `task`，只是把控制权还给你。这是实现「心跳」「进度汇报」「定期检查」的常用写法。

**给一段工作设总时长上限**

```python
async with asyncio.timeout(600):   # Python 3.11+；超时抛 TimeoutError，并取消里面的工作
    await work()
```

**在后台一直运行（不等它结束）**

```python
task = asyncio.create_task(loop_forever())
...
task.cancel()            # 关闭时取消
try:
    await task           # 等它真正停下来
except asyncio.CancelledError:
    pass
```

---

## 第五部分 · 容易踩的坑

- **忘了 `await`**：写成 `fetch()` 而不是 `await fetch()`，函数体根本不会执行，只会得到一个警告「coroutine was never awaited」。
- **Task 没人持有**：`create_task` 返回的 Task 要保存下来（赋给变量或放进集合）。事件循环只持有弱引用，没人持有的 Task 可能在运行到一半时被垃圾回收。
- **Task 里的异常没人看**：Task 抛了异常，如果始终没有人 `await` 它或读取结果，异常只会在它被回收时打印一条日志，很容易漏掉。后台长期运行的循环要自己 `try/except` 并记日志。
- **`CancelledError` 不要随手吞掉**：它继承自 `BaseException`，不是 `Exception`，所以 `except Exception` 接不住它，这是故意的：取消应该一路传上去，让任务真正停下。
- **在协程里调用同步的阻塞函数**：`time.sleep(5)`、`requests.get(...)`、同步数据库驱动，都会卡住整个事件循环。要用对应的异步版本（`asyncio.sleep`、`httpx.AsyncClient`、异步驱动），或者放进 `to_thread`。

---

## 本项目的例子

两处 `create_task`，目的都是「让一段工作在后台跑，自己不被它卡住」：

- **lifespan 启动后台 worker**：`run_forever` 永远不会结束，直接 `await` 它的话，启动就卡在这里，应用永远收不了请求。用 `create_task` 交给事件循环，应用正常接请求，worker 在每次 `await` 的间隙里运行。关闭时 `cancel()` 再 `await`。
- **worker 的心跳**（`documents/jobs/worker.py` 的 `_run_with_heartbeat`）：把处理函数放进一个 Task，自己用 `asyncio.wait(timeout=1/3 个租约)` 每隔一段时间醒来一次：做完了就拿结果，没做完就续租。就是第四部分「一边干活，一边定期做别的事」的写法。

解析 PDF / DOCX 是 CPU 密集的同步代码，用 `asyncio.to_thread` 放进线程，避免卡住 API 请求（`documents/index/services/indexing.py`）。

---

## 自测

1. 调用一个 `async def` 函数但不 `await`，会发生什么？
2. `await f()` 和 `asyncio.create_task(f())` 有什么区别？
3. 事件循环只有一个线程，为什么还能「同时」处理很多请求？什么样的代码会让它失效？
4. `asyncio.wait(..., timeout=...)` 超时后，里面的 Task 会被取消吗？
5. 为什么 `except Exception` 接不住 `CancelledError`？这样设计有什么好处？
6. lifespan 里为什么用 `create_task` 启动 worker，而不是 `await` 它？

## 参考

- Python 官方文档：[Coroutines and Tasks](https://docs.python.org/3/library/asyncio-task.html)
- 相关专题：[`base.md`](./base.md)（事件循环处理一次请求的流程）、[`backend-map.md`](./backend-map.md)（后端整体结构）
