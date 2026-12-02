/**
 * 隐私政策、用户协议、支持页 (网页 /privacy /terms /support; App Store Connect 填的就是这三个网址, 手机 App 里也链过来).
 * 写的是代码实际的做法 (收集什么、发给谁、怎么删): 代码改了这里要跟着改.
 * 每一节 = 标题 + 几段; 段落里的联系邮箱由页面补在最后, 不写在文案里.
 */

import { MAX_DOCUMENTS_PER_USER, MAX_PAGES_PER_USER } from "../../formats";

type Section = { title: string; body: string[] };

const privacy: { title: string; intro: string; sections: Section[] } = {
  title: "Privacy Policy",
  intro:
    "Askfolio is a study tool: you upload documents, ask questions about them and practice what you read. This policy explains what we collect, why, who it is shared with, and how to delete it.",
  sections: [
    {
      title: "What we collect",
      body: [
        "Account details. If you sign in with a phone number, we keep the number so you can sign in again; everywhere else we only show its last four digits. If you sign in with GitHub, Google or Apple, we receive an account identifier and, if the service provides them, your name and profile picture. We do not store email addresses.",
        "Things you create. Library names, the documents you upload and the text extracted from them, your questions and the answers, your practice answers and study reports, and the nickname and photo you set.",
        "Web pages you import. The text of the page, its address, the date it was retrieved, and its license if the page states one.",
        "Your own API key, if you add one. It is stored encrypted and is only used to call the model provider you chose.",
        "Notes about your learning. To tailor answers and practice, Askfolio keeps short notes about you, such as your study goals, how you like things explained and the topics you keep getting wrong. They are written from your questions and practice answers. You can see, change or delete each note, or turn this off, in the app (Me → Preferences) or on the website (Settings → Memory).",
        "Usage records. How many answers and how many tokens you used each day, so we can apply the daily free limit and keep track of costs.",
        "Purchases. If you buy a star pack in the iPhone app, Apple handles the payment; we receive the App Store transaction (its ID, which pack and when) to add the stars to your account and to make sure each purchase is added only once. We never see your payment details.",
        "Error reports. When something fails on our servers, or the iPhone app crashes, we record technical details (time, what failed, device and app version, your user ID) to fix it.",
        "Voice input. If you choose to answer by voice in the iPhone app, speech is turned into text by Apple's speech recognition. We never receive the audio, only the text you submit.",
      ],
    },
    {
      title: "How we use it",
      body: [
        "Only to run Askfolio: to sign you in, store your libraries, answer your questions, run practice sessions and show your progress.",
        "We do not show ads, we do not sell your data, and we do not track you across other apps or websites.",
      ],
    },
    {
      title: "Who it is shared with",
      body: [
        "AI model providers. To answer a question or run a practice session, the relevant passages from your documents and what you typed are sent to an AI model provider. For free answers this is the model Askfolio provides (currently Google Gemini); if you add your own key, it is the provider you chose (such as Anthropic, OpenAI, Google, DeepSeek, Alibaba Cloud or OpenRouter). To make documents searchable, their text is sent to Google (Gemini embeddings). If you scan pages with the app, each photo is sent to Google Gemini to read the text on it; the original photos are stored with the document and deleted with it. These providers process the data to return a result for us.",
        "Content checks. When a document is added to a library, its text (and, for scanned pages, the photos) is sent to OpenAI's moderation service to check for illegal content, such as sexual content involving minors. OpenAI processes it to return the result for us. If a document fails this check, its content is deleted and it is not added to your library.",
        "Websites you import from. When you import a web page, our server downloads the page from that website for you. The website sees our server, not your device or your account.",
        "Sign-in and messaging. Your phone number is sent to Alibaba Cloud to deliver the verification code. GitHub, Google and Apple handle their own sign-in.",
        "Hosting. Our servers and database run on cloud providers (Railway for the backend, Vercel for the website, and a managed MongoDB database). Error reports are sent to Sentry.",
        "We do not share your data with anyone else, unless the law requires it.",
      ],
    },
    {
      title: "How long we keep it",
      body: [
        "Your data is kept until you delete it. A deleted document or library is removed from Askfolio immediately and erased from our database within 30 days.",
        "If you delete your account, everything is erased right away: libraries, documents, questions, answers, study records, your saved API key and your sign-in details. Usage records are kept for cost accounting, but they no longer say who you were.",
      ],
    },
    {
      title: "Your choices",
      body: [
        "You can delete any document or library at any time.",
        "You can see, change or delete the notes Askfolio keeps about your learning, or turn them off, in the app (Me → Preferences) or on the website (Settings → Memory).",
        "You can delete your account in the app (Me → Delete account) or on the website (Settings → Profile → Delete account).",
        "You can contact us to ask what we hold about you or to have it corrected or deleted.",
      ],
    },
    {
      title: "Security",
      body: [
        "All connections use HTTPS. API keys are encrypted, and the encryption key is stored separately from the database.",
      ],
    },
    {
      title: "Children",
      body: ["Askfolio is not directed at children under 13, and we do not knowingly collect their data."],
    },
    {
      title: "Changes",
      body: ["If this policy changes, we will update this page and the date below."],
    },
  ],
};

const terms: { title: string; intro: string; sections: Section[] } = {
  title: "Terms of Use",
  intro: "By using Askfolio you agree to these terms.",
  sections: [
    {
      title: "The service",
      body: [
        "Askfolio lets you build libraries from your own documents, ask questions about them and practice. A daily allowance of answers and practice is included; when it runs out, you can add your own API key from a supported model provider. In the iPhone app, the price you pay is a one-time purchase handled by Apple, including refunds.",
        "Stars and star packs. Asking, practicing and reading photos use stars. You get free stars every day (they refill at midnight UTC and don't carry over), and reaching milestones can reward extra stars. Star packs are one-time purchases in the iPhone app, handled by Apple, including refunds. Purchased and reward stars don't expire, have no cash value, can't be transferred, and are used after the daily free ones. If you delete your account, your remaining stars are deleted with it. We may change how many stars each action uses or how many are given each day; stars you have already bought keep their number.",
        // 每人能存多少: 数字在 @askfolio/core/formats (和后端的配置对齐)
        `Each account has a reasonable storage limit, currently ${MAX_DOCUMENTS_PER_USER} documents (about ${MAX_PAGES_PER_USER.toLocaleString("en-US")} pages) across all libraries. Once you reach it, you can't add new documents, but your existing ones keep working. We may change this limit.`,
      ],
    },
    {
      title: "Your content",
      body: [
        "You keep all rights to what you upload. You give us permission to store and process it only to provide the service to you (see the Privacy Policy).",
        "Only upload documents you have the right to use. Do not upload illegal content or content that infringes the rights of others.",
        "Web pages. A web page you import is saved only in your own library, with a link back to the original. Only import pages you are allowed to use. We follow each website's rules and don't import pages whose site asks not to be copied (for example through robots.txt or a \"noai\" tag) or that require signing in.",
        "Illegal content. We check documents for illegal content when they are added and delete it if we find any. We may suspend accounts that upload illegal content.",
        "Removal requests. If you hold the rights to something stored in Askfolio and want it removed, email us at the address on the Support page. We will review the request and remove the content if the request is valid.",
      ],
    },
    {
      title: "AI-generated answers",
      body: [
        "Answers, questions and feedback are generated by AI. They can be incomplete or wrong, even when they cite your documents. Check important information against the source.",
      ],
    },
    {
      title: "Fair use",
      body: [
        "Do not misuse the service: no attempts to break it, to access other people's data, or to use the free answers through automated means.",
        "If you add your own API key, the usage and costs on that key are between you and your provider.",
      ],
    },
    {
      title: "Availability",
      body: [
        "Askfolio is provided as is. We work to keep it running and your data safe, but we can't guarantee it will always be available or error-free.",
        "We may change or end features. If we ever shut down the service, we will give notice in advance.",
      ],
    },
    {
      title: "Ending your account",
      body: [
        "You can delete your account at any time. We may suspend accounts that break these terms.",
      ],
    },
  ],
};

const support: { title: string; intro: string; questions: { q: string; a: string }[] } = {
  title: "Support",
  intro: "Questions, problems or feedback: write to us and we'll reply as soon as we can.",
  questions: [
    {
      q: "How do I delete my account?",
      a: "In the iPhone app: Me → Delete account. On the website: Settings → Profile → Delete account. Everything is erased right away.",
    },
    {
      q: "Which files can I upload?",
      a: `PDF, Word (.docx), Markdown and plain text files. Up to ${MAX_DOCUMENTS_PER_USER} documents (about ${MAX_PAGES_PER_USER.toLocaleString("en-US")} pages) in total.`,
    },
    {
      q: "I've used up today's free answers.",
      a: "Free answers reset every day. You can also add your own API key: Settings → Model & usage on the website, or Me → Model & usage in the app.",
    },
    {
      q: "A document failed to process.",
      a: "Tap Retry on the document. If it keeps failing, send us the file type and size and we'll take a look.",
    },
  ],
};

export const legal = {
  privacy,
  terms,
  support,
  /** 页面底部: 最后更新日期 + 联系方式 */
  updated: (date: string) => `Last updated: ${date}`,
  contact: "Contact",
  /** 网页页脚和手机端「我的」里的链接 */
  links: { privacy: "Privacy", terms: "Terms", support: "Support" },
};
