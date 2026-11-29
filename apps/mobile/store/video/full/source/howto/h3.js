async (p, mark) => {
  // 三种方式加文档: 上传文件 → 拍照上传 → 网页导入 (资料库已经建好, 空的)
  const D = process.cwd() + "/fulldocs/";
  await p.waitForTimeout(1500);
  mark("library");
  // 1 上传文件
  const [ch] = await Promise.all([p.waitForEvent("filechooser"), p.tap(p.getByRole("button", { name: /^Upload a file/ }).first())]);
  await ch.setFiles(D + "How Language Models Work.pdf");
  await p.waitForTimeout(2500);
  mark("uploaded");
  for (let i = 0; i < 40; i++) { if (!(await p.getByText(/Processing|Queued|Waiting/i).first().isVisible().catch(() => false)) && i > 2) break; await p.waitForTimeout(1000); }
  await p.waitForTimeout(1200);
  mark("ready1");
  // 2 拍照上传
  await p.tap(p.getByRole("button", { name: /Scan pages/ }));
  await p.waitForTimeout(1200);
  await p.evaluate(() => { for (const el of document.querySelectorAll("div")) if (el.childElementCount === 0 && /can't scan yet/.test(el.textContent || "")) el.style.visibility = "hidden"; });
  await p.waitForTimeout(800);
  mark("scan");
  const [ch2] = await Promise.all([p.waitForEvent("filechooser"), p.tap(p.getByRole("button", { name: /Choose from photos/ }))]);
  await ch2.setFiles(process.cwd() + "/photo/textbook-p47.jpg");
  await p.getByRole("button", { name: /Add to library \(1 page\)/ }).waitFor({ timeout: 60000 });
  await p.waitForTimeout(1000);
  mark("read");
  await p.tap(p.getByRole("button", { name: /^Page 1/ }));
  await p.waitForTimeout(2500);
  mark("expanded");
  await p.tap(p.getByPlaceholder(/Chapter 3 handout/));
  await p.keyboard.type("Textbook · Chapter 3", { delay: 50 });
  await p.waitForTimeout(400);
  await p.tap(p.getByRole("button", { name: /Add to library/ }));
  await p.waitForTimeout(2500);
  mark("added2");
  // 3 网页导入
  await p.tap(p.getByRole("button", { name: /From a web page/ }));
  await p.waitForTimeout(1500);
  mark("web");
  await p.tap(p.getByPlaceholder("https://"));
  await p.keyboard.type("https://en.wikipedia.org/wiki/Hallucination_(artificial_intelligence)", { delay: 18 });
  await p.waitForTimeout(500);
  await p.tap(p.getByRole("button", { name: "Import", exact: true }));
  mark("import");
  for (let i = 0; i < 60; i++) {
    await p.waitForTimeout(1000);
    const n = await p.getByText("Ready", { exact: true }).count();
    if (n >= 3) break;
  }
  await p.waitForTimeout(1500);
  mark("allready");
  await p.waitForTimeout(1500);
}
