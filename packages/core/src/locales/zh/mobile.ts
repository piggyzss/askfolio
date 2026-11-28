import type { Dictionary } from "..";

/** 只有手机 App 用 (apps/mobile): 开屏, 欢迎页, 四个标签页. 共用的 (登录方式, 错误, Learn 的状态, 提问, 知识库表单, 个人资料) 在各自的文件里 */
export const mobile: Dictionary["mobile"] = {
  splash: { hello: "嗨，我是 Folio！", line: "你的专属 AI 学习伙伴" },
  welcome: {
    slides: [
      { title: "要学习的文档太多？", sub: "交给我，再厚我都啃得动" },
      { title: "有问题随时问", sub: "回答句句有出处，Folio 绝不瞎编" },
      { title: "每天陪你练一点", sub: "越练越懂你，为你量身定制计划和题目" },
    ],
    skip: "跳过",
    start: "开始使用",
  },
  login: {
    sub: "登录后，上传第一份文档就能开始啦",
    phone: "手机号登录",
    privacy: "只保存登录需要的信息，不保存邮箱",
    /** 中国大陆以外的手机: 手机号登录降成最下面一行小字 (阿里云短信只能发 +86) */
    phoneChina: "中国大陆手机号",
  },
  phone: { title: "手机号登录", sub: "第一次用这个号码，会自动帮你建好账号", sentTo: (phone: string) => `验证码已发到 ${phone}，5 分钟内有效` },
  /** 「请更新」整屏: 后端的最低版本比这个 App 新 (features/app-config) */
  update: {
    title: "该更新 Askfolio 了",
    body: "这个版本已经连不上了。更新到最新版，知识库和练习都会照常继续。",
    button: "去 App Store 更新",
    current: (v: string) => `当前版本 ${v}`,
  },
  aiConsent: {
    title: "开始之前",
    sub: "Askfolio 用 AI 回答你的提问、给你出题。先说清楚你的数据会怎么用。",
    items: [
      { title: "发出去什么", body: "文档里和你的问题相关的段落，以及你输入的内容。如果你拍照上传，整页照片会发出去，用来识别上面的字。新加文档时，它的文字（拍照上传的还有照片）会发出去一次，检查有没有违法内容。" },
      { title: "发给谁", body: "Google Gemini：免费回答和检索你的文档。OpenAI：只用来检查新加的文档有没有违法内容。如果你填了自己的 API key，就是你选的那一家。" },
      { title: "用来做什么", body: "只用来把结果返回给你，不用于广告，也不用于追踪。" },
    ],
    policy: "查看隐私政策",
    agree: "同意并继续",
    decline: "暂不同意",
    declineHint: "不同意的话，Askfolio 没法回答和出题。点「暂不同意」会退出登录。",
  },
  /** 模型和用量: 方块上的短文案; 其余沿用 settings.* (和网页同一套) */
  model: {
    // 温度那排分段按钮的第一段 (「模型默认」放不下)
    tempDefault: "默认",
    today: "今天的免费回答",
    ofLimit: (limit: number) => ` / ${limit} 次`,
    monthFree: "本月 · 免费回答",
    monthOwn: "本月 · 你的 key",
    times: " 次",
    tokens: (n: string) => `${n} tokens`,
    switchProvider: "换一个服务商",
    addProvider: "选一个服务商",
  },
  /** 原文查看 */
  source: {
    cited: "回答引用了这一段",
    jumpTo: (section: string) => `出处在「${section}」这一节`,
    jumpBack: "回到出处",
  },
  /** 出错时的通用说明 (不是后端返回的错误: 网络断了, 手机本地出错...) */
  failed: "出了点问题，请重试",
  tabs: { learn: "学习", ask: "提问", library: "知识库", me: "我的" },
  home: {
    askTile: { title: "提问", sub: "回答都带出处" },
    /** 学习报告方块: 大数字后面的单位 (已掌握几节 / 一共几节) */
    reportUnit: (total) => ` / ${total} 节`,
    // 学习页右下角「更多练法」: 点了进「更多练法」页 (docs/ideas/learn/mobile-more-ways.md); soon 用在那一页还没做好的几行
    librariesTitle: "知识库",
    librariesUnit: " 个",
    moreTile: { title: "更多练法", soon: "即将推出", sub: "换个方式，能帮你学得更扎实" },
    tryAsking: "可以问问",
    title: "学习",
    continue: "继续",
    start: "开始",
    // 紫色大方块最上面一行小字; 文档名和章节名写在下面的大字里
    continueEyebrow: "接着做",
    nextEyebrow: "下一节",
    createFirst: "新建知识库",
    loadFailed: "没加载出来，下拉再试一次。",
  },
  ask: {
    title: "提问",
    greet: "回答只来自你的文档。",
    placeholder: (kb) => `问问 ${kb}…`,
    // 知识库里有文档, 但一份都还没处理好: 不显示提问框, 只放这一句
    processing: "文档还在处理，好了就能提问",
    // 没有能用的文档时, 禁用的提问框里的提示字
    disabledPlaceholder: "上传资料后就能提问",
    tryAsking: "可以这样问",
    copy: "复制",
    copied: "已复制",
    quizMe: "考考我",
    newQuestion: "换一个",
    hello: (name, kb) => `${name ? `${name}，你好！` : ""}关于「${kb}」的问题都可以问我，每个回答都会标出出处。`,
    collapse: "收起",
    historyMeta: (kb, count) => `${kb} · ${count}`,
  },
  library: {
    shelf: "知识库", // 和底部标签同名 (以前叫「书架」, 2026-11-25 统一)
    // 知识库卡片 (横滑切换): 大数字是几份文档; 下面一行: 有在处理的说几份在处理, 否则一共多大 (掌握几节在学习页)
    carouselUnit: () => " 份文档",
    carouselSize: (size) => `共 ${size}`,
    carouselProcessing: (n) => `${n} 份处理中`,
    carouselDocs: (n) => `${n} 份文档`,
    // 卡片下面那一行的两个小胶囊
    // 下区标题右边「···」的读屏说明
    kbActions: (name) => `${name} 的更多操作`,
    editKb: "编辑",
    removeKbShort: "删除",
    switchTo: "换一个知识库",
    docsTitle: "文档",
    upload: "上传文件",
    failed: {
      title: "有一份没读进来",
      reason: {
        noText: (name) => `${name} 里没有能读的文字，可能是扫描版`,
        missing: (name) => `${name} 的原文件找不到了，重新上传一次吧`,
        other: (name, error) => `${name}：${error}`,
      },
      retry: "再试一次",
      retrying: "正在重试…",
      remove: "删掉它",
    },
    remove: {
      title: (name) => `删除 ${name}？`,
      body: (kb) => `会从「${kb}」里移除`,
      keep: "先不删",
    },
    /** 删除整个知识库 (标题方块右上角的垃圾桶) */
    removeKb: {
      title: (name) => `删除「${name}」？`,
      body: (docs) => (docs ? `里面的 ${docs} 个文档、问答历史和学习记录都会一起删除` : "问答历史和学习记录也会一起删除"),
    },
  },
  /** 文档页 (书架上点一份文档): 头部那一行 */
  doc: { eyebrow: (kb, sections) => `${kb} · ${sections} 个章节` },
  newLibrary: { close: "关闭" },
  // 文档详情 (app/document/[id].tsx): 预览 / 索引文本 (和网页同一套) + 练习这份文档
  document: {
    // 预览 / 索引文本切换旁边的小按钮 (短词); 读屏念完整的一句
    practice: "练习",
    practiceLabel: "练习这份文档",
    openOriginal: "打开 PDF",
    originalHint: "看原来的版面：可以翻页、放大。",
    openFailed: "打不开这个文件，可以先看「索引文本」里的文字。",
    photosHint: "这份文档是用这几张照片做的。",
    photoCount: (n) => `${n} 张照片`,
  },
  // 学习页的「你的文档」: 每份一行, 点进去练这份文档
  learnDocs: {
    title: "学习进度",
    progress: (known, total) => `掌握 ${known} / ${total} 节`,
    showAll: (n) => `显示全部 ${n} 份`,
    showLess: "收起",
    next: (section) => `下一节 · ${section}`,
    allKnown: "都练熟了",
  },
  // 当前知识库还没有文档: 学习页和提问页都放这一块 (features/libraries/empty-prompt.tsx)
  // 标签页头部扫码旁边的浅色 / 深色切换 (读屏说明)
  appearance: { toDark: "换成深色", toLight: "换成浅色" },
  emptyKb: {
    // 学习页、提问页上的一条淡紫胶囊: 「『生物笔记』还是空的，去上传资料」, 点了去知识库标签直接选文件
    prompt: (name) => `${name}还是空的，`,
    promptLink: "去上传资料",
  },
  // 拍照上传 (app/photos.tsx): 扫描 / 从相册选 → 一页一页认字 → 逐页看一眼、能改 → 放进知识库
  photos: {
    entry: "拍照上传",
    entrySub: "课本、讲义、手写笔记",
    title: "拍照上传",
    intro: "拍课本、讲义或手写笔记，Askfolio 把照片上的字认出来，你对照着看一眼、改一改，就放进知识库。",
    scan: "扫描页面",
    album: "从相册选",
    more: "再扫几页",
    noScanner: "这个版本的 App 还不能扫描，可以先从相册选。",
    docTitle: "名字",
    titlePlaceholder: "比如：生物 · 第三章讲义",
    page: (n) => `第 ${n} 页`,
    waiting: "排队中…",
    reading: "正在认字…",
    remove: "删掉这页",
    earlier: "往前挪",
    later: "往后挪",
    checkHint: "对照照片看一眼，认错的地方直接改。",
    confirm: (n) => `放进知识库（${n} 页）`,
    skipped: (n) => `${n} 页没认出来，不会放进去。`,
    privacy: "照片会发给 Google Gemini 识别文字，原照片和文档保存在一起。",
    discardTitle: "不要这些照片了？",
    discardBody: "已经认出来的字也会一起丢掉。",
    discard: "不要了",
    keep: "继续",
    /** 自己的拍照页 (features/photos/page-camera.tsx): 按快门才拍 */
    camera: {
      close: "关闭相机",
      done: (n: number) => (n === 0 ? "完成" : `完成（${n}）`),
      shutter: "拍照",
      hint: "把书页放平，按下面的按钮拍。",
      tapToRemove: "点一页可以删掉。",
      full: (n: number) => `已经 ${n} 页了，一次最多这么多。`,
      removeShot: (n: number) => `删掉第 ${n} 页`,
      permission: "Askfolio 需要用相机拍你的书页。",
      allow: "允许使用相机",
      openSettings: "去设置打开",
    },
  },
  // 从别的 App 分享进来 (微信 / 邮件 / 文件里的 PDF 分享给 Askfolio): 上传页 app/share.tsx
  share: {
    title: "放进知识库",
    to: "知识库",
    upload: "上传",
    noLibrary: "先新建一个知识库，再分享一次这个文件。",
    create: "新建知识库",
    unsupported: (formats) => `Askfolio 读不了这种文件，支持 ${formats}。`,
    tooLarge: (mb) => `文件太大了，最大 ${mb} MB。`,
    failed: "没传上去，检查一下网络再试一次。",
  },
  qr: {
    entry: "扫码登录网页",
    scanTitle: "扫网页上的二维码",
    scanHint: "在电脑上打开 askfolio，把相机对准登录页上的二维码。",
    permission: "Askfolio 需要用相机扫网页上的二维码。",
    allow: "允许使用相机",
    needsUpdate: "这个版本的 App 还不能扫码。请更新到最新版，或者用 iPhone 自带的相机扫网页上的二维码。",
    notOurs: "这不是 Askfolio 的登录二维码。",
    confirmTitle: "在网页上登录？",
    confirmBody: "只有你自己刚刚打开了登录页才点确认。你为谁确认，谁就能进你的账号。",
    device: "浏览器",
    account: "账号",
    confirm: "确认登录",
    cancel: "不是我，取消",
    doneTitle: "网页已登录",
    doneBody: "可以回到电脑上继续了。",
    done: "完成",
  },
  me: {
    librariesTile: "个知识库",
    perRound: (n: number) => `每轮 ${n} 题`,
    aboutGroup: "关于",
    freeTile: "今天还剩的免费回答",
    title: "我的",
    signedIn: "已登录",
    editPhoto: "头像",
    changePhoto: "选一张照片",
    removePhoto: "移除",
    nickname: "昵称",
    modelUsage: "模型和用量",
    ownKeyShort: "自己的 Key",
    freeLeft: (left, limit) => `今天还剩 ${left} / ${limit} 次`,
    freeOff: "暂不可用",
    answerLanguage: "回答语言",
    appLanguage: "界面语言",
    appLanguages: { auto: "跟随系统", en: "English", zh: "中文" },
    signOut: "退出登录",
  },
  empty: {
    learn: { title: "练习从一份文档开始", body: "笔记、书、规范都行。Folio 会把每一节变成几道小题。" },
    ask: { title: "还没有可以问的", body: "先放一份文档进来。每个回答都出自它，并标出处。" },
    askNoFiles: { title: "这个知识库还是空的", body: "上传一个文件，马上就能问它。" },
    library: { title: "还没有知识库", body: "一个知识库就是一个主题的一组文档：一门课、一个项目、一本书。" },
    files: { title: "还没有文件", body: "Markdown、纯文本、PDF、Word 都行。每个文件会切成几节，可以提问也可以练习。" },
    steps: ["建一个知识库", "上传第一份文件", "开始提问或练习"],
    upload: "上传文件",
  },
  // 「更多练法」页 (学习页右下角的方块点进来, docs/ideas/learn/mobile-more-ways.md). 现在只有知识点图谱能用
  more: {
    title: "更多练法",
    sub: (kb: string) => `${kb} · 除了一节一节地练，还可以这样学`,
    soon: "即将推出",
    graph: { name: "知识点图谱", desc: "几份资料里的知识点连成一张图，看清它们怎么联系" },
    exam: { name: "模拟卷", desc: "照一份样卷的格式，用你的资料出一整套题" },
    coding: { name: "编程练习", desc: "写代码、自动判对错，请在电脑上做" },
  },
  // 知识点图谱 (手机端: 全图 → 一个领域 → 一条联系的抽屉; 和网页共用的文案在 kb.graph)
  graph: {
    eyebrow: (kb: string, docs: number) => `${kb} · ${docs} 份文档`,
    topic: "主题",
    areaEyebrow: (n: number) => `领域 · ${n} 个知识点`,
    linkTitle: "一条联系",
    linkMeta: (i: number, n: number, area: string) => `${i} / ${n} 条 · 和${area}`,
    buildOnWeb: "在电脑上打开这个知识库，就能生成知识点图谱。",
    conceptUnit: (_n: number) => " 个知识点",
    zoomMap: "放大看",
    onMap: "在图上看",
    mapHint: "双指放大看知识点 · 点团名看它的联系",
    clusterHint: "点关系名看出处，点下面的知识点进那个领域。",
    noLinks: "这个领域还没有和别的领域的联系。",
  },
};
