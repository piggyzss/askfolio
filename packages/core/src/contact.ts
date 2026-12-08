/** 对外的联系邮箱 (网页的页脚、隐私政策、支持页, 两端「申请收录公共知识库」都用这一个; App Store 审核也会看支持页上的联系方式).
 *  hello@askfolio.net 是 Cloudflare 的邮件转发, 收到的信转进作者的 Gmail (docs/release/domain.md 第二节) */
export const CONTACT_EMAIL = "hello@askfolio.net";

/** 写信给我们的链接, 带好标题; body: 信里预先写好的内容 (手机「发送反馈」放版本号和系统, 省得来回问) */
export function mailto(subject: string, body?: string): string {
  const query = `subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ""}`;
  return `mailto:${CONTACT_EMAIL}?${query}`;
}
