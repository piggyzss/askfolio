/**
 * 星星 (docs/ideas/platform/stars.md): 问答、练习、拍照共用的额度. 星星只表示「能花的额度」, 不表示学得怎么样
 * (学得怎么样是「已掌握」的奖章). 网页和手机共用. 文案对着定稿 (B2+E1 方块, D 抽屉, I 介绍, O 用完, G1+K2 加油包).
 */

export const stars = {
  name: "Stars",
  /** 「我的」最上面的方块 */
  tile: {
    eyebrow: "Today's stars",
    of: (limit: number) => `/ ${limit}`,
    refill: (hours: number) => (hours < 1 ? "Back to full at midnight · under an hour" : `Back to full at midnight · ${hours}h to go`),
    /** 不过期的两份: 奖励 (里程碑) 和购买 (加油包) */
    kept: (rewarded: number, bought: number) => `Rewards ${rewarded} · Bought ${bought}`,
    keptNote: "never expire",
    packs: "Star packs",
  },
  /** 提问 / 练习页: 快用完时浮出来的小胶囊 */
  /** 右上角的小胶囊 (剩的不够练一轮时出现) */
  chip: { left: (n: number) => (n === 1 ? "1 star left" : `${n} stars left`), out: "Back at midnight" },
  /** 点方块弹出的抽屉 */
  sheet: {
    eyebrow: "My stars",
    daily: (left: number, limit: number) => `Gift ${left}/${limit}`,
    rewarded: (n: number) => `Rewards ${n}`,
    bought: (n: number) => `Bought ${n}`,
    spendTitle: "How they're spent · gifts first, bought last",
    spend: {
      ask: { name: "Ask once", note: "" },
      learn: { name: "Practice a round", note: "10 questions" },
      photo: { name: "Read a photo", note: "per page" },
    },
    earnTitle: "Earn more",
    earn: {
      answers: (target: number) => `Answer ${target.toLocaleString("en-US")} questions`,
      days: (target: number) => `Practice on ${target} days`,
      toGo: (n: number, unit: "answers" | "days") => (unit === "answers" ? `${n.toLocaleString("en-US")} to go` : `${n} more ${n === 1 ? "day" : "days"}, any days`),
      document: "Master a whole document",
      documentNote: "Every section mastered",
    },
    reward: (n: number) => `+${n}`,
    allDone: "You've reached every step. Nice.",
    packs: "Star packs",
  },
  /** Web: the wide dialog (V3, left: a ring for today's gift, right: spend / earn). Packs can't be bought on the web */
  web: {
    total: "can spend",
    todayGift: (left: number, limit: number) => `Today's gift ${left}/${limit}`,
    refill: (h: number, m: number) => `Back to full at midnight · ${h}:${String(m).padStart(2, "0")} to go`,
    rewarded: "Rewards · never expire",
    bought: "Bought · never expire",
    photoNote: "per page (in the app)",
    appTitle: (n: number) => `${n} a day in the iPhone app`,
    appBody: (web: number) => `On the web it's ${web} a day. Star packs are in the app too, and work here as well.`,
    download: "Get the app",
    details: "How stars are spent and earned",
  },
  /** 更新后第一次打开: 介绍一次 */
  intro: {
    title: "Free uses are stars now",
    body: "Asking, practicing and photos all use the same stars.",
    daily: (n: number) => `${n} gifted every day`,
    dailyNote: "Back to full at midnight",
    spend: (ask: number, learn: number) => `Ask ${ask} · practice a round ${learn}`,
    spendNote: (photo: number) => `Read a photo page ${photo}`,
    earn: "Milestones reward you more",
    earnNote: "Like answering 100 questions",
    ok: "Got it",
  },
  /** 用完了 */
  out: {
    title: "Today's stars are used up",
    sentence: "Your stars are resting.",
    line: (n: number) => `Your stars are resting. Back to ${n} at midnight.`,
    needs: (needed: number, left: number) => (left > 0 ? `This needs ${needed} and you have ${left}.` : `This needs ${needed}.`),
    countdown: (h: number, m: number) => `${h}:${String(m).padStart(2, "0")} to go`,
    packs: "See star packs",
    tomorrow: "Come back tomorrow",
  },
  /** 加油包 */
  packs: {
    title: "Star packs",
    headline: "Studying a lot?\nAdd a pack.",
    balance: (n: number) => `You have ${n}`,
    items: {
      small: { name: "Top-up", use: "100 questions, or 25 rounds" },
      exam: { name: "Exam week", use: "A week of cramming" },
      sprint: { name: "Sprint", use: "Finals, interview season" },
    },
    best: "Best value",
    save: (pct: number) => `Save ${pct}%`,
    notes: ["Bought stars never expire", "Gifts and rewards are used first", "Paid through the App Store"],
    added: (n: number) => `Added ${n} stars. They never expire.`,
    soon: "Star packs arrive in the next app update.",
    webNote: "Star packs are sold in the iPhone app.",
  },
  /** 拍照上传那一行的小字 (开着星星时代替「今天还剩 7 / 10」) */
  perPhotoPage: (n: number) => (n === 1 ? "1 star per page" : `${n} stars per page`),
  /** 里程碑庆祝页上的小胶囊 */
  reward: (n: number) => `+${n} stars`,
};
