/**
 * 手机端主流程 (网页预览上跑): 知识库和文档、新建知识库、后端开关 (拍照入口)、版本太旧时的「请更新」.
 */

import { expect, test } from "@playwright/test";
import { API_URL, createKnowledgeBase, resetUser, signIn, uploadDocument, waitUntilReady } from "./helpers";

test.beforeEach(async ({ context, request }) => {
  await resetUser(request);
  await signIn(context, request);
});

test("a library and its documents show up, and a document opens", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Biology notes");
  await uploadDocument(request, kbId, "cells.md", "# Cells\n\nThe mitochondrion produces most of the energy of the cell.\n");
  await waitUntilReady(request, kbId);

  await page.goto("/library");
  await expect(page.getByText("Biology notes").first()).toBeVisible();
  await page.getByText("cells.md").click();
  await expect(page.getByText("The mitochondrion produces most of the energy of the cell.").first()).toBeVisible();
});

test("a new library is created from the sheet", async ({ page, request }) => {
  await createKnowledgeBase(request, "First");
  await page.goto("/new-library");
  await page.getByLabel("Name").fill("History");
  await page.getByRole("button", { name: "Create" }).evaluate((el: HTMLElement) => el.click());
  await expect(page.getByText("History").first()).toBeVisible();
});

// 后端的功能开关 (GET /app/config 的 features.photo_upload) 决定显不显示拍照入口. 两种情况各开一次页面:
// 刷新令牌只能用一次, 同一个测试里重新加载页面会被当成用旧令牌 (测试开头放进去的那个) 而退出登录
for (const photoUpload of [false, true]) {
  test(`the Scan pages entry ${photoUpload ? "shows" : "hides"} when photo upload is ${photoUpload ? "on" : "off"}`, async ({ page, request }) => {
    await createKnowledgeBase(request, "Notes");
    await page.route(`${API_URL}/app/config`, async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      body.data.features.photo_upload = photoUpload;
      await route.fulfill({ response: res, json: body });
    });
    await page.goto("/library");
    await expect(page.getByText("From a web page")).toBeVisible();
    await expect(page.getByText("Scan pages")).toHaveCount(photoUpload ? 1 : 0);
  });
}

test("an app older than the minimum version is asked to update", async ({ page }) => {
  await page.route(`${API_URL}/app/config`, async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    body.data.min_app_version = "999.0.0";
    await route.fulfill({ response: res, json: body });
  });
  await page.goto("/");
  await expect(page.getByText("Time to update Askfolio")).toBeVisible();
});

// 学习: 测试用户在开发环境走演示版出题批改 (services/api/app/modules/learn/graph/demo.py, 不调模型、结果固定)
test("a practice round: answer a question and see the source", async ({ page, request }) => {
  const kbId = await createKnowledgeBase(request, "Biology");
  await uploadDocument(request, kbId, "cells.md", "# Topic 0\n\nThe first topic explains cells.\n\n## Topic 1\n\nThe second topic explains energy.\n");
  await waitUntilReady(request, kbId);

  await page.goto("/learn");
  await expect(page.getByText("Next up")).toBeVisible();
  await page.getByText("Start", { exact: true }).click();
  await expect(page.getByText("Which of these comes from “Topic 0”?")).toBeVisible();
  await expect(page.getByText("1/10")).toBeVisible();

  await page.getByText("The first topic explains cells.").first().click();
  await page.getByText("Check answer").click();
  await expect(page.getByText("Nice, that's it.")).toBeVisible();
  await expect(page.getByText("The section says: The first topic explains cells.")).toBeVisible();
  await expect(page.getByText("Next question")).toBeVisible();
});
