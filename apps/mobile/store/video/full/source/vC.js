// 完整版「Bring your notes」这一段: 新建资料库 → 上传 3 份 → 拍照 → 网页导入 → 全部处理完
async (p, mark) => {
  const D = process.cwd() + "/fulldocs/";
  await require(process.cwd() + "/photofix.js")(p, process.cwd() + "/photo/textbook-p47.jpg");
  const hideWebNote = () => p.evaluate(() => { for (const el of document.querySelectorAll("div")) if (el.childElementCount === 0 && /can't scan yet/.test(el.textContent || "")) el.style.visibility = "hidden"; });
  await p.waitForTimeout(1200);
  await p.tap(p.getByRole("button", { name: /New library/ }));
  await p.waitForTimeout(1300);
  mark("form");
  await p.tap(p.getByPlaceholder(/Product handbook/));
  await p.keyboard.type("How AI Chatbots Work", { delay: 55 });
  await p.waitForTimeout(500);
  await p.tap(p.getByText("Learning new things", { exact: true }));  // 这个资料库用来做什么 (2026-11-29 新加的一栏)
  await p.waitForTimeout(700);
  await p.tap(p.getByRole("button", { name: /^Create/ }));
  await p.waitForTimeout(3000);
  mark("created");
  for (const f of ["How Language Models Work.pdf", "Why AI Makes Things Up.docx", "Retrieval-Augmented Generation.pdf"]) {
    const [ch] = await Promise.all([p.waitForEvent("filechooser"), p.tap(p.getByRole("button", { name: /^Upload a file/ }).first())]);
    await ch.setFiles(D + f); await p.waitForTimeout(1500);
  }
  mark("uploaded");
  await p.waitForTimeout(1000);
  await p.tap(p.getByRole("button", { name: /Scan pages/ }));
  await p.waitForTimeout(1200); await hideWebNote(); await p.waitForTimeout(800);
  mark("scanpage");
  const [ch] = await Promise.all([p.waitForEvent("filechooser"), p.tap(p.getByRole("button", { name: /Choose from photos/ }))]);
  await ch.setFiles(process.cwd() + "/photo/textbook-p47.jpg");
  mark("photo");
  await p.getByRole("button", { name: /Add to library \(1 page\)/ }).waitFor({ timeout: 60000 });
  await p.waitForTimeout(1000);
  mark("read");
  await p.tap(p.getByRole("button", { name: /^Page 1/ }));
  await p.waitForTimeout(2500);
  mark("expanded");
  await p.tap(p.getByPlaceholder(/Chapter 3 handout/));
  await p.keyboard.type("Textbook · Chapter 3", { delay: 50 });
  await p.waitForTimeout(500);
  await p.tap(p.getByRole("button", { name: /Add to library/ }));
  await p.waitForTimeout(2500);
  mark("added");
  // 网页导入 (2026-11-29 补): 贴一个维基百科链接
  await p.tap(p.getByRole("button", { name: /From a web page/ }));
  await p.waitForTimeout(1500);
  mark("web");
  await p.tap(p.getByPlaceholder("https://"));
  await p.keyboard.type("https://en.wikipedia.org/wiki/Hallucination_(artificial_intelligence)", { delay: 18 });
  await p.waitForTimeout(500);
  await p.tap(p.getByRole("button", { name: "Import", exact: true }));
  mark("import");
  await p.waitForTimeout(2500);
  mark("imported");
  for (let i = 0; i < 90; i++) {
    const busy = await p.getByText(/Processing|Queued|Waiting/i).first().isVisible().catch(() => false);
    if (!busy && i > 3) break;
    await p.waitForTimeout(1000);
  }
  await p.waitForTimeout(1500);
  mark("ready");
}
