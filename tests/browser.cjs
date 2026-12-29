const { chromium } = require("playwright"),
  fs = require("node:fs"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const { unzipSync } = require("fflate");
function makePdf() {
  let a = "%PDF-1.4\n",
    offsets = [];
  for (const obj of [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 220 200] /Resources << >> >>",
  ]) {
    offsets.push(a.length);
    a += offsets.length + " 0 obj\n" + obj + "\nendobj\n";
  }
  return Buffer.from(
    a +
      "xref\n0 4\n0000000000 65535 f \n" +
      offsets.map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("") +
      "trailer\n<< /Root 1 0 R /Size 4 >>\nstartxref\n" +
      a.length +
      "\n%%EOF",
  );
}
const output = fs.mkdtempSync("/tmp/visit-check-");
console.log(output);
const samples = Array.from({ length: 32 }, (_, i) => {
  const date = new Date(Date.UTC(2026, 11, 12 - i * 66, 1)).toISOString(),
    id = "CASE_" + date.slice(0, 10).replaceAll("-", "") + "_0900_DEMO";
  return {
    id,
    date,
    location: "示例门诊",
    department: ["口腔科", "皮肤科", "体检中心", "耳鼻喉科", "急诊科"][i % 5],
    symptom: ["口腔复查", "皮肤瘙痒", "年度体检", "咽喉不适", "急性腹痛"][
      i % 5
    ],
    amount: i % 5 === 2 ? 0 : 80 + i * 21,
    description: "按预约复查，较上次仍有轻微不适。",
    remarks: "复查时带上本次检查报告。",
    visitType: ["复查", "一般就诊", "体检", "一般就诊", "一般就诊"][i % 5],
    severity: ["轻微", "中等", null, "轻微", "严重"][i % 5],
    attachments: {
      medicalRecords: i ? [] : ["cases/" + id + "/medicalRecords/001_ABCD.png"],
      testReports: i ? [] : ["cases/" + id + "/testReports/001_ABCD.pdf"],
      prescriptions: [],
      invoices: [],
    },
  };
});
samples[5].visitType = "延续治疗";
samples[5].severity = null;
const large = process.env.LARGE === "1";
if (large)
  for (let j = 0; j < 127; j++) {
    const v = samples[1 + (j % 31)];
    v.attachments.invoices.push(
      "cases/" +
        v.id +
        "/invoices/" +
        String(j + 1).padStart(3, "0") +
        "_TEST.jpg",
    );
  }
const filler = Buffer.alloc(660000, 5);
let data = { lastUpdateTime: new Date().toISOString(), cases: samples },
  version = 1,
  attachments = 0,
  posts = 0,
  errors = [];
const sha = () => String(version).padStart(40, "a");
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);
(async () => {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "msedge",
    headless: true,
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1380, height: 966 } });
    p.setDefaultTimeout(3500);
    p.on("pageerror", (e) => {
      console.log("error", e.message);
      errors.push(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 200));
    });
    const mock = async (route) => {
      const req = route.request(),
        url = new URL(req.url()),
        u = url.pathname;
      if (url.hostname === "example.test" && u.startsWith("/visits/")) {
        const name = u.slice(8) || "index.html";
        if (!fs.existsSync("dist/" + name))
          return route.fulfill({ status: 404 });
        return route.fulfill({
          path: path.resolve("dist", name),
          contentType: name.endsWith("css")
            ? "text/css"
            : name.endsWith("html")
              ? "text/html"
              : "application/javascript",
        });
      }
      if (url.hostname !== "gitee.com") return route.abort();
      assert.equal(req.headers().authorization, "token mock-secret");
      assert(!req.url().includes("mock-secret"));
      let body;
      if (req.method() === "POST") {
        const { actions } = req.postDataJSON();
        assert.equal(actions[0].last_commit_id, sha());
        posts++;
        version++;
        data = JSON.parse(actions[0].content);
        if (posts === 1 || posts === 3) assert.equal(actions.length, 2);
        body = { sha: sha() };
      } else if (u.endsWith("/commits")) body = [{ sha: sha() }];
      else if (u.endsWith("records.json"))
        body = {
          content: Buffer.from(JSON.stringify(data)).toString("base64"),
        };
      else if (u.includes("/contents/")) {
        attachments++;
        body = {
          content: (u.endsWith(".pdf")
            ? makePdf()
            : u.endsWith(".jpg")
              ? filler
              : png
          ).toString("base64"),
        };
      } else body = { default_branch: "master" };
      await route.fulfill({
        json: body,
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    };
    await p.route("**/*", mock);
    const shot = async (name) => {
      await p.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      await p.screenshot({
        path: output + "/" + name + ".png",
        fullPage: false,
        animations: "disabled",
      });
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        name + " overflow",
      );
    };
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    await p.clock.setFixedTime(new Date("2026-12-29T04:30:00Z"));
    await p.goto("https://example.test/visits/");
    await shot("login");
    await p.locator("input").first().fill("https://gitee.com/demo/test.git");
    await p.locator("input").last().fill("mock-secret");
    await click("连接仓库");
    const rows = p.locator(".tableRow:not(.titles)");
    await rows.first().waitFor();
    assert.equal(attachments, 0);
    await shot("archive");
    for (const width of [320, 390, 851, 1024, 1360]) {
      await p.setViewportSize({ width, height: 880 });
      await shot("archive" + width);
      assert(
        await p
          .locator(".browse")
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
        "archive overflow " + width,
      );
    }
    await p.locator(".categories button").nth(1).click();
    assert.equal(
      await rows.count(),
      samples.filter((v) => v.visitType === "复查").length,
    );
    await p.locator(".categories button").nth(1).click();
    const years = p.locator(".yearHead button");
    const yearCount = await years.count();
    await years.first().click();
    assert.equal(await years.count(), yearCount);
    assert.equal(await years.first().getAttribute("aria-expanded"), "false");
    assert.equal(
      await p.locator(".yearGroup").first().locator(".reason").count(),
      0,
    );
    await click("附件浏览");
    await p.locator(".mainNav button").first().click();
    assert.equal(await years.first().getAttribute("aria-expanded"), "false");
    await years.first().click();
    await click("数据分析");
    assert.deepEqual(
      await p.locator(".recentrow .kind").allTextContents(),
      samples.slice(0, 5).map((x) => x.visitType),
    );
    await shot("dash");
    const checkAligned = async () => {
      const cells = await p
        .locator(".recentrow")
        .evaluateAll((rows) =>
          rows.map((el) =>
            [".kind", ".level"].map(
              (q) => el.querySelector(q).getBoundingClientRect().left,
            ),
          ),
        );
      assert(
        cells.length > 1 &&
          cells.every(
            ([a, b]) => a === cells[0][0] && b === cells[0][1] && a < b,
          ),
      );
    };
    await checkAligned();
    await click("费用摘要");
    assert(
      (await p.locator(".totals .sum").innerText()).includes(
        await p.locator(".breakdown strong").innerText(),
      ),
    );
    await shot("summary");
    await click("关闭");
    await click("前一年");
    await click("后一年");
    await p.locator('.plot button[aria-label^="2025"]').click();
    assert.equal(
      await p.locator(".recentrow").count(),
      samples.filter((v) => v.date.startsWith("2025")).length,
    );
    await checkAligned();
    await p.locator(".recentrow").first().click();
    await p.waitForSelector(".analysisLayout .detail");
    for (const width of [1121, 1280, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      assert(
        await p.evaluate(() => {
          const panel = document
              .querySelector(".analysisLayout .detail")
              .getBoundingClientRect(),
            dash = document.querySelector(".dash");
          return (
            panel.right === innerWidth &&
            dash.getBoundingClientRect().right <= panel.left &&
            dash.scrollWidth <= dash.clientWidth &&
            [...document.querySelectorAll(".recentrow")].every(
              (r) => r.scrollWidth <= r.clientWidth,
            )
          );
        }),
        "right preview " + width,
      );
      await shot("preview" + width);
    }
    await shot("yearPreview");
    await p.locator(".recentrow").nth(1).click();
    assert.equal(
      await p.locator(".detail .subject strong").innerText(),
      await p
        .locator(".recentrow")
        .nth(1)
        .locator("span b")
        .first()
        .innerText(),
    );
    await checkAligned();
    await p.keyboard.press("Escape");
    assert(p.url().endsWith("#overview"));
    assert((await p.locator(".matchHead").innerText()).includes("2025"));
    await p.locator('.plot button[aria-label^="2026"]').click();
    await p.locator('.months button[aria-label^="2026-12"]').click();
    assert.equal(await p.locator(".recentrow").count(), 1);
    for (const [width, height] of [
      [851, 600],
      [901, 650],
      [1024, 768],
      [1280, 720],
      [1366, 768],
      [1440, 900],
      [1536, 864],
      [1920, 1080],
      [320, 740],
      [390, 844],
      [430, 880],
      [850, 880],
    ]) {
      await p.setViewportSize({ width, height });
      await p.locator(".dash").evaluate((el) => (el.scrollTop = 0));
      await shot("screen" + width);
      if (width > 850)
        assert(
          await p.evaluate(() => {
            const first = document
              .querySelector(".plot button i span")
              .getBoundingClientRect();
            return Array.from(
              document.querySelectorAll(".gridline span"),
            ).every((el) => el.getBoundingClientRect().right < first.left);
          }),
          "axis " + width,
        );
      await click("就诊次数");
      const december = p.locator(
        '.months button[aria-label^="2026-12"] strong',
      );
      assert.equal(await december.innerText(), "1");
      await click("五年热力图");
      if (width < 670) {
        await click("上半年");
        assert.equal(await p.locator(".matrix button:visible").count(), 30);
        await click("下半年");
      }
      const cell = p.locator('.matrix button[aria-label^="2026-12"]');
      await p.locator('.matrix button[aria-label^="2026-11"]').focus();
      await p.keyboard.press("Tab");
      if (width > 900) assert(await cell.locator(".tip").isVisible());
      await cell.click();
      assert.equal(await p.locator(".recentrow").count(), 1);
      await p.locator(".dash").evaluate((el) => (el.scrollTop = 0));
      await shot("heat" + width);
      await click("医疗费用");
      assert((await cell.getAttribute("aria-label")).includes("80.00"));
      const dimensions = await p
        .locator(".dash")
        .evaluate((el) => [
          el.scrollHeight - el.clientHeight,
          el.scrollWidth - el.clientWidth,
        ]);
      assert.equal(dimensions[1], 0, "horizontal overflow " + width);
      if (width > 850)
        assert.equal(dimensions[0], 0, "desktop height " + width);
      console.log(width, dimensions);
      await click("返回年度趋势");
      assert.equal(await december.innerText(), "80");
    }
    await p.setViewportSize({ width: 1440, height: 900 });
    await click("统计详情");
    assert.equal(await p.locator(".breakdown strong").innerText(), "¥80.00");
    assert.match(
      await p.locator(".breakdown small").innerText(),
      /2026 年 12 月/,
    );
    await shot("monthly");
    await click("关闭");
    await click("查看当月记录");
    await rows.first().waitFor();
    assert.equal(await rows.count(), 1);
    await click("筛选");
    await shot("filter");
    await p
      .getByRole("dialog")
      .getByLabel("年份", { exact: true })
      .selectOption("");
    for (let i = 1; i <= 12; i++) {
      const value = String(i).padStart(2, "0");
      await p
        .getByRole("dialog")
        .getByLabel("月份", { exact: true })
        .selectOption(value);
      await p.locator("dialog footer .primary").click();
      assert.equal(
        await rows.count(),
        samples.filter((v) => v.date.slice(5, 7) === value).length,
      );
      if (i < 12) await click("筛选");
    }
    await click("附件浏览");
    await shot("files");
    assert.equal(await p.getByLabel("月份", { exact: true }).inputValue(), "");
    await p.getByLabel("月份", { exact: true }).selectOption("01");
    assert.equal(
      await p.locator(".fileGroup").count(),
      samples.filter(
        (v) =>
          v.date.slice(5, 7) === "01" &&
          Object.values(v.attachments).flat().length,
      ).length,
    );
    await p.locator(".mainNav button").first().click();
    assert.match(await p.locator(".results").innerText(), /月份 · 12/);
    await click("附件浏览");
    assert.equal(
      await p.getByLabel("月份", { exact: true }).inputValue(),
      "01",
    );
    await click("清空");
    await click("数据分析");
    assert.match(await p.locator(".matchHead").innerText(), /2026 年 12 月/);
    await p.locator(".recentrow").first().click();
    await p.waitForSelector(".analysisLayout .detail");
    assert(p.url().endsWith("#overview"));
    await p.locator(".analysisLayout .detail summary").first().click();
    await p.locator(".analysisLayout .detail .fileline").first().click();
    await p.waitForSelector(".stage img");
    await p.locator(".viewer .dialogHead button").click();
    await click("关闭详情");
    await click("恢复默认");
    assert.equal(await p.locator(".recentrow").count(), 5);
    await click("查看全部");
    await rows.first().click();
    await p.waitForSelector(".detail");
    assert.deepEqual(
      await rows.locator(".typeCell .badge").allTextContents(),
      samples.map((v) => v.visitType),
    );
    assert.deepEqual(
      await rows.locator(".levelCell .badge").allTextContents(),
      samples.map((v) => v.severity ?? "暂不评级"),
    );
    await shot("detail");
    for (const width of [1440, 1220, 1075, 860, 390, 320]) {
      await p.setViewportSize({ width, height: 800 });
      assert(
        await rows.evaluateAll((rs) =>
          rs.every((row) => {
            const type = row.querySelector(".typeCell .badge"),
              level = row.querySelector(".levelCell .badge");
            return (
              [type, level].every(
                (cell) =>
                  cell.clientWidth > 0 &&
                  cell.scrollWidth <= cell.clientWidth + 1,
              ) &&
              type.getBoundingClientRect().right <=
                level.getBoundingClientRect().left + 1
            );
          }),
        ),
        String(width) + " badges",
      );
    }
    await p.setViewportSize({ width: 1440, height: 800 });
    await p.locator(".attach summary").first().click();
    await p.locator(".fileline").first().click();
    await p.waitForSelector(".stage img");
    await shot("image");
    await click("关闭");
    await p.locator(".attach summary").nth(1).click();
    await p.locator(".fileline").nth(1).click();
    await p.waitForSelector('canvas[width="440"]', { timeout: 8000 });
    await shot("pdf");
    await click("关闭");
    await click("导出档案");
    const download = p.waitForEvent("download");
    await p.getByText(/下载 ZIP/).click({ timeout: 120000 });
    const zip = unzipSync(fs.readFileSync(await (await download).path()));
    assert.equal(Object.keys(zip).length, 4);
    await click("完成");
    await click("新增就诊");
    await shot("editor");
    for (const name of ["复查", "轻微"]) {
      const option = p.getByRole("radio", { name, exact: true });
      await option.check();
      assert(await option.isChecked());
    }
    await p.getByLabel("就诊原因").fill("模拟新增");
    await p.locator(".drawer .attach").scrollIntoViewIfNeeded();
    await p
      .locator("input[type=file]")
      .first()
      .setInputFiles({ name: "test.png", mimeType: "image/png", buffer: png });
    await p.getByText("待上传").waitFor();
    await shot("upload");
    await click("保存记录");
    assert(
      await p
        .locator("#visitAmount")
        .evaluate((el) => el.validity.valueMissing),
    );
    assert.equal(posts, 0);
    await click("零费用");
    await click("保存记录");
    await p.waitForSelector(".drawer", { state: "detached" });
    assert.equal(data.cases.length, 33);
    await click("编辑");
    assert.equal(await p.locator("#visitAmount").inputValue(), "0");
    const reason =
      "模拟修改，这是一条需要自然换行的很长很长的就诊原因，检查标题是否从图标右侧开始排列";
    await p.getByLabel("就诊原因").fill(reason);
    await click("保存更改");
    await p.waitForSelector(".drawer", { state: "detached" });
    assert.equal(data.cases[0].symptom, reason);
    await shot("long");
    assert(
      await p
        .locator(".subject")
        .evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth &&
            el.querySelector("strong").getClientRects().length > 1,
        ),
    );
    assert.equal(await p.locator(".mobileActions").isVisible(), false);
    await rows.first().locator(".reason").hover();
    assert.equal(
      await rows.first().locator(".reason").getAttribute("title"),
      reason,
    );
    await click("删除就诊");
    await shot("delete");
    await click("确认删除");
    await p.waitForSelector("dialog", { state: "detached" });
    assert.equal(data.cases.length, 32);
    assert.equal(posts, 3);
    await p.setViewportSize({ width: 390, height: 844 });
    await click("筛选");
    await shot("phoneFilter");
    await click("关闭");
    await shot("list");
    await p.locator(".tableRow:not(.titles)").first().click();
    await shot("phoneDetail");
    await click("编辑");
    await shot("phoneEditor");
    await click("取消");
    await p.locator(".back").click();
    assert.deepEqual(
      await p.evaluate(() => [
        localStorage.length,
        sessionStorage.length,
        document.cookie,
      ]),
      [0, 0, ""],
    );
    await click("数据管理");
    await shot("manage");
    await click("打包下载全部数据");
    const whole = p.waitForEvent("download", { timeout: 120000 });
    await p.getByText(/下载 ZIP/).click({ timeout: 120000 });
    const entries = unzipSync(fs.readFileSync(await (await whole).path()));
    assert.deepEqual(
      JSON.parse(Buffer.from(entries["records.json"]).toString()),
      data,
    );
    assert.equal(Object.keys(entries).length, large ? 130 : 3);
    for (const [name, buf] of Object.entries(entries))
      if (name.endsWith(".jpg")) assert(Buffer.from(buf).equals(filler));
    console.log("ZIP verified", Object.keys(entries).length, "files");
    await click("完成");
    await click("数据管理");
    await click("退出登录");
    assert.equal(await p.locator("input").first().inputValue(), "");
    const mobile = await browser.newPage({
      hasTouch: true,
      isMobile: true,
      viewport: { width: 390, height: 844 },
    });
    mobile.setDefaultTimeout(4000);
    mobile.on("pageerror", (e) => errors.push(e.message));
    await mobile.route("**/*", mock);
    await mobile.clock.setFixedTime(new Date("2026-12-29T04:30:00Z"));
    await mobile.goto("https://example.test/visits/");
    await mobile.screenshot({ path: output + "/mobileLogin.png" });
    await mobile
      .locator("input")
      .first()
      .fill("https://gitee.com/demo/test.git");
    await mobile.locator("input").last().fill("mock-secret");
    const tap = (name) =>
      mobile.getByRole("button", { name, exact: true }).first().tap();
    await tap("连接仓库");
    await tap("数据分析");
    await tap("五年热力图");
    await tap("就诊次数");
    await mobile.locator('.matrix button[aria-label^="2026-12"]').tap();
    assert.equal(await mobile.locator(".recentrow").count(), 1);
    assert.equal(await mobile.locator(".tip:visible").count(), 0);
    await mobile.locator(".recentrow").tap();
    await mobile.locator(".analysisLayout .detail .back").tap();
    assert(mobile.url().endsWith("#overview"));
    assert.equal(await mobile.locator(".recentrow").count(), 1);
    await tap("全部记录");
    await mobile.locator(".browse").evaluate((el) => (el.scrollTop = 555));
    const y = await mobile.locator(".browse").evaluate((el) => el.scrollTop);
    await mobile.locator(".reason").nth(6).tap();
    await tap("更多操作");
    assert(await mobile.getByRole("button", { name: "删除就诊" }).isVisible());
    await tap("关闭");
    await mobile.locator(".back").tap();
    await tap("数据分析");
    assert.equal(
      await mobile.locator(".matrix button[aria-pressed=true]").count(),
      1,
    );
    await tap("全部记录");
    assert.equal(
      await mobile.locator(".browse").evaluate((el) => el.scrollTop),
      y,
    );
    await tap("新增就诊");
    await mobile.screenshot({ path: output + "/mobileEditor.png" });
    await tap("取消");
    await tap("数据管理");
    await tap("退出登录");
    data = { lastUpdateTime: "2026-12-29T00:00:00Z", cases: [] };
    await mobile
      .locator("input")
      .first()
      .fill("https://gitee.com/demo/test.git");
    await mobile.locator("input").last().fill("mock-secret");
    await tap("连接仓库");
    await mobile.getByText("没有匹配的记录").waitFor();
    await tap("数据分析");
    assert.equal(await mobile.locator(".plot button").count(), 1);
    await tap("五年热力图");
    assert.equal(await mobile.locator(".matrix button:visible").count(), 6);
    await mobile.close();
    assert.deepEqual(errors, []);
    console.log("browser checks passed");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
