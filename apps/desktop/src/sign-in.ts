/**
 * GitHub / Google 在系统浏览器里登录, 登录完拿到一次性凭证 (设计见 docs/ideas/multi-platform.md "登录").
 *
 *   1. 在 127.0.0.1 上临时开一个端口 (端口号让系统分配), 生成随机 state
 *   2. 系统浏览器打开网页的 /desktop/sign-in?provider&port&state → GitHub / Google 授权
 *   3. 网页的 /desktop/handoff 跳回 http://127.0.0.1:端口/callback?code&state
 *   4. 核对 state 是自己这一次发出的, 返回 code (调用方在窗口里打开 /desktop/exchange 用它登录)
 *
 * 为什么用本机端口, 不注册 askfolio:// 自定义协议: OAuth 规范 (RFC 8252) 给桌面 App 推荐的就是回环地址;
 * 不用安装时注册协议, 开发模式下也能用, 三个系统一样.
 * state: 防止别人把他自己的凭证塞给这个 App (让你登录成他的账号) - 只认这一次自己生成的.
 */

import { randomBytes } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { shell } from "electron";
import { APP_URL } from "./config";

export type Provider = "github" | "google";

/** 等用户在浏览器里登录最多多久: 超时就关掉端口 (用户可以再点一次) */
const TIMEOUT_MS = 5 * 60 * 1000;

// 回到浏览器那一页显示的话: 浏览器不允许脚本关掉不是它打开的标签页, 只能请用户自己回去
const DONE_PAGE = `<!doctype html><meta charset="utf-8"><title>Askfolio</title>
<body style="font-family:system-ui,sans-serif;display:grid;place-items:center;height:90vh;color:#16151a;background:#f5f4f1">
<div style="text-align:center"><p style="font-size:20px">已登录，可以回到 Askfolio 了</p><p style="color:#6e6c75">Signed in. You can go back to Askfolio.</p></div>`;

/** 上一次还没完成的登录: 再点一次就作废它 (只留一个端口在等) */
let pending: { server: Server; cancel: () => void } | null = null;

/** 在系统浏览器里登录; 成功返回一次性凭证, 超时或被新的一次取代返回 null */
export function signInInBrowser(provider: Provider): Promise<string | null> {
  pending?.cancel();
  const state = randomBytes(24).toString("base64url");

  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const code = url.searchParams.get("code");
      if (url.pathname !== "/callback" || url.searchParams.get("state") !== state || !code) {
        res.writeHead(400, { "content-type": "text/plain; charset=utf-8" }).end("Bad request");
        return;
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(DONE_PAGE);
      finish(code);
    });
    const timer = setTimeout(() => finish(null), TIMEOUT_MS);
    const finish = (code: string | null) => {
      clearTimeout(timer);
      server.close();
      if (pending?.server === server) pending = null;
      resolve(code);
    };
    pending = { server, cancel: () => finish(null) };

    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      const start = new URL("/desktop/sign-in", APP_URL);
      start.search = new URLSearchParams({ provider, port: String(port), state }).toString();
      void shell.openExternal(start.toString());
    });
  });
}
