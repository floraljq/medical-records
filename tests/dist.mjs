import fs from "node:fs";
import assert from "node:assert/strict";
const html = fs.readFileSync("dist/index.html", "utf8");
assert.deepEqual(fs.readdirSync("dist").sort(), ["assets", "index.html"]);
for (const name of fs.readdirSync("dist/assets")) {
  if (name === "licenses.txt") continue;
  if (name === "pdf") {
    for (const f of fs.readdirSync("dist/assets/pdf", { recursive: true }))
      assert(!/records[.]json|cases|私人数据/.test(f));
    continue;
  }
  assert(/^[a-z0-9_.-]+\.(m?js|css)$/i.test(name), name);
  const contents = fs.readFileSync("dist/assets/" + name, "utf8");
  assert(
    !/CASE_\d{8}_\d{4}_\w{4}|私人数据|mock-secret/.test(contents),
    "Unexpected private data or fixtures",
  );
}
const refs = [...html.matchAll(/(?:href|src)="([^"]+)"/g)];
assert(refs.length >= 2);
for (const [, p] of refs)
  assert(p.startsWith("./assets/") && fs.existsSync("dist/" + p));
console.log("Static assets verified");
