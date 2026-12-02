# 额度和上限的统一提示（以后接订阅）

> 状态：🟡 第一版已做（2026-12-01，见最后「做了什么」）：统一的错误形状、字数超了当场说、入口显示今天还剩多少、「升级 Pro」的开关。文字额度按月计数、订阅本身还没做（数字待算）。层：产品 · L5（工程化）

## 现在的样子（`services/api/app/core/config.py`，2026-12-01 改完后）

| 方式 | 上限 | 超了会怎样 |
|---|---|---|
| 上传文件 | 文件 ≤ 4 MB（`max_upload_bytes`）；正文 ≤ 30 万字（`max_document_chars`，约 300 页的书） | 4 MB 上传时就挡住；30 万字：md / txt 上传时就挡住（`DOCUMENT_TOO_LONG`），PDF / Word 要解析才知道，在入库任务里失败，文档上记着错误码，界面显示本地化的原因（以前是写死的英文） |
| 拍照 | 一份文档 ≤ 30 张（`photo_max_pages`）；每人每天 ≤ 10 页（`photo_pages_per_day`） | 有错误码 `PHOTO_PAGES_EXHAUSTED` 和文案 |
| 网页 | HTML ≤ 5 MB；正文 ≤ 30 万字；每人每天 ≤ 50 个（`web_imports_per_day`） | `WEB_PAGE_NOT_IMPORTABLE`，`details.reason = "daily_limit"` |
| 问答 / 练习 | 每天 6 次（只用网页 3 次）/ 3 轮 | 有错误码和文案 |

## 定下来的三条

1. **一种格式**：所有上限超了，后端都返回同样的错误结构：哪种上限（`kind`）、额度（`limit`）、已用（`used`）、什么时候恢复（`resets_at`，没有就空）、现在能做什么（拆开、少选、明天再来）。网页和手机各一个共用的提示组件显示它，文案进 `packages/core/src/locales/`
2. **能提前发现的提前说**：30 万字改成正式错误码 + 中英文文案，能在入库一开始就数出字数的（PDF、文本、网页）一开始就挡；拍照和网页入口旁显示「今天还剩几页 / 几个」；整站导入开始前先报「这个站有多少页、你还能导入多少」
3. **给订阅留位置**：提示组件里预留「升级 Pro」按钮，显不显示由后端开关决定（`GET /app/config` 的 `features`），不在前端写死；订阅上线只改后端配置。订阅本身见 [pricing.md](pricing.md)

## 额度怎么算（2026-12-01 定）

花钱的环节（向量、图谱）跟的是**文字量**，不是页数（一页 API 参考几百字，一页教程上万字）。所以：

```
 quota         what it measures                    sources
 ────────────  ──────────────────────────────────  ─────────────────────────────────
 text quota    characters going into a library     file upload, web page, whole site
               (shown to users as "≈ pages")
 photo quota   photos read (OCR, one call each)    photo scan (today's per-page count)
```

- **文字额度**：上传文件、单个网页、整站导入合并成一个，按实际字数扣；界面换算成「约 X 页」（约 1000 字一页）
- **照片额度**单独留着：每张照片一次识别调用，按张数算才对
- 整站导入开始前先估算：有 `llms-full.txt` 的直接算准；没有的先拿页面清单，抓前几页估平均字数，告诉用户「约 340 页、约 120 万字，本月还能导入约 30 万字，先挑几个章节」
- 每次整站导入另有页数上限（比如 200 页）：为了不给对方网站添负担，和额度无关
- **添加公共库不扣额度**（平台出一次钱）
- **公共库数量**也走这套提示（`kind` = 公共库）：免费 3 个、Pro 25 个（见 [web-docs-source.md](../rag/web-docs-source.md)「公共知识库」）
- 具体数字（免费每月多少字）先跑 `uv run python -m scripts.llm_costs` 算出每 1 万字入库的成本再定

## 做了什么（2026-12-01，分支 `quota-notice`）

```
 backend raises a limit error                    frontend (web + mobile, packages/core/src/api/limits.ts)
 details = quota_details(kind, limit, used,  ──▶  limitOf(error)      → { kind, limit, used, resetsAt } | null
                         resets_at, **old)        limitMessage(e, t)  → errorMessage + one line it didn't say
   + old top-level fields (old apps read them)                          ("Resets at 08:00." / "This one has 412,300.")
                                                  limitNotice(e, t, features.upgrade_offer) → { text, upgrade }
 GET /import-quotas  ──────────────────────────▶  leftToday(...)      → "47 of 50 left today" at the entry
```

**后端**
- `app/core/errors.py`：`quota_details()`，所有超额错误的 `details.quota` 都是 `{kind, limit, used, resets_at}`；`kind` 有 `ask` `learn` `photo_pages` `web_imports` `access_tokens` `file_size` `document_chars` `public_libraries` `stored_documents` `stored_pages`（每人的存储上限，`documents/services/storage.py`；买断制所有人一样，所以不带「升级」）。原来顶层的 `limit` / `resets_at` / `reason` / `app_limit` 照旧（已经装在用户手机上的旧版 App 读它们）
- 新错误码 `DOCUMENT_TOO_LONG = 4130202`（`DocumentTooLongError`）：md / txt 上传时当场查（`documents/services/documents.py`；导入的网页存成 Markdown 走同一个上传，所以也在这里查）；PDF / Word 在入库任务里查，`PermanentJobError` 可以带 `user_code` + `details`，worker 记到文档的 `error_code` / `error_details` 上
- 用到 `quota_details` 的地方：免费提问 / 练习（`settings/services/llm_access.py`）、照片（`documents/photos/service.py`）、网页每天的次数、访问令牌个数（`auth/services/access_tokens.py`）、文件大小、字数
- `GET /import-quotas`（`documents/services/quotas.py`）：今天识别了几页照片、导入了几个网页，上限、重置时间；只读，和扣额度用同一个计数（网页的计数器名字只在 `web_import.quota_key` 一处拼）。「今天」一律按 UTC 零点切，三处都用 `app/core/days.py` 的 `utc_day`
- 网页导入的次数在去抓之前扣，抓不成、存不进（网站不让、正文太长）**也不退**：这个上限防的是拿我们的服务器去刷别的网站，每一次请求都已经发出去了
- 后端开关 `features.upgrade_offer`（`ASKFOLIO_UPGRADE_OFFER_ENABLED`，默认关）
- 测试：`tests/test_quota_notice.py`，改了 `test_errors.py`（文件大小带 quota）、`test_documents.py`（md 上传时拒；入库任务里失败时文档带错误码）

**共享包** `packages/core/src/api/limits.ts`（叫 limit 不叫 quota：`quota.ts` 已经是「这次提问用谁的模型」）：`limitOf` `limitLine` `limitMessage` `limitNotice`（一句话 + 要不要带「升级」，网页各处的错误提示都用它）`leftToday` `showUpgrade` `documentFailure`；文案在 `locales/{en,zh}/errors.ts` 的 `limits` 和 `codes.documentTooLong*`；测试 `limits.test.ts`。**重置时间由字典自己按语言格式化**（`limits.resetsAt(iso)`），调用方不用传 locale：以前要传，手机上忘了传，中文界面显示英文时间

**网页**
- 上传（`features/documents/actions.ts`）：字数超了也留在页面上提示（以前没列进预期的错误码，会抛到错误边界），提示里带「这份有多少字」
- 「添加网页」弹窗：打开时显示「今天还剩 47 / 50」；出错提示用 `limitNotice`
- 失败的文档（列表、抽屉）：有错误码的显示本地化原因（`features/documents/utils/failure.ts`）
- 提问、练习的额度用完：提示后面补「几点重置」；练习里撞了上限一律是黄色「警告」
- 「升级 Pro」：开关开着且这种上限订阅能放宽时，在提示后面加一个链接（句子后面用 `components/ui/upgrade-link.tsx`；通知用 `Toast` 的可选 `action`），去 `routes.upgrade`（`/upgrade`）
- e2e：`e2e/limits.spec.ts`（md 字数超了当场拒、带字数，不出现升级；弹窗显示今天还剩几个）

**手机**
- 所有错误走 `src/api/error-text.ts`，换成 `limitMessage`：主句后面自动补一句
- 知识库标签「拍照上传」那一行带「今天还剩 7 / 10」（`features/libraries/import-quotas.ts`，每次回到这一页重新取）；「从网页添加」抽屉打开时显示今天还剩几个（同一个 hook，`useImportQuotas(open)`）
- 失败卡片：有错误码的显示本地化原因
- **手机上先不放「升级 Pro」**：iPhone App 里不能链到网页付款，要等订阅做成 App 内购买

**打开 `features.upgrade_offer` 之前必须先做**：`/upgrade` 这一页（现在没有，开关关着时没人点得到）和订阅本身（见 [pricing.md](pricing.md)）；手机要 App 内购买。

**还没做**：文字额度按月计数（等算出成本定数字）、整站导入开始前的估算（等整站导入）。
