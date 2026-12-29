import { useState, useEffect, useRef, type RefObject } from "react";
import {
  ChevronLeft,
  Ellipsis,
  PanelRight,
  X,
  Download,
  Trash2,
  Pencil,
} from "lucide-react";
import { type Visit, beijing, cents, money } from "./model";
import { Modal, Tags } from "./ui";
import { Attachments } from "./Attachments";
export type Operations = {
  edit: (v: Visit) => void;
  del: (v: Visit) => void;
  preview: (paths: string[], index: number) => void;
  zip: (v: Visit) => void;
  busy: boolean;
};
function VisitDetails({
  v,
  ops,
  expanded = false,
}: {
  v: Visit;
  ops: Operations;
  expanded?: boolean;
}) {
  return (
    <>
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
        {!ops.busy && (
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
    </>
  );
}

export function RecordPanel({
  v,
  ops,
  select,
  expanded = false,
  browse,
  backLabel,
}: {
  v: Visit;
  ops: Operations;
  select: (id: string) => void;
  expanded?: boolean;
  browse: RefObject<HTMLElement | null>;
  backLabel: string;
}) {
  const [actions, setActions] = useState(false);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const content = browse.current;
    const wasFocused = document.activeElement;
    const compact = window.matchMedia("(max-width:1120px)");
    const sync = () => {
      if (!content) return;
      content.inert = compact.matches;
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
      if (content) content.inert = false;
      if (compact.matches && wasFocused instanceof HTMLElement)
        wasFocused.focus({ preventScroll: true });
    };
  }, [v.id, expanded, select, browse]);
  return (
    <aside className="detail" aria-label="就诊详情" tabIndex={-1} ref={panel}>
      <div className="dialogHead">
        <button className="back" onClick={() => select("")}>
          <ChevronLeft />
          {backLabel}
        </button>
        <span className="previewTitle">
          <PanelRight />
          记录预览
        </span>
        <button
          className="mobileActions"
          aria-label="更多操作"
          onClick={() => setActions(true)}
        >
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
              disabled={ops.busy}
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
      <VisitDetails v={v} expanded={expanded} ops={ops} />
    </aside>
  );
}
