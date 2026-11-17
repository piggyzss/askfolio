/** 登录页, 登录弹窗. 带 *星号* 的片段是强调 (components/ui/rich.tsx) */
export const auth = {
  continueWithGithub: "Continue with GitHub",
  continueWithGoogle: "Continue with Google",
  login: {
    eyebrow: "Welcome",
    title: "Sign in to Askfolio",
    description: "Your knowledge bases are *private to your account*. Pick a provider to continue.",
    privacy: "We only read your name, email and avatar. GitHub and Google accounts are kept separate, even with the same email.",
  },
  // Auth.js 失败时带回来的 ?error=<代码>. 只翻译常见的几种, 其余用 failed 兜底
  errors: {
    OAuthAccountNotLinked: "This email is already used by another sign-in method. Use the one you signed up with.",
    AccessDenied: "Access was denied. Please try again.",
    Configuration: "Sign-in isn't configured on the server yet.",
    failed: "Sign-in failed. Please try again.",
  },
};
