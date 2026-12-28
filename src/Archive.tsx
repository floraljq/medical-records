import { useState, useEffect, useRef } from "react";
import {
  CalendarDays,
  Paperclip,
  FileImage,
  FileText,
  Search,
  X,
  ChevronRight,
  Download,
  Pencil,
  Trash2,
  SlidersHorizontal,
  ChevronDown,
  FolderPlus,
} from "lucide-react";
import {
  type Visit,
  labels,
  groups,
  files,
  day,
  beijing,
  stats,
  money,
  cents,
  levels,
  types,
} from "./model";
import { Attachments } from "./Attachments";
import { Badge, Tags } from "./ui";
export type Operations = {
  edit: (v: Visit) => void;
  del: (v: Visit) => void;
  preview: (paths: string[], index: number) => void;
  zip: (v: Visit) => void;
  readonly: boolean;
};
const unique = (a: string[]) => [...new Set(a.filter(Boolean))];
export function Archive({
  all,
  period,
  selected,
  select,
  ops,
}: {
  all: Visit[];
  period: string;
  selected: string;
  select: (v: string) => void;
  ops: Operations;
}) {
  const [attachments, tab] = useState(false),
    [q, search] = useState(""),
    [more, toggle] = useState(false),
    [f, filter] = useState<Record<string, string>>({
      year: period.slice(0, 4),
      month: period.slice(5),
    }),
    [sort, order] = useState("最新优先"),
    [expanded, expand] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const set = (k: string, v: string) => filter({ ...f, [k]: v });
  const options: Record<string, [string, string[]]> = {
    year: ["年份", unique(all.map((v) => day(v).slice(0, 4)))],
    month: [
      "月份",
      Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")),
    ],
    location: ["地点", unique(all.map((v) => v.location))],
    department: ["科室", unique(all.map((v) => v.department))],
    visitType: ["类型", types],
    severity: ["程度", [...levels, "暂不评级"]],
    category: ["附件", Object.values(labels)],
  };
  const visible = all.filter(
    (v) =>
      [v.symptom, v.description, v.remarks, v.location, v.department]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()) &&
      (!f.year || day(v).startsWith(f.year)) &&
      (!f.month || day(v).slice(5, 7) === f.month) &&
      (["location", "department", "visitType", "severity"] as const).every(
        (k) => !f[k] || f[k] === (v[k] ?? "暂不评级"),
      ) &&
      (!attachments ||
        groups.some(
          (g) =>
            v.attachments[g].length &&
            (!f.category || labels[g] === f.category),
        )),
  );
  if (sort === "最早优先") visible.reverse();
  if (sort.startsWith("费用"))
    visible.sort(
      (a, b) => (a.amount - b.amount) * (sort === "费用从高到低" ? -1 : 1),
    );
  const v = all.find((r) => r.id === selected);
  useEffect(() => {
    if (!v) return;
    panel.current?.scrollTo(0, 0);
    if (expanded)
      panel.current
        ?.querySelector(".attach")
        ?.scrollIntoView({ block: "nearest" });
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]"))
        select("");
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [selected, expanded]);
  const pick = (v: Visit, files = false) => {
    select(v.id);
    expand(files);
  };
  const drop = (k: string) => (
    <label className={"filterSelect" + (f[k] ? " chosen" : "")} key={k}>
      <select
        aria-label={options[k][0]}
        value={f[k] || ""}
        onChange={(e) => set(k, e.target.value)}
      >
        <option value="">全部{options[k][0]}</option>
        {options[k][1].map((o) => (
          <option key={o} value={o}>
            {o}
            {k === "month" ? " 月" : ""}
          </option>
        ))}
      </select>
      <ChevronDown size={15} />
    </label>
  );
  const active = Object.keys(f).filter(
    (k) => f[k] && (attachments || k !== "category"),
  );
  const totals = stats(visible);
  return (
    <main className={"archive " + (v ? "split" : "")}>
      <div className="browse">
        <nav className="tabs" aria-label="档案视图">
          <h2>就诊档案</h2>
          {["按就诊", "按附件"].map((l, i) => (
            <button
              key={l}
              aria-pressed={+attachments === i}
              onClick={() => tab(!!i)}
            >
              {i ? <Paperclip /> : <CalendarDays />}
              {l}
            </button>
          ))}
        </nav>
        <div className={attachments ? "filters withCategory" : "filters"}>
          <label className="query">
            <Search />
            <input
              type="search"
              aria-label="搜索就诊档案"
              placeholder="搜索就诊原因、地点、科室、备注"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {drop("year")}
          {drop("month")}
          <button
            className="filterToggle"
            onClick={() => toggle(!more)}
            aria-expanded={more}
            aria-controls="advanced"
          >
            <SlidersHorizontal size={16} />
            筛选
            <ChevronDown size={15} />
          </button>
          {attachments && drop("category")}
          <label className="filterSelect sort">
            <select
              aria-label="排序"
              value={sort}
              onChange={(e) => order(e.target.value)}
            >
              {["最新优先", "最早优先", "费用从高到低", "费用从低到高"].map(
                (o) => (
                  <option key={o}>{o}</option>
                ),
              )}
            </select>
            <ChevronDown size={15} />
          </label>
          {more && (
            <div className="extra" id="advanced">
              {["location", "department", "visitType", "severity"].map(drop)}
            </div>
          )}
          <div className="results">
            {active.map((k) => (
              <button className="chip" key={k} onClick={() => set(k, "")}>
                {options[k][0]} · {f[k]} ×
              </button>
            ))}
            {(active.length > 0 || q) && (
              <button
                onClick={() => {
                  filter({});
                  search("");
                }}
              >
                清空
              </button>
            )}
            <small>
              {totals.n} 次就诊 · {totals.days} 天 · 合计 {money(totals.total)}
            </small>
          </div>
        </div>
        {!attachments ? (
          <>
            <div className="tableRow titles">
              <button
                onClick={() =>
                  order(sort === "最新优先" ? "最早优先" : "最新优先")
                }
              >
                就诊日期 {sort === "最早优先" ? "↑" : "↓"}
              </button>
              <span>科室</span>
              <span>就诊原因</span>
              <span>类型</span>
              <span>程度</span>
              <button
                onClick={() =>
                  order(
                    sort === "费用从高到低" ? "费用从低到高" : "费用从高到低",
                  )
                }
              >
                费用（元）
              </button>
              <span>附件</span>
            </div>
            {visible.map((r) => (
              <div
                key={r.id}
                className={"tableRow " + (r.id === selected ? "selected" : "")}
                onClick={() => pick(r)}
              >
                <span>{day(r)}</span>
                <span>{r.department || "—"}</span>
                <button title={r.symptom}>{r.symptom}</button>
                <span className="typeCell">
                  <small className="mobile">类型</small>
                  <Badge v={r.visitType} />
                </span>
                <span className="levelCell">
                  <small className="mobile">程度</small>
                  <Badge v={r.severity ?? "暂不评级"} />
                </span>
                <b>{money(cents(r)).slice(1)}</b>
                <button
                  aria-label={"附件 " + files(r).length}
                  onClick={(e) => {
                    e.stopPropagation();
                    pick(r, true);
                  }}
                >
                  <Paperclip size={16} />
                  {files(r).length}
                </button>
              </div>
            ))}
          </>
        ) : (
          visible.map((r) => (
            <section className="fileGroup" key={r.id}>
              <button className="fileHeading" onClick={() => pick(r)}>
                <time>{day(r)}</time>
                <span>{r.symptom}</span>
                <span>{r.location}</span>
                <ChevronRight size={17} />
              </button>
              {groups
                .filter((g) => !f.category || labels[g] === f.category)
                .map((g) =>
                  r.attachments[g].map((path, i) => (
                    <button
                      className="chip"
                      key={path}
                      onClick={() => ops.preview(r.attachments[g], i)}
                    >
                      {/\.pdf$/i.test(path) ? (
                        <FileText className="pdfIcon" />
                      ) : (
                        <FileImage />
                      )}
                      {labels[g]} {i + 1}
                      <small>{path.split(".").pop()?.toUpperCase()}</small>
                    </button>
                  )),
                )}
            </section>
          ))
        )}
        {!visible.length && (
          <p className="empty">没有匹配的{attachments ? "附件" : "记录"}</p>
        )}
      </div>
      {v && (
        <aside className="detail" ref={panel}>
          <div className="dialogHead">
            <h2>就诊详情</h2>
            <button aria-label="关闭详情" onClick={() => select("")}>
              <X />
            </button>
          </div>
          <div className="detailsBody">
            <div className="subject">
              <FolderPlus />
              <div>
                <strong>{v.symptom}</strong> <Tags v={v} />
              </div>
            </div>
            <p className="sub">
              {beijing(v.date).replace("T", " ")}　/　{v.location || "—"}　·　
              {v.department || "—"}
            </p>
            <div className="price">
              报销前费用<strong>{money(cents(v))}</strong>
            </div>
            <h3>病情详述</h3>
            <p>{v.description || "—"}</p>
            <h3>备注</h3>
            <p>{v.remarks || "—"}</p>
            <Attachments
              key={v.id + expanded}
              visit={v}
              expanded={expanded}
              preview={ops.preview}
            />
          </div>
          <footer>
            <button onClick={() => ops.zip(v)}>
              <Download />
              导出档案
            </button>
            <span />
            {!ops.readonly && (
              <>
                <button
                  className="danger"
                  aria-label="删除就诊"
                  onClick={() => ops.del(v)}
                >
                  <Trash2 />
                </button>
                <button className="primary" onClick={() => ops.edit(v)}>
                  <Pencil />
                  编辑
                </button>
              </>
            )}
          </footer>
        </aside>
      )}
    </main>
  );
}
