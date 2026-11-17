/**
 * 还没做完的功能的开关: 本地开发 (next dev, e2e 也跑在它上面) 照常打开, 线上 (生产构建) 默认关掉.
 * 想在线上提前打开: 部署时设环境变量 NEXT_PUBLIC_FEATURE_LEARN=on.
 *
 * NODE_ENV 和 NEXT_PUBLIC_ 开头的变量在构建时就被写死进代码, 服务端和浏览器读到的一样.
 */

/** Learn 标签: 现在是假数据的界面 (LangGraph 还没接上). 关掉时标签还在, 内容是 "即将推出" */
export const LEARN_ENABLED = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_FEATURE_LEARN === "on";

/**
 * 手机号登录: 线上要先配好阿里云短信认证 (后端的 ASKFOLIO_SMS_PROVIDER=aliyun 等), 再设 NEXT_PUBLIC_FEATURE_PHONE=on.
 * 不开时登录页只有 GitHub / Google. 后端没配短信时接口本来也会返回 "暂时不可用", 这个开关只是不让用户看到一个用不了的表单
 */
export const PHONE_SIGN_IN_ENABLED =
  process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_FEATURE_PHONE === "on";
