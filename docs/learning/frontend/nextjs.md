# 专题 · Next.js（App Router）：从渲染模型到缓存的面试复习

> 适用版本：**Next.js 15**（官方文档 v15.5.x，地址前缀 `https://nextjs.org/docs/15/`）。注意：现在 `https://nextjs.org/docs` 不带版本号时默认显示的是 v16 文档，查资料时要认准 `/docs/15/`。
> 本文所有事实都来自官方文档，每一部分开头的「来源」列出对应页面。官方文档没写的内容，本文不写。
> 每个主题按同一个顺序讲：**是什么 → 为什么需要 → 底层怎么工作 → 常见坑 → 面试题**。
> 学习重点：Next.js App Router 的核心只有三件事：**组件在哪里渲染**（服务端还是浏览器）、**什么时候渲染**（构建时还是请求时）、**结果缓存在哪里**（四层缓存）。其余功能都建立在这三件事上。

---

## 目录

- [知识脉络](#知识脉络)
- [第一部分 · 渲染模型：Server Components 与 Client Components](#第一部分--渲染模型server-components-与-client-components)
- [第二部分 · 渲染策略：静态、动态、ISR、PPR](#第二部分--渲染策略静态动态isrppr)
- [第三部分 · 路由与导航](#第三部分--路由与导航)
- [第四部分 · 数据获取与数据变更](#第四部分--数据获取与数据变更)
- [第五部分 · 缓存：四层缓存与 v15 的变化](#第五部分--缓存四层缓存与-v15-的变化)
- [第六部分 · Middleware、环境变量、Metadata、资源优化、错误处理](#第六部分--middleware环境变量metadata资源优化错误处理)
- [第七部分 · 性能与部署](#第七部分--性能与部署)
- [第八部分 · 高频对比题](#第八部分--高频对比题)
- [第九部分 · 一页速查清单](#第九部分--一页速查清单)

---

## 知识脉络

从下往上学，上层依赖下层：

```js
第 7 层  性能与部署      代码分割、next/dynamic、output: 'standalone' | 'export'
           ▲
第 6 层  周边能力        Middleware、环境变量、Metadata、Image/Font/Script、错误边界
           ▲
第 5 层  缓存            Request Memoization → Data Cache → Full Route Cache → Router Cache
           ▲
第 4 层  数据            Server Component 里取数据；Server Actions 改数据；Route Handlers 对外接口
           ▲
第 3 层  路由            文件约定、动态段、并行/拦截路由、Link/useRouter/History API、预取
           ▲
第 2 层  渲染时机        静态渲染（构建时）/ 动态渲染（请求时）/ ISR / PPR
           ▲
第 1 层  渲染位置        Server Components / Client Components、RSC Payload、hydration、streaming
```

面试官通常也按这个顺序追问：先问「Server Component 和 Client Component 有什么区别」，再问「这个页面是静态的还是动态的，为什么」，最后问「数据改了以后页面为什么没更新」（答案几乎都在缓存那一层）。

---

## 第一部分 · 渲染模型：Server Components 与 Client Components

> 来源：
> - https://nextjs.org/docs/15/app/getting-started/server-and-client-components
> - https://nextjs.org/docs/15/app/api-reference/directives/use-client
> - https://nextjs.org/docs/15/app/getting-started/fetching-data （Streaming 部分）
> - https://nextjs.org/docs/15/app/api-reference/file-conventions/loading

### 1.1 是什么：先把几个术语定义清楚

- **Server Component（服务端组件）**：只在服务端运行的 React 组件。它的代码**不会**发到浏览器。在 App Router 里，`layout` 和 `page` **默认就是 Server Component**，不需要任何标记。
- **Client Component（客户端组件）**：文件顶部写了 `'use client'` 的组件（以及它导入的模块）。它的 JavaScript 会发到浏览器，可以用 `useState`、`onClick`、`window` 等。注意：Client Component 在首次加载时**也会在服务端预渲染出 HTML**，「Client」指的是它**能在浏览器里运行**，不是「只在浏览器里运行」。
- **RSC Payload（React Server Component Payload）**：服务端把 Server Component 树渲染后得到的一种**紧凑的序列化数据格式**（不是 HTML）。浏览器端的 React 用它来更新 DOM。它包含三样东西：
  1. Server Components 的渲染结果；
  2. Client Components 应该渲染在哪里的**占位符**，以及它们的 JS 文件的引用；
  3. Server Component 传给 Client Component 的 **props**。
- **Prerender（预渲染）**：在用户请求之前（构建时或重新验证时）就把页面渲染好。
- **Hydration（水合）**：React 把事件处理函数「挂」到服务端生成的静态 HTML 上，让页面变得可交互的过程。HTML 先到，用户能看见；hydration 完成后，按钮才能点。

### 1.2 为什么需要两种组件

服务端和浏览器能做的事不一样，官方给的分工是：

| 用 Server Component | 用 Client Component |
| --- | --- |
| 在离数据源近的地方取数据（数据库、内部 API） | 需要 state 和事件：`useState`、`onClick`、`onChange` |
| 使用 API Key、token 等密钥，不暴露给浏览器 | 需要生命周期逻辑：`useEffect` |
| 减少发到浏览器的 JavaScript 体积 | 需要浏览器 API：`localStorage`、`window`、`navigator.geolocation` |
| 改善 FCP（首次内容绘制），并逐步流式发送内容 | 使用自定义 hooks |

一句话：**能放服务端的放服务端，只把「需要交互的那一小块」做成 Client Component。**

### 1.3 底层怎么工作

**服务端：** 渲染工作按路由段（layout、page，包括并行路由的 slot）拆成多个块：

1. Server Components 被渲染成 **RSC Payload**；
2. Client Components + RSC Payload 一起用来**预渲染 HTML**。

**浏览器，首次加载：**

1. 先显示 **HTML** —— 很快，但还不能交互；
2. 用 **RSC Payload** 对齐（reconcile）客户端和服务端的组件树；
3. 加载 **JavaScript**，对 Client Components 做 **hydration**，页面变得可交互。

**浏览器，后续导航（点 `<Link>` 跳转）：**

- 不再要 HTML，只要 **RSC Payload**（会被预取并缓存，所以跳转很快）；
- Client Components **完全在浏览器端渲染**，不用服务端的 HTML。

```mermaid
sequenceDiagram
    participant B as 浏览器
    participant S as Next.js 服务端
    Note over B,S: 首次加载（例如直接打开 /blog）
    B->>S: GET /blog
    S->>S: Server Components → RSC Payload
    S->>S: RSC Payload + Client Components → HTML
    S-->>B: HTML（可流式分块发送）+ RSC Payload + JS 引用
    B->>B: 1. 显示 HTML（不可交互）
    B->>B: 2. 用 RSC Payload 对齐组件树
    B->>B: 3. 下载 JS，hydrate Client Components（可交互）
    Note over B,S: 后续导航（点击 <Link href="/blog/1">）
    B->>S: 请求 /blog/1 的 RSC Payload（通常已被预取）
    S-->>B: RSC Payload（不含 HTML）
    B->>B: 在浏览器里渲染 Client Components，只替换变化的路由段
```

### 1.4 `'use client'` 边界：什么能跨过去，什么不能

**边界是按「模块依赖图」划的，不是按组件树。** 一个文件写了 `'use client'` 之后：

- 这个文件**导入的所有模块**、它**直接渲染的组件**，都会进入客户端 bundle；
- 所以不用给每个子组件都写 `'use client'`，只在「入口」写一次即可。

但有一个例外，也是面试最爱问的：**作为 `children` 或其他 props 传进来的 Server Component 不算导入**。它们在服务端先渲染好，以「渲染结果」的形式交给 Client Component。这叫 **interleaving（交错嵌套）**。

```tsx
// app/ui/modal.tsx —— Client Component，只负责开关
'use client'
export default function Modal({ children }: { children: React.ReactNode }) {
  return <div>{children}</div>
}
```

```tsx
// app/page.tsx —— Server Component
import Modal from './ui/modal'
import Cart from './ui/cart' // Server Component，在服务端取数据

export default function Page() {
  return (
    <Modal>
      <Cart /> {/* 仍然是 Server Component，先在服务端渲染好 */}
    </Modal>
  )
}
```

**props 必须能被 React 序列化**（因为 props 要写进 RSC Payload，从服务端传到浏览器）。官方文档里出现过的几种情况：

| 从 Server 传给 Client 的 props | 能否传 | 说明 |
| --- | --- | --- |
| 普通数据（数字、字符串、对象） | 能 | 最常见，例如 `<LikeButton likes={post.likes} />` |
| 普通函数（如 `onClick`） | **不能** | 函数不可序列化，会报错 |
| Server Action（`'use server'` 函数） | 能 | 例如 `<ClientComponent updateItemAction={updateItem} />` |
| Promise | 能 | 在 Client Component 里用 React 的 `use()` 读取，配合 Suspense 流式传输 |
| JSX / Server Component（作为 `children` 或其他 prop） | 能 | 这就是 interleaving |

### 1.5 三个常用模式

**① Context Provider：** Server Component 不支持 React context。做法是写一个接收 `children` 的 Client Component 作为 Provider，再在 layout 里用它。官方建议 Provider **尽量放深**（只包住 `{children}`，而不是整个 `<html>`），方便 Next.js 优化静态部分。

**② 第三方组件没写 `'use client'`：** 如果某个库组件用了 `useState` 却没加指令，直接在 Server Component 里用会报错。包一层即可：

```tsx
// app/carousel.tsx
'use client'
import { Carousel } from 'acme-carousel'
export default Carousel
```

**③ 防止服务端代码被导入到客户端（environment poisoning）：** 一个读 `process.env.API_KEY` 的函数，如果被 Client Component 导入，因为非 `NEXT_PUBLIC_` 变量在客户端会被替换成空字符串，函数会「静默地不工作」。在文件顶部加：

```ts
import 'server-only' // 被 Client Component 导入时，构建直接报错
```

对应还有 `client-only`，用来标记只能在浏览器运行的模块。

### 1.6 Streaming：先发一部分，剩下的慢慢来

- **Streaming（流式渲染）**：把页面的 HTML 拆成小块，哪块好了就先发哪块，不等整页渲染完。
- **为什么需要**：动态渲染时，如果某个数据请求很慢，没有 streaming 的话整个路由都会被它卡住。
- **两种写法：**
  1. `loading.tsx`：放在路由文件夹里，**流式渲染整个 page**。底层是 Next.js 自动把 `page.tsx` 包在一个 `<Suspense>` 里，`loading.tsx` 的内容就是 fallback。
  2. `<Suspense>`：粒度更细，只包住慢的那个组件，边界外的内容立刻发送。

```tsx
// app/blog/page.tsx
import { Suspense } from 'react'

export default function BlogPage() {
  return (
    <div>
      <header><h1>Welcome to the Blog</h1></header> {/* 立刻发送 */}
      <Suspense fallback={<BlogListSkeleton />}>
        <BlogList /> {/* 数据好了再流式补上 */}
      </Suspense>
    </div>
  )
}
```

**`loading.tsx` 的几个行为（官方文档原文要点）：**

- fallback UI 会被**预取**，所以点击后能立刻显示加载状态（除非预取还没完成）；
- 导航**可以被打断**：内容没加载完也能跳去别的路由；
- 共享的 layout 在新段加载时**保持可交互**；
- 流式响应的状态码是 **200**。之后即使调用了 `redirect` 或 `notFound`，状态码也改不了了（响应头已经发出），这些信号会放在流的内容里传给客户端。文档说明这不影响 SEO；
- Next.js 会**等 `generateMetadata` 里的数据请求完成**后再开始流式发送 UI，保证第一块响应里就有 `<head>` 标签。

### 1.7 常见坑

- **把 `'use client'` 加在很高的地方**（比如整个 layout），导致整棵子树的代码都进了客户端 bundle。正确做法：只把交互的小组件（比如搜索框）做成 Client Component。
- **把函数当 props 从 Server 传给 Client**：会报错，因为函数不可序列化。要么传 Server Action，要么把事件逻辑写在 Client Component 内部。
- **在 Client Component 里 `import` 一个 Server Component**：被导入的模块会变成客户端模块。想嵌套就用 `children`/props 传入（interleaving）。
- **以为「Client Component = 只在浏览器渲染」**：首次加载时它也会在服务端预渲染 HTML，只是之后还要 hydrate。

### 1.8 面试题

**Q1：RSC Payload 是什么？和 HTML 有什么区别？**
答：RSC Payload 是 Server Component 树渲染结果的紧凑序列化格式，包含 Server Component 的渲染结果、Client Component 的占位符和 JS 引用、以及传给 Client Component 的 props。HTML 用于首屏快速显示（不可交互）；RSC Payload 用于让浏览器端 React 对齐组件树、更新 DOM。首次加载两者都要；后续客户端导航只需要 RSC Payload。

**Q2：`'use client'` 标记的是什么？是不是每个交互组件都要写？**
答：它标记的是服务端和客户端**模块图之间的边界**。写了它的文件，连同它导入的模块、直接渲染的组件，都进入客户端 bundle，所以只需在入口文件写一次。例外：通过 `children` 或 props 传进来的 Server Component 不进入客户端模块图，它们在服务端先渲染好再传入。

**Q3：Client Component 里怎么嵌一个需要查数据库的组件？**
答：不能在 Client Component 里直接 import 它。在上层 Server Component 里把它作为 `children`（或其他 prop）传给 Client Component。这样它仍在服务端渲染，RSC Payload 里带着它的渲染结果。

**Q4：hydration 是什么？为什么页面看得见却点不动？**
答：hydration 是 React 把事件处理函数挂到服务端生成的 HTML 上的过程。HTML 先到并显示，但 Client Component 的 JS 还没下载执行完，事件还没挂上，所以「看得见点不动」。减小客户端 JS（少用、晚用 Client Component）能缩短这段时间。

---

## 第二部分 · 渲染策略：静态、动态、ISR、PPR

> 来源：
> - https://nextjs.org/docs/15/app/getting-started/partial-prerendering
> - https://nextjs.org/docs/15/app/guides/incremental-static-regeneration
> - https://nextjs.org/docs/15/app/api-reference/functions/generate-static-params
> - https://nextjs.org/docs/15/app/api-reference/file-conventions/route-segment-config
> - https://nextjs.org/docs/15/app/api-reference/functions/fetch
> - https://nextjs.org/docs/15/app/api-reference/functions/connection
> - https://nextjs.org/docs/15/app/api-reference/functions/use-search-params
> - https://nextjs.org/docs/15/app/api-reference/config/next-config-js/ppr

### 2.1 是什么：静态渲染 vs 动态渲染

| | 静态渲染（Static Rendering，也叫 Prerendering） | 动态渲染（Dynamic Rendering） |
| --- | --- | --- |
| 什么时候渲染 | **构建时**（`next build`）或**重新验证（revalidation）时** | **每次请求时** |
| 结果 | 缓存起来，所有用户、所有请求共享 | 每个请求单独生成，可以个性化 |
| 适合 | 博客文章、文档、商品详情这类人人看到都一样的内容 | 依赖 cookie、登录状态、查询参数的内容 |

Next.js 的默认策略是**尽量静态**：只要你不用到「请求时才知道的信息」，路由就会被静态渲染。

### 2.2 什么会让一个路由变成动态的

官方列出的会让组件变成动态的 API：

- `cookies()`
- `headers()`
- `connection()`
- `draftMode()`
- page 的 `searchParams` prop
- `unstable_noStore()`
- `fetch(url, { cache: 'no-store' })`

另外两种「主动指定」的方式：

- 路由段配置 `export const dynamic = 'force-dynamic'`；
- `export const revalidate = 0`。

**v15 的一个细节，面试容易答错：** 在 v15 里，`fetch` **默认不进 Data Cache**（相当于不缓存），但**不写 `cache` 选项的 fetch 本身不会让路由变成动态**。官方对默认值（`auto no cache`）的描述是：开发环境每次请求都取；`next build` 时因为路由会被静态预渲染，只取一次；只有检测到 Dynamic API 时，才每次请求都取。想**确保**路由是动态的，要显式写 `cache: 'no-store'`，或者调用 `connection()`。

```tsx
import { connection } from 'next/server'

export default async function Page() {
  await connection() // 等真实请求到来再渲染；适合 Math.random()、new Date() 这类「每次都该不同」的情况
  const value = process.env.MY_VALUE // 运行时读取，而不是构建时
  // ...
}
```

**路由段配置 `dynamic` 的四个值：**

| 值 | 含义 |
| --- | --- |
| `'auto'`（默认） | 尽量缓存，但不阻止组件选择动态行为 |
| `'force-dynamic'` | 强制动态渲染，每个请求都渲染 |
| `'error'` | 强制静态；如果有组件用了 Dynamic API 或未缓存数据，直接报错 |
| `'force-static'` | 强制静态；`cookies()`、`headers()`、`useSearchParams()` 返回空值 |

### 2.3 静态路由里用 `useSearchParams` 会怎样

查询参数在构建时是未知的。如果一个**静态渲染**的路由里有 Client Component 调用了 `useSearchParams()`，那么**从这个组件往上、直到最近的 `<Suspense>` 边界**之间的部分会改为在浏览器端渲染。

- 所以官方建议：**把用 `useSearchParams` 的组件包在 `<Suspense>` 里**，这样 Suspense 外面的部分仍然能静态渲染进初始 HTML。
- 坑：开发环境所有页面都按需渲染，`useSearchParams` 不会挂起；但 `next build` 预渲染静态页时，如果这个组件没有被 Suspense 包住，**构建会失败**。

### 2.4 ISR：静态页面也能更新

- **是什么**：Incremental Static Regeneration（增量静态再生成）。页面先静态生成并缓存，过了设定的时间后，在后台重新生成。
- **为什么需要**：纯静态页数据会过期；每次请求都动态渲染又浪费服务器。ISR 让你「大部分请求拿缓存，偶尔在后台刷新」，而且不用重新构建整个站点。

```tsx
// app/blog/[id]/page.tsx
export const revalidate = 60 // 最多每 60 秒失效一次

export async function generateStaticParams() {
  const posts = await fetch('https://api.vercel.app/blog').then((res) => res.json())
  return posts.map((post) => ({ id: String(post.id) }))
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const post = await fetch(`https://api.vercel.app/blog/${id}`).then((res) => res.json())
  return <h1>{post.title}</h1>
}
```

**它是怎么工作的（官方原文的 6 步）：**

1. `next build` 时生成所有已知文章；
2. 之后对这些页面的请求都直接返回缓存；
3. 过了 60 秒，**下一个请求仍然拿到旧的（已过期的）页面**；
4. 同时缓存被标记失效，后台开始生成新版本；
5. 生成成功后，再之后的请求拿到新页面；
6. 如果请求 `/blog/26`（构建时不存在），会按需生成；文章不存在则返回 404。

这就是 **stale-while-revalidate**：先返回旧的，后台更新。

**ISR 的注意事项（官方 Caveats）：**

- 只支持 Node.js runtime（默认 runtime）；
- **静态导出（`output: 'export'`）不支持 ISR**；
- 一个路由里多个 `fetch` 的 `revalidate` 不同时，**取最小值**作为整个路由的 ISR 频率（Data Cache 仍按各自的值）；
- 任何一个 `fetch` 用了 `revalidate: 0` 或 `no-store`，整个路由变成动态渲染；
- 按需 ISR 请求（如 `revalidatePath` 触发的）**不会执行 Middleware**，所以要重新验证真实路径，而不是被 rewrite 后的路径；
- 后台重新生成时出错，会**继续使用上一次成功的结果**，下次请求再重试。

### 2.5 `generateStaticParams` 与 `dynamicParams`

- **是什么**：配合动态段（如 `[slug]`）使用的函数，返回要在**构建时**生成的参数列表。取代 Pages Router 的 `getStaticPaths`。
- 三种用法：

| `generateStaticParams` 返回 | 效果 |
| --- | --- |
| 全部路径 | 构建时全部生成 |
| 部分路径（如前 10 篇） | 这部分构建时生成，其余**第一次被访问时**生成并缓存 |
| 空数组 `[]` | 构建时一个都不生成，全部在第一次访问时生成 |

- **必须返回数组**（哪怕是空的），否则路由会变成动态渲染。
- `export const dynamicParams = false`：不在列表里的参数直接返回 **404**（默认 `true`，按需生成）。它取代了 `getStaticPaths` 的 `fallback`。
- 在 `generateStaticParams` 里用 `fetch` 会被**自动去重**（Request Memoization），layout、page 里请求同样的数据不会重复发。

### 2.6 Partial Prerendering（PPR）——**v15 中为实验性功能**

> 官方文档标注：PPR 指南页标为 **Experimental**，`ppr` 配置项页标为 **Canary**。不要把它当作 v15 的稳定功能来回答。

- **是什么**：在**同一个路由里**混合静态和动态内容。
- **怎么工作**：
  - 服务端先发一个**静态外壳（shell）**，里面是不依赖请求数据的内容；
  - 外壳里给动态内容留了**洞（holes）**，用 `<Suspense>` 的 fallback 占位；
  - 动态的洞**并行地**流式补上；整个响应（静态 HTML + 动态部分）在**同一个 HTTP 请求**里发完。
- **Suspense 的作用**：Suspense 本身**不会**让组件变成动态（是组件里调用的 API 决定的），它只是标出「动态边界」。在 PPR 下，如果用了 Dynamic API 却没有被 Suspense 包住，会**构建报错**。
- **v15 里怎么开启（增量采用）：**

```ts
// next.config.ts
const nextConfig = {
  experimental: { ppr: 'incremental' },
}
export default nextConfig
```

```tsx
// app/dashboard/layout.tsx —— 只对这个路由及其子路由开启
export const experimental_ppr = true
```

- 一个小技巧：把 `searchParams`（Promise）**原样传给**被 Suspense 包住的子组件，在子组件里才 `await`。这样只有子组件变动态，页面其余部分仍能进静态外壳。

### 2.7 和 Pages Router 时代的 SSR / SSG / ISR / CSR 对应关系

App Router 文档基本不用 SSR/SSG 这些词，但面试常问。官方 Pages Router 文档的定义和 App Router 迁移指南的对应关系：

| 传统名词 | 官方定义（Pages Router） | App Router 里对应的写法 |
| --- | --- | --- |
| SSG（Static Site Generation） | HTML 在**构建时**生成，之后每个请求复用，可被 CDN 缓存 | 默认的静态渲染；`fetch(url, { cache: 'force-cache' })` 类似 `getStaticProps` |
| SSR（Server-side Rendering，也叫动态渲染） | HTML 在**每个请求时**生成（`getServerSideProps`） | 动态渲染；`fetch(url, { cache: 'no-store' })` 类似 `getServerSideProps` |
| ISR | 静态页按时间或按需重新生成 | `fetch(url, { next: { revalidate: 10 } })` 或 `export const revalidate` 类似带 `revalidate` 的 `getStaticProps` |
| CSR（Client-side Rendering） | 浏览器先下载最小 HTML 和 JS，再用 JS 渲染页面；首屏可能有延迟 | Client Component 里用 `useEffect`、SWR、React Query 取数据 |

### 2.8 常见坑

- **以为「没写 cache 的 fetch」= 动态页面**。v15 里它不缓存数据，但路由仍可能被静态预渲染（构建时取一次）。要动态就显式 `no-store` 或 `connection()`。
- **在开发环境验证缓存/ISR**：开发环境页面总是按需渲染、不缓存。要验证，用 `next build && next start`；还可以设置环境变量 `NEXT_PRIVATE_DEBUG_CACHE=1` 打印 ISR 缓存命中情况。
- **`revalidate = 60 * 10`**：不行，`revalidate` 必须能被静态分析，要写成字面量 `600`。
- **用了 `useSearchParams` 却没包 Suspense**：开发正常，构建失败。

### 2.9 面试题

**Q1：一个 App Router 页面，怎么判断它是静态还是动态？**
答：看它（以及它的 layout）有没有用 Dynamic API：`cookies()`、`headers()`、`connection()`、`draftMode()`、`searchParams` prop、`unstable_noStore()`、`fetch` 的 `cache: 'no-store'`；或者是否设置了 `dynamic = 'force-dynamic'` / `revalidate = 0`。都没有就是静态的。开发时可以用 Next.js Devtools 看路由是静态还是动态。

**Q2：ISR 过期后第一个请求拿到的是新数据吗？**
答：不是。过期后的第一个请求仍拿到旧页面，同时触发后台重新生成；生成成功后，之后的请求才拿到新页面（stale-while-revalidate）。如果重新生成失败，继续返回上一次成功的版本。

**Q3：`generateStaticParams` 只返回一部分路径，其余路径访问时会怎样？**
答：默认（`dynamicParams = true`）第一次访问时按需生成并缓存；如果设置 `dynamicParams = false`，返回 404。

**Q4：PPR 解决什么问题？在 v15 能用于生产吗？**
答：解决「一个页面里大部分是静态内容，只有一小块依赖请求数据，却因为这一小块整页都变成动态」的问题。PPR 先发静态外壳，动态部分用 Suspense 留洞、并行流式补上，全部在一次 HTTP 请求内完成。在 v15 中它是实验性功能（文档标为 Experimental/Canary），要通过 `experimental.ppr: 'incremental'` 和路由级 `experimental_ppr = true` 开启。

---

## 第三部分 · 路由与导航

> 来源：
> - https://nextjs.org/docs/15/app/getting-started/project-structure
> - https://nextjs.org/docs/15/app/getting-started/layouts-and-pages
> - https://nextjs.org/docs/15/app/getting-started/linking-and-navigating
> - https://nextjs.org/docs/15/app/api-reference/file-conventions/layout
> - https://nextjs.org/docs/15/app/api-reference/file-conventions/template
> - https://nextjs.org/docs/15/app/api-reference/file-conventions/dynamic-routes
> - https://nextjs.org/docs/15/app/api-reference/file-conventions/parallel-routes
> - https://nextjs.org/docs/15/app/api-reference/file-conventions/intercepting-routes
> - https://nextjs.org/docs/15/app/api-reference/components/link
> - https://nextjs.org/docs/15/app/api-reference/functions/use-router
> - https://nextjs.org/docs/15/app/api-reference/functions/use-search-params
> - https://nextjs.org/docs/15/app/api-reference/functions/redirect

### 3.1 文件约定：文件夹定义 URL，特殊文件定义 UI

`app/` 下每个文件夹是一个**路由段（route segment）**，对应 URL 里的一段。只有放了 `page.tsx` 或 `route.ts` 的文件夹才能被访问。

| 文件 | 作用 | 要点 |
| --- | --- | --- |
| `page.tsx` | 这个路由独有的 UI，让该段可访问 | |
| `layout.tsx` | 多个页面共享的 UI | 导航时**保持状态、保持可交互、不重新渲染**；根 layout 必须有，且必须包含 `<html>` 和 `<body>` |
| `template.tsx` | 类似 layout，但每次导航都重新挂载 | 见 3.6 |
| `loading.tsx` | 加载状态，自动包一层 `<Suspense>` | 见 1.6 |
| `error.tsx` | 错误边界，必须是 Client Component | 见 6.5 |
| `global-error.tsx` | 根 layout 出错时的兜底 | 必须自带 `<html>` 和 `<body>` |
| `not-found.tsx` | 404 UI，配合 `notFound()` 使用 | |
| `route.ts` | Route Handler，处理 HTTP 请求 | **不能**和同一段的 `page.tsx` 并存 |
| `default.tsx` | 并行路由 slot 无法匹配时的兜底 | 见 3.4 |

**组件嵌套层级**（同一个路由段内，从外到内）：

```js
<Layout>                      layout.js
  <Template>                  template.js
    <ErrorBoundary>           error.js       （React 错误边界）
      <Suspense>              loading.js     （React Suspense 边界）
        <NotFoundBoundary>    not-found.js   （React 错误边界）
          <Page />            page.js 或子路由的 layout.js
```

子路由段的这一套组件嵌套在父段的组件**里面**。从这个层级可以推出一个面试常考点：**`error.tsx` 在同一段 `layout.tsx` 的里面，所以它接不住同一段 layout 抛出的错误**，那个错误会冒泡到父段的错误边界；根 layout 的错误由 `global-error.tsx` 处理。

### 3.2 动态段

| 写法 | 例子 | URL → `params` |
| --- | --- | --- |
| `[slug]` | `app/blog/[slug]/page.js` | `/blog/a` → `{ slug: 'a' }` |
| `[...slug]`（catch-all） | `app/shop/[...slug]/page.js` | `/shop/a/b` → `{ slug: ['a', 'b'] }`；**不匹配** `/shop` |
| `[[...slug]]`（可选 catch-all） | `app/shop/[[...slug]]/page.js` | `/shop` → `{ slug: undefined }`；`/shop/a/b` → `{ slug: ['a', 'b'] }` |

**v15 变化：`params` 是 Promise**，必须 `await`（或在 Client Component 里用 `use()`）。Client Component 也可以用 `useParams()` hook 读取。

```tsx
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  // ...
}
```

### 3.3 Route Groups 与私有文件夹

| 写法 | 例子 | 效果 |
| --- | --- | --- |
| `(group)` | `app/(shop)/cart/page.tsx` → `/cart` | 括号里的名字**不出现在 URL 里**；用来组织代码、给一组路由单独的 layout |
| `_folder` | `app/blog/_components/Post.tsx` | **不可路由**，适合放组件、工具函数 |

### 3.4 并行路由（Parallel Routes）

- **是什么**：在同一个 layout 里**同时**（或按条件）渲染多个页面。用 `@folder` 定义**slot（插槽）**，slot 作为 props 传给父 layout。
- **为什么需要**：仪表盘、社交 feed 这类「一个页面里有好几块可以独立导航的区域」。

```tsx
// app/layout.tsx —— 有 @team 和 @analytics 两个 slot
export default function Layout({ children, team, analytics }: {
  children: React.ReactNode
  team: React.ReactNode
  analytics: React.ReactNode
}) {
  return <>{children}{team}{analytics}</>
}
```

- slot **不是路由段，不影响 URL**：`app/@analytics/views` 的 URL 是 `/views`。
- `children` 是一个隐式 slot：`app/page.js` 等价于 `app/@children/page.js`。
- 同一层的 slot 不能一个静态一个动态：**有一个是动态，这一层所有 slot 都必须是动态**。

**软导航 vs 硬导航下 slot 的表现**（这里也顺便定义这两个词）：

- **软导航（soft navigation）**：客户端导航，即通过 `<Link>`、`router.push` 跳转，不刷新整页。Next.js 做**局部渲染**：只换掉变化的 slot 的子页面，其他 slot **保持当前显示的子页面**，即使它和当前 URL 不匹配。
- **硬导航（hard navigation）**：整页加载（浏览器刷新、直接输入网址）。这时 Next.js 无法知道不匹配当前 URL 的 slot 之前显示的是什么，会渲染该 slot 的 **`default.js`**；没有 `default.js` 就渲染 **404**。

### 3.5 拦截路由（Intercepting Routes）

- **是什么**：在当前 layout 里加载**另一个路由**的内容，而不切换上下文。典型例子：在 feed 里点一张照片，照片以弹窗形式盖在 feed 上，URL 变成 `/photo/123`；但**直接打开或刷新** `/photo/123` 时，显示完整的照片页，不拦截。
- **约定**（按**路由段**算，不按文件系统算，`@slot` 文件夹不算一层）：

| 写法 | 匹配 |
| --- | --- |
| `(.)folder` | 同一层的段 |
| `(..)folder` | 上一层的段 |
| `(..)(..)folder` | 上两层的段 |
| `(...)folder` | 从 `app` 根目录开始 |

- **与并行路由结合做弹窗**，可以做到：弹窗内容可以通过 URL 分享；刷新后保留上下文（显示完整页面）；后退关闭弹窗；前进重新打开弹窗。
  - `app/@auth/default.tsx` 返回 `null`（弹窗不激活时不渲染）；
  - `app/@auth/(.)login/page.tsx` 渲染 `<Modal><Login /></Modal>`；
  - `app/login/page.tsx` 是完整登录页；
  - 关闭弹窗：`router.back()` 或 `<Link>`。

### 3.6 导航是怎么变快的：预取、流式、客户端过渡

**① 预取（Prefetching）**：在用户点击之前，后台先加载目标路由。

- `<Link>` **进入视口时**自动预取（普通 `<a>` 不会）；
- 预取多少取决于路由类型：
  - **静态路由**：预取整个路由；
  - **动态路由**：跳过预取；如果有 `loading.tsx`，则**部分预取**（共享 layout + 加载骨架）。
- **预取只在生产环境开启**（开发环境看不到效果）。
- `prefetch` prop 的取值：

| 值 | 行为 |
| --- | --- |
| `null` / `"auto"`（默认） | 静态路由预取完整路由（含数据）；动态路由预取到最近的 `loading.js` 边界为止 |
| `true` | 静态、动态路由都完整预取 |
| `false` | 永不预取（进入视口、hover 都不会） |

**② 流式（Streaming）**：见 1.6。动态路由加上 `loading.tsx`，点击后立刻显示骨架。

**③ 客户端过渡（Client-side transitions）**：传统的服务端渲染页面跳转会整页刷新——清空状态、滚动位置重置、阻塞交互。`<Link>` 避免了这些：

- **保留共享的 layout 和 UI**；
- 只把当前页面替换成预取到的加载状态或新页面。

**导航时什么被保留，什么被重置：**

| 对象 | 软导航时 |
| --- | --- |
| 共享 layout | 保留状态、保持可交互、**不重新渲染**（所以 layout 拿不到最新的 `searchParams` 和 `pathname`） |
| layout 里 Client Component 的 state | 保留 |
| template | **重新挂载**：内部 Client Component 的 state 重置，`useEffect` 重新执行，DOM 重建 |
| 滚动位置 | `<Link>` 默认保持滚动位置；新页面不在视口内时滚动到新页面顶部；`scroll={false}` 关闭这一行为 |

**导航变慢的常见原因（官方列出）：** 动态路由没有 `loading.tsx`；动态段缺少 `generateStaticParams`（本可静态却退化为动态）；网络慢导致预取未完成（可用 `useLinkStatus` 在链接上显示加载中）；hydration 未完成（`<Link>` 是 Client Component，hydrate 之后才能预取）。

### 3.7 三种改 URL 的方式：`<Link>`、`useRouter`、原生 History API

```tsx
// ① <Link>：首选。扩展了 <a>，带预取和客户端导航
import Link from 'next/link'
<Link href="/dashboard">Dashboard</Link>
<Link href="/dashboard" replace>不新增历史记录</Link>
<Link href="/dashboard" scroll={false}>不自动滚动</Link>
```

```tsx
// ② useRouter：在事件处理里编程式跳转（只能在 Client Component 用，从 next/navigation 导入）
'use client'
import { useRouter } from 'next/navigation'

const router = useRouter()
router.push('/dashboard')       // 客户端导航，新增一条历史记录
router.replace('/dashboard')    // 客户端导航，替换当前历史记录
router.refresh()                // 重新向服务端请求当前路由，合并新的 RSC Payload，保留 useState 和滚动位置
router.prefetch('/dashboard')   // 手动预取
router.back(); router.forward()
```

```tsx
// ③ 原生 History API：只改 URL（如排序、筛选参数），不重新加载页面
'use client'
import { useSearchParams } from 'next/navigation'

export default function SortProducts() {
  const searchParams = useSearchParams()
  function updateSorting(sortOrder: string) {
    const params = new URLSearchParams(searchParams.toString())
    params.set('sort', sortOrder)
    window.history.pushState(null, '', `?${params.toString()}`) // 可以后退
    // window.history.replaceState(...)                          // 不可后退，例如切换语言
  }
  // ...
}
```

关键点（官方原文）：Next.js 允许直接调用 `window.history.pushState` 和 `window.history.replaceState`，**这些调用会集成进 Next.js Router，并与 `usePathname`、`useSearchParams` 保持同步**。

**安全提示：** 不要把未经校验的 URL 传给 `router.push` / `router.replace`，`javascript:` 开头的 URL 会在页面上下文里执行（XSS）。

### 3.8 `searchParams` 的两种读法

| 位置 | 怎么读 | 说明 |
| --- | --- | --- |
| Server Component 的 page | `searchParams` prop（v15 起是 **Promise**，要 `await`） | 读取会让路由变成**动态渲染** |
| Client Component | `useSearchParams()` | 返回**只读**的 `URLSearchParams`；Server Component 里不能用 |
| layout | **读不到** | layout 导航时不重新渲染，读到的值会过期，所以官方不提供 |

### 3.9 `redirect`、`permanentRedirect`、`notFound`

- `redirect(url)`：可用于 Server Component、Client Component（渲染期间，不能在事件处理函数里）、Route Handler、Server Action。
  - 状态码：Server Action 中返回 **303**；其他场景返回 **307**（临时重定向，保留 POST 方法）；流式渲染中会插入 meta 标签在客户端跳转。
  - 历史记录：Server Action 中默认 `push`，其他地方默认 `replace`。
  - 原理：它会**抛出**一个 `NEXT_REDIRECT` 错误，终止当前路由段的渲染，所以后面的代码不会执行。**在 `try/catch` 里要放在 `try` 块外面**，否则会被你的 `catch` 吞掉。
- `permanentRedirect(url)`：返回 **308**（永久重定向）。
- 为什么用 307/308 而不是 302/301：很多浏览器遇到 302 会把 POST 改成 GET，307/308 保留原请求方法。
- `notFound()`：在路由段里调用，渲染最近的 `not-found.tsx`。

### 3.10 常见坑

- 在 layout 里想读 `searchParams` / `pathname`：读不到。用 page 的 `searchParams` 或在 Client Component 里用 `useSearchParams` / `usePathname`。
- 在 App Router 里 `import { useRouter } from 'next/router'`：不支持，要从 `next/navigation` 导入。新的 `useRouter` 没有 `pathname`、`query`、`router.events`，分别用 `usePathname()`、`useSearchParams()`、组合这两个 hook 的 `useEffect` 代替。
- 想「每次导航都重置表单/重跑 effect」却用了 layout：应该用 template。
- 刷新带并行路由的页面变成 404：没给不匹配的 slot（包括隐式的 `children`）写 `default.tsx`。
- 在 `try { ... redirect() } catch {}` 里调用 redirect：被 catch 吞掉，跳转失效。
- App Router 页面和 Pages Router 页面之间跳转是**硬导航**，`<Link>` 不会跨两套路由预取。

### 3.11 面试题

**Q1：layout 和 template 有什么区别？什么时候用 template？**
答：layout 在导航时保持状态、不重新渲染；template 会被自动赋予一个唯一 key，每次导航都重新挂载，内部 Client Component 的 state 重置、effect 重跑、DOM 重建。需要「每次进入页面都重新同步 `useEffect`」、「导航时重置子组件的 state（比如输入框）」、或「让 Suspense fallback 每次导航都显示（layout 里的 Suspense 只在首次加载显示）」时用 template。

**Q2：软导航和硬导航的区别？并行路由在两者下有什么不同？**
答：软导航是 `<Link>`/`router.push` 触发的客户端导航，只重新渲染变化的路由段；硬导航是整页加载（刷新或直接访问）。并行路由在软导航时保持其他 slot 当前显示的子页面；硬导航时无法恢复，渲染 `default.js`，没有就 404。

**Q3：怎么实现一个「点击打开弹窗、刷新显示完整页面、后退关闭弹窗」的照片详情？**
答：并行路由 + 拦截路由。建一个 `@modal` slot，里面放 `default.tsx` 返回 `null`，再放 `(.)photo/[id]/page.tsx` 渲染弹窗版本；同时有正常的 `photo/[id]/page.tsx` 渲染完整页面。客户端点击时被拦截显示弹窗；刷新或直接访问时不拦截，显示完整页面；关闭用 `router.back()`。

**Q4：`<Link>` 的预取策略是什么？**
答：`<Link>` 进入视口时自动预取，且只在生产环境开启。默认（`null`/`auto`）静态路由预取完整内容，动态路由只预取到最近的 `loading.js` 边界；`prefetch={true}` 都完整预取；`prefetch={false}` 不预取。预取结果放进客户端 Router Cache。

---

## 第四部分 · 数据获取与数据变更

> 来源：
> - https://nextjs.org/docs/15/app/getting-started/fetching-data
> - https://nextjs.org/docs/15/app/getting-started/updating-data
> - https://nextjs.org/docs/15/app/guides/forms
> - https://nextjs.org/docs/15/app/getting-started/route-handlers-and-middleware
> - https://nextjs.org/docs/15/app/guides/backend-for-frontend
> - https://nextjs.org/docs/15/app/guides/data-security
> - https://nextjs.org/docs/15/app/api-reference/directives/use-server

### 4.1 在 Server Component 里取数据

把组件写成 `async` 函数，直接 `await`：

```tsx
// 用 fetch
export default async function Page() {
  const data = await fetch('https://api.vercel.app/blog')
  const posts = await data.json()
  return <ul>{posts.map((p) => <li key={p.id}>{p.title}</li>)}</ul>
}
```

```tsx
// 用 ORM / 数据库客户端：Server Component 在服务端运行，可以安全地直接查库
import { db, posts } from '@/lib/db'
export default async function Page() {
  const allPosts = await db.select().from(posts)
  // ...
}
```

**不要在 Server Component 里去请求自己的 Route Handler**（官方 Caveats）：构建时没有服务器在监听，静态预渲染会**构建失败**；按需渲染时多了一次 HTTP 往返，更慢。直接调用数据源即可。

### 4.2 去重：同一份数据在多处使用

- `fetch` 的 `GET`/`HEAD` 请求在**同一次渲染**中，URL 和选项相同时会自动合并成一次（Request Memoization，见第五部分）。所以不用在树顶取数据再层层传 props，哪个组件需要就在哪里取。
- 不用 `fetch`（比如用 ORM）时，用 React 的 `cache` 包一层，效果相同：

```ts
import { cache } from 'react'
export const getPost = cache(async (id: string) => {
  return db.query.posts.findFirst({ where: eq(posts.id, parseInt(id)) })
})
```

- 典型场景：`generateMetadata` 和 page 都要同一篇文章的数据，用 `cache` 后只查一次。

### 4.3 串行 vs 并行取数据

- **串行（sequential）**：后一个请求要等前一个完成。有依赖时不可避免（比如先拿 artist 再用 `artist.id` 拿 playlists），但要配合 `<Suspense>`，别让整个路由被卡住。
- **并行（parallel）**：多个请求同时发出。layout 和 page 默认就是并行渲染的；但**同一个组件里连续写多个 `await` 仍是串行的**。

```tsx
// ❌ 串行：getAlbums 要等 getArtist 结束才开始
const artist = await getArtist(username)
const albums = await getAlbums(username)

// ✅ 并行：先发起，再一起等
const artistData = getArtist(username)
const albumsData = getAlbums(username)
const [artist, albums] = await Promise.all([artistData, albumsData])
```

- `Promise.all` 里一个失败就全部失败；需要「部分失败也继续」时用 `Promise.allSettled`。
- **预加载（preload）模式**：在一个阻塞的 `await` 之前，先 `void getItem(id)` 把请求发出去；配合 `cache`，等到真正渲染 `<Item>` 时数据已经在路上或已到。

### 4.4 在 Client Component 里取数据

1. **React `use()` + 流式**：Server Component 里**不 await**，把 Promise 作为 prop 传下去；Client Component 用 `use(promise)` 读取，外面包 `<Suspense>`。
2. **社区库**：SWR、React Query，它们有自己的缓存语义。适合依赖浏览器 API 的数据（定位、存储、文件等）和需要频繁轮询的数据。

```tsx
// page.tsx（Server）
const posts = getPosts() // 不 await
return <Suspense fallback={<div>Loading...</div>}><Posts posts={posts} /></Suspense>

// posts.tsx（Client）
'use client'
import { use } from 'react'
export default function Posts({ posts }: { posts: Promise<Post[]> }) {
  const allPosts = use(posts)
  // ...
}
```

### 4.5 Server Actions：在服务端改数据

**是什么：**

- **Server Function**：在服务端运行的 async 函数，浏览器通过网络请求调用它，所以必须是 async。
- 用在 action 或数据变更场景时，叫 **Server Action**。按约定，它是配合 React `startTransition` 使用的 async 函数；传给 `<form action>` 或 `<button formAction>` 时自动处于 transition 中。
- 底层用 **POST** 请求调用，**只有 POST 能调用**。
- 和 Next.js 缓存集成：一次往返就能同时返回**更新后的 UI 和新数据**。

**怎么定义：** 用 `'use server'` 指令。

```ts
// 方式一：写在文件顶部，文件里所有导出都是 Server Function（Client Component 只能用这种方式导入）
// app/actions.ts
'use server'
export async function createPost(formData: FormData) {
  const title = formData.get('title')
  // 改数据 → 重新验证缓存
}
```

```tsx
// 方式二：在 Server Component 里内联，写在函数体第一行
export default function Page() {
  async function createPost(formData: FormData) {
    'use server'
    // ...
  }
  return <form action={createPost}>...</form>
}
```

**注意：Client Component 里不能定义 Server Function**，只能从 `'use server'` 文件导入，或者从上层通过 props 传入。

**怎么调用：**

| 方式 | 写法 | 说明 |
| --- | --- | --- |
| 表单 | `<form action={createPost}>` | 函数自动收到 `FormData` |
| 按钮 | `<button formAction={createPost}>` | 一个表单里多个按钮可以调不同的 action（如「存草稿」和「发布」） |
| 事件处理 | `onClick={async () => { const n = await incrementLike(); setLikes(n) }}` | 只能在 Client Component |
| `useEffect` | 在 `startTransition` 里调用 | 例如组件挂载时增加浏览量 |

**渐进增强（progressive enhancement）**：JS 还没加载或被禁用时，功能仍可用。

- **Server Component** 里的表单：JS 没加载也能提交（原生表单提交）；
- **Client Component** 里的表单：JS 没加载时，提交会**排队**，并优先 hydrate 这个表单；hydrate 之后，提交不会刷新整个页面。

**传额外参数：** 用 `bind`，支持渐进增强。

```tsx
const updateUserWithId = updateUser.bind(null, userId)
<form action={updateUserWithId}>...</form>

// actions.ts
export async function updateUser(userId: string, formData: FormData) {}
```

（另一种做法是隐藏的 `<input type="hidden">`，但值会以明文出现在 HTML 里。）

**三个 React hooks：**

```tsx
// useActionState：拿到 action 的返回值（如校验错误）和 pending 状态
'use client'
import { useActionState } from 'react'
import { createUser } from '@/app/actions'

export function Signup() {
  const [state, formAction, pending] = useActionState(createUser, { message: '' })
  return (
    <form action={formAction}>
      <input name="email" required />
      <p aria-live="polite">{state?.message}</p>
      <button disabled={pending}>Sign up</button>
    </form>
  )
}
// 注意：配合 useActionState 时，action 的第一个参数变成 prevState：
// export async function createUser(prevState: any, formData: FormData) { ... }
```

```tsx
// useFormStatus：必须写在 <form> 内部的「子组件」里，读取所在表单的提交状态
'use client'
import { useFormStatus } from 'react-dom'
export function SubmitButton() {
  const { pending } = useFormStatus()
  return <button disabled={pending} type="submit">Sign Up</button>
}
```

```tsx
// useOptimistic：在服务端返回之前，先乐观地更新 UI
const [optimisticMessages, addOptimisticMessage] = useOptimistic(
  messages,
  (state, newMessage) => [...state, { message: newMessage }]
)
```

**改完数据之后：重新验证 + 重定向**

```ts
'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

export async function createPost(formData: FormData) {
  // 1. 改数据
  // 2. 让缓存失效，显示最新数据
  revalidatePath('/posts')
  // 3. 跳转。redirect 会抛出异常，之后的代码不执行，所以 revalidate 要写在它前面
  redirect('/posts')
}
```

在 Server Action 里 `cookies().set()` / `.delete()` 后，Next.js 会在服务端**重新渲染当前页面和 layout**，让 UI 反映新 cookie；被重新渲染的 Client Component 的 state 会保留。

**执行顺序：** 客户端目前**一次只派发并等待一个** Server Function（文档说这是实现细节，未来可能变化）。所以**不要用 Server Action 取数据**——会变成串行。并行取数据应放在 Server Component 里，或在一个 Server Function / Route Handler 内部并行。

**安全（面试常问）：**

- 每个创建并导出的 Server Action **就是一个公开的 HTTP 端点**，即使代码里没有地方导入它。要按公开接口对待：**校验输入、做认证和授权**。
- Next.js 内置的保护：
  - **安全的 action ID**：加密、不可预测，构建之间会重新计算；
  - **死代码消除**：没用到的 Server Action 不会出现在客户端 bundle；
  - **闭包变量加密**：在组件里内联定义的 action 会捕获外层变量（闭包），这些变量要发到客户端再传回来，Next.js 会自动加密，每次构建生成新密钥（文档同时提醒：不要只依赖加密保护敏感值）；
  - **防 CSRF**：只允许 POST；并比对 `Origin` 和 `Host`（或 `X-Forwarded-Host`）请求头，不一致就中止。反向代理等多层架构下用 `serverActions.allowedOrigins` 配置可信来源。
- 多台服务器自托管时，各实例的加密密钥可能不同，可用 `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` 统一。

### 4.6 Route Handlers：自定义 HTTP 接口

- **是什么**：在 `route.ts` 里导出 `GET`、`POST`、`PUT`、`PATCH`、`DELETE`、`HEAD`、`OPTIONS` 函数，用 Web 标准的 `Request` / `Response`（以及扩展的 `NextRequest` / `NextResponse`）处理请求。不支持的方法返回 **405**。它是 Pages Router 里 API Routes（`pages/api/*`）的替代。

```ts
// app/api/items/route.ts
export async function GET(request: Request) {
  return Response.json({ items: [] })
}
```

- **规则：**
  - 可以放在 `app/` 任意位置，但**不能和同一段的 `page.tsx` 共存**（`app/page.js` + `app/route.js` 冲突；`app/page.js` + `app/api/route.js` 可以）；
  - 不参与 layout，也不参与客户端导航；
  - **v15 起 `GET` 默认不缓存**；要缓存用 `export const dynamic = 'force-static'`。其他方法**永远不缓存**，即使和被缓存的 `GET` 写在同一个文件里。
- **适合的场景**（官方 Backend for Frontend 指南）：对外公开的接口、返回非 HTML 的内容（JSON、XML、文件等）、接收第三方 webhook / 回调、作为代理转发到另一个后端（转发前做校验）。
- 文档同时提醒：Next.js 的后端能力**不是完整的后端替代**，而是一层 API 层。

### 4.7 什么时候用哪个

| 需求 | 用什么 | 原因 |
| --- | --- | --- |
| 页面渲染需要的数据 | **Server Component 里直接取** | 离数据源近、不暴露密钥、可缓存、可流式 |
| 用户提交表单、点按钮改数据 | **Server Action** | 渐进增强、和缓存集成（一次往返拿到新 UI）、内置安全措施 |
| 外部系统调用（webhook、第三方回调、移动端 App） | **Route Handler** | 需要一个稳定的公开 URL 和任意 HTTP 方法、任意内容类型 |
| 依赖浏览器 API 或需要轮询的数据 | **Client Component + SWR / React Query** | 只有浏览器能拿到这些数据 |
| 读数据但写成了 Server Action | ❌ 不推荐 | Server Action 是排队串行执行的 |

### 4.8 预期错误：作为返回值，不要 throw

- **预期错误**（表单校验失败、请求失败）：在 Server Action 里**返回**一个对象（如 `{ message: 'Failed to create post' }`），用 `useActionState` 的 `state` 显示。官方明确建议：对这类错误**不要用 try/catch 再 throw**。
- **非预期异常**（bug）：直接 throw，由 `error.tsx` 错误边界接住（见 6.5）。

### 4.9 常见坑

- `redirect()` 写在 `try` 里：被 catch 吞掉。
- `revalidatePath` 写在 `redirect` 后面：不会执行。
- 忘了 Server Action 是公开端点，只靠「页面上没有按钮」来防止调用。
- 用 `Object.fromEntries(formData)` 时，结果里会多出以 `$ACTION_` 开头的字段。
- Server Component 里 `fetch('/api/xxx')` 请求自己的 Route Handler：构建失败或多一次往返。

### 4.10 面试题

**Q1：Server Action 的底层是什么？为什么说它是「公开端点」？**
答：Server Action 是标记了 `'use server'` 的 async 函数，客户端通过 POST 请求调用它（只允许 POST）。框架为每个 action 生成加密的 ID，客户端用这个 ID 发起调用。因为任何人都能构造这个 POST 请求，所以它本质上是一个公开 HTTP 端点，必须自己做输入校验和权限检查。Next.js 另外提供不可预测的 ID、死代码消除、闭包变量加密、Origin/Host 比对等保护。

**Q2：什么是渐进增强？Server Action 怎么做到的？**
答：JS 没加载或被禁用时，基础功能仍可用。Server Action 绑定在原生 `<form action>` 上：在 Server Component 里，没 JS 时表单按原生方式提交；在 Client Component 里，JS 未加载时提交会排队，并优先 hydrate 该表单。

**Q3：`useActionState` 和 `useFormStatus` 有什么区别？**
答：`useActionState(action, initialState)` 返回 `[state, formAction, pending]`，能拿到 action 的返回值（如校验错误），action 的第一个参数会变成 `prevState`。`useFormStatus()` 只读取**所在表单**的提交状态（`pending` 等），必须写在 `<form>` 内部的子组件里，适合做通用的提交按钮。

**Q4：什么时候用 Route Handler 而不是 Server Action？**
答：调用方不是你自己的 React 页面时：第三方 webhook、外部客户端、需要返回非 HTML 内容、需要 GET/PUT/DELETE 等多种方法、需要稳定 URL。自己页面里的表单和按钮引发的数据变更用 Server Action。

---

## 第五部分 · 缓存：四层缓存与 v15 的变化

> 来源：
> - https://nextjs.org/docs/15/app/guides/caching
> - https://nextjs.org/docs/15/app/getting-started/caching-and-revalidating
> - https://nextjs.org/docs/15/app/guides/upgrading/version-15
> - https://nextjs.org/docs/15/app/api-reference/functions/revalidatePath
> - https://nextjs.org/docs/15/app/api-reference/functions/revalidateTag
> - https://nextjs.org/docs/15/app/api-reference/config/next-config-js/staleTimes

### 5.1 四层缓存总览

| 机制 | 缓存什么 | 在哪里 | 目的 | 持续多久 |
| --- | --- | --- | --- | --- |
| **Request Memoization**（请求记忆化） | 函数返回值（`fetch` 的 GET/HEAD） | 服务端 | 在一棵 React 组件树里复用数据 | **一次请求的生命周期** |
| **Data Cache**（数据缓存） | 数据（`fetch` 结果） | 服务端 | 跨用户请求、**跨部署**保存数据 | 持久（可重新验证） |
| **Full Route Cache**（整路由缓存） | HTML + RSC Payload | 服务端 | 降低渲染成本 | 持久（可重新验证）；**重新部署会清空** |
| **Router Cache**（客户端路由缓存） | RSC Payload | **浏览器内存** | 导航时少请求服务器 | 用户会话内或按时间失效 |

```js
请求 /blog
   │
   ▼
[浏览器] Router Cache 有这个路由段的 RSC Payload？ ── 有 → 直接用，不发请求
   │ 没有
   ▼
[服务端] Full Route Cache 有这个路由的渲染结果？ ──── 有（静态路由）→ 直接返回
   │ 没有（动态路由，或已失效）
   ▼
[服务端] 渲染组件树，遇到 fetch：
           Request Memoization 本次渲染已请求过？ ── 是 → 用内存里的结果
             │ 否
             ▼
           Data Cache 有且新鲜？（仅 force-cache / revalidate 的请求） ── 是 → 用缓存
             │ 否
             ▼
           请求数据源 → 写入 Data Cache（如果允许缓存）→ 写入本次 Memoization
```

### 5.2 Request Memoization

- **是什么**：同一次渲染里，URL 和选项相同的 `fetch` 只真正执行一次。这是 **React 的功能**，不是 Next.js 的。
- **范围**：只对 `GET`（和 HEAD）生效；只在 React 组件树里生效（`generateMetadata`、`generateStaticParams`、layout、page、其他 Server Component）；**Route Handler 里不生效**（它不在组件树里）。
- **持续时间**：渲染结束后内存就清空，所以**不需要也无法重新验证**。
- **非 fetch 场景**：用 React `cache()`。
- **退出**：官方不建议退出；需要单独控制某个请求时，传一个 `AbortController` 的 `signal`。

### 5.3 Data Cache

- **是什么**：把 `fetch` 结果**持久化**，跨请求、跨部署保留。注意：浏览器里 `fetch` 的 `cache` 选项指浏览器 HTTP 缓存；在 Next.js 服务端，它指的是 Data Cache。
- **v15 默认不缓存**。要缓存需显式开启：

```ts
fetch(url, { cache: 'force-cache' })            // 放进 Data Cache
fetch(url, { next: { revalidate: 3600 } })      // 放进 Data Cache，最多 1 小时后重新验证
fetch(url, { next: { tags: ['posts'] } })       // 打标签，方便之后按标签失效
fetch(url, { cache: 'no-store' })               // 明确不缓存
```

- **不用 fetch 的数据**（数据库查询等）：v15 文档给的是 `unstable_cache(fn, keyParts, { tags, revalidate })`。
- **两种重新验证方式，行为不同（常考）：**

| | 基于时间（`next.revalidate`） | 按需（`revalidatePath` / `revalidateTag`） |
| --- | --- | --- |
| 触发 | 超过设定秒数后的下一个请求 | 某个事件（如表单提交、CMS webhook） |
| 过期后的第一个请求 | **仍返回旧数据**，同时后台刷新（stale-while-revalidate） | 缓存条目**被直接清除**，下一次请求是 MISS，重新取 |
| 刷新失败 | 保留旧数据 | — |

### 5.4 Full Route Cache

- **是什么**：静态路由在构建时（或重新验证时）的渲染结果——**HTML 和 RSC Payload**——缓存在服务端。
- **只对静态路由生效**：动态路由每次请求时渲染，不进这层缓存。
- **怎么失效：**
  1. 重新验证 Data Cache → 连带让 Full Route Cache 失效（渲染结果依赖数据）；
  2. 重新部署 → 清空（这点和 Data Cache 不同，Data Cache 跨部署保留）。
- **怎么退出：**
  - 使用 Dynamic API（`cookies`、`headers`、`searchParams`）→ 路由变动态，不进 Full Route Cache，**但 Data Cache 仍可用**；
  - `dynamic = 'force-dynamic'` 或 `revalidate = 0` → **同时跳过** Full Route Cache 和 Data Cache；
  - 路由里有 `no-store` 的 fetch → 不进 Full Route Cache；其他显式缓存的 fetch 仍走 Data Cache。

### 5.5 Router Cache（客户端）

- **是什么**：浏览器内存里的缓存，按路由段（layout、loading、page）存 RSC Payload。效果：前进后退瞬间完成、导航不整页刷新、共享 layout 里的 React state 和浏览器状态得以保留。
- **v15 的行为：**
  - **layout**：缓存并在导航时复用（局部渲染）；
  - **loading 状态**：缓存并复用，实现即时加载状态；
  - **page**：**默认不缓存**（v15 的变化），但浏览器**前进/后退时仍会复用**。
- **持续时间：** 刷新页面就全部清空；此外有自动失效时间：

| 预取方式 | 动态页面 | 静态页面 |
| --- | --- | --- |
| 默认预取（`prefetch` 不写或 `null`） | 不缓存 | 5 分钟 |
| 完整预取（`prefetch={true}` 或 `router.prefetch`） | 5 分钟 | 5 分钟 |

- 可用实验性配置 `staleTimes` 调整：

```js
// next.config.js
module.exports = {
  experimental: {
    staleTimes: {
      dynamic: 30, // 默认 0（v15 从 30 秒改成了 0）
      static: 180, // 默认 5 分钟
    },
  },
}
```

- **怎么让它失效：**
  - Server Action 里调用 `revalidatePath` / `revalidateTag`；
  - Server Action 里 `cookies.set` / `cookies.delete`；
  - 调用 `router.refresh()`。
- 注意：在 **Route Handler** 里重新验证，**不会立即**让 Router Cache 失效（Route Handler 不对应某个具体路由），客户端要等硬刷新或自动失效时间过后才看到新数据。

### 5.6 v15 改了哪些默认值

| 对象 | v14 的行为 | v15 的行为 | 想恢复缓存怎么办 |
| --- | --- | --- | --- |
| `fetch` | 默认缓存 | **默认不缓存** | 单个请求 `cache: 'force-cache'`；整个 layout/page 用 `export const fetchCache = 'default-cache'` |
| Route Handler 的 `GET` | 默认缓存 | **默认不缓存** | `export const dynamic = 'force-static'` |
| 客户端 Router Cache 中的 page 段 | 复用（`staleTimes.dynamic` 默认 30 秒） | **不复用**（默认 0 秒）；前进后退和共享 layout 仍复用 | `experimental.staleTimes` |
| `cookies`、`headers`、`draftMode`、`params`、`searchParams` | 同步 | **异步**（返回 Promise，要 `await`） | 有 codemod；临时可同步访问 |

> 小提示：官方的「从 Pages Router 迁移」指南里有一段示例注释写着「`force-cache` is the default and can be omitted」，这和 v15 的默认值不一致，以 v15 升级指南和缓存指南为准。

### 5.7 三个「刷新」API 对比

| API | 在哪调用 | 影响哪些缓存 | 典型用途 |
| --- | --- | --- | --- |
| `revalidatePath(path, type?)` | Server Function、Route Handler（**不能**在 Client Component、Middleware） | Data Cache + Full Route Cache；在 Server Action 里还会让 Router Cache 失效 | 改了某个页面的数据 |
| `revalidateTag(tag)` | 同上 | 所有带这个 tag 的 Data Cache 条目（以及依赖它们的路由）；在 Server Action 里还会让 Router Cache 失效 | 一份数据被多个页面用到（如 `'posts'`） |
| `router.refresh()` | Client Component | **只清 Router Cache**，重新向服务端请求当前路由；**不动** Data Cache 和 Full Route Cache | 在客户端拉一次当前路由的最新渲染结果 |

**`revalidatePath` 细节：**

- `path` 可以是具体 URL（`/product/123`），也可以是路由模式（`/product/[slug]`）；用路由模式时**必须**传 `type: 'page' | 'layout'`；
- `type: 'layout'` 会让该 layout、其下所有嵌套 layout 和 page 都失效；
- 在 Server Function 里：如果正在看受影响的路径，UI **立即**更新；文档说明目前它还会让**之前访问过的所有页面**在再次访问时刷新（这是临时行为）；
- 在 Route Handler 里：只做标记，**下次访问该路径时**才重新验证。

**`revalidateTag` 细节：** 只是把带标签的数据标记为过期，**下次有页面用到这个 tag 时**才真正重新取，不会一下子触发大量重新验证。

**`router.refresh()` 的一个坑：** 如果 fetch 本身被缓存了，refresh 之后可能还是同样的结果（它不清 Data Cache）。

### 5.8 各 API 对缓存的影响（官方总表，精简版）

| API | Router Cache | Full Route Cache | Data Cache | React Cache |
| --- | --- | --- | --- | --- |
| `<Link prefetch>` / `router.prefetch` | 写入 | | | |
| `router.refresh` | 重新验证 | | | |
| `fetch` | | | 写入 | 写入（GET/HEAD） |
| `fetch` 的 `cache` 选项 | | | 写入或退出 | |
| `next.revalidate` | | 重新验证 | 重新验证 | |
| `revalidateTag` / `revalidatePath` | 重新验证（仅 Server Action） | 重新验证 | 重新验证 | |
| `const revalidate` / `const dynamic` | | 重新验证/写入或退出 | 重新验证/写入或退出 | |
| `cookies` | 重新验证（Server Action 中） | 退出 | | |
| `headers`、`searchParams` | | 退出 | | |
| `generateStaticParams` | | 写入 | | |
| `React.cache` | | | | 写入 |
| `unstable_cache` | | | 写入 | |

### 5.9 常见坑

- **「数据改了页面没变」排查顺序**：① 这个 fetch 进 Data Cache 了吗（`force-cache` / `revalidate`）？② 路由是静态的吗（Full Route Cache）？③ 浏览器 Router Cache 还在用旧的吗？④ 重新验证是在 Server Action 里做的，还是在 Route Handler 里（后者不会立即刷新客户端）？
- 在开发环境测缓存：开发环境页面总是按需渲染；`fetch` 结果会为 HMR 复用，硬刷新时缓存选项被忽略。要用 `next build && next start` 验证。
- `{ revalidate: 3600, cache: 'no-store' }` 这种冲突配置：两个都会被忽略，开发环境打印警告。
- Middleware 里的 `fetch` 不缓存，`cache`、`next.revalidate`、`next.tags` 在 Middleware 里都无效。

### 5.10 面试题

**Q1：Next.js 有哪几层缓存？分别在哪、存什么、多久？**
答：四层。Request Memoization（服务端，存 fetch 返回值，一次请求内有效）；Data Cache（服务端，存数据，跨请求跨部署持久，可重新验证）；Full Route Cache（服务端，存静态路由的 HTML 和 RSC Payload，持久，重新部署清空）；Router Cache（浏览器内存，存路由段的 RSC Payload，会话内或按时间失效，刷新页面清空）。

**Q2：Next.js 15 在缓存上改了什么？为什么面试常问？**
答：三个默认值：`fetch` 默认不再缓存；Route Handler 的 GET 默认不再缓存；客户端 Router Cache 默认不再复用 page 段（`staleTimes.dynamic` 从 30 秒改为 0，但前进后退和共享 layout 仍复用）。另外 `cookies`、`headers`、`params`、`searchParams` 等变成异步。常问是因为很多 v14 时代的经验（「为什么数据不更新」）在 v15 上不成立了。

**Q3：`revalidatePath` 和 `router.refresh()` 有什么区别？**
答：`revalidatePath` 在服务端运行，清除 Data Cache 和 Full Route Cache（在 Server Action 里还会让客户端 Router Cache 失效）。`router.refresh()` 是客户端 API，只清 Router Cache、重新请求当前路由，不动 Data Cache 和 Full Route Cache，并保留 React state 和滚动位置；如果数据本身被缓存，refresh 后可能还是旧数据。

**Q4：基于时间的重新验证和按需重新验证有什么区别？**
答：基于时间的重新验证在过期后的第一个请求仍返回旧数据，后台刷新（stale-while-revalidate），失败则保留旧数据。按需重新验证直接从缓存中清除条目，下一个请求是 MISS，重新从数据源取。

---

## 第六部分 · Middleware、环境变量、Metadata、资源优化、错误处理

> 来源：
> - https://nextjs.org/docs/15/app/getting-started/route-handlers-and-middleware
> - https://nextjs.org/docs/15/app/api-reference/file-conventions/middleware
> - https://nextjs.org/docs/15/app/guides/environment-variables
> - https://nextjs.org/docs/15/app/getting-started/metadata-and-og-images
> - https://nextjs.org/docs/15/app/api-reference/functions/generate-metadata
> - https://nextjs.org/docs/15/app/getting-started/images
> - https://nextjs.org/docs/15/app/getting-started/fonts
> - https://nextjs.org/docs/15/app/guides/scripts
> - https://nextjs.org/docs/15/app/getting-started/error-handling
> - https://nextjs.org/docs/15/app/api-reference/file-conventions/error

### 6.1 Middleware

- **是什么**：在请求完成**之前**运行的代码。根据请求内容，可以 rewrite（内部改写到另一个路径）、redirect、修改请求头或响应头、直接返回响应。
- **约定**：项目根目录（或 `src/`）下的 `middleware.ts`，和 `app`/`pages` 同级。**每个项目只能有一个**，可以拆成多个模块再导入。
- **会对每个路由执行**，所以一定要用 `matcher` 精确限定范围：

```ts
// middleware.ts
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export function middleware(request: NextRequest) {
  return NextResponse.redirect(new URL('/home', request.url))
}

export const config = {
  matcher: ['/about/:path*', '/dashboard/:path*'],
  // 也支持正则，例如排除静态资源：'/((?!api|_next/static|_next/image|.*\\.png$).*)'
}
```

- **适合 / 不适合**（官方列表）：

| 适合 | 不适合 |
| --- | --- |
| 读一下请求就能决定的快速重定向 | 慢的数据请求 |
| 按 A/B 测试 rewrite 到不同页面 | 会话管理（session management） |
| 给全部或部分页面加/改 header | |

- **执行顺序：** `next.config.js` 的 `headers` → `redirects` → **Middleware** → `beforeFiles` rewrites → 文件系统路由（`public/`、`_next/static/`、`app/` 等）→ `afterFiles` rewrites → 动态路由 → `fallback` rewrites。
- **Runtime**：默认 **Edge runtime**；**v15.5 起**可以通过 `export const config = { runtime: 'nodejs' }` 使用 Node.js runtime（v15.2 实验、v15.5 稳定）。
- Middleware 里 fetch 的缓存选项无效；按需 ISR 请求不经过 Middleware。

### 6.2 环境变量

- **默认只在服务端可用**。要在浏览器里用，变量名必须以 **`NEXT_PUBLIC_`** 开头。
- **原理**：`NEXT_PUBLIC_` 变量在 **`next build` 时被内联**（直接替换成字面值）进客户端 JS。
- 两个后果：
  1. **构建后改环境变量不生效**：同一个 Docker 镜像部署到多个环境，`NEXT_PUBLIC_` 的值全部是构建时的值；
  2. **动态访问不会被内联**：`process.env[varName]`、`const env = process.env; env.NEXT_PUBLIC_X` 都不行。
- **需要运行时的值**：在服务端动态渲染时读取（例如先 `await connection()` 再读 `process.env.X`），这样一个镜像可以在多个环境复用。
- 非 `NEXT_PUBLIC_` 变量在客户端会被替换成空字符串（这也是 1.5 里 `server-only` 要防的情况）。
- **加载顺序**（找到即停止）：`process.env` → `.env.$(NODE_ENV).local` → `.env.local`（`NODE_ENV=test` 时不读）→ `.env.$(NODE_ENV)` → `.env`。
- `NODE_ENV` 没设置时：`next dev` 自动设为 `development`，其他命令设为 `production`。用 `src/` 目录时，`.env*` 文件仍放在项目根目录。

### 6.3 Metadata API

- **两种写法**（**只在 Server Component 里支持**）：

```tsx
// 静态：导出 metadata 对象
export const metadata = { title: 'Blog', description: '...' }

// 动态：导出 generateMetadata，依赖数据
export async function generateMetadata({ params }) {
  const { slug } = await params
  const post = await getPost(slug) // 配合 React cache，和 page 共享一次请求
  return { title: post.title }
}
```

- **默认就有的两个 meta**：`charset` 和 `viewport`。
- **合并规则**：从根 layout 到 page 按顺序求值，**浅合并**——同名的键后者覆盖前者。所以 `openGraph` 这种嵌套对象在子段里定义后，会**整体覆盖**父段的，而不是逐字段合并。
- **`title.template`**：如 `'%s | Acme'`，只作用于**子路由段**；需要同时提供 `title.default`；`title.absolute` 可忽略父级模板。
- **流式 metadata**：动态渲染的页面，metadata 会单独流式注入，不阻塞 UI；对 Twitterbot、Slackbot、Bingbot 这类期望在 `<head>` 里看到 metadata 的爬虫会关闭（按 User-Agent 识别，可用 `htmlLimitedBots` 配置）。静态页面在构建时就解析好 metadata。
- **文件约定**：`favicon.ico`、`icon.jpg`、`apple-icon.jpg`、`opengraph-image.jpg`、`twitter-image.jpg`、`robots.txt`、`sitemap.xml`；也可以用代码生成（如 `opengraph-image.tsx` + `ImageResponse`，只支持 flexbox 和部分 CSS）。越深层的 OG 图片优先级越高。
- 错误边界是 Client Component，所以 `global-error.tsx` 里不能用 `metadata` / `generateMetadata`，可以用 React 的 `<title>`。

### 6.4 Image / Font / Script

**`next/image` 的 `<Image>`**（扩展 `<img>`）：

- 按设备返回合适尺寸，用 WebP 等现代格式；
- 防止布局偏移（CLS）；
- 进入视口才加载（浏览器原生懒加载），可选模糊占位；
- 本地图片静态导入时自动得到 `width`/`height`；**远程图片**要手动给 `width`、`height`（或用 `fill`），并在 `next.config.js` 里配置允许的远程地址（官方建议尽量写具体，防止被滥用）。

**`next/font`**：

- 字体**自托管**：Google Fonts 在构建时下载，作为静态资源和网站同域提供，浏览器**不会向 Google 发请求**（隐私 + 性能）；
- 加载时**无布局偏移**；
- 字体作用域是使用它的组件；要全站生效就放在根 layout。官方推荐用可变字体（variable fonts）。

**`next/script`**：

- 放在某个 layout 里：访问该路由段时加载，**同一 layout 内导航只加载一次**；
- `strategy` 取值：

| 值 | 时机 |
| --- | --- |
| `beforeInteractive` | 在任何 Next.js 代码和页面 hydration 之前 |
| `afterInteractive`（默认） | 尽早，但在部分 hydration 之后 |
| `lazyOnload` | 浏览器空闲时 |
| `worker`（实验性） | 放进 Web Worker（Partytown）；文档说明**还不能用于 App Router** |

### 6.5 错误处理与错误边界

**两类错误，两种处理：**

| 类型 | 例子 | 怎么处理 |
| --- | --- | --- |
| 预期错误 | 表单校验失败、请求返回非 2xx | 作为**返回值**处理：Server Action 返回 `{ message }` + `useActionState`；Server Component 里判断 `res.ok` 后渲染提示或 `redirect` |
| 资源不存在 | 文章 slug 不存在 | `notFound()` + `not-found.tsx` |
| 非预期异常 | bug | **throw**，由 `error.tsx` 错误边界接住 |

**`error.tsx`：**

```tsx
'use client' // 错误边界必须是 Client Component
import { useEffect } from 'react'

export default function Error({ error, reset }: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => { console.error(error) }, [error])
  return <button onClick={() => reset()}>Try again</button> // reset：尝试重新渲染该段
}
```

- 错误会**向上冒泡**到最近的父级错误边界，所以可以在不同层级放 `error.tsx` 做细粒度处理；
- **生产环境**：来自 Server Component 的错误，`error.message` 是**通用信息**（防止泄露敏感细节），用 `error.digest`（错误的哈希）去匹配服务端日志；来自 Client Component 的错误保留原始 message；
- **错误边界接不住的**：事件处理函数里的错误、异步代码里的错误（它们发生在渲染之后）。要自己 `try/catch` 后存到 `useState` 里显示。例外：`useTransition` 的 `startTransition` 里未处理的错误**会**冒泡到最近的错误边界；
- **`global-error.tsx`**：处理根 layout（或根 template）里的错误，激活时**替换根 layout**，所以必须自带 `<html>`、`<body>`、全局样式和字体。

### 6.6 面试题

**Q1：`NEXT_PUBLIC_` 变量能在部署后修改吗？**
答：不能直接生效。它们在 `next build` 时被内联进客户端 JS。需要运行时可变的值，应在服务端动态渲染时读取环境变量，或者自己提供一个接口给客户端取。

**Q2：Middleware 适合做什么，不适合做什么？**
答：适合基于请求的快速决策：重定向、A/B 测试的 rewrite、修改请求/响应头。不适合慢的数据请求和会话管理。它默认运行在 Edge runtime（v15.5 起可选 Node.js runtime），对每个路由执行，要用 `matcher` 限定范围；fetch 缓存选项在里面无效。

**Q3：为什么 `error.tsx` 必须是 Client Component？它能接住哪些错误？**
答：官方规定错误边界必须是 Client Component（文件顶部写 `'use client'`），它还会收到一个在客户端调用的 `reset` 函数用来重试。它接住子组件在**渲染时**抛出的错误；接不住事件处理函数和普通异步代码里的错误。由于它嵌在同一段 layout 的里面，同段 layout 的错误要靠父级边界，根 layout 的错误靠 `global-error.tsx`。

**Q4：两个层级都定义了 `openGraph`，最终结果是什么？**
答：metadata 是浅合并，后面（更深）的段定义的 `openGraph` 会整体覆盖前面的，父级 `openGraph` 里没被重新声明的字段会丢失。想共享字段，就把公共部分抽成变量，在子段里展开。

---

## 第七部分 · 性能与部署

> 来源：
> - https://nextjs.org/docs/15/app/guides/lazy-loading
> - https://nextjs.org/docs/15/app/guides/package-bundling
> - https://nextjs.org/docs/15/app/getting-started/deploying
> - https://nextjs.org/docs/15/app/api-reference/config/next-config-js/output
> - https://nextjs.org/docs/15/app/guides/static-exports

### 7.1 代码分割与懒加载

- **Server Components 自动做代码分割**（code splitting：把代码拆成多个文件，按需加载），还可以用 streaming 分块发送 UI。所以**懒加载主要针对 Client Components**。
- 两种做法：
  1. `next/dynamic`：本质是 `React.lazy()` + `Suspense` 的组合，App Router 和 Pages Router 里行为一致；
  2. 直接用 `React.lazy()` + `<Suspense>`。

```tsx
'use client'
import dynamic from 'next/dynamic'

const ComponentA = dynamic(() => import('../components/A'))              // 懒加载
const ComponentC = dynamic(() => import('../components/C'), { ssr: false }) // 只在浏览器渲染，跳过预渲染
```

- 要点：
  - 懒加载的 Client Component **默认仍会预渲染（SSR）**；`ssr: false` 才关闭；
  - `ssr: false` **只能在 Client Component 里用**，在 Server Component 里用会报错；
  - 在 Server Component 里动态导入一个 Server Component：只有它的**子 Client Component** 会被懒加载，它本身不会；
  - Server Component 动态导入 Client Component 时，目前**不支持自动代码分割**；
  - 外部库也可以按需加载：`const Fuse = (await import('fuse.js')).default`（例如用户开始输入时才加载搜索库）。

### 7.2 分析与优化 bundle

- `@next/bundle-analyzer`：`ANALYZE=true npm run build` 生成报告，找出体积大的依赖；
- `optimizePackageImports`：对图标库这类导出成百上千个模块的包，只加载实际用到的模块（部分常用库已自动优化）；
- Server Component 和 Route Handler 里导入的包**默认会被打包**；个别包需要排除时用 `serverExternalPackages`（v15 从 `experimental.serverComponentsExternalPackages` 改名并转为稳定）。

### 7.3 部署方式与 output 模式

| 部署方式 | 功能支持 |
| --- | --- |
| Node.js 服务器（`next build` + `next start`） | 全部功能 |
| Docker 容器 | 全部功能 |
| 静态导出（`output: 'export'`） | **有限** |
| 平台适配器（Vercel、Netlify、Cloudflare 等） | 取决于平台 |

**`output: 'standalone'`：**

- 构建时用 `@vercel/nft` 静态分析 `import`、`require`、`fs`，追踪每个页面真正需要的文件；
- 生成 `.next/standalone` 文件夹，**不用安装完整的 `node_modules`** 就能部署，附带一个最小的 `server.js` 代替 `next start`；
- `public/` 和 `.next/static/` **默认不复制**（官方认为应交给 CDN），需要时手动复制到 `standalone/public` 和 `standalone/.next/static`；
- 可用 `PORT`、`HOSTNAME` 环境变量指定端口和地址。

**`output: 'export'`（静态导出）：** 产出纯 HTML/CSS/JS，可以放在 S3、Nginx 等任意静态服务器上。**不支持**需要服务器的功能，包括：`dynamicParams: true` 的动态路由、没有 `generateStaticParams` 的动态路由、依赖 Request 的 Route Handler、cookies、rewrites / redirects / headers、Middleware、ISR、默认 loader 的图片优化、Draft Mode、Server Actions、拦截路由。

### 7.4 面试题

**Q1：App Router 里什么需要手动懒加载？**
答：Server Components 自动代码分割，不需要。需要手动懒加载的是 Client Components 和较大的第三方库，用 `next/dynamic` 或 `React.lazy` + Suspense；只在浏览器能运行的组件用 `ssr: false`（只能在 Client Component 里写）。

**Q2：`standalone` 和 `export` 两种 output 的区别？**
答：`standalone` 仍是一个 Node.js 服务器，只是把运行所需的最小文件集打包出来，支持全部功能，适合 Docker。`export` 是纯静态文件，不需要 Node.js 服务器，但不支持 ISR、Server Actions、Middleware、cookies、拦截路由等需要服务器的功能。

---

## 第八部分 · 高频对比题

> 来源：同前文各部分；另见 https://nextjs.org/docs/15/app/guides/migrating/app-router-migration 和 Pages Router 渲染文档（https://nextjs.org/docs/15/pages/building-your-application/rendering/server-side-rendering 、 https://nextjs.org/docs/15/pages/building-your-application/rendering/static-site-generation 、 https://nextjs.org/docs/15/pages/building-your-application/rendering/client-side-rendering ）。

### 8.1 SSR vs SSG vs ISR vs CSR

| | SSG（静态生成） | SSR（服务端渲染 / 动态渲染） | ISR（增量静态再生成） | CSR（客户端渲染） |
| --- | --- | --- | --- | --- |
| HTML 何时生成 | 构建时 | 每个请求 | 构建时 + 过期后后台重新生成 | 浏览器里用 JS 生成 |
| 数据新鲜度 | 构建时的数据 | 每次最新 | 最多落后 `revalidate` 秒，或按需刷新 | 每次最新 |
| 官方文档提到的特点 | 每个请求复用同一份 HTML，可被 CDN 缓存 | 每个请求都在服务端生成，可个性化（慢请求可用 streaming 缓解） | 大部分请求直接返回预渲染页面，减轻服务器负担；不用重新构建整站 | 首次加载要等 JS 下载、解析、执行完才完整显示；之后站内跳转较快 |
| App Router 写法 | 默认静态；`cache: 'force-cache'` | Dynamic API / `cache: 'no-store'` / `force-dynamic` | `revalidate` / `next.revalidate` / `revalidatePath`/`Tag` | Client Component + `useEffect` / SWR |
| Pages Router 写法 | `getStaticProps` | `getServerSideProps` | `getStaticProps` + `revalidate` | `useEffect` / SWR |

一句话：**这几个词描述的是「HTML 什么时候、在哪里生成」**；App Router 用「静态 / 动态渲染 + 缓存 + 重新验证」来表达同样的选择，而且粒度可以细到单个 `fetch` 和单个 Suspense 边界。

### 8.2 Server Components vs Client Components

| | Server Component | Client Component |
| --- | --- | --- |
| 怎么声明 | 默认（App Router 的 layout、page 默认就是） | 文件顶部 `'use client'` |
| 代码是否发到浏览器 | 否 | 是 |
| 能否 `async/await` 取数据 | 能 | 组件本身不能是 async；用 `use()` 或 SWR 等 |
| 能否用 state / effect / 事件 | 不能 | 能 |
| 能否用浏览器 API | 不能 | 能 |
| 能否用 React context | 不能 | 能 |
| 能否安全地使用密钥 | 能 | 不能（只有 `NEXT_PUBLIC_` 变量可见） |
| 首次加载 | 渲染成 RSC Payload，参与生成 HTML | 也在服务端预渲染 HTML，然后在浏览器 hydrate |
| 后续导航 | 服务端重新生成 RSC Payload | 完全在浏览器渲染 |
| 组合方式 | 可以导入 Client Component | 不能导入 Server Component，但可以通过 `children`/props 接收 |

### 8.3 Pages Router vs App Router

| | Pages Router（`pages/`） | App Router（`app/`） |
| --- | --- | --- |
| 路由定义 | 文件即路由 | 文件夹即路由段，`page.js` 让段可访问 |
| 共享布局 | `_app.js`、`_document.js`、`getLayout` 模式 | 嵌套的 `layout.js`；根 layout 取代 `_app` 和 `_document` |
| 默认组件类型 | — | Server Component |
| 取数据 | `getServerSideProps`、`getStaticProps`、`getInitialProps` | async Server Component + `fetch` 选项 / 路由段配置 |
| 动态路径预生成 | `getStaticPaths`（含 `fallback`） | `generateStaticParams`（`dynamicParams` 取代 `fallback`） |
| API | `pages/api/*`（API Routes） | `route.js`（Route Handlers） |
| `<head>` | `next/head` | Metadata API（`metadata` / `generateMetadata`） |
| 错误 / 404 | `pages/_error.js`、`pages/404.js` | 分层的 `error.js`、`not-found.js` |
| 路由 hook | `next/router` 的 `useRouter`（含 `pathname`、`query`、`events`） | `next/navigation` 的 `useRouter`、`usePathname`、`useSearchParams` |
| 加载状态 / 流式 | — | `loading.js`、Suspense |
| 共存 | 两者可以同时存在，便于逐页迁移；但两套路由之间跳转是**硬导航**，`<Link>` 不跨路由预取 | |

### 8.4 layout vs template

| | layout | template |
| --- | --- | --- |
| 导航时 | **保持**状态、不重新渲染 | **重新挂载**（自动带唯一 key） |
| 内部 Client Component 的 state | 保留 | 重置 |
| `useEffect` | 不重新执行 | 重新执行 |
| DOM | 保留 | 重建 |
| 内部 Suspense fallback | 只在首次加载显示 | 每次导航都显示 |
| 位置 | 外层 | 在 layout 和它的 children 之间 |
| 典型用途 | 导航栏、侧边栏 | 每次进页面都要重置的表单、每页都要触发的统计逻辑 |

### 8.5 `<Link>` vs `router.push` vs `history.pushState`

| | `<Link>` | `router.push` / `replace` | `window.history.pushState` / `replaceState` |
| --- | --- | --- | --- |
| 本质 | 扩展的 `<a>`，客户端导航 | 编程式客户端导航 | 浏览器原生 API，更新历史栈且不重新加载页面 |
| 使用位置 | Server / Client Component 都可 | 只能在 Client Component（hook） | Client Component（需要 `window`） |
| 自动预取 | **有**（进入视口时，仅生产环境） | 没有，需要可手动 `router.prefetch` | 没有 |
| 历史记录 | 默认 push；`replace` prop 改为替换 | push 新增 / replace 替换 | push 新增 / replace 替换 |
| 与 Next.js 同步 | 是 | 是 | 是：集成进 Next.js Router，与 `usePathname`、`useSearchParams` 同步 |
| 典型场景 | 页面之间的普通链接（**官方首选**） | 提交成功后跳转、条件跳转 | 只更新 URL 状态：排序、筛选、切换语言 |

### 8.6 `revalidatePath` vs `revalidateTag`（vs `router.refresh`）

| | `revalidatePath` | `revalidateTag` | `router.refresh` |
| --- | --- | --- | --- |
| 失效的维度 | 某个**路径**（页面或 layout 及其下所有页面） | 某个**数据标签**，跨所有用到它的页面 | 当前路由在浏览器的 Router Cache |
| 运行环境 | 服务端（Server Function、Route Handler） | 服务端（同左） | 客户端 |
| 影响的缓存 | Data Cache + Full Route Cache（Server Action 中还有 Router Cache） | 同左 | 只有 Router Cache |
| 前提 | 无 | 数据请求时要打 tag：`next: { tags: [...] }` 或 `unstable_cache` 的 `tags` | 无 |
| 何时真正重新取数据 | Server Function 中：正在看该路径则立即更新；Route Handler 中：下次访问时 | 下次有页面用到该 tag 时 | 立即重新请求当前路由 |
| 典型场景 | 「我改了这篇文章，刷新这个页面」 | 「CMS 里的 posts 变了，所有用到 posts 的页面都要更新」 | 「客户端想拿当前路由的最新渲染结果」 |

两者可以一起用，官方文档也说明它们目的不同，有时需要组合使用才能保证数据一致。

### 8.7 Server Actions vs Route Handlers

| | Server Actions | Route Handlers |
| --- | --- | --- |
| 定义方式 | `'use server'` 函数 | `route.ts` 里导出 `GET`/`POST`/... |
| HTTP 方法 | 只能 POST | GET、POST、PUT、PATCH、DELETE、HEAD、OPTIONS |
| 怎么被调用 | 客户端用加密、不可预测的 action ID 调用（ID 在构建之间会重新计算） | 通过文件位置决定的 URL 调用 |
| 调用方 | 你自己的 React 组件（表单、按钮、事件） | 任何 HTTP 客户端（第三方 webhook、外部应用、浏览器） |
| 和缓存/UI 集成 | 一次往返返回新 UI 和新数据；在其中 revalidate 会立即刷新 Router Cache | 在其中 revalidate **不会**立即刷新客户端 Router Cache |
| 渐进增强 | 支持（原生 form） | 不适用 |
| 并发 | 客户端目前按顺序一次派发一个 | 官方建议：需要并行处理时，放在单个 Route Handler（或单个 Server Function）内部并行 |
| 缓存 | 不适用 | v15 起 GET 默认不缓存，可用 `force-static` 开启 |
| 安全 | 仍是公开端点，需校验和鉴权；内置 ID 加密、闭包加密、Origin 校验 | 公开端点，自己做校验、鉴权、限流 |
| 首选场景 | 应用内的数据变更 | 对外 API、webhook、非 HTML 响应、代理到其他后端 |

### 8.8 Middleware 的适用场景

| 适合（官方列出） | 不适合（官方列出） |
| --- | --- |
| 读取请求后快速重定向 | 慢的数据请求 |
| 根据 A/B 实验 rewrite 到不同页面 | 会话管理 |
| 给全部或部分页面修改请求/响应头 | （另：fetch 缓存在 Middleware 里无效） |

### 8.9 `loading.tsx` vs `<Suspense>`

| | `loading.tsx` | `<Suspense>` |
| --- | --- | --- |
| 粒度 | 整个 page（及其以下） | 任意组件 |
| 写法 | 放一个文件，Next.js 自动包 Suspense | 手动包 |
| 额外好处 | fallback 会被预取；让动态路由可以「部分预取」，点击后立刻显示骨架 | 边界外内容立即发送 |

---

## 第九部分 · 一页速查清单

**渲染位置**
- [ ] layout / page 默认是 Server Component；`'use client'` 只加在交互组件的入口文件
- [ ] RSC Payload = Server Component 渲染结果 + Client Component 占位与 JS 引用 + 传给 Client 的 props
- [ ] 首次加载：HTML（不可交互）→ RSC Payload 对齐组件树 → JS hydrate；后续导航只要 RSC Payload
- [ ] Server → Client 的 props 必须可序列化：普通函数不行，Server Action、Promise、JSX 可以
- [ ] Client Component 里嵌 Server Component：通过 `children` / props 传（interleaving）
- [ ] 服务端专用模块加 `import 'server-only'`

**渲染时机**
- [ ] 让路由变动态：`cookies` `headers` `connection` `draftMode` `searchParams` `unstable_noStore` `fetch no-store`、`force-dynamic`、`revalidate = 0`
- [ ] v15：不写 `cache` 的 fetch 不进 Data Cache，但不会单独让路由变动态
- [ ] ISR：`revalidate = N`，过期后第一个请求拿旧页面并触发后台再生成；多个值取最小；静态导出不支持
- [ ] `generateStaticParams` 必须返回数组；`dynamicParams = false` 时未列出的参数 404
- [ ] 静态路由里的 `useSearchParams` 要包 `<Suspense>`，否则构建失败
- [ ] PPR 在 v15 是实验性：`experimental.ppr: 'incremental'` + `experimental_ppr = true`

**路由**
- [ ] 层级：layout > template > error > loading > not-found > page
- [ ] `error.tsx` 接不住同段 layout 的错误；根 layout 的错误靠 `global-error.tsx`（需自带 html/body）
- [ ] `route.ts` 不能和同段 `page.tsx` 共存
- [ ] v15：`params`、`searchParams` 是 Promise
- [ ] 并行路由 `@slot`：不影响 URL；硬导航时不匹配的 slot 渲染 `default.js`，没有就 404
- [ ] 拦截路由 `(.)` `(..)` `(..)(..)` `(...)`：按路由段算，不按文件夹
- [ ] layout 导航时不重新渲染，拿不到最新 `searchParams` / `pathname`
- [ ] `<Link>` 预取：只在生产环境；静态路由完整预取，动态路由预取到 `loading.js`
- [ ] `history.pushState/replaceState` 会和 `usePathname`、`useSearchParams` 同步
- [ ] `redirect` 会 throw，放在 try 外面；Server Action 中 303，其他 307；`permanentRedirect` 308

**数据**
- [ ] 页面数据在 Server Component 里直接取，不要 fetch 自己的 Route Handler
- [ ] 多个独立请求：先发起再 `Promise.all`
- [ ] 非 fetch 的数据去重：React `cache()`
- [ ] Server Action：只走 POST、是公开端点、要校验和鉴权、按顺序执行（别拿来读数据）
- [ ] 改完数据：先 `revalidatePath/Tag`，再 `redirect`
- [ ] 预期错误作为返回值 + `useActionState`；`useFormStatus` 写在 form 的子组件里
- [ ] Route Handler：v15 GET 默认不缓存，`force-static` 开启；其他方法永不缓存

**缓存**
- [ ] 四层：Request Memoization（一次请求）/ Data Cache（持久，跨部署）/ Full Route Cache（持久，部署清空）/ Router Cache（浏览器内存）
- [ ] v15 三个默认值变化：fetch 不缓存、GET handler 不缓存、Router Cache 不复用 page（`staleTimes.dynamic` 0）
- [ ] 时间重新验证 = stale-while-revalidate；按需重新验证 = 直接清除
- [ ] `revalidatePath/Tag` 在 Server Action 里会刷新客户端 Router Cache，在 Route Handler 里不会立即刷新
- [ ] `router.refresh()` 只清 Router Cache，不动 Data Cache / Full Route Cache
- [ ] 验证缓存用 `next build && next start`，不要用 dev

**周边**
- [ ] Middleware：每个项目一个，用 `matcher` 限定；默认 Edge，v15.5 起可用 Node.js；不适合慢请求和会话管理
- [ ] `NEXT_PUBLIC_` 在构建时内联，部署后改不了；动态 `process.env[key]` 不会被内联
- [ ] Metadata 只能在 Server Component；浅合并；`title.template` 只作用于子段
- [ ] `next/font` 自托管、无布局偏移；`next/image` 远程图要配置地址并给尺寸；`next/script` 默认 `afterInteractive`
- [ ] 生产环境 Server Component 错误只给通用 message，用 `digest` 查日志；错误边界接不住事件处理函数里的错误

**性能与部署**
- [ ] Server Component 自动代码分割；Client Component 用 `next/dynamic` / `React.lazy` 懒加载
- [ ] `ssr: false` 只能在 Client Component 里用
- [ ] `output: 'standalone'`：最小文件集 + `server.js`，需手动复制 `public` 和 `.next/static`
- [ ] `output: 'export'`：纯静态，不支持 ISR、Server Actions、Middleware、cookies、拦截路由等
