import test from "node:test";
import assert from "node:assert/strict";
import {
  validate,
  empty,
  plan,
  beijing,
  stats,
  years,
  newId,
} from "../src/model.ts";
import { parseRepo, Repo } from "../src/repo.ts";
const original = {
  ...empty(),
  date: "2025-12-31T16:00:00.000Z",
  id: "CASE_20260101_0000_AAAA",
  symptom: "示例",
};
const snapshot = () => ({
  lastUpdateTime: original.date,
  cases: [structuredClone(original)],
});
const change = {
  original,
  draft: { ...original, amount: 100 },
  removed: [],
  added: [],
};
test("北京时间、五年窗口、同日去重、零费用计入均次", () => {
  assert.equal(beijing(original.date), "2026-01-01T00:00");
  assert.match(newId(original), /^CASE_20260101_0000_/);
  assert.deepEqual(years(2021, 2026), [2022, 2023, 2024, 2025, 2026]);
  assert.deepEqual(years(2025, 2026), [2025, 2026]);
  assert.equal(stats([original, change.draft]).days, 1);
  assert.equal(stats([original, change.draft]).mean, "¥50.00");
  assert.equal(stats([]).mean, "—");
});
test("拒绝含凭证、查询串、非 Gitee 域及路径穿越", () => {
  for (const v of [
    "http://gitee.com/a/b",
    "https://gitee.com.x/a/b",
    "https://gitee.com/a/..",
    "https://gitee.com/a/b?x",
    "https://a@gitee.com/b/c",
  ])
    assert.throws(() => parseRepo(v));
  assert.equal(
    parseRepo("https://gitee.com/a/b.git/"),
    "https://gitee.com/api/v5/repos/a/b",
  );
});
test("合并不同字段、保留远端冲突值，远端删除不复活", () => {
  const s = snapshot();
  s.cases[0].remarks = "remote";
  const r = plan(s, change, () => false).data.cases[0];
  assert.equal(r.amount, 100);
  assert.equal(r.remarks, "remote");
  s.cases[0].amount = 12;
  assert.equal(plan(s, change, () => false).data.cases[0].amount, 12);
  assert.throws(() => plan(s, { ...change, remove: true }, () => true));
  s.cases = [];
  assert.throws(() => plan(s, change, () => true));
});
test("附件与索引单提交边界及路径安全", () => {
  const added = Array.from({ length: 99 }, () => ({
    group: "medicalRecords",
    file: new File(["a"], "a.png"),
  }));
  assert.equal(
    plan(snapshot(), { ...change, added }, () => true).created.length,
    99,
  );
  assert.throws(() =>
    plan(snapshot(), { ...change, added: [...added, added[0]] }, () => true),
  );
  const s = snapshot();
  s.cases[0].attachments.invoices.push("../a");
  assert.throws(() => validate(s), /附件路径/);
});
test("只接收完整的就诊字段，允许空科室和暂不评级", () => {
  validate(snapshot());
  for (const key of ["department", "visitType", "severity"]) {
    const d = snapshot();
    delete d.cases[0][key];
    assert.throws(() => validate(d), /科室、类型或程度/);
  }
  const d = snapshot();
  d.cases[0].severity = "治疗中";
  assert.throws(() => validate(d), /程度/);
});
test("提交丢失响应时回读确认，禁止盲目重发", async () => {
  const repo = new Repo("https://gitee.com/example/test", "test");
  const snap = { data: snapshot(), last: "a".repeat(40) };
  let n = 0;
  repo.read = async () => snap;
  repo.request = async (path, body) => {
    n++;
    snap.data = JSON.parse(body.actions[0].content);
    throw new Error("timeout");
  };
  assert.equal((await repo.save(change, () => true)).data.cases[0].amount, 100);
  assert.equal(n, 1);
});
test("版本冲突时重新读取，保留其他人的字段", async () => {
  const repo = new Repo("https://gitee.com/example/test", "test");
  let n = 0;
  repo.read = async () => {
    const data = snapshot();
    if (n) data.cases[0].remarks = "remote";
    return { data, last: (n ? "b" : "a").repeat(40) };
  };
  repo.request = async (path, body) => {
    if (!n++) throw Object.assign(new Error("conflict"), { status: 409 });
    assert.equal(body.actions[0].last_commit_id, "b".repeat(40));
    return { sha: "c".repeat(40) };
  };
  const r = await repo.save(change, () => true);
  assert.equal(r.data.cases[0].remarks, "remote");
  assert.equal(n, 2);
});
test("拒绝超限附件、重复 ID 及无效程度", () => {
  const bad = {
    file: { size: 20 * 1024 * 1024 + 1, name: "large.pdf" },
    group: "invoices",
  };
  assert.throws(() =>
    plan(snapshot(), { ...change, added: [bad] }, () => true),
  );
  const s = snapshot();
  s.cases.push(original);
  assert.throws(() => validate(s));
  s.cases.pop();
  s.cases[0].severity = "治疗中";
  assert.throws(() => validate(s));
});
test("加载与提交前读取执行相同的字段校验", async () => {
  const repo = new Repo("https://gitee.com/example/test", "test");
  const d = snapshot();
  delete d.cases[0].visitType;
  repo.request = async (path) =>
    path.startsWith("/commits")
      ? [{ sha: "a".repeat(40) }]
      : { content: Buffer.from(JSON.stringify(d)).toString("base64") };
  await assert.rejects(repo.read(), /类型/);
  await assert.rejects(repo.read(true), /类型/);
});
