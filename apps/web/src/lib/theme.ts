/**
 * 主题 (浅色 / 深色). 主题 = <html> 上有没有 .dark, 用户的选择记在 localStorage.
 *
 * THEME_SCRIPT 以内联 <script> 放在 <head> 里, 在页面第一次绘制**之前**同步执行:
 * 用户选过就用选过的, 没选过就跟系统设置. 如果等 React 水合后再加 .dark, 深色用户每次打开都会先闪一下白屏.
 * 不放在 "use client" 文件里: 服务端组件从 client 文件导入的不是值, 而是一个 "客户端组件引用".
 */

export const THEME_KEY = "askfolio.theme";

export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;
