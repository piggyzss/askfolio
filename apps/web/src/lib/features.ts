/**
 * 还没做完的功能的开关: 本地开发 (next dev, e2e 也跑在它上面) 照常打开, 线上 (生产构建) 默认关掉.
 * 想在线上提前打开: 部署时设对应的环境变量 (见下面每个开关).
 *
 * NODE_ENV 和 NEXT_PUBLIC_ 开头的变量在构建时就被写死进代码, 服务端和浏览器读到的一样.
 */

/**
 * 手机号登录: 线上要先配好阿里云短信认证 (后端的 ASKFOLIO_SMS_PROVIDER=aliyun 等), 再设 NEXT_PUBLIC_FEATURE_PHONE=on.
 * 不开时登录页只有 GitHub / Google. 后端没配短信时接口本来也会返回 "暂时不可用", 这个开关只是不让用户看到一个用不了的表单
 */
export const PHONE_SIGN_IN_ENABLED =
  process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_FEATURE_PHONE === "on";

/**
 * 「更多练法」里还没上线的三项: 知识点图谱、编程练习、模拟卷 (2026-11-27 决定先不上). 本地开发照常显示, 方便调试;
 * 线上不显示入口, 直接打开这几页是 404. 想在线上打开: NEXT_PUBLIC_FEATURE_MORE_WAYS=on. 后端接口没动.
 * 学习报告不受影响 (它也在「更多练法」里, 是已经上线的功能).
 */
export const MORE_WAYS_ENABLED =
  process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_FEATURE_MORE_WAYS === "on";

/** 设置页「连接」(Claude Code / Cursor 通过 MCP 查知识库): 还没在真的客户端里验证过, 线上先不显示. NEXT_PUBLIC_FEATURE_MCP=on 打开 */
export const MCP_ENABLED = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_FEATURE_MCP === "on";

/**
 * 界面语言切换 (中 / 英) 和回答语言设置: 先只上海外, 固定英文, 不显示切换 (本地开发也一样).
 * 中英文字典和切换逻辑都还在, NEXT_PUBLIC_FEATURE_LOCALES=on 就恢复.
 */
export const LOCALE_SWITCH_ENABLED = process.env.NEXT_PUBLIC_FEATURE_LOCALES === "on";

/**
 * 分享链接 (把一个知识库只读分享给别人, docs/ideas/account/share-link.md): 2026-11-27 作者决定先整个关掉, 想清楚再说要不要.
 * 和别的开关不同: 本地开发也默认关, 因为后端的同名开关 (ASKFOLIO_SHARE_LINKS_ENABLED) 默认也是关的, 两边要一起开.
 * 关着时: 知识库头部没有「分享」按钮, 首页没有「分享给你的」, /share/{token} 是 404. 代码和数据都留着.
 * 打开: 后端设 ASKFOLIO_SHARE_LINKS_ENABLED=true, 网页设 NEXT_PUBLIC_FEATURE_SHARE=on (e2e 的 share-link.spec.ts 也看这个变量).
 */
export const SHARE_LINKS_ENABLED = process.env.NEXT_PUBLIC_FEATURE_SHARE === "on";
