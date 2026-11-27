# 隐私政策和用户协议补的话

> 2026-11-27 起草。原因：上线网页导入（[web-docs-source.md](../rag/web-docs-source.md)）和入库内容审核（[content-safety.md](content-safety.md)）以后，现在的文案没有写到这两件事。
> 文案在 `packages/core/src/locales/{en,zh}/legal.ts`；改完把 `apps/web/src/lib/contact.ts` 的 `LEGAL_UPDATED` 改成改的那天。
> **2026-11-27 作者让我检查后直接放进去了**（`legal.ts` 中英两份，`LEGAL_UPDATED` 改成 2026-11-27）。检查时改了四处（见最后「检查时改了什么」），线上用的是改过的版本，以 `legal.ts` 为准。这是产品上的写法，不是法律意见。

## 隐私政策 ·「和谁共享」加两条

**English**

> Content checks. When a document is added to a library, its text (and, for scanned pages, the photos) is sent to OpenAI's moderation service to check for illegal content, such as sexual content involving minors. OpenAI processes it only to return the result. A document that fails this check is deleted and is not added.

> Web pages you import. When you import a web page, our server downloads that page from the website for you, so the website sees our server, not you. We keep the page's text in your library together with its address and the date it was retrieved.

**中文**

> 内容检查。文档放进知识库时，它的文字（拍照上传的还有照片）会发给 OpenAI 的内容审核服务，检查有没有违法内容（例如涉及未成年人的性内容）。OpenAI 只用它返回检查结果。没通过检查的文档会被删除，不会放进知识库。

> 你导入的网页。导入网页时，由我们的服务器替你从那个网站下载这一页，所以网站看到的是我们的服务器，而不是你。网页的文字和它的网址、抓取日期一起存在你的知识库里。

## 用户协议 ·「你的内容」加三条

**English**

> Web pages. A web page you import is saved only in your own library, with a link back to the original. Only import pages you are allowed to use. We follow each website's rules: we don't import pages whose site asks not to be copied (for example through robots.txt or a "noai" tag) or that need a login.

> Illegal content. We check documents for illegal content when they are added and delete them if we find any. We may suspend accounts that upload illegal content.

> Removal requests. If you own the rights to something stored in Askfolio and want it removed, email us at the address on the Support page. We will remove it.

**中文**

> 网页。你导入的网页只存在你自己的知识库里，并带有回到原网页的链接。只导入你有权使用的网页。我们遵守各网站的规则：网站要求不被复制的（例如通过 robots.txt 或「noai」标记）、或需要登录才能看的网页，不会导入。

> 违法内容。文档放进知识库时我们会检查有没有违法内容，发现就删除；上传违法内容的账号可能会被停用。

> 删除请求。如果你是某项内容的权利人，希望我们删除存在 Askfolio 里的它，请发邮件到「支持」页上的地址，我们会删除。

## 作者确认后要做的

1. 把上面的文字放进 `legal.ts`（英文 `en`、中文 `zh` 两份，位置如标题所写）
2. `LEGAL_UPDATED` 改成改的那天
3. 配好线上的 `ASKFOLIO_MODERATION_API_KEY`（OpenAI 的 key）——没配之前其实不审核，文案就不该先写「会检查」

## 检查时改了什么（2026-11-27）

1. 「OpenAI 只用它返回检查结果」说得太满（OpenAI 会按它自己的规则短期保留接口数据）→ 改成和其他服务商同样的说法：「处理这些数据是为了给我们返回检查结果」
2. 拆开放：「导入的网页内容（文字、网址、抓取日期、许可证）」放进「我们收集什么」；「由我们的服务器替你下载，网站看不到你的设备和账号」放在「会提供给谁」
3. 删除请求：「我们会删除」→「核实后，请求成立就删除」（防止有人冒充权利人恶意要求删别人的东西）
4. 没通过检查的：「文档会被删除」→「内容会被删除，不会放进知识库」（代码实际是删掉原文件、文字、照片，文档那一条留着显示「失败」，用户知道发生了什么）

**上线前必须配好 `ASKFOLIO_MODERATION_API_KEY`**：文案写了「会检查」，没配 key 时代码其实不审核（线上会报警 L0208）。

