/**
 * 设置页「记忆」: 空的时候的说明; 开关关掉后提示「不再记、也不再用」, 再打开.
 * 整理要调平台的模型 (花钱), 不在 e2e 里跑; 整理和读取的逻辑在后端 tests/test_memory.py.
 */

import { expect, test } from "@playwright/test";
import { API_URL, E2E_USER } from "./helpers";

const headers = {
  "X-User-Id": E2E_USER.id,
  ...(process.env.ASKFOLIO_INTERNAL_API_KEY ? { "X-Internal-Key": process.env.ASKFOLIO_INTERNAL_API_KEY } : {}),
};

test.beforeEach(async ({ request }) => {
  await request.delete(`${API_URL}/me/memories`, { headers });
  await request.put(`${API_URL}/me/memory-settings`, { headers, data: { enabled: true } });
});

test("memory tab: empty state, turn off and on again", async ({ page }) => {
  await page.goto("/settings?tab=memory");
  await expect(page.getByRole("heading", { name: "What Folio remembers" })).toBeVisible();
  await expect(page.getByText("Nothing yet.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Update now" })).toBeVisible();

  await page.getByRole("radio", { name: "Off" }).click();
  await expect(page.getByText("Memory is off")).toBeVisible();
  await expect(page.getByRole("button", { name: "Update now" })).toHaveCount(0);

  await page.getByRole("radio", { name: "On" }).click();
  await expect(page.getByText("Memory is off")).toHaveCount(0);
});
