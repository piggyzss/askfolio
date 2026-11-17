/**
 * 文档抽屉: 在知识库页上点文件名打开, 不跳页; 打开状态记在地址里 (?doc=), 关闭, 旧地址跳转;
 * 知识库页的三个标签: 第一次进落在哪, 记住上次的标签.
 */

import { expect, test } from "@playwright/test";
import { createKnowledgeBase, makeDocx, makePdf, resetUser, uploadDocument } from "./helpers";

test.beforeEach(async ({ request }) => resetUser(request));

test("view a document in a drawer without leaving the page", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Drawer notes");
  const docId = await uploadDocument(request, kbId, "notes.md", "# Hello\n\nDrawer body text.");
  await page.goto(`/kb/${kbId}?tab=documents`);

  // 文档在 Documents 标签的列表里, 点文件名打开抽屉
  await page.getByRole("link", { name: "notes.md" }).click();
  const drawer = page.getByRole("dialog", { name: "notes.md" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText("Drawer body text.")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/kb/${kbId}\\?doc=${docId}$`));
  // 知识库页还在抽屉后面
  await expect(page.getByRole("heading", { name: "Drawer notes", level: 1 })).toBeAttached();

  // 切分结果是内部实现, 不给用户看
  await expect(drawer.getByRole("link", { name: "Chunks" })).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`/kb/${kbId}$`));
});

test("the old document address opens the drawer", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Old links");
  const docId = await uploadDocument(request, kbId, "old.md", "Still works.");
  await page.goto(`/kb/${kbId}/documents/${docId}`);

  await expect(page).toHaveURL(new RegExp(`/kb/${kbId}\\?doc=${docId}$`));
  await expect(page.getByRole("dialog", { name: "old.md" }).getByText("Still works.")).toBeVisible();
});

test("the knowledge base page opens on the right tab and remembers the last one", async ({ page, request }) => {
  const tabs = page.getByRole("navigation", { name: "Knowledge base sections" });
  const current = tabs.locator('[aria-current="page"]');

  // 第一次进: 空知识库先上传 (Documents), 有文档就去提问 (Ask)
  const emptyId = await createKnowledgeBase(request, "Empty notes");
  await page.goto(`/kb/${emptyId}`);
  await expect(current).toContainText("Documents");

  const kbId = await createKnowledgeBase(request, "Tab notes");
  await uploadDocument(request, kbId, "tabs.md", "Remember me.");
  await page.goto(`/kb/${kbId}`);
  await expect(current).toContainText("Ask");

  // 换到 Documents, 再不带 ?tab= 进来: 还在 Documents (每个知识库各记各的, 空的那个不受影响)
  await tabs.getByRole("link", { name: /Documents/ }).click();
  await expect(page).toHaveURL(/\?tab=documents$/);
  await expect(page.getByRole("link", { name: "tabs.md" })).toBeVisible();
  await page.goto(`/kb/${kbId}`);
  await expect(current).toContainText("Documents");
});

test("a PDF opens as the original file, and a citation can jump to its page", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "PDF notes");
  const first = "First page about setup";
  const second = "Second page about deploy";
  const docId = await uploadDocument(request, kbId, "guide.pdf", makePdf(first, second));
  const fileUrl = `/api/documents/${docId}/file`;

  // 从列表打开: 默认是原文件视图, 浏览器自带的阅读器显示 PDF
  await page.goto(`/kb/${kbId}?doc=${docId}`);
  const drawer = page.getByRole("dialog", { name: "guide.pdf" });
  await expect(drawer.getByTitle("PDF")).toHaveAttribute("src", fileUrl);
  // 原文件经过 Next.js 转发: 登录用户拿得到, 类型是 PDF
  const file = await page.request.get(fileUrl);
  expect(file.ok()).toBe(true);
  expect(file.headers()["content-type"]).toBe("application/pdf");

  // 切到 Indexed: 抽出来的文字 (被检索的那份)
  await drawer.getByRole("radio", { name: "Indexed" }).click();
  await expect(drawer.getByText(first)).toBeVisible();

  // 从引用点过来 (第 2 页的那句): 打开 Indexed 并标亮, 告诉你在第几页, 点一下翻到原文件的那一页
  const from = `${first}\n\n`.length;
  await page.goto(`/kb/${kbId}?doc=${docId}&from=${from}&to=${from + second.length}`);
  await expect(drawer.locator("mark")).toHaveText(second);
  await expect(drawer.getByText("The highlighted passage is on page 2.")).toBeVisible();
  await drawer.getByRole("button", { name: "View it in the PDF" }).click();
  await expect(drawer.getByTitle("PDF")).toHaveAttribute("src", `${fileUrl}#page=2`);
});

test("a Word document opens close to its original layout, and Indexed shows the indexed text", async ({
  page,
  request,
}) => {
  const kbId = await createKnowledgeBase(request, "Word notes");
  const docId = await uploadDocument(request, kbId, "guide.docx", makeDocx());

  // 默认是原件视图: docx-preview 在浏览器里排出 Word 的页面
  await page.goto(`/kb/${kbId}?doc=${docId}`);
  const drawer = page.getByRole("dialog", { name: "guide.docx" });
  const original = drawer.locator(".docx-original section.docx");
  await expect(original).toBeVisible();
  await expect(original.getByText("Push to railway to deploy.")).toBeVisible();

  // Indexed: 后端转成的 Markdown (被检索的那份), 标题变成了 #
  await drawer.getByRole("radio", { name: "Indexed" }).click();
  await expect(drawer.getByText("# Deploy guide")).toBeVisible();
});

test("Open in new tab shows only the document preview on its own page", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Tab notes");
  const docId = await uploadDocument(request, kbId, "notes.md", "# Hello\n\nA **bold** idea.");
  await page.goto(`/kb/${kbId}?doc=${docId}`);
  const drawer = page.getByRole("dialog", { name: "notes.md" });

  // Preview 时才有「Open in new tab」, Indexed 时没有
  const link = drawer.getByRole("link", { name: "Open in new tab" });
  await expect(link).toHaveAttribute("href", `/documents/${docId}`);
  await drawer.getByRole("radio", { name: "Indexed" }).click();
  await expect(link).toHaveCount(0);

  // 新标签页里只有预览: Markdown 照样渲染, 没有切换栏
  await page.goto(`/documents/${docId}`);
  await expect(page.getByRole("heading", { name: "Hello" })).toBeVisible();
  await expect(page.locator("strong", { hasText: "bold" })).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "View" })).toHaveCount(0);
  await expect(page).toHaveTitle(/notes\.md/);
});

test("a text file has a readable Preview and the raw Indexed text", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Text notes");
  const docId = await uploadDocument(request, kbId, "plain.txt", "First line.\n\nSecond paragraph.");
  await page.goto(`/kb/${kbId}?doc=${docId}`);
  const drawer = page.getByRole("dialog", { name: "plain.txt" });

  // Preview 用正文字体 (不是等宽), Indexed 是等宽原文
  await expect(drawer.getByRole("radio", { name: "Preview" })).toHaveAttribute("aria-checked", "true");
  await expect(drawer.locator("p", { hasText: "Second paragraph." })).toBeVisible();
  await drawer.getByRole("radio", { name: "Indexed" }).click();
  await expect(drawer.locator("pre", { hasText: "Second paragraph." })).toBeVisible();
});

test("a PDF opens in a new tab as the file itself", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "PDF tab");
  const docId = await uploadDocument(request, kbId, "guide.pdf", makePdf("Hello pdf"));
  await page.goto(`/kb/${kbId}?doc=${docId}`);
  const drawer = page.getByRole("dialog", { name: "guide.pdf" });
  await expect(drawer.getByRole("link", { name: "Open in new tab" })).toHaveAttribute(
    "href",
    `/api/documents/${docId}/file`,
  );
});
