import { useState, useEffect } from "react";
import {
  CalendarRange,
  ChartSpline,
  History,
  Stethoscope,
  Coins,
  Calculator,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  Plus,
} from "lucide-react";
import { type Visit, beijing, day, stats, money, years } from "./model";
import { Badge, Modal } from "./ui";
const colors = Array.from({ length: 5 }, (_, i) => "var(--heat-" + i + ")");
const months = Array.from({ length: 12 }, (_, i) =>
  String(i + 1).padStart(2, "0"),
);
function metricValue(value: string) {
  if (value.startsWith("¥"))
    return (
      <>
        <span>¥</span>
        {value.slice(1)}
      </>
    );
  const [number, unit] = value.split(" ");
  return unit ? (
    <>
      {number} <span>{unit}</span>
    </>
  ) : (
    number
  );
}
function tip(k: string, v: Visit[]) {
  const a = stats(v);
  return (
    k +
    " · " +
    a.n +
    " 次 / " +
    a.days +
    " 天 · " +
    money(a.total) +
    " · 均次 " +
    a.mean +
    " · 最高 " +
    a.max
  );
}
export function Dashboard({
  all,
  go,
  add,
  end,
  setEnd,
}: {
  all: Visit[];
  go: (period: string, id?: string) => void;
  add: () => void;
  end: number;
  setEnd: (n: number) => void;
}) {
  const [today, date] = useState(beijing().slice(0, 10)),
    [cost, mode] = useState(false),
    [half, setHalf] = useState(+today.slice(5, 7) > 6 ? 1 : 0),
    [panel, show] = useState(""),
    [hover, focus] = useState("");
  useEffect(() => {
    const tick = () => date(beijing().slice(0, 10)),
      timer = setInterval(tick, 15000);
    window.addEventListener("pageshow", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pageshow", tick);
    };
  }, []);
  const current = +today.slice(0, 4),
    first = Math.min(
      current,
      +day(all.at(-1) || ({ date: today } as Visit)).slice(0, 4),
    );
  const ys = years(first, current, end || current),
    last = ys.at(-1)!;
  const by = (k: string) => all.filter((v) => day(v).startsWith(k));
  const a = stats(all),
    latest = all.length ? day(all[0]) : "",
    gap = (Date.parse(today) - Date.parse(latest)) / 86400000;
  const values = [
    a.n + " 次",
    money(a.total),
    a.mean,
    latest ? (gap === 0 ? "今天" : gap + " 天") : "—",
  ];
  const hints = [
    "共 " + a.days + " 个就诊日",
    "本年 " + money(stats(by(String(current))).total),
    "最高 " + a.max,
    latest || "暂无记录",
  ];
  const summary = panel === "费用摘要" ? a : stats(by(panel)),
    annual = ys.map((y) => stats(by(String(y))));
  const step = Math.max(1, Math.ceil(Math.max(...annual.map((x) => x.n)) / 3));
  const ceil = Math.max(1, Math.max(...annual.map((x) => x.total)) / 300),
    power = 10 ** Math.floor(Math.log10(ceil)),
    unit = Math.ceil(ceil / power) * power;
  const open = (k: string) => {
    focus("");
    if (matchMedia("(pointer:coarse)").matches) show(k);
    else go(k);
  };
  const info = (k: string) => ({
    title: tip(k, by(k)),
    "aria-label": tip(k, by(k)),
    onFocus: () => focus(k),
    onBlur: () => focus(""),
    onMouseEnter: () => focus(k),
    onMouseLeave: () => focus(""),
    onClick: () => open(k),
  });
  return (
    <main className="dash">
      <div className="mobile summaryhead">
        <h2>数据概览</h2>
        <button className="primary" onClick={add}>
          <Plus />
          新增就诊
        </button>
      </div>
      <div className="metrics">
        {[Stethoscope, Coins, Calculator, CalendarDays].map((Icon, i) => (
          <button
            className="metric"
            key={i}
            onClick={() =>
              i === 1
                ? show("费用摘要")
                : i === 3 && latest
                  ? go("", all[0].id)
                  : go("")
            }
          >
            <span>
              <span className="metricLabel">
                <Icon aria-hidden="true" />
                {
                  [
                    "累计就诊次数",
                    "累计医疗费用",
                    "平均每次费用",
                    "距上次就诊",
                  ][i]
                }
              </span>
              <strong className={values[i].length > 9 ? "long" : ""}>
                {metricValue(values[i])}
              </strong>
              <small>{hints[i]}</small>
            </span>
          </button>
        ))}
      </div>
      <section className="card heat">
        <div className="sectionHead">
          <h2>
            <CalendarRange />
            就诊分布
          </h2>
          <span className="switch">
            {["就诊次数", "医疗费用"].map((l, i) => (
              <button
                key={l}
                aria-pressed={+cost === i}
                onClick={() => mode(!!i)}
              >
                {l}
              </button>
            ))}
          </span>
          <span className="years">
            <button
              aria-label="前一年"
              disabled={ys[0] <= first}
              onClick={() => setEnd(last - 1)}
            >
              <ChevronLeft />
            </button>
            <label>
              {ys[0]} – {last} 年
              <select
                aria-label="图表年份范围"
                value={last}
                onChange={(e) => setEnd(+e.target.value)}
              >
                {Array.from(
                  { length: Math.max(1, current - first - 3) },
                  (_, i) => (
                    <option key={i} value={current - i}>
                      {Math.max(first, current - i - 4)} – {current - i} 年
                    </option>
                  ),
                )}
              </select>
            </label>
            <button
              aria-label="后一年"
              disabled={last >= current}
              onClick={() => setEnd(last + 1)}
            >
              <ChevronRight />
            </button>
          </span>
        </div>
        <div className="halves" role="group" aria-label="月份范围">
          {["1–6 月", "7–12 月"].map((label, i) => (
            <button
              key={i}
              aria-pressed={half === i}
              onClick={() => setHalf(i)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="matrix" data-half={half}>
          <span />
          {months.map((m) => (
            <span key={m} data-period={+m > 6 ? 1 : 0}>
              {+m}
              <span className="monthUnit">月</span>
            </span>
          ))}
          {ys.map((y) => (
            <div className="matrixrow" key={y}>
              <b>{y}</b>
              {months.map((m) => {
                const k = y + "-" + m,
                  { n, total } = stats(by(k)),
                  future = k > today.slice(0, 7);
                const idx = !cost
                  ? Math.min(3, n)
                  : !n || !total
                    ? 0
                    : total <= 10000
                      ? 1
                      : total <= 50000
                        ? 2
                        : total <= 100000
                          ? 3
                          : 4;
                const amount = String(total / 100);
                return future ? (
                  <button
                    key={k}
                    data-period={+m > 6 ? 1 : 0}
                    disabled
                    className="future"
                    aria-label={k + " 尚未到来"}
                  />
                ) : (
                  <button
                    key={k}
                    data-period={+m > 6 ? 1 : 0}
                    {...info(k)}
                    className={idx === 4 ? "deep" : ""}
                    style={{ backgroundColor: colors[idx] }}
                  >
                    {!n ? null : !cost ? (
                      n
                    ) : !total ? (
                      "○"
                    ) : (
                      <span
                        className={
                          amount.length <= 4
                            ? "cellAmount shortAmount"
                            : amount.length <= 6
                              ? "cellAmount"
                              : "cellAmount wideAmount"
                        }
                      >
                        {amount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="legend">
          {(cost
            ? ["无记录", "≤100", "≤500", "≤1,000", ">1,000 元"]
            : ["0 次", "1 次", "2 次", "≥3 次"]
          ).map((l, i) => (
            <span key={l}>
              <i style={{ background: colors[i] }} />
              {l}
            </span>
          ))}
          {cost && <span>○ 零元</span>}
          {last !== current && (
            <button onClick={() => setEnd(0)}>回到最近</button>
          )}
        </div>
      </section>
      <div className="lower">
        <section className="card trend">
          <div className="sectionHead">
            <h2>
              <ChartSpline />
              年度就诊趋势
            </h2>
            <small>
              <i />
              费用（元） <em />
              次数（次）
            </small>
          </div>
          <div className="chart">
            {[0, 1, 2, 3].map((i) => (
              <div
                className="gridline"
                key={i}
                style={{ bottom: (i * 100) / 3 + "%" }}
              >
                <span>{unit * i}</span>
                <span>{step * i}</span>
              </div>
            ))}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              <polyline
                points={annual
                  .map((v, i) =>
                    [
                      ((i + 0.5) * 100) / ys.length,
                      100 - (v.n * 100) / (3 * step),
                    ].join(","),
                  )
                  .join(" ")}
                fill="none"
                stroke="var(--trend-line)"
                strokeWidth="3"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {annual.map((a, i) => (
              <button key={i} {...info(String(ys[i]))}>
                <i style={{ height: a.total / (3 * unit) + "%" }} />
                <b style={{ bottom: (a.n * 100) / (3 * step) + "%" }} />
                <span>{ys[i]}</span>
              </button>
            ))}
          </div>
          <small>
            {hover
              ? tip(hover, by(hover))
              : "本年截至 " + today + " · 指标卡及最近就诊按全部历史统计"}
          </small>
        </section>
        <section className="card recent">
          <div className="sectionHead">
            <h2>
              <History />
              最近就诊
            </h2>
            <button onClick={() => go("")}>
              查看全部
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="recentrow titles">
            <span>就诊日期</span>
            <span>科室</span>
            <span>就诊原因</span>
            <span>类型</span>
            <span>费用（元）</span>
          </div>
          {all.slice(0, 5).map((v) => (
            <button
              className="recentrow"
              key={v.id}
              onClick={() => go("", v.id)}
            >
              <span>
                <FolderPlus className="mobile" size={17} />
                {day(v)}
              </span>
              <span>{v.department || "—"}</span>
              <span>{v.symptom}</span>
              <Badge v={v.visitType} />
              <b>{money(Math.round(v.amount * 100))}</b>
            </button>
          ))}
          {!a.n && <button onClick={add}>暂无记录，新增第一次就诊</button>}
        </section>
      </div>
      {panel && (
        <Modal title={panel} close={() => show("")}>
          <div className="detailsBody breakdown">
            <small>
              {panel === "费用摘要"
                ? "全部历史"
                : summary.n + " 次就诊 · " + summary.days + " 个就诊日"}{" "}
              · 报销前费用
            </small>
            <strong>{money(summary.total)}</strong>
            <dl>
              {(panel === "费用摘要"
                ? [
                    ["单次中位数", a.median],
                    ["最高单次", a.max],
                    ["零费用", a.zero + " 次"],
                    ["最高 " + Math.min(5, a.n) + " 笔占比", a.share],
                  ]
                : [
                    ["平均每次费用", summary.mean],
                    ["最高单次", summary.max],
                  ]
              ).map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <button
              className="primary"
              onClick={() => go(panel === "费用摘要" ? "" : panel)}
            >
              {panel === "费用摘要" ? "查看就诊档案" : "查看就诊记录"}
              <ChevronRight />
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}
