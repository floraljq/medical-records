import { useMemo, useRef, useState, useEffect } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Coins,
  CalendarDays,
  ChartSpline,
  ArrowUpRight,
  Paperclip,
  Inbox,
} from "lucide-react";
import {
  beijing,
  day,
  stats,
  years,
  money,
  files,
  cents,
  type Visit,
} from "./model";
import { Tags, Modal } from "./ui";

const months = Array.from({ length: 12 }, (_, i) =>
  String(i + 1).padStart(2, "0"),
);
const empty = stats([]);
type Summary = typeof empty;
function indexVisits(all: Visit[]) {
  const groups = new Map<string, Visit[]>();
  for (const v of all) {
    const d = day(v);
    for (const k of [d.slice(0, 4), d.slice(0, 7)]) {
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push(v);
    }
  }
  const aggregates = new Map([...groups].map(([k, v]) => [k, stats(v)]));
  return {
    get: (key: string) => aggregates.get(key) ?? empty,
    groups,
    total: stats(all),
  };
}
const label = (period: string, s: Summary) =>
  period +
  " · " +
  s.n +
  " 次 / " +
  s.days +
  " 天 · " +
  money(s.total) +
  " · 均次 " +
  s.mean +
  " · 最高 " +
  s.max;
const compact = (n: number) =>
  n.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
function Trend({
  ys,
  get,
  cost,
  year,
  onPick,
}: {
  ys: number[];
  get: (y: string) => Summary;
  cost: boolean;
  year: number;
  onPick: (y: number) => void;
}) {
  const values = ys.map((y) => {
    const a = get(String(y));
    return cost ? a.total / 100 : a.n;
  });
  const raw = Math.max(...values, 1) / 4,
    power = 10 ** Math.floor(Math.log10(raw)),
    step = Math.max(cost ? 0.01 : 1, Math.ceil(raw / power) * power);
  const dots = values.map((n, j) => ({
    x: ys.length === 1 ? 50 : (100 * j) / (ys.length - 1),
    y: 100 - (25 * n) / step,
  }));
  const path = dots
    .map(({ x, y }, j) => (j ? "L" : "M") + x + " " + y)
    .join(" ");
  return (
    <div className="trend">
      <small>{cost ? "报销前费用（元）" : "就诊次数（次）"}</small>
      <div className="plot">
        {[0, 1, 2, 3, 4].map((j) => (
          <div className="gridline" style={{ bottom: 25 * j + "%" }} key={j}>
            <span>
              {step >= 1000
                ? compact((step * j) / 1000) + "k"
                : compact(step * j)}
            </span>
          </div>
        ))}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#6953ec" stopOpacity=".24" />
              <stop offset="1" stopColor="#6953ec" stopOpacity=".015" />
            </linearGradient>
          </defs>
          {dots.length > 1 && (
            <>
              <path d={path + " V100 H0 Z"} fill="url(#fade)" />
              <path
                d={path}
                stroke="currentColor"
                strokeWidth="2.5"
                vectorEffect="non-scaling-stroke"
                fill="none"
              />
            </>
          )}
        </svg>
        {ys.map((y, j) => (
          <button
            key={y}
            style={{
              left: dots[j].x + "%",
              width: 100 / Math.max(1, ys.length - 1) + "%",
            }}
            title={label(String(y), get(String(y)))}
            aria-label={label(String(y), get(String(y)))}
            aria-pressed={y === year}
            onClick={() => onPick(y)}
          >
            <i style={{ top: dots[j].y + "%" }}>
              <span>{compact(values[j])}</span>
            </i>
            <b>{y}</b>
          </button>
        ))}
      </div>
    </div>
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
  setEnd: (end: number) => void;
}) {
  const [today, date] = useState(beijing().slice(0, 10)),
    [cost, mode] = useState(true),
    [heat, toggle] = useState(false),
    [summary, show] = useState(false);
  useEffect(() => {
    const tick = () => date(beijing().slice(0, 10)),
      timer = setInterval(tick, 30000);
    window.addEventListener("pageshow", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pageshow", tick);
    };
  }, []);
  const { get, groups, total: a } = useMemo(() => indexVisits(all), [all]);
  const current = +today.slice(0, 4),
    first = all.length ? +day(all[all.length - 1]).slice(0, 4) : current,
    ys = years(first, current, end || current),
    last = ys.at(-1)!;
  const [chosen, pick] = useState(0),
    [month, choose] = useState(""),
    [half, setHalf] = useState(+today.slice(5, 7) > 6 ? 1 : 0);
  const year = ys.includes(chosen) ? chosen : last,
    annual = get(String(year));
  const period = month ? year + "-" + month : chosen ? String(year) : "";
  const selected = get(period),
    data = period ? groups.get(period) || [] : all.slice(0, 5);
  const results = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (month && matchMedia("(max-width:850px)").matches) {
      const first = results.current?.firstElementChild;
      const scroller = results.current?.closest(".dash");
      if (
        first &&
        scroller &&
        first.getBoundingClientRect().bottom >
          scroller.getBoundingClientRect().bottom
      )
        first.scrollIntoView({ block: "nearest" });
    }
  }, [period, month, heat]);
  const latest = all.length ? day(all[0]) : "",
    gap = (Date.parse(today) - Date.parse(latest)) / 86400000;
  function range(to: number) {
    setEnd(to);
    pick(0);
    choose("");
  }
  function select(y: number, m = "") {
    pick(y);
    choose(m);
    if (m) setHalf(+m > 6 ? 1 : 0);
  }
  const rangePicker = (
    <div className="range">
      <button
        aria-label="前一年"
        disabled={ys[0] <= first}
        onClick={() => range(last - 1)}
      >
        <ChevronLeft />
      </button>
      <label>
        {ys[0]} – {last}
        <select
          aria-label="图表年份范围"
          value={last}
          onChange={(e) => range(+e.target.value)}
        >
          {Array.from({ length: Math.max(1, current - first - 3) }, (_, j) => (
            <option key={j} value={current - j}>
              {Math.max(first, current - j - 4)} – {current - j}
            </option>
          ))}
        </select>
      </label>
      <button
        aria-label="后一年"
        disabled={last >= current}
        onClick={() => range(last + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  );
  return (
    <main className="dash">
      <div className="topline">
        <h1>数据分析</h1>
        <button className="secondary" onClick={() => show(true)}>
          <Coins />
          费用摘要
        </button>
      </div>
      <div className="totals">
        <b>全部历史</b>
        <button onClick={() => go("")}>
          {a.n} 次就诊 <small>· {a.days} 天</small>
        </button>
        <button className="sum" onClick={() => show(true)}>
          <span>累计</span>
          {money(a.total)}
          <ArrowUpRight />
        </button>
        <span>均次 {a.mean}</span>
        <button
          disabled={!latest}
          onClick={() => go("", all[0].id)}
          title={latest}
        >
          {latest
            ? gap === 0
              ? "今天已就诊"
              : "距上次 " + gap + " 天"
            : "暂无记录"}
        </button>
      </div>
      <div className="chartControls">
        <div className="modes">
          {["医疗费用", "就诊次数"].map((name, j) => (
            <button
              key={name}
              aria-pressed={cost === !j}
              onClick={() => mode(!j)}
            >
              {name}
            </button>
          ))}
        </div>
        {rangePicker}
        <button className="secondary" onClick={() => toggle(!heat)}>
          {heat ? (
            <>
              <ChartSpline />
              返回年度趋势
            </>
          ) : (
            <>
              <CalendarDays />
              五年热力图
            </>
          )}
        </button>
      </div>
      {heat ? (
        <section className="heat">
          <div className="halves">
            {["上半年", "下半年"].map((v, j) => (
              <button
                key={v}
                aria-pressed={j === half}
                onClick={() => {
                  setHalf(j);
                  if (month && Number(+month > 6) !== j) choose("");
                }}
              >
                {v}
              </button>
            ))}
          </div>
          <div className="matrix" data-half={half}>
            <span />
            {months.map((m) => (
              <span key={m} data-period={+m > 6 ? 1 : 0}>
                {+m}月
              </span>
            ))}
            {ys.map((y) => (
              <div className="matrixrow" key={y}>
                <b>{y}</b>
                {months.map((m, j) => {
                  const k = y + "-" + m,
                    v = get(k),
                    future = k > today.slice(0, 7),
                    idx = !cost
                      ? Math.min(3, v.n)
                      : !v.total
                        ? 0
                        : v.total <= 10000
                          ? 1
                          : v.total <= 50000
                            ? 2
                            : v.total <= 100000
                              ? 3
                              : 4;
                  return (
                    <button
                      key={m}
                      data-period={j < 6 ? 0 : 1}
                      data-index={idx}
                      className={
                        future
                          ? "future"
                          : cost && v.n && !v.total
                            ? "zero"
                            : ""
                      }
                      disabled={future}
                      aria-label={future ? k + " 尚未到来" : label(k, v)}
                      aria-pressed={k === period}
                      onClick={() => select(y, m)}
                    >
                      {!future && (
                        <span className="tip" aria-hidden="true">
                          {y} 年 {+m} 月 ·{" "}
                          {cost
                            ? v.n
                              ? money(v.total)
                              : "无记录"
                            : v.n + " 次"}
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
            ).map((v, j) => (
              <span key={v}>
                <i data-index={j} />
                {v}
              </span>
            ))}
            {cost && <span>○ 零元</span>}
            {last !== current && (
              <button onClick={() => range(0)}>回到最近</button>
            )}
          </div>
        </section>
      ) : (
        <section className="charts">
          <Trend {...{ ys, get, cost, year }} onPick={(y) => select(y)} />
          <div className="months">
            <div>
              <button onClick={() => select(year)}>{year} 年</button>
              <b>
                {annual.n} 次 · {money(annual.total)}
              </b>
            </div>
            {months.map((m) => {
              const k = year + "-" + m,
                v = get(k),
                future = k > today.slice(0, 7);
              return (
                <button
                  key={k}
                  title={label(k, v)}
                  aria-label={future ? k + " 尚未到来" : label(k, v)}
                  disabled={future}
                  className={v.n ? "occupied" : ""}
                  aria-pressed={period === k}
                  onClick={() => select(year, m)}
                >
                  <span>{+m}月</span>
                  <strong>
                    {!v.n ? "" : cost ? compact(v.total / 100) : v.n}
                  </strong>
                </button>
              );
            })}
          </div>
        </section>
      )}
      <section className="matches">
        <div className="matchHead" aria-live="polite">
          <h2>
            {period
              ? year + " 年" + (month ? " " + Number(month) + " 月" : "")
              : "最近就诊"}
          </h2>
          {period && (
            <small>
              {selected.n} 次 · {selected.days} 天 · {money(selected.total)}
            </small>
          )}
          <button onClick={() => go(period)}>
            {month ? "查看当月记录" : period ? "查看全年记录" : "查看全部"}
            <ChevronRight />
          </button>
        </div>
        <div className="matchRows" ref={results} key={period}>
          {data.map((v) => (
            <button
              className="recentrow"
              key={v.id}
              onClick={() => go("", v.id)}
            >
              <time>
                <b>{day(v)}</b>
                <span>{beijing(v.date).slice(11, 16)}</span>
              </time>
              <span>
                <b>{v.symptom}</b>
                <small>
                  {[v.location, v.department].filter(Boolean).join(" / ")}
                </small>
              </span>
              <Tags v={v} />
              <small>
                <Paperclip />
                {files(v).length} 份附件
              </small>
              <strong>{money(cents(v))}</strong>
              <ChevronRight />
            </button>
          ))}
          {!data.length && (
            <p className="empty">
              暂无就诊记录 <button onClick={add}>新增就诊</button>
            </p>
          )}
        </div>
        {period && (
          <div className="scope">
            <button onClick={() => select(0)}>最近就诊</button>
            {month && (
              <button onClick={() => select(year)}>
                查看全年 {annual.n} 条记录 →
              </button>
            )}
            <button onClick={() => show(true)}>统计详情</button>
          </div>
        )}
      </section>
      {summary && (
        <Modal title="费用摘要" close={() => show(false)}>
          <div className="detailsBody breakdown">
            <small>全部历史 · 报销前费用</small>
            <strong>{money(a.total)}</strong>
            <dl>
              {[
                ["本年费用", money(get(String(current)).total)],
                ["单次中位数", a.median],
                ["最高单次", a.max],
                ["零费用", a.zero + " 次"],
                ["最高 " + Math.min(5, a.n) + " 笔占比", a.share],
              ].map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            {period && (
              <p>
                {period}　{selected.n} 次 / {selected.days} 天　均次{" "}
                {selected.mean}　最高 {selected.max}
              </p>
            )}
            <button className="primary" onClick={() => go("")}>
              <Inbox />
              查看全部记录
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}
