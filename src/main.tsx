import { useEffect, useState, useMemo, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ChartNoAxesColumnIncreasing,
  Folder,
  Plus,
  Ellipsis,
  Eye,
  EyeOff,
  Link2,
  KeyRound,
  RefreshCw,
  Download,
  LogOut,
} from "lucide-react";
import {
  beijing,
  display,
  explain,
  day,
  files,
  type Visit,
  type Snapshot,
  type Change,
} from "./model";
import { Repo } from "./repo";
import { Dashboard } from "./Dashboard";
import { Archive } from "./Archive";
import { Editor } from "./Editor";
import { Export, Preview } from "./Media";
import { Logo, Modal } from "./ui";
import "./style.css";
type Session = { repo: Repo; snap: Snapshot };
function Login({ connect }: { connect: (s: Session) => void }) {
  const [busy, wait] = useState(false),
    [visible, toggle] = useState(false),
    [err, fail] = useState("");
  const pending = useRef<Repo | null>(null);
  useEffect(() => () => pending.current?.close(), []);
  return (
    <main className="login">
      <div className="waves" />
      <form
        autoComplete="off"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const form = e.currentTarget;
          wait(true);
          fail("");
          try {
            const repo = new Repo(
              form.querySelectorAll("input")[0].value,
              form.querySelectorAll("input")[1].value,
            );
            pending.current = repo;
            const snap = await repo.open();
            pending.current = null;
            form.reset();
            connect({ repo, snap });
          } catch (error) {
            pending.current?.close();
            fail(explain(error));
            wait(false);
          }
        }}
      >
        <Logo />
        <label>
          Gitee 仓库地址
          <span className="secret">
            <Link2 aria-hidden="true" />
            <input
              placeholder="请输入完整的仓库 URL"
              autoComplete="off"
              type="url"
              required
              spellCheck={false}
              autoCapitalize="none"
              disabled={busy}
            />
          </span>
        </label>
        <label>
          Access Token
          <span className="secret">
            <KeyRound aria-hidden="true" />
            <input
              placeholder="请输入访问令牌"
              autoComplete="new-password"
              type={visible ? "text" : "password"}
              autoCapitalize="none"
              spellCheck={false}
              required
              disabled={busy}
            />
            <button
              type="button"
              aria-label={visible ? "隐藏 Token" : "显示 Token"}
              onClick={() => toggle(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </span>
        </label>
        {err && (
          <p className="error" role="alert">
            {err}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {busy ? "正在连接…" : "连接仓库"}
        </button>
        <small>连接信息仅在当前页面使用。</small>
      </form>
    </main>
  );
}
function App({ session, exit }: { session: Session; exit: () => void }) {
  const { repo } = session;
  const [snap, update] = useState(session.snap),
    [archive, page] = useState(location.hash === "#archive"),
    [menu, open] = useState(false),
    [busy, wait] = useState(false),
    [notice, tell] = useState(""),
    [end, setEnd] = useState(0);
  const [period, filter] = useState(""),
    [selected, select] = useState(""),
    [editor, edit] = useState<{ original?: Visit }>(),
    [preview, view] = useState<{ paths: string[]; index: number }>(),
    [output, zip] = useState<{ visit?: Visit }>(),
    [remove, del] = useState<Visit>(),
    [reset, key] = useState(0);
  const all = useMemo(
    () =>
      snap.data.cases
        .map(display)
        .sort((a, b) => Date.parse(b.date) - Date.parse(a.date)),
    [snap],
  );
  const scroll = useRef(0),
    jump = useRef(0);
  useEffect(() => {
    if (!notice) return;
    const clear = (e?: Event) => {
      if (e?.target instanceof Element && e.target.closest(".notice")) return;
      jump.current = 0;
      tell("");
    };
    const timer = setTimeout(() => {
      jump.current = 0;
      clear();
    }, 6000);
    document.addEventListener("pointerdown", clear, { once: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerdown", clear);
    };
  }, [notice]);
  useEffect(() => {
    const route = () => {
      const next = location.hash === "#archive";
      page(next);
      open(false);
      if (!next) {
        select("");
        filter("");
        requestAnimationFrame(() => window.scrollTo(0, scroll.current));
      }
    };
    const outside = (e: Event) => {
      if (!(e.target as Element)?.closest(".menu")) open(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") open(false);
    };
    window.addEventListener("hashchange", route);
    document.addEventListener("click", outside);
    document.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("hashchange", route);
      document.removeEventListener("click", outside);
      document.removeEventListener("keydown", esc);
      repo.close();
      window.dispatchEvent(new Event("clearDownloads"));
    };
  }, []);
  const go = (p = "", id = "") => {
    if (!archive) scroll.current = window.scrollY;
    filter(p);
    select(id);
    location.hash = "archive";
    window.scrollTo(0, 0);
  };
  function add() {
    if (busy) return;
    if (snap.legacy) tell("请先迁移旧版 records.json");
    else edit({});
  }
  async function save(c: Change) {
    wait(true);
    try {
      const next = await repo.save(c, (field, mine, theirs) => {
        const format = (v: unknown) =>
          field === "就诊时间" ? beijing(String(v)) : String(v ?? "暂不评级");
        return confirm(
          field +
            " 在远端也有改动。\n本次：" +
            format(mine) +
            "\n远端：" +
            format(theirs) +
            "\n确定使用本次内容，取消保留远端值。",
        );
      });
      update(next);
      edit(undefined);
      del(undefined);
      if (archive) {
        select(c.remove ? "" : c.draft.id);
        if (!c.original) {
          filter("");
          key((n) => n + 1);
        }
      }
      const yr = +day(c.draft).slice(0, 4),
        y = end || +beijing().slice(0, 4);
      jump.current = !archive && !c.remove && (yr < y - 4 || yr > y) ? yr : 0;
      tell(
        c.remove
          ? "已删除记录及关联附件。"
          : yr < y - 4 || yr > y
            ? "已保存。记录在当前图表范围外，可在档案中查看。"
            : "已保存到 Gitee。",
      );
    } finally {
      wait(false);
    }
  }
  const nav = (
    <nav className="mainNav">
      <button
        aria-pressed={!archive}
        onClick={() => (location.hash = "overview")}
      >
        <ChartNoAxesColumnIncreasing />
        数据概览
      </button>
      <button
        aria-pressed={archive}
        onClick={() => {
          if (!archive) go();
        }}
      >
        <Folder />
        就诊档案
      </button>
    </nav>
  );
  return (
    <>
      <header>
        <Logo />
        {nav}
        <span className="grow" />
        <button
          className={"primary " + (archive ? "archiveAdd" : "desktop")}
          aria-label="新增就诊"
          disabled={busy || snap.legacy}
          onClick={add}
        >
          <Plus />
          <span>新增就诊</span>
        </button>
        <div className="menu">
          <button
            aria-label="更多"
            aria-expanded={menu}
            onClick={() => open(!menu)}
          >
            <Ellipsis />
          </button>
          {menu && (
            <div className="popup" onClick={() => open(false)}>
              <small>
                最近更新　{beijing(snap.data.lastUpdateTime).replace("T", " ")}
              </small>
              <button
                disabled={busy}
                onClick={async () => {
                  wait(true);
                  try {
                    update(await repo.read());
                    tell("数据已刷新。");
                  } catch (e) {
                    tell("未刷新，仍显示之前的内容。" + explain(e));
                  } finally {
                    wait(false);
                  }
                }}
              >
                <RefreshCw />
                刷新数据
              </button>
              <button disabled={busy} onClick={() => zip({})}>
                <Download />
                打包下载全部数据
              </button>
              <button disabled={busy} onClick={exit}>
                <LogOut />
                退出登录
              </button>
            </div>
          )}
        </div>
      </header>
      {snap.legacy && (
        <div className="banner">
          旧版数据只读，未推断科室和就诊类型。请先迁移 records.json。
        </div>
      )}
      {busy && !editor && !remove && <div className="banner">正在同步…</div>}
      {notice && (
        <button
          role="status"
          className="notice"
          onClick={() => {
            if (jump.current) {
              setEnd(jump.current);
              jump.current = 0;
            }
            tell("");
          }}
        >
          {notice}　{jump.current ? "查看年份" : "×"}
        </button>
      )}
      {archive ? (
        <>
          <Archive
            key={reset}
            all={all}
            period={period}
            selected={selected}
            select={select}
            ops={{
              readonly: busy || snap.legacy,
              edit: (v) => edit({ original: v }),
              del: (v) => del(v),
              preview: (paths, index) => view({ paths, index }),
              zip: (visit) => zip({ visit }),
            }}
          />
        </>
      ) : (
        <Dashboard {...{ all, go, add, end, setEnd }} />
      )}
      {editor && (
        <Editor
          {...editor}
          all={all}
          busy={busy}
          save={save}
          close={() => edit(undefined)}
        />
      )}
      {preview && (
        <Preview
          {...preview}
          repo={repo}
          snap={snap}
          close={() => view(undefined)}
        />
      )}
      {output && (
        <Export
          {...output}
          repo={repo}
          snap={snap}
          close={() => zip(undefined)}
        />
      )}
      {remove && (
        <Modal title="删除就诊记录？" close={() => !busy && del(undefined)}>
          <div className="detailsBody">
            <b>
              {day(remove)}　{remove.symptom}
            </b>
            <p>将同时删除 {files(remove).length} 份关联附件，Git 历史保留。</p>
            <button disabled={busy} onClick={() => del(undefined)}>
              取消
            </button>
            　
            <button
              className="danger"
              disabled={busy}
              onClick={() =>
                save({
                  original: remove,
                  draft: remove,
                  remove: true,
                  added: [],
                  removed: [],
                }).catch((e) => {
                  del(undefined);
                  tell(explain(e));
                })
              }
            >
              {busy ? "正在提交…" : "确认删除"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
function Root() {
  const [session, connect] = useState<Session>();
  return session ? (
    <App
      session={session}
      exit={() => {
        history.replaceState(null, "", location.pathname);
        connect(undefined);
      }}
    />
  ) : (
    <Login connect={connect} />
  );
}
const root = createRoot(document.getElementById("root")!);
root.render(<Root />);
window.addEventListener("pagehide", () => root.unmount());
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
