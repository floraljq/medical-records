export const labels = {
  medicalRecords: "病历记录",
  testReports: "检验报告",
  prescriptions: "处方笺",
  invoices: "发票凭证",
};
export type Group = keyof typeof labels;
export const groups = Object.keys(labels) as Group[];
export const types = [
  "一般就诊",
  "复查",
  "延续治疗",
  "体检",
  "专项检查",
  "疫苗接种",
];
export const levels = ["正常", "轻微", "中等", "严重"];
export interface Visit {
  id: string;
  date: string;
  amount: number;
  location: string;
  symptom: string;
  description: string;
  remarks: string;
  department: string;
  visitType: string;
  severity: string | null;
  attachments: Record<Group, string[]>;
}
export interface Data {
  lastUpdateTime: string;
  cases: Visit[];
}
export type Snapshot = {
  data: Data;
  sha: string;
  last: string;
  legacy: boolean;
};
export const beijing = (v: string | number = Date.now()) =>
  new Date(new Date(v).getTime() + 28800000).toISOString().slice(0, 16);
export const day = (v: Visit) => beijing(v.date).slice(0, 10);
export const cents = (v: Visit) => Math.round(v.amount * 100);
export const money = (n: number) =>
  "¥" +
  (Math.round(n) / 100).toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export const stats = (vs: Visit[]) => {
  const values = vs.map(cents).sort((a, b) => b - a),
    n = vs.length,
    total = values.reduce((a, b) => a + b, 0);
  return {
    n,
    total,
    days: new Set(vs.map(day)).size,
    max: n ? money(values[0]) : "—",
    mean: n ? money(total / n) : "—",
    median: n ? money((values[n >> 1] + values[(n - 1) >> 1]) / 2) : "—",
    zero: values.filter((x) => x === 0).length,
    share: total
      ? ((100 * values.slice(0, 5).reduce((a, b) => a + b, 0)) / total).toFixed(
          1,
        ) + "%"
      : "—",
  };
};
export function years(first: number, current: number, end = current) {
  const last = Math.min(current, Math.max(first + 4, end));
  return Array.from(
    { length: Math.min(last - first + 1, 5) },
    (_, i) => Math.max(first, last - 4) + i,
  );
}
export const empty = (): Visit => ({
  id: "",
  date: new Date().toISOString().slice(0, 16) + ":00.000Z",
  location: "",
  department: "",
  amount: 0,
  symptom: "",
  description: "",
  remarks: "",
  visitType: types[0],
  severity: null,
  attachments: {
    medicalRecords: [],
    testReports: [],
    prescriptions: [],
    invoices: [],
  },
});
export class Problem extends Error {}
export function check(value: unknown, msg: string): asserts value {
  if (!value) throw new Problem(msg);
}
export const explain = (e: unknown) =>
  e instanceof Problem ? e.message : "操作未完成，请检查网络连接或文件格式。";
const utc = (v: string) =>
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 19) === v.slice(0, 19);
export const formats = /\.(png|jpe?g|webp|gif|heic|heif|avif|bmp|tiff?|pdf)$/i;
export const files = (v: Visit) => groups.flatMap((k) => v.attachments[k]);
export function validate(d: Data, allowLegacy = false) {
  check(
    d && Array.isArray(d.cases) && utc(d.lastUpdateTime),
    "records.json 顶层结构或更新时间无效",
  );
  const ids = new Set(),
    paths = new Set();
  let legacy = false;
  for (const [i, v] of d.cases.entries()) {
    const error = "第 " + (i + 1) + " 条记录";
    check(
      v && /^CASE_\d{8}_\d{4}_[A-Z0-9]{4}$/i.test(v.id) && !ids.has(v.id),
      error + " ID 无效或重复",
    );
    ids.add(v.id);
    check(
      utc(v.date) &&
        Number.isFinite(v.amount) &&
        Number.isSafeInteger(cents(v)) &&
        [v.location, v.symptom, v.remarks, v.description].every(
          (x) => typeof x === "string",
        ) &&
        v.symptom.trim(),
      error + " 基础字段无效",
    );
    if (allowLegacy && v.visitType === undefined) {
      legacy = true;
      check(
        [...levels, "治疗中"].includes(v.severity || ""),
        error + " 旧评级无效",
      );
    } else
      check(
        typeof v.department === "string" &&
          types.includes(v.visitType) &&
          (v.severity === null || levels.includes(v.severity)),
        error + " 科室、类型或程度不符合新版格式",
      );
    check(
      v.attachments && Object.keys(v.attachments).length === 4,
      error + " 附件分类异常",
    );
    for (const g of groups) {
      const a = v.attachments[g];
      check(Array.isArray(a), error + " 附件分类缺失");
      for (const p of a) {
        const prefix = "cases/" + v.id + "/" + g + "/";
        check(
          typeof p === "string" &&
            p.startsWith(prefix) &&
            /^\d{3,}_[a-z0-9]{4}\.[a-z0-9]+$/i.test(p.slice(prefix.length)) &&
            formats.test(p) &&
            !paths.has(p),
          error + " 附件路径异常",
        );
        paths.add(p);
      }
    }
  }
  return legacy;
}
export function display(v: Visit): Visit {
  if (v.visitType) return v;
  return {
    ...v,
    department: v.department || "",
    visitType: v.severity === "治疗中" ? "延续治疗" : "旧版未分类",
    severity: v.severity === "治疗中" ? null : v.severity,
  };
}
export function random4() {
  return Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) =>
    (n % 36).toString(36),
  )
    .join("")
    .toUpperCase();
}
export const newId = (v: Visit) =>
  "CASE_" +
  beijing(v.date).replace(/[-:]/g, "").replace("T", "_") +
  "_" +
  random4();
export const fields = {
  date: "就诊时间",
  amount: "费用",
  symptom: "就诊原因",
  location: "地点",
  department: "科室",
  severity: "病情程度",
  visitType: "就诊类型",
  description: "详述",
  remarks: "备注",
};
export type Pending = { group: Group; file: File };
export type Change = {
  original?: Visit;
  draft: Visit;
  remove?: boolean;
  added: Pending[];
  removed: string[];
};
export function plan(
  latest: Data,
  c: Change,
  choose: (key: string, mine: unknown, theirs: unknown) => boolean,
) {
  const { original, draft, remove, added, removed } = c;
  const data = structuredClone(latest),
    remote = data.cases.find((v) => v.id === draft.id);
  if (original)
    check(
      remote && original.id === draft.id,
      "远端记录已删除，无法继续。请刷新核对。",
    );
  else check(!remote && !remove, "ID 已存在，请先刷新确认该记录是否已经保存。");
  const deleted: string[] = [],
    created: { path: string; file: File }[] = [];
  if (remove) {
    check(
      remote && JSON.stringify(remote) === JSON.stringify(original),
      "远端已变更，请刷新后重新确认删除。",
    );
    deleted.push(...files(remote));
    data.cases = data.cases.filter((v) => v.id !== draft.id);
  } else {
    const v = remote || structuredClone(draft);
    if (!remote) data.cases.unshift(v);
    if (original)
      for (const k of Object.keys(fields) as (keyof typeof fields)[]) {
        if (draft[k] === original[k] || draft[k] === v[k]) continue;
        if (v[k] === original[k] || choose(fields[k], draft[k], v[k]))
          Object.assign(v, { [k]: draft[k] });
      }
    for (const g of groups) {
      const list = v.attachments[g];
      let seq = list.reduce(
        (n, p) => Math.max(n, parseInt(p.split("/").pop()!)),
        0,
      );
      v.attachments[g] = list.filter((p) => {
        if (
          removed.includes(p) &&
          original &&
          original.attachments[g].includes(p)
        ) {
          deleted.push(p);
          return false;
        }
        return true;
      });
      for (const { group, file } of added) {
        if (group !== g) continue;
        check(
          file.size > 0 &&
            file.size <= 20 * 1024 ** 2 &&
            formats.test(file.name),
          "附件应为不超过 20 MB 的图片或 PDF",
        );
        const path =
          "cases/" +
          v.id +
          "/" +
          g +
          "/" +
          String(++seq).padStart(3, "0") +
          "_" +
          random4() +
          "." +
          file.name.split(".").pop()!.toLowerCase();
        v.attachments[g].push(path);
        created.push({ path, file });
      }
    }
  }
  check(
    created.length + deleted.length <= 99,
    "一次最多变更 99 个附件（另含索引）。请减少变更数量。",
  );
  data.lastUpdateTime = new Date().toISOString();
  validate(data);
  return { data, created, deleted };
}
