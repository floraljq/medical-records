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
    await p.route("**/*", async (route) => {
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
    });
    const shot = async (name) => {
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
    await p.goto("https://example.test/visits/");
    await shot("login");
    await p.locator("input").first().fill("https://gitee.com/demo/test.git");
    await p.locator("input").last().fill("mock-secret");
    await click("连接仓库");
    await p.waitForSelector(".matrix");
    assert.equal(attachments, 0);
    const typesOnHome = p.locator(".recentrow:not(.titles) .badge");
    assert.deepEqual(
      await typesOnHome.allTextContents(),
      samples.slice(0, 5).map((x) => x.visitType),
    );
    await shot("dash");
    await p.locator(".metric").nth(1).click();
    assert.equal(
      await p.locator(".breakdown strong").innerText(),
      await p.locator(".metric strong").nth(1).innerText(),
    );
    await shot("summary");
    await click("关闭");
    for (const [width, height] of [
      [851, 600],
      [1024, 768],
      [1280, 720],
      [1366, 768],
      [1440, 900],
      [1536, 864],
      [1920, 1080],
    ]) {
      await p.setViewportSize({ width, height });
      const fits = () =>
        p.evaluate(() => {
          const box = (q) => document.querySelector(q).getBoundingClientRect();
          return (
            box(".matrixrow:last-child button:last-child").bottom <=
              box(".heat").bottom &&
            box(".trend h2").height < 30 &&
            document.querySelector(".trend .sectionHead").scrollWidth <=
              box(".trend").width
          );
        });
      assert(await fits(), width + " heatmap and chart");
      const size = await p.evaluate(() => [
        document.documentElement.scrollHeight,
        Math.round(
          document.querySelector(".dash").getBoundingClientRect().bottom,
        ),
        document.documentElement.scrollWidth,
      ]);
      const december = p.locator('.matrix button[aria-label^="2026-12"]');
      assert.equal(await december.innerText(), "1");
      await click("医疗费用");
      assert(await fits(), width + " cost heatmap and chart");
      assert.equal(await december.innerText(), String(samples[0].amount));
      if (width === 1440) await shot("cost");
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollHeight),
        height,
      );
      await click("就诊次数");
      console.log(width, height, size);
      assert.deepEqual(size, [height, height, width]);
      if (width === 851 || width === 1280 || width === 1440)
        await shot("screen" + width);
    }
    for (const width of [320, 390, 430, 850, 1024]) {
      await p.setViewportSize({ width, height: 880 });
      await shot("mobile" + width);
      if (width <= 430) {
        await click("1–6 月");
        assert.equal(await p.locator(".matrix button:visible").count(), 30);
        assert.equal(
          await p.locator('.matrix button[aria-label^="2026-12"]').isVisible(),
          false,
        );
        await click("7–12 月");
        assert(
          await p.locator('.matrix button[aria-label^="2026-12"]').isVisible(),
        );
        await click("医疗费用");
        assert(
          await p
            .locator('.matrix button[aria-label^="2026-12"] .cellAmount')
            .isVisible(),
        );
        await shot("mobileCost" + width);
        await click("就诊次数");
      }
    }
    await p.setViewportSize({ width: 1440, height: 800 });
    assert.equal(await p.getByText("按月查看").count(), 0);
    await p.locator('.matrix button[aria-label^="2026-12"]').click();
    const rows = p.locator(".tableRow:not(.titles)");
    await rows.first().waitFor();
    assert.equal(await rows.count(), 1);
    await p.getByLabel("年份", { exact: true }).selectOption("");
    const month = p.getByLabel("月份", { exact: true });
    for (let i = 1; i <= 12; i++) {
      const value = String(i).padStart(2, "0");
      await month.selectOption(value);
      assert.equal(
        await rows.count(),
        samples.filter((v) => v.date.slice(5, 7) === value).length,
      );
    }
    await click("按附件");
    await shot("files");
    await month.selectOption("01");
    assert.equal(
      await p.locator(".fileGroup").count(),
      samples.filter(
        (v) =>
          v.date.slice(5, 7) === "01" &&
          Object.values(v.attachments).flat().length,
      ).length,
    );
    await click("清空");
    await click("数据概览");
    await click("前一年");
    await click("医疗费用");
    await click("后一年");
    await p.locator(".recentrow:not(.titles)").first().click();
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
            const type = row.querySelector(".typeCell"),
              level = row.querySelector(".levelCell");
            return (
              [type, level].every(
                (cell) =>
                  cell.querySelector(".badge") &&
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
    await click("关闭");
    await p.locator(".attach summary").nth(1).click();
    await p.locator(".fileline").nth(1).click();
    await p.waitForSelector('canvas[width="440"]', { timeout: 8000 });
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
    await p.waitForSelector(".drawer", { state: "detached" });
    assert.equal(data.cases.length, 33);
    await click("编辑");
    const reason =
      "模拟修改，这是一条需要自然换行的很长很长的就诊原因，检查标题是否从图标右侧开始排列";
    await p.getByLabel("就诊原因").fill(reason);
    await click("保存记录");
    await p.waitForSelector(".drawer", { state: "detached" });
    assert.equal(data.cases[0].symptom, reason);
    await shot("long");
    assert(
      await p
        .locator(".subject")
        .evaluate(
          (el) =>
            Math.abs(
              el.querySelector("svg").getBoundingClientRect().top -
                el.querySelector("strong").getBoundingClientRect().top,
            ) < 10,
        ),
    );
    await click("删除就诊");
    await click("确认删除");
    await p.waitForSelector("dialog", { state: "detached" });
    assert.equal(data.cases.length, 32);
    assert.equal(posts, 3);
    await p.setViewportSize({ width: 390, height: 844 });
    await click("筛选");
    await shot("list");
    await click("筛选");
    await p.locator(".tableRow:not(.titles)").first().click();
    await shot("phoneDetail");
    await click("编辑");
    await shot("phoneEditor");
    await click("取消");
    await click("关闭详情");
    assert.deepEqual(
      await p.evaluate(() => [
        localStorage.length,
        sessionStorage.length,
        document.cookie,
      ]),
      [0, 0, ""],
    );
    await click("更多");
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
    await click("更多");
    await click("退出登录");
    assert.equal(await p.locator("input").first().inputValue(), "");
    assert.deepEqual(errors, []);
    console.log("browser checks passed");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
