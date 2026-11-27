ASGI 的事件循环就是一个线程在不停地转圈：手上有能跑的任务就跑，跑到需要等待的地方就先放下，换下一个任务。

一次请求的流程

```yml
① 请求进来     uvicorn 收到 HTTP 请求，按 ASGI 约定调用 app(scope, receive, send)，
               把这次调用包成一个任务，放进「待办」列表
② 开始执行     事件循环从「待办」里取出它，执行你的接口函数
③ 遇到 await   比如 await db.find(...)：查询发给 Mongo，这个任务挪到「等待中」，
               事件循环马上去取下一个待办任务
④ 结果回来     操作系统通知「Mongo 回数据了」，这个任务回到「待办」
⑤ 继续执行     从刚才 await 的那一行接着往下跑，最后 return，uvicorn 把响应发回去
```

事件循环本身只做一件事
```yml
while True:
    从「待办」里取一个任务，跑到它下一次 await 为止
    看看「等待中」有没有谁的结果回来了，回来了就挪回「待办」
```
worker 也是「待办」和「等待中」之间来回挪的一个任务，和请求没有区别。

---

## 字节、编码解码、blob

**字节（bytes）**：计算机里所有东西最终都是一串 0–255 的数字，一个数字就是一个字节。文件、网络传输、数据库里存的，底层都是字节。

**编码和解码（encode / decode）**：字节只是数字，要变成文字，得有一张「数字 ↔ 字符」的对照规则，这个规则叫编码方式，最常用的是 **UTF-8**。

```
"hi你"  ──encode──▶  [104, 105, 228, 189, 160]  ──decode──▶  "hi你"
  文字                       字节                       文字
```

- encode：文字 → 字节（存文件、发网络之前）
- decode：字节 → 文字（读进来之后）
- 两边必须用同一个规则，用错了就是乱码或报错。英文字母 1 个字节，中文 3 个字节。

**blob**（Binary Large Object）：一大块原样存放的字节，不关心里面是什么。
项目里用户上传的文件原样存进 `document_blobs` 集合的 `data` 字段，这就是 blob。原件一直留着，以后换了解析方式还能从原件重新处理。

**在项目里串起来**：

```
上传：文件字节 ──原样存──▶ document_blobs（blob）
索引：取出 blob ──decode("utf-8")──▶ 纯文本 ──▶ 切块、算向量
```

对应代码：`documents/repositories/blobs.py` 的 `BlobStore.load` 取字节，`rag/parser.py` 的 `parse` 解码。

| Python | Node |
|---|---|
| `bytes` | `Buffer` |
| `data.decode("utf-8")` | `buf.toString("utf8")` |
| `"你".encode("utf-8")` | `Buffer.from("你", "utf8")` |

