import { useState } from "react";
import { Attachments } from "./Attachments";
import {
  beijing,
  empty,
  levels,
  types,
  formats,
  newId,
  explain,
  type Pending,
  type Visit,
  type Change,
} from "./model";
import { Badge, Modal } from "./ui";
export function Editor({
  original,
  all,
  save,
  close,
  busy,
}: {
  original?: Visit;
  all: Visit[];
  save: (c: Change) => Promise<void>;
  close: () => void;
  busy: boolean;
}) {
  const [base] = useState(() => original || empty()),
    [v, set] = useState(base),
    [amount, cost] = useState(original ? String(base.amount) : ""),
    [added, add] = useState<Pending[]>([]),
    [removed, remove] = useState<string[]>([]),
    [error, warn] = useState("");
  const dirty =
    v !== base ||
    added.length ||
    removed.length ||
    amount !== (original ? String(base.amount) : "");
  const cancel = () => {
    if (!busy && (!dirty || confirm("放弃尚未保存的内容？"))) close();
  };
  const submit = async () => {
    if (busy) return;
    if (!v.symptom.trim()) return warn("请填写就诊原因");
    if (!v.date) return warn("请选择北京时间");
    if (!amount.trim()) return warn("请填写报销前费用");
    const draft = { ...v, amount: Number(amount) };
    if (!draft.id) {
      do {
        draft.id = newId(draft);
      } while (all.some((x) => x.id === draft.id));
      set(draft);
    }
    warn("");
    try {
      await save({ draft, original, added, removed });
    } catch (e) {
      warn(explain(e));
    }
  };
  return (
    <Modal
      kind="drawer"
      title={original ? "编辑就诊" : "新增就诊"}
      close={cancel}
    >
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <fieldset disabled={busy}>
          <div className="pair">
            <label>
              就诊时间（北京时间）
              <input
                required
                type="datetime-local"
                max="9999-12-31T23:59"
                value={v.date ? beijing(v.date) : ""}
                onChange={(e) =>
                  set({
                    ...v,
                    id: original?.id || "",
                    date: e.target.value
                      ? new Date(e.target.value + "+08:00").toISOString()
                      : "",
                  })
                }
              />
            </label>
            <div className="amountField">
              <label htmlFor="visitAmount">报销前费用（元）</label>
              <input
                id="visitAmount"
                required
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={amount}
                placeholder="必填"
                onChange={(e) => cost(e.target.value)}
              />
              <button type="button" onClick={() => cost("0")}>
                零费用
              </button>
            </div>
          </div>
          <label>
            就诊原因
            <input
              required
              placeholder="填写症状或本次就诊目的"
              value={v.symptom}
              onChange={(e) => set({ ...v, symptom: e.target.value })}
            />
          </label>
          <div className="pair">
            {(["location", "department"] as const).map((k) => (
              <label key={k}>
                {k === "location" ? "就诊地点" : "科室（选填）"}
                <input
                  list={k}
                  placeholder="输入或选择"
                  value={v[k]}
                  onChange={(e) => set({ ...v, [k]: e.target.value })}
                />
                <datalist id={k}>
                  {[...new Set(all.map((x) => x[k]).filter(Boolean))].map(
                    (x) => (
                      <option key={x}>{x}</option>
                    ),
                  )}
                </datalist>
              </label>
            ))}
          </div>
          <div>
            就诊类型
            <div className="radios" role="radiogroup" aria-label="就诊类型">
              {types.map((x) => (
                <label data-label={x} key={x}>
                  <input
                    type="radio"
                    name="type"
                    checked={x === v.visitType}
                    onChange={() => set({ ...v, visitType: x })}
                  />
                  <Badge v={x} />
                </label>
              ))}
            </div>
          </div>
          <div>
            病情程度（选填）
            <div className="radios" role="radiogroup" aria-label="病情程度">
              {[...levels, null].map((x) => (
                <label key={x || "null"}>
                  <input
                    type="radio"
                    name="severity"
                    checked={x === v.severity}
                    onChange={() => set({ ...v, severity: x })}
                  />
                  <Badge v={x ?? "暂不评级"} />
                </label>
              ))}
            </div>
          </div>
          {(["description", "remarks"] as const).map((k) => (
            <label key={k}>
              {k === "remarks" ? "备注" : "病情详述"}
              <textarea
                placeholder={
                  k === "remarks" ? "其他补充信息" : "填写本次就诊的详细情况"
                }
                rows={2}
                value={v[k]}
                onChange={(e) => set({ ...v, [k]: e.target.value })}
              />
            </label>
          ))}
          <Attachments
            visit={v}
            edit={{
              added,
              removed,
              onAdd(group, files) {
                if (
                  files.some(
                    (f) =>
                      !formats.test(f.name) ||
                      !f.size ||
                      f.size > 20 * 1024 ** 2,
                  )
                ) {
                  warn("所选文件未添加，请检查格式和大小。");
                  return false;
                }
                if (added.length + removed.length + files.length > 99) {
                  warn("本次附件变更不能超过 99 项");
                  return false;
                }
                add([...added, ...files.map((file) => ({ file, group }))]);
                warn("");
                return true;
              },
              onRemove(path) {
                remove(
                  removed.includes(path)
                    ? removed.filter((x) => x !== path)
                    : [...removed, path],
                );
                warn("");
              },
              onDiscard(index) {
                add(added.filter((_, i) => i !== index));
                warn("");
              },
            }}
          />
        </fieldset>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <span />
          <button type="button" disabled={busy} onClick={cancel}>
            取消
          </button>
          <button className="primary" disabled={busy || (!!original && !dirty)}>
            {busy ? "正在提交…" : original ? "保存更改" : "保存记录"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
