import { useEffect, useState, useMemo, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ChartPie,
  Inbox,
  Paperclip,
  Settings2,
  Lock,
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
  types,
  beijing,
  explain,
  day,
  files,
  type Visit,
  type Snapshot,
  type Change,
} from "./model";
import { Repo } from "./repo";
import { Dashboard, dashboardView } from "./Dashboard";
import type { Operations } from "./VisitDetails";
import { Archive, archiveView } from "./Archive";
import { Editor } from "./Editor";
import { Export, Preview } from "./Media";
import { Logo, Modal } from "./ui";
import "./style.css";
type Session = { repo: Repo; snap: Snapshot };
function Login({ connect }: { connect: (s: Session) => void }) {
  const [busy, wait] = useState(false),
    [visible, toggle] = useState(false),
    [err, fail] = useState("");
  const address = useRef<HTMLInputElement>(null),
    token = useRef<HTMLInputElement>(null);
  const pending = useRef<Repo | null>(null);
  useEffect(() => () => pending.current?.close(), []);
  return (
    <main className="login">
      <div className="art">
        <Logo />
        <svg viewBox="0 0 560 660" aria-hidden="true">
          {Array.from({ length: 22 }, (_, j) => (
            <path
              key={j}
              d={`M-80 ${430 + 10 * j} C175 ${90 + j * 12} 316 ${840 - j * 9} 650 ${140 + j * 15}`}
              stroke="#ccc6fc"
              fill="none"
            />
          ))}
          <g transform="translate(275 327) rotate(-13)">
            {["#cec8ff", "#a197fa", "#6954df"].map((fill, j) => (
              <path
                key={fill}
                fill={fill}
                transform={`translate(0 ${(2 - j) * 46})`}
                d="M-168 -87 L-112 -131 L-35 -131 L-16 -106 H166 V56 Q166 76 146 76 H-148 Q-168 76 -168 56Z"
              />
            ))}
            <path
              d="M-168 -70H166V60Q166 76 146 76H-148Q-168 76 -168 56Z"
              fill="#5641d3"
            />
            <path
              d="M-67 0 H-23 L-9 -32 L8 35 L23 0 H67"
              stroke="white"
              strokeWidth="7"
              fill="none"
              strokeLinejoin="round"
            />
          </g>
        </svg>
      </div>
      <form
        autoComplete="off"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const form = e.currentTarget;
          wait(true);
          fail("");
          try {
            const repo = new Repo(address.current!.value, token.current!.value);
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
        <h1>连接个人档案</h1>
        <p>使用 Gitee 私有仓库中的就诊记录</p>
        <label>
          Gitee 仓库地址
          <span className="secret">
            <Link2 aria-hidden="true" />
            <input
              ref={address}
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
              ref={token}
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
        <small>
          <Lock size={16} />
          仓库地址和令牌仅在当前页面使用。
        </small>
      </form>
    </main>
  );
}
function App({ session, exit }: { session: Session; exit: () => void }) {
  const { repo } = session;
  const [snap, update] = useState(session.snap),
    [routeName, page] = useState(location.hash),
    [records, setRecords] = useState(() => archiveView()),
    [fileView, setFileView] = useState(() => archiveView()),
    [analysis, setAnalysis] = useState(dashboardView),
    [menu, open] = useState(false),
    [busy, wait] = useState(false),
    [notice, tell] = useState(""),
    [end, setEnd] = useState(0);
  const [selected, select] = useState(""),
    [editor, edit] = useState<{ original?: Visit }>(),
    [preview, setPreview] = useState<{ paths: string[]; index: number }>(),
    [output, zip] = useState<{ visit?: Visit }>(),
    [remove, del] = useState<Visit>(),
    [reset, key] = useState(0);
  const archive = routeName !== "#overview",
    attachments = routeName === "#files";
  const view = attachments ? fileView : records,
    change = attachments ? setFileView : setRecords;
  const category = archive ? view.category : "";
  const all = useMemo(
    () =>
      [...snap.data.cases].sort(
        (a, b) => Date.parse(b.date) - Date.parse(a.date),
      ),
    [snap],
  );
  const jump = useRef(0);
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
      page(location.hash);
      open(false);
      if (location.hash !== "#archive") select("");
    };
    window.addEventListener("hashchange", route);

    return () => {
      window.removeEventListener("hashchange", route);

      repo.close();
      window.dispatchEvent(new Event("clearDownloads"));
    };
  }, []);
  const go = (p = "", id = "") => {
    setRecords(archiveView(p));
    key((n) => n + 1);
    select(id);
    page("#archive");
    location.hash = "archive";
  };
  function add() {
    if (busy) return;
    edit({});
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
          go("", c.draft.id);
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
  const ops: Operations = {
    busy,
    edit: (v) => edit({ original: v }),
    del: (v) => del(v),
    preview: (paths, index) => setPreview({ paths, index }),
    zip: (visit) => zip({ visit }),
  };
  const navigate = (target: string) => {
    select("");
    page(target);
    location.hash = target;
  };
  return (
    <div className="app">
      <header className="sidebar">
        <Logo />
        <nav className="mainNav">
          <button
            aria-pressed={archive && !attachments}
            onClick={() => navigate("#archive")}
          >
            <Inbox />
            全部记录<small>{all.length}</small>
          </button>
          <button aria-pressed={attachments} onClick={() => navigate("#files")}>
            <Paperclip />
            附件浏览
          </button>
          <button aria-pressed={!archive} onClick={() => navigate("#overview")}>
            <ChartPie />
            数据分析
          </button>
          <button className="primary" disabled={busy} onClick={add}>
            <Plus />
            新增就诊
          </button>
        </nav>
        <div className="categories">
          <small>按就诊类型</small>
          {types.map((type) => (
            <button
              key={type}
              data-label={type}
              aria-pressed={category === type}
              onClick={() => {
                if (!archive) go();
                select("");
                change({
                  ...(!archive ? archiveView() : view),
                  category: type === category ? "" : type,
                  collapsed: [],
                  scroll: { top: 0 },
                });
              }}
            >
              <i />
              {type}
              <small>{all.filter((v) => v.visitType === type).length}</small>
            </button>
          ))}
        </div>
        <button
          className="manage"
          aria-label="数据管理"
          onClick={() => open(true)}
        >
          <Settings2 />
          <Ellipsis /> <span>数据管理</span>
        </button>
      </header>
      {menu && (
        <Modal title="数据管理" kind="settings" close={() => open(false)}>
          <div
            className="detailsBody"
            onClick={(e) => {
              if ((e.target as Element).closest("button")) open(false);
            }}
          >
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
        </Modal>
      )}
      <div className="workspace">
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
              key={attachments ? "files" : reset}
              {...{ attachments, view, change }}
              all={all}
              selected={selected}
              select={select}
              ops={ops}
            />
          </>
        ) : (
          <Dashboard
            view={analysis}
            change={setAnalysis}
            {...{ all, go, add, end, setEnd, ops }}
          />
        )}
      </div>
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
          close={() => setPreview(undefined)}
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
        <Modal
          kind="confirm"
          title="删除就诊记录？"
          close={() => !busy && del(undefined)}
        >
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
    </div>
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
