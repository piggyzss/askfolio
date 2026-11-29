/**
 * 博客 (网页 /blog, 公开页面): 列表页和文章页周围的文字. 文章本身只有英文, 在 apps/web/content/blog/*.md.
 */

export const blog = {
  title: "Blog",
  intro: "Study methods that work, and how Askfolio puts them to use.",
  metaDescription: "Articles on active recall, spaced repetition and studying with AI, from the makers of Askfolio.",
  empty: "No articles yet.",
  minutes: (n: number) => `${n} min read`,
  back: "All articles",
  cta: {
    title: "Try it on your own notes",
    body: "Askfolio turns your PDFs, Word docs and textbook photos into practice: answers with sources, and questions written from your notes.",
    web: "Use on the web",
  },
};
