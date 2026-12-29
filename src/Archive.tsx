import { useState, useEffect, useRef } from "react";
import {
  PanelRight,
  ArrowDownWideNarrow,
  ChevronLeft,
  Ellipsis,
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
  Check,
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
import { Badge, Tags, Modal } from "./ui";
export type Operations = {
  edit: (v: Visit) => void;
  del: (v: Visit) => void;
  preview: (paths: string[], index: number) => void;
  zip: (v: Visit) => void;
  readonly: boolean;
};
const unique = (a: string[]) => [...new Set(a.filter(Boolean))];
export function Archive({
  attachments,
  category,
  chooseType,
  all,
  period,
  selected,
  select,
  ops,
}: {
  attachments: boolean;
  category: string;
  chooseType: (type: string) => void;
  all: Visit[];
  period: string;
  selected: string;
  select: (v: string) => void;
  ops: Operations;
}) {
  const [actions, setActions] = useState(false),
    [q, search] = useState(""),
    [draft, stage] = useState<Record<string, string>>(),
    [f, filter] = useState<Record<string, string>>({
      year: period.slice(0, 4),
      month: period.slice(5),
    }),
    [sort, order] = useState("最新优先"),
    [expanded, expand] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const browse = useRef<HTMLDivElement>(null);
  useEffect(() => {
    browse.current?.scrollTo(0, 0);
  }, [category, attachments, q, sort, f]);
  const applied: Record<string, string> = { ...f, visitType: category, sort };
  const apply = (values: Record<string, string>) => {
    const { visitType, sort, ...rest } = values;
    chooseType(visitType || "");
    order(sort || "最新优先");
    filter(rest);
    select("");
    stage(undefined);
  };
  const options: Record<string, [string, string[]]> = {
    sort: [
      "排序方式",
      ["最新优先", "最早优先", "费用从高到低", "费用从低到高"],
    ],
    year: [
      "年份",
      unique([f.year || "", ...all.map((v) => day(v).slice(0, 4))])
        .sort()
        .reverse(),
    ],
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
  const matching = (f: Record<string, string>) =>
    all.filter(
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
  const visible = matching(applied);
  if (sort === "最早优先") visible.reverse();
  if (sort.startsWith("费用"))
    visible.sort(
      (a, b) => (a.amount - b.amount) * (sort === "费用从高到低" ? -1 : 1),
    );
  const v = all.find((r) => r.id === selected);
  useEffect(() => {
    if (!v) return;
    const wasFocused = document.activeElement;
    const compact = window.matchMedia("(max-width:1120px)");
    const sync = () => {
      if (!browse.current) return;
      browse.current.inert = compact.matches;
      if (compact.matches) panel.current?.focus({ preventScroll: true });
    };
    sync();
    compact.addEventListener("change", sync);
    setActions(false);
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
    return () => {
      window.removeEventListener("keydown", close);
      compact.removeEventListener("change", sync);
      if (browse.current) browse.current.inert = false;
      if (compact.matches && wasFocused instanceof HTMLElement)
        wasFocused.focus({ preventScroll: true });
    };
  }, [selected, expanded]);
  const pick = (v: Visit, files = false) => {
    select(v.id);
    expand(files);
  };
  const drop = (k: string, values: Record<string, string>) => (
    <label className="filterSelect" key={k}>
      <span>{options[k][0]}</span>
      <select
        aria-label={options[k][0]}
        value={values[k] || ""}
        onChange={(e) => {
          const next = { ...values, [k]: e.target.value };
          if (draft) stage(next);
          else apply(next);
        }}
      >
        {k !== "sort" && <option value="">全部{options[k][0]}</option>}
        {options[k][1].map((o) => (
          <option key={o} value={o}>
            {o}
            {k === "month" ? " 月" : ""}
          </option>
        ))}
      </select>
      <ChevronDown size={16} />
    </label>
  );
  const active = Object.keys(applied).filter(
    (k) => k !== "sort" && applied[k] && (attachments || k !== "category"),
  );
  const totals = stats(visible);
  const yearly = new Map<string, Visit[]>();
  for (const row of visible) {
    const year = day(row).slice(0, 4);
    if (!yearly.has(year)) yearly.set(year, []);
    yearly.get(year)!.push(row);
  }
  const grouped = !sort.startsWith("费用");
  const count = (r: Visit) =>
    groups.reduce(
      (n, g) =>
        n +
        (!f.category || labels[g] === f.category ? r.attachments[g].length : 0),
      0,
    );
  return (
    <main className={"archive " + (v ? "split" : "")}>
      <div className="browse" ref={browse}>
        <div className="topline">
          <h1>{attachments ? "附件浏览" : "全部记录"}</h1>
          <small>
            {attachments
              ? "共 " + visible.reduce((a, v) => a + count(v), 0) + " 个文件"
              : totals.n +
                " 次就诊 · " +
                totals.days +
                " 天 · 合计 " +
                money(totals.total)}
          </small>
          <div className="sort">
            <ArrowDownWideNarrow />
            {drop("sort", applied)}
          </div>
          {!v && visible.length > 0 && (
            <button
              className="peek"
              aria-label="预览首条记录"
              onClick={() => pick(visible[0])}
            >
              <PanelRight />
            </button>
          )}
        </div>
        <div className="filters">
          <label className="query">
            <Search />
            <input
              type="search"
              aria-label="搜索就诊档案"
              placeholder="搜索就诊原因、地点、科室或备注"
              value={q}
              onChange={(e) => {
                search(e.target.value);
                select("");
              }}
            />
          </label>
          <button
            className="filterToggle"
            aria-label="筛选"
            onClick={() => stage(applied)}
          >
            <SlidersHorizontal />
            <span>筛选</span>
          </button>
        </div>
        {attachments && (
          <div className="quick">
            {["category", "year", "month"].map((k) => drop(k, applied))}
          </div>
        )}
        {(active.length > 0 || q) && (
          <div className="results">
            {active.map((k) => (
              <button
                className="chip"
                key={k}
                onClick={() => apply({ ...applied, [k]: "" })}
              >
                {options[k][0]} · {applied[k]} ×
              </button>
            ))}
            <button
              onClick={() => {
                apply({});
                search("");
              }}
            >
              清空
            </button>
            <small>
              {totals.n} 次 · {money(totals.total)}
            </small>
          </div>
        )}
        {draft && (
          <Modal
            kind="filterDialog"
            title="筛选与排序"
            close={() => stage(undefined)}
          >
            <div className="detailsBody filterGrid">
              {[
                "year",
                "month",
                "location",
                "department",
                "visitType",
                "severity",
                ...(attachments ? ["category"] : []),
                "sort",
              ].map((k) => drop(k, draft))}
            </div>
            <footer>
              <button onClick={() => stage({ sort: "最新优先" })}>重置</button>
              <span />
              <button className="primary" onClick={() => apply(draft)}>
                <Check />
                查看 {matching(draft).length} 条记录
              </button>
            </footer>
          </Modal>
        )}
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
            {(grouped ? [...yearly] : [["", visible] as const]).map(
              ([year, items]) => (
                <section key={year} className="yearGroup">
                  {year && (
                    <div className="yearHead">
                      <button
                        onClick={() =>
                          apply({
                            ...applied,
                            year: year === f.year ? "" : year,
                          })
                        }
                      >
                        {year} 年<ChevronDown size={16} />
                      </button>
                      <small>
                        {items.length} 次　/　{money(stats(items).total)}
                      </small>
                    </div>
                  )}
                  {items.map((r) => (
                    <div
                      key={r.id}
                      className={
                        "tableRow " + (r.id === selected ? "selected" : "")
                      }
                      onClick={() => pick(r)}
                    >
                      <time className={grouped ? "" : "full"} dateTime={day(r)}>
                        {grouped ? day(r).slice(5).replace("-", ".") : day(r)}
                      </time>
                      <span className="dept">{r.department || "—"}</span>
                      <button className="reason" title={r.symptom}>
                        {r.symptom}
                      </button>
                      <span className="typeCell">
                        <Badge v={r.visitType} />
                      </span>
                      <span className="levelCell">
                        <Badge v={r.severity ?? "暂不评级"} />
                      </span>
                      <b>{money(cents(r)).slice(1)}</b>
                      <button
                        className="clip"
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
                </section>
              ),
            )}
          </>
        ) : (
          visible.map((r) => (
            <section className="fileGroup" key={r.id}>
              <button className="fileHeading" onClick={() => pick(r)}>
                <time>{day(r)}</time>
                <span>{r.symptom}</span>
                <span>
                  {r.location}　{r.department}　·　{count(r)} 份
                </span>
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
        <aside
          className="detail"
          aria-label="就诊详情"
          tabIndex={-1}
          ref={panel}
        >
          <div className="dialogHead">
            <button className="back" onClick={() => select("")}>
              <ChevronLeft />
              {attachments ? "附件浏览" : "全部记录"}
            </button>
            <span className="previewTitle">
              <PanelRight />
              记录预览
            </span>
            <button aria-label="更多操作" onClick={() => setActions(true)}>
              <Ellipsis />
            </button>
            <button
              className="closeDetail"
              aria-label="关闭详情"
              onClick={() => select("")}
            >
              <X />
            </button>
          </div>
          {actions && (
            <Modal title="记录操作" close={() => setActions(false)}>
              <div className="detailsBody">
                <button
                  disabled={ops.readonly}
                  className="danger"
                  onClick={() => {
                    setActions(false);
                    ops.del(v);
                  }}
                >
                  <Trash2 />
                  删除就诊
                </button>
              </div>
            </Modal>
          )}
          <div className="detailsBody">
            <div className="subject">
              <strong>{v.symptom}</strong>
              <Tags v={v} />
            </div>
            <dl>
              {[
                ["就诊时间", beijing(v.date).replace("T", "　")],
                ["就诊地点", v.location || "—"],
                ["科室", v.department || "—"],
                ["报销前费用", money(cents(v))],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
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
            <button className="secondary" onClick={() => ops.zip(v)}>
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
