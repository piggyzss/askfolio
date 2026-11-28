/**
 * 后端 API 客户端.
 *
 * 这个文件只在**服务端**运行 (Server Components 和 Server Actions 里调用).
 * 所以它可以安全地读 process.env.ASKFOLIO_API_URL 这种不带 NEXT_PUBLIC_ 前缀的变量,
 * 以后换成真鉴权时也可以在这里读 httpOnly cookie - 浏览器永远看不到这些.
 *
 * Day 2 起, 类型不再手写, 而是从后端的 OpenAPI 规范生成:
 *
 *   FastAPI 的 Pydantic 模型 + 路由
 *     → pnpm gen:api (services/api/scripts/export_openapi.py 导出 lib/openapi.json)
 *     → openapi-typescript 生成 lib/api-types.ts (不要手改)
 *     → 本文件用 openapi-fetch 发请求, URL, 参数, 请求体, 响应体全部有类型检查
 *
 * 契约只有一份来源: 后端改了字段名, 重新 gen:api 后这里会**编译失败**,
 * 而不是等到运行时在页面上炸出 undefined.
 * (手写版本时期就已经漂移了一次: 手写的 Document 类型漏掉了 owner_id.)
 *
 * 这个文件现在只剩三件事: 认证头 (从登录会话取用户 id), 把错误变成 ApiError, 给页面一组好用的函数名.
 */

// 客户端组件不小心 (值) 导入这个文件时, 构建直接报错, 而不是把密钥打包进浏览器的 JS. 只导入类型 (import type) 没关系
import "server-only";
import createClient from "openapi-fetch";
import { getUserId } from "@/lib/auth/session";
import type { components, LearnAnswer, LearnRoundCreate, paths } from "@askfolio/core/api";
import { ApiError, checked, ErrorCode, unwrap, unwrapEmpty } from "@askfolio/core/api";

const API_URL = process.env.ASKFOLIO_API_URL ?? "http://localhost:8000";

// 服务间密钥 (Day 3). 线上 FastAPI 只接受带这个头的请求, 见 services/api/app/deps.py.
// 和 ASKFOLIO_API_URL 一样没有 NEXT_PUBLIC_ 前缀: 它只存在于 Next.js 服务端, 浏览器永远拿不到.
// 本地不设, 后端也不检查.
const INTERNAL_API_KEY = process.env.ASKFOLIO_INTERNAL_API_KEY;

const client = createClient<paths>({
  baseUrl: API_URL,
  headers: INTERNAL_API_KEY ? { "X-Internal-Key": INTERNAL_API_KEY } : {},
});

/**
 * 每个请求发出前, 从登录会话里取当前用户 id, 放进 X-User-Id.
 *
 * 以前这里是写死的 demo-user (认证的替身). FastAPI 那边完全没改: 它照旧按 X-User-Id 隔离数据,
 * 只是这个值现在是真实登录用户的 id ("github:12345" 这种).
 *
 * 没有会话就直接抛 401, **不发请求** - 宁可报错, 也不能带着空的或别人的 id 去后端.
 * middleware 已经挡掉了未登录的请求, 这里是第二道防线.
 */
client.use({
  async onRequest({ request }) {
    const userId = await getUserId();
    if (!userId) {
      throw ApiError.of(ErrorCode.UNAUTHORIZED, "no session");
    }
    request.headers.set("X-User-Id", userId);
    return request;
  },
});

// 对外的类型在共享包里 (手机 App 也用): 页面代码照旧从这里 import, 不需要知道共享包的存在
export type KnowledgeBaseShare = components["schemas"]["KnowledgeBaseShare"];

export type {
  AnswerPreferences,
  AnswerSource,
  AskHistoryItem,
  Document,
  DocumentStatus,
  GenerationSettings,
  KnowledgeBase,
  LearnAnswer,
  LearnFeedback,
  LearnFollowUp,
  LearnGoal,
  LearnLesson,
  LearnOverview,
  LearnQuestion,
  LearnReport,
  LearnRound,
  LearnRoundCreate,
  LearnSectionDetail,
  LearnSource,
  LlmSettings,
  ProfileSettings,
  UsageSummary,
  Visibility,
} from "@askfolio/core/api";
type LlmCredentialInput = components["schemas"]["LlmCredentialSave"];
type KnowledgeBaseInput = components["schemas"]["KnowledgeBaseCreate"];
type KnowledgeBasePatch = components["schemas"]["KnowledgeBaseUpdate"];

// 拆外壳 + 把错误变成 ApiError: unwrap / checked / unwrapEmpty 在 @askfolio/core/api (envelope.ts, 和手机 App 共用).
// openapi-fetch 不抛异常, 而是返回 { data, error, response }: 4xx/5xx 时 error 有值, data 是 undefined.
// 这和原生 fetch 是同一个道理 - HTTP 500 不会 reject, 只有网络层失败才抛 -
// 区别是类型系统会逼你处理 error: 不检查就拿 data, 类型是 `T | undefined`, 编译不过. 所以每个请求都过一道 unwrap.

/**
 * 拉取当前用户的知识库列表.
 *
 * cache: "no-store" 表示每次请求都真去后端取. Next.js 15 的 fetch 默认就不缓存,
 * 但显式写出来更清楚: 知识库列表刚新建 / 删除完就要看到最新的.
 */
export async function listKnowledgeBases() {
  return unwrap(await client.GET("/knowledge-bases", { cache: "no-store" }), "Loading libraries");
}

/** 别人通过分享链接分享给我的知识库 (首页「分享给我的」) */
export async function listSharedKnowledgeBases() {
  return unwrap(await client.GET("/knowledge-bases/shared", { cache: "no-store" }), "Loading shared libraries");
}

// - 分享链接 (主人): 看、生成、停止; 读者: 加入、退出 (services/api/app/modules/knowledge_bases/service.py) -

export async function getShare(kbId: string) {
  return unwrap(
    await client.GET("/knowledge-bases/{kb_id}/share", { params: { path: { kb_id: kbId } }, cache: "no-store" }),
    "Loading share link",
  );
}

export async function startSharing(kbId: string) {
  return unwrap(await client.POST("/knowledge-bases/{kb_id}/share", { params: { path: { kb_id: kbId } } }), "Sharing");
}

export async function stopSharing(kbId: string) {
  return unwrap(await client.DELETE("/knowledge-bases/{kb_id}/share", { params: { path: { kb_id: kbId } } }), "Stopping sharing");
}

export async function joinShare(token: string) {
  return unwrap(await client.POST("/shares/{token}/join", { params: { path: { token } } }), "Joining");
}

export async function leaveShare(kbId: string) {
  unwrapEmpty(await client.DELETE("/knowledge-bases/{kb_id}/share/me", { params: { path: { kb_id: kbId } } }), "Leaving");
}

/** 创建知识库. 被 Server Action 调用. */
export async function createKnowledgeBase(input: KnowledgeBaseInput) {
  return unwrap(await client.POST("/knowledge-bases", { body: input }), "Creating library");
}

/** 修改名称 / 描述 / 可见性. 只传要改的字段. */
export async function updateKnowledgeBase(id: string, patch: KnowledgeBasePatch) {
  return unwrap(
    await client.PATCH("/knowledge-bases/{kb_id}", { params: { path: { kb_id: id } }, body: patch }),
    "Updating library",
  );
}

/** 删除 (软删除). */
export async function deleteKnowledgeBase(id: string) {
  unwrapEmpty(await client.DELETE("/knowledge-bases/{kb_id}", { params: { path: { kb_id: id } } }), "Deleting library");
}

export async function deleteDocument(docId: string) {
  unwrapEmpty(await client.DELETE("/documents/{doc_id}", { params: { path: { doc_id: docId } } }), "Deleting document");
}

export async function getKnowledgeBase(id: string) {
  return unwrap(
    await client.GET("/knowledge-bases/{kb_id}", {
      params: { path: { kb_id: id } },
      cache: "no-store",
    }),
    "Loading library",
  );
}

export async function listDocuments(kbId: string) {
  return unwrap(
    await client.GET("/knowledge-bases/{kb_id}/documents", {
      params: { path: { kb_id: kbId } },
      cache: "no-store",
    }),
    "Loading documents",
  );
}

/**
 * 上传文档. 返回 created=false 表示同一文件已上传过 (后端返回 200 而不是 201).
 *
 * 生成器在这里有一个已知的不完美: OpenAPI 用 `type: string, format: binary` 描述文件,
 * openapi-typescript 把它映射成 TS 的 string, 而我们手里是 File. 所以 body 处要做一次断言,
 * 再用 bodySerializer 把它装进 FormData.
 *
 * 传 FormData 时不能手写 Content-Type - multipart 需要 boundary=...,
 * 只有 fetch 自己生成才带得上 (openapi-fetch 看到 FormData 会自动去掉默认的 JSON 头).
 */
export async function uploadDocument(kbId: string, file: File) {
  const result = await client.POST("/knowledge-bases/{kb_id}/documents", {
    params: { path: { kb_id: kbId } },
    body: { file: file as unknown as string },
    bodySerializer: () => {
      const form = new FormData();
      form.append("file", file, file.name);
      return form;
    },
  });
  const document = unwrap(result, "Upload");
  return { document, created: result.response.status === 201 };
}

/** 从网页导入一个文档: 后端去抓 (守 robots.txt 等规矩), 和上传一样排队建索引. 201 = 新建, 200 = 同一个网页 (内容也一样) 已经导入过 */
export async function importWebPage(kbId: string, url: string) {
  const result = await client.POST("/knowledge-bases/{kb_id}/documents/web", {
    params: { path: { kb_id: kbId } },
    body: { url },
  });
  const document = unwrap(result, "Import web page");
  return { document, created: result.response.status === 201 };
}

export async function retryDocument(docId: string) {
  return unwrap(
    await client.POST("/documents/{doc_id}/retry", { params: { path: { doc_id: docId } } }),
    "Retry",
  );
}

/**
 * 流式问答 (Day 4). 返回 FastAPI 的 SSE 响应体, 原样交给 route handler 转发给浏览器.
 *
 * parseAs: "stream": openapi-fetch 不去解析响应体, 直接把 ReadableStream 交给我们 -
 * 默认它会 await response.json(), 那样就得等整个回答生成完, 流式就没了.
 * URL, 路径参数, 请求体照样有类型检查.
 *
 * signal: 浏览器断开 (关页面, 点 Stop) 时, route handler 会把这个信号 abort,
 * fetch 随之断开和 FastAPI 的连接 → FastAPI 取消生成器 → 关掉和模型服务商的连接.
 * 少了这一环, 用户走了, 模型还在后台一直生成, 一直计费.
 *
 * 错误 (404/422/502/503) 是在流开始之前返回的普通 JSON, checked 照常把它变成 ApiError.
 */
/** conversationId: 多轮对话的会话 id (同一段对话里的追问带同一个), 不传就是独立的一问 */
export async function askStream(kbId: string, question: string, signal: AbortSignal, conversationId?: string) {
  return checked(
    await client.POST("/knowledge-bases/{kb_id}/ask", {
      params: { path: { kb_id: kbId } },
      body: { question, conversation_id: conversationId ?? null },
      parseAs: "stream",
      signal,
    }),
    "Ask",
  );
}

/**
 * 问答历史, 最新的在前, 每次一页 (只有主人能看).
 * before: 上一页最早那条的 id, 取比它更早的; total 是全部条数, 用来判断上面还有没有.
 */
export async function listAskHistory(kbId: string, before?: string) {
  return unwrap(
    await client.GET("/knowledge-bases/{kb_id}/history", {
      params: { path: { kb_id: kbId }, query: { before } },
      cache: "no-store",
    }),
    "Loading history",
  );
}

/** 一个文档 (独立的文档查看页用; 知识库页从列表里直接找, 不单独请求). */
export async function getDocument(docId: string) {
  return unwrap(
    await client.GET("/documents/{doc_id}", { params: { path: { doc_id: docId } }, cache: "no-store" }),
    "Loading document",
  );
}

/** 文档的文本内容 (文档抽屉). 超过 20 万字符只返回前面部分, truncated=true. */
export async function getDocumentContent(docId: string) {
  return unwrap(
    await client.GET("/documents/{doc_id}/content", { params: { path: { doc_id: docId } }, cache: "no-store" }),
    "Loading document content",
  );
}

/**
 * 原始文件 (PDF 查看器用): 返回后端的响应, 由 Route Handler 原样转给浏览器 (不读进内存).
 * 失败时抛 ApiError (没权限 / 不存在都是 404).
 */
export async function getDocumentFile(docId: string, signal: AbortSignal) {
  const result = await client.GET("/documents/{doc_id}/file", {
    params: { path: { doc_id: docId } },
    parseAs: "stream",
    cache: "no-store",
    signal,
  });
  checked(result, "Loading document file");
  return result.response;
}

/** 当前用户的模型设置: 可选的服务商, 存着的 key (只有后 4 位), 今天的免费额度. */
export async function getLlmSettings() {
  return unwrap(await client.GET("/me/llm-settings", { cache: "no-store" }), "Loading settings");
}

/** 保存自己的 key / 模型. 后端会先用它请求一次, 通过了才存. api_key 不传 = 沿用已存的. */
export async function saveLlmCredential(input: LlmCredentialInput) {
  return unwrap(await client.PUT("/me/llm-settings/credential", { body: input }), "Saving API key");
}

export async function deleteLlmCredential() {
  return unwrap(await client.DELETE("/me/llm-settings/credential"), "Removing API key");
}

/** 改设置里的几项: 先用谁的 key, 回答偏好, 模型参数. 只改传了的那几项 */
export async function updateLlmPreference(patch: components["schemas"]["LlmPreferenceUpdate"]) {
  return unwrap(await client.PATCH("/me/llm-settings", { body: patch }), "Updating settings");
}

/** 这个月的用量 (回答次数, token), 按免费回答 / 自己的 key 分开 */
export async function getUsage() {
  return unwrap(await client.GET("/me/usage", { cache: "no-store" }), "Loading usage");
}

// - 学习 (Learn 标签): 后端的 app/modules/learn/router.py -

/** 总览: 文档 → 节 (带当前用户的掌握程度), 没做完的一轮. */
export async function getLearnOverview(kbId: string) {
  return unwrap(
    await client.GET("/knowledge-bases/{kb_id}/learn", { params: { path: { kb_id: kbId } }, cache: "no-store" }),
    "Loading learn overview",
  );
}

/** 一节: 整节原文 + 当前用户在这一节答过的题. */
export async function getLearnSection(kbId: string, sectionId: string) {
  return unwrap(
    await client.GET("/knowledge-bases/{kb_id}/learn/sections/{section_id}", {
      params: { path: { kb_id: kbId, section_id: sectionId } },
      cache: "no-store",
    }),
    "Loading section",
  );
}

/** 开一轮: 后端出好 10 道题 (调模型, 要等几秒), 返回第 1 题. */
export async function startLearnRound(kbId: string, input: LearnRoundCreate) {
  return unwrap(
    await client.POST("/knowledge-bases/{kb_id}/learn/rounds", { params: { path: { kb_id: kbId } }, body: input }),
    "Starting a round",
  );
}

/** 语音作答说完后: 对照题目和原文改掉听错的字 (中英混说时英文术语常被听成汉字) */
export async function fixDictation(roundId: string, text: string) {
  return unwrap(
    await client.POST("/learn/rounds/{round_id}/dictation", { params: { path: { round_id: roundId } }, body: { text } }),
    "Fixing a dictated answer",
  );
}

/** 最近一份学习报告; 还没生成过是 null */
// - 编程题 (后端 app/modules/learn/coding/, 代码在沙箱里跑 app/sandbox/; 和 Learn 同一道门) -

export type CodingExercise = components["schemas"]["CodingExercise"];
export type CodingResult = components["schemas"]["CodingResult"];

export async function createCodingExercise(kbId: string) {
  return unwrap(
    await client.POST("/knowledge-bases/{kb_id}/coding", { params: { path: { kb_id: kbId } }, body: {} }),
    "Writing a coding exercise",
  );
}

export async function getCodingExercise(id: string) {
  return unwrap(
    await client.GET("/coding/{exercise_id}", { params: { path: { exercise_id: id } }, cache: "no-store" }),
    "Loading coding exercise",
  );
}

export async function submitCode(id: string, code: string) {
  return unwrap(
    await client.POST("/coding/{exercise_id}/submit", { params: { path: { exercise_id: id } }, body: { code } }),
    "Running your code",
  );
}

// - 知识点图谱 (GraphRAG, 后端 app/modules/knowledge_graph/) -

export async function getGraph(kbId: string) {
  return unwrap(
    await client.GET("/knowledge-bases/{kb_id}/graph", { params: { path: { kb_id: kbId } }, cache: "no-store" }),
    "Loading concept map",
  );
}

/** 开始生成 (后台跑), 马上返回「生成中」 */
export async function buildGraph(kbId: string) {
  return unwrap(
    await client.POST("/knowledge-bases/{kb_id}/graph", { params: { path: { kb_id: kbId } } }),
    "Building concept map",
  );
}

// - 间隔重复复习 (后端 app/modules/learn/review/, 和 Learn 同一道门) 和每日计划 (app/modules/agenda/) -

export type ReviewDeck = components["schemas"]["ReviewDeck"];
export type ReviewCard = components["schemas"]["ReviewCard"];
export type ReviewOutcome = components["schemas"]["ReviewOutcome"];
export type ReviewAnswer = components["schemas"]["ReviewAnswer"];
export type Today = components["schemas"]["Today"];

export async function getReviewDeck(kbId: string) {
  return unwrap(
    await client.GET("/knowledge-bases/{kb_id}/review", { params: { path: { kb_id: kbId } }, cache: "no-store" }),
    "Loading review cards",
  );
}

export async function reviewCard(cardId: string, body: ReviewAnswer) {
  return unwrap(
    await client.POST("/review/cards/{card_id}", { params: { path: { card_id: cardId } }, body }),
    "Reviewing a card",
  );
}

/** 首页「今天」: 各知识库今天到期多少张、大约几分钟、后台 Agent 写的一句提醒 */
export async function getToday() {
  return unwrap(await client.GET("/me/today", { cache: "no-store" }), "Loading today");
}

export async function refreshToday() {
  return unwrap(await client.POST("/me/today/refresh"), "Refreshing today");
}

// - 按样卷出题 (后端 app/modules/learn/exams/, 和 Learn 同一道门) -

export type Exam = components["schemas"]["Exam"];
export type ExamBlueprint = components["schemas"]["ExamBlueprint"];
type Locale = "en" | "zh";

/** 读样卷的格式 (这个知识库里的一份文档当样卷) */
export async function readExamBlueprint(kbId: string, sampleDocId: string, locale: Locale) {
  return unwrap(
    await client.POST("/knowledge-bases/{kb_id}/exams/blueprint", {
      params: { path: { kb_id: kbId } },
      body: { sample_doc_id: sampleDocId, locale },
    }),
    "Reading the sample paper",
  );
}

/** 按 (用户确认过的) 蓝图出一套卷子; 样卷本身不拿来出题 */
export async function createExam(kbId: string, blueprint: ExamBlueprint, sampleDocId: string, locale: Locale) {
  return unwrap(
    await client.POST("/knowledge-bases/{kb_id}/exams", {
      params: { path: { kb_id: kbId } },
      body: { blueprint, exclude_doc_id: sampleDocId, locale },
    }),
    "Writing the exam",
  );
}

export async function listExams(kbId: string) {
  return unwrap(
    await client.GET("/knowledge-bases/{kb_id}/exams", { params: { path: { kb_id: kbId } }, cache: "no-store" }),
    "Loading exams",
  );
}

export async function getExam(examId: string) {
  return unwrap(
    await client.GET("/exams/{exam_id}", { params: { path: { exam_id: examId } }, cache: "no-store" }),
    "Loading exam",
  );
}

export async function submitExam(examId: string, answers: Record<string, string>) {
  return unwrap(
    await client.POST("/exams/{exam_id}/submit", { params: { path: { exam_id: examId } }, body: { answers } }),
    "Submitting exam",
  );
}

export async function getLatestReport(kbId: string) {
  return unwrap(
    await client.GET("/knowledge-bases/{kb_id}/learn/reports/latest", { params: { path: { kb_id: kbId } }, cache: "no-store" }),
    "Loading study report",
  );
}

/** 生成一份学习报告 (数字后端算, 点评用界面语言写) */
export async function generateReport(kbId: string, locale: "en" | "zh") {
  return unwrap(
    await client.POST("/knowledge-bases/{kb_id}/learn/reports", { params: { path: { kb_id: kbId } }, body: { locale } }),
    "Generating study report",
  );
}

/** 交一道题 (或者它的追问): 返回批改 + 下一题 / 追问 / 收获. */
export async function answerLearnRound(roundId: string, input: LearnAnswer) {
  return unwrap(
    await client.POST("/learn/rounds/{round_id}/answer", { params: { path: { round_id: roundId } }, body: input }),
    "Answering",
  );
}

/** 一轮现在的状态 (Continue, 刷新页面). 不推进. */
export async function getLearnRound(roundId: string) {
  return unwrap(
    await client.GET("/learn/rounds/{round_id}", { params: { path: { round_id: roundId } }, cache: "no-store" }),
    "Loading round",
  );
}

export type LearnSettings = components["schemas"]["LearnSettings"];

/** 学习设置: 题型 + 每轮几道题. 每个人一份, 所有知识库通用 (设置页 Preferences → Learn) */
export async function getLearnSettings() {
  return unwrap(await client.GET("/me/learn-settings", { cache: "no-store" }), "Loading learn settings");
}

/** 改学习设置 (只改传了的), 从下一轮开始生效 */
export async function saveLearnSettings(input: components["schemas"]["LearnSettingsUpdate"]) {
  return unwrap(await client.PUT("/me/learn-settings", { body: input }), "Saving learn settings");
}

/** 关于你: 身份 + 主要用途 (后端 learner_profile 模块). answered=false 时首页弹「先认识一下你」 */
export async function getLearnerProfile() {
  return unwrap(await client.GET("/me/learner-profile", { cache: "no-store" }), "Loading about you");
}

/** 整份替换; 全空 = 跳过 (以后不再问) */
export async function saveLearnerProfile(input: components["schemas"]["LearnerProfileUpdate"]) {
  return unwrap(await client.PUT("/me/learner-profile", { body: input }), "Saving about you");
}

/** Ask 的建议问题: 从这个知识库的文档里出, 检索验证过; 各文档轮流, 新的文档在前. */
export async function listSuggestions(kbId: string) {
  return unwrap(
    await client.GET("/knowledge-bases/{kb_id}/suggestions", { params: { path: { kb_id: kbId } }, cache: "no-store" }),
    "Loading suggestions",
  );
}

/**
 * 手机 App 的 GitHub / Google 登录: 当前 (已登录的) 用户替 App 要一个一次性登录码,
 * 和 App 发起时给的 code_challenge 绑在一起. 流程见 app/mobile/ 和 services/api/app/modules/auth/services/sessions.py
 */
export async function createAppSignInCode(codeChallenge: string) {
  return unwrap(await client.POST("/auth/app-codes", { body: { code_challenge: codeChallenge } }), "Signing in to the app");
}

// - 个人资料 (设置页「个人资料」): 昵称和头像 -


export async function getProfile() {
  return unwrap(await client.GET("/me/profile", { cache: "no-store" }), "Loading profile");
}

export async function setNickname(nickname: string | null) {
  return unwrap(await client.PUT("/me/profile/nickname", { body: { nickname } }), "Saving nickname");
}

export async function uploadAvatar(file: Blob) {
  return unwrap(
    await client.PUT("/me/profile/avatar", {
      body: { file: file as unknown as string },
      bodySerializer: () => {
        const form = new FormData();
        form.append("file", file, "avatar");
        return form;
      },
    }),
    "Uploading avatar",
  );
}

// - 登录方式 (设置页「个人资料」最下面): 一个账号挂几种登录方式 (services/api/app/modules/auth/services/methods.py) -

export type SignInMethod = components["schemas"]["SignInMethod"];

export async function listSignInMethods() {
  return unwrap(await client.GET("/me/sign-in-methods", { cache: "no-store" }), "Loading sign-in methods");
}

export async function sendBindPhoneCode(phone: string, clientIp: string | null) {
  return unwrap(await client.POST("/me/sign-in-methods/phone/code", { body: { phone, client_ip: clientIp } }), "Sending code");
}

export async function bindPhone(phone: string, code: string) {
  return unwrap(await client.POST("/me/sign-in-methods/phone", { body: { phone, code } }), "Linking phone");
}

export async function unbindSignInMethod(provider: SignInMethod["provider"]) {
  return unwrap(
    await client.DELETE("/me/sign-in-methods/{provider}", { params: { path: { provider } } }),
    "Removing sign-in method",
  );
}

// - 记忆 (设置页「记忆」: Folio 记得的事, 后端 app/modules/memory/) -

export type Memory = components["schemas"]["Memory"];
export type MemorySettings = components["schemas"]["MemorySettings"];

export async function listMemories() {
  return unwrap(await client.GET("/me/memories", { cache: "no-store" }), "Loading memories");
}

export async function getMemorySettings() {
  return unwrap(await client.GET("/me/memory-settings", { cache: "no-store" }), "Loading memory settings");
}

export async function setMemoryEnabled(enabled: boolean) {
  return unwrap(await client.PUT("/me/memory-settings", { body: { enabled } }), "Saving memory settings");
}

export async function editMemory(id: string, text: string) {
  unwrapEmpty(
    await client.PATCH("/me/memories/{memory_id}", { params: { path: { memory_id: id } }, body: { text } }),
    "Editing memory",
  );
}

export async function forgetMemory(id: string) {
  unwrapEmpty(await client.DELETE("/me/memories/{memory_id}", { params: { path: { memory_id: id } } }), "Forgetting memory");
}

export async function forgetAllMemories() {
  unwrapEmpty(await client.DELETE("/me/memories"), "Forgetting all memories");
}

/** 现在整理一次 (平时后台自动整理): 读上次之后的作答和提问, 返回整理后的全部记忆 */
export async function consolidateMemories() {
  return unwrap(await client.POST("/me/memories/consolidate"), "Updating memories");
}

// - 个人访问令牌 (设置页「连接」): 给 Claude Code / Cursor 通过 MCP 查知识库用 (services/api/app/mcp/server.py) -

export type AccessToken = components["schemas"]["AccessToken"];

/** MCP 的地址: 后端的 /mcp. 设置页把它连同令牌一起写进客户端的配置命令 */
export const MCP_URL = `${API_URL.replace(/\/$/, "")}/mcp`;

export async function listAccessTokens() {
  return unwrap(await client.GET("/me/access-tokens", { cache: "no-store" }), "Loading access tokens");
}

/** 生成一个. 返回里的 token 是原文, 只有这一次 (后端只存哈希) */
export async function createAccessToken(name: string) {
  return unwrap(await client.POST("/me/access-tokens", { body: { name } }), "Creating access token");
}

export async function revokeAccessToken(id: string) {
  unwrapEmpty(
    await client.DELETE("/me/access-tokens/{token_id}", { params: { path: { token_id: id } } }),
    "Revoking access token",
  );
}

/** 注销账号: 后端删掉这个用户的全部数据 (之后要退出登录, 见 settings/actions.ts) */
export async function deleteAccount() {
  unwrapEmpty(await client.DELETE("/me"), "Deleting account");
}

export async function resetAvatar() {
  return unwrap(await client.DELETE("/me/profile/avatar"), "Resetting avatar");
}

/** 自己上传的头像图片 (原样的响应, 交给 /api/me/avatar 转给浏览器) */
export async function getAvatarImage(signal: AbortSignal) {
  const result = await client.GET("/me/profile/avatar", { parseAs: "stream", cache: "no-store", signal });
  checked(result, "Loading avatar");
  return result.response;
}
