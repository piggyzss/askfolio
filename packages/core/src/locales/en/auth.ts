/** 登录页, 登录弹窗. 带 *星号* 的片段是强调 (components/ui/rich.tsx) */
export const auth = {
  continueWithGithub: "Continue with GitHub",
  continueWithGoogle: "Continue with Google",
  // 只在 iPhone App 里出现 (iOS 上架规定: 有第三方登录就必须同时提供 Apple 登录)
  continueWithApple: "Continue with Apple",
  or: "or",
  lastUsed: "Last used",
  // 手机号验证码登录 (只支持中国大陆号码)
  phone: {
    label: "Phone number",
    prefix: "+86",
    placeholder: "Mobile number",
    getCode: "Get code",
    resendIn: (seconds: number) => `Resend in ${seconds}s`,
    codeLabel: "Verification code",
    codePlaceholder: "6-digit code",
    submit: "Sign in",
    sent: "Code sent. It's valid for 5 minutes.",
    invalidPhone: "Enter an 11-digit mainland China mobile number.",
    newAccount: "First time with this number? We'll create your account.",
  },
  // 扫码登录: 用已经登录的手机 App 扫网页上的二维码
  qr: {
    title: "Scan with the Askfolio app",
    hint: "In the app, tap the *scan icon* in the top-right corner, or point your iPhone camera at the code.",
    scanned: "Scanned. Confirm on your phone.",
    rejected: "Cancelled on your phone.",
    expired: "This code has expired.",
    failed: "Sign-in didn't finish.",
    refresh: "Get a new code",
    unavailable: "QR sign-in isn't available right now.",
    switchToQr: "Sign in with the app",
    switchBack: "Other ways to sign in",
    eyebrow: "Askfolio app",
    panelTitle: "Signed in on your phone?",
  },
  login: {
    eyebrow: "Welcome",
    title: "Sign in to Askfolio",
    description: "Your libraries are *private to your account*. Choose how to sign in.",
    privacy:
      "We keep only what sign-in needs: your phone number, or your name and avatar from GitHub / Google. Never your email. Each sign-in method is a separate account.",
  },
  // Auth.js 失败时带回来的 ?error=<代码>. 只翻译常见的几种, 其余用 failed 兜底
  /** 桌面 App 里点了 GitHub / Google: 系统浏览器已经打开 */
  finishInBrowser: "Finish signing in in your browser. This window will sign you in automatically.",
  errors: {
    OAuthAccountNotLinked: "This email is already used by another sign-in method. Use the one you signed up with.",
    AccessDenied: "Access was denied. Please try again.",
    Configuration: "Sign-in isn't configured on the server yet.",
    DesktopHandoff: "Couldn't finish signing in to the desktop app. Please sign in again.",
    failed: "Sign-in failed. Please try again.",
  },
};
