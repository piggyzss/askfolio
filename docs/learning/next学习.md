

## Route Handler

route.ts 是 Next.js App Router 里的 Route Handler：它不是页面，而是一个按文件夹路径暴露的 HTTP 接口。你导出 GET、POST 这类函数，函数收到 Request，返回 Response。

例如 app/api/kb/[id]/ask/route.ts 对应 POST /api/kb/某个id/ask。同目录下的 page.tsx 则是给浏览器渲染界面的。

Next.js 里通常拿它做什么
常见场景都是「浏览器或第三方需要一个真正的 HTTP 端点，而不是一段 React 界面」：

- 登录回调。OAuth 平台要打到固定 URL，比如 /api/auth/callback/github。Auth.js 就是把 GET / POST 从 route.ts 导出去。
- 流式响应。返回 Response，body 可以是 ReadableStream，所以能做 SSE、AI 逐字输出、大文件边下边传。
- Webhook。Stripe、GitHub 这类服务要 POST 一段原始 body 到你的地址。
- 下载和二进制。现场生成 PDF、图片、CSV。
- BFF / 转发。浏览器只打到自己的域名，密钥和内部地址留在服务端，由这个接口再去调后端。