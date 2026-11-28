/**
 * 模块边界: 知识库模块 (这个目录) 只管知识库和文件, 不碰学习.
 * 学习模块可以引用这里 (知道有哪些知识库), 反过来不行; 学习接口也只有学习模块调.
 * 手机端没有 ESLint, 用一条测试扫 import 守住方向 (后端是 import-linter, 同一个思路).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = __dirname;
const files = readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"));

describe("features/libraries boundaries", () => {
  it.each(files)("%s does not depend on learning", (f) => {
    const src = readFileSync(join(dir, f), "utf8");
    // learn 后面必须是引号或斜杠: features/about-you、core/learner-profile (关于你) 不算学习
    expect(src).not.toMatch(/from ["']@\/features\/learn["'/]/);
    expect(src).not.toMatch(/from ["']@askfolio\/core\/learn["'/]/);
    expect(src).not.toMatch(/getLearnOverview|\.learn\./);
  });
});
