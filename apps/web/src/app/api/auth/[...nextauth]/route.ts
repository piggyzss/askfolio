// Auth.js 的全部 HTTP 端点: /api/auth/signin, /api/auth/callback/github, /api/auth/session...
// OAuth 平台登记的回调地址就是 <域名>/api/auth/callback/<github|google>
import { handlers } from "@/lib/auth/config";

export const { GET, POST } = handlers;
