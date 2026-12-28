import { useRef } from "react";
import {
  Paperclip,
  FileText,
  FlaskConical,
  Pencil,
  Receipt,
  ChevronRight,
  Plus,
  Undo2,
  X,
} from "lucide-react";
import {
  groups,
  labels,
  files,
  type Visit,
  type Group,
  type Pending,
} from "./model";
type Edits = {
  added: Pending[];
  removed: string[];
  onAdd: (group: Group, files: File[]) => boolean;
  onRemove: (path: string) => void;
  onDiscard: (index: number) => void;
};
type Props = { visit: Visit; expanded?: boolean } & (
  | { edit: Edits; preview?: never }
  | { edit?: never; preview: (paths: string[], i: number) => void }
);
export function Attachments({ visit, expanded, edit, preview }: Props) {
  const rows = useRef<Partial<Record<Group, HTMLDetailsElement | null>>>({});
  const count =
    files(visit).length + (edit ? edit.added.length - edit.removed.length : 0);
  return (
    <div className="attach">
      <h3>
        <Paperclip size={20} />
        附件资料<small>{count} 个文件</small>
      </h3>
      {groups.map((group, i) => {
        const Icon = [FileText, FlaskConical, Pencil, Receipt][i],
          paths = visit.attachments[group];
        const pending =
          edit?.added.filter((a) => a.group === group).length || 0;
        const n =
          paths.filter((p) => !edit?.removed.includes(p)).length + pending;
        return (
          <div className="attachRow" key={group}>
            <details
              ref={(node) => {
                rows.current[group] = node;
              }}
              open={edit ? undefined : expanded && paths.length > 0}
            >
              <summary>
                <Icon
                  size={19}
                  color={["#147364", "#7867b0", "#bc5471", "#a36a26"][i]}
                />
                {labels[group]}
                <small>{n} 份</small>
                <ChevronRight size={17} />
              </summary>
              {paths.map((path, j) => {
                const name = path.split("/").pop(),
                  removed = edit?.removed.includes(path);
                return edit ? (
                  <div className="fileline" key={path}>
                    <span className={removed ? "struck" : ""}>{name}</span>
                    <button type="button" onClick={() => edit.onRemove(path)}>
                      {removed ? (
                        <>
                          <Undo2 />
                          撤销移除
                        </>
                      ) : (
                        <>
                          <X />
                          移除
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="fileline"
                    key={path}
                    onClick={() => preview(paths, j)}
                  >
                    {name}
                    <ChevronRight size={15} />
                  </button>
                );
              })}
              {edit?.added.map(
                ({ file, group: g }, index) =>
                  g === group && (
                    <div className="fileline" key={index}>
                      <span>
                        {file.name} <small>待上传</small>
                      </span>
                      <button
                        type="button"
                        onClick={() => edit.onDiscard(index)}
                      >
                        <X />
                        移除
                      </button>
                    </div>
                  ),
              )}
              {!paths.length && !pending && <small>暂无附件</small>}
            </details>
            {edit && (
              <label className="addFile">
                <Plus size={17} />
                添加
                <input
                  aria-label={"添加" + labels[group]}
                  type="file"
                  multiple
                  accept="image/*,.heic,.heif,.pdf"
                  onChange={(e) => {
                    const batch = Array.from(e.target.files || []);
                    e.target.value = "";
                    if (batch.length && edit.onAdd(group, batch)) {
                      const node = rows.current[group];
                      if (node) node.open = true;
                    }
                  }}
                />
              </label>
            )}
          </div>
        );
      })}
      {edit && (
        <small>支持图片和 PDF，单个文件不超过 20 MB。保存后同步更改。</small>
      )}
    </div>
  );
}
