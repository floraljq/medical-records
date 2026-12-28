import { useEffect, useRef, type ReactNode } from "react";
import {
  Activity,
  X,
  Check,
  Minus,
  Leaf,
  CircleAlert,
  TriangleAlert,
  RefreshCw,
  ShieldCheck,
  Syringe,
  FileText,
  Repeat2,
  Folder,
} from "lucide-react";
import { type Visit } from "./model";
export function Logo() {
  return (
    <span className="brand">
      <Activity aria-hidden="true" size={36} strokeWidth={2.3} />
      个人就诊档案
    </span>
  );
}
const symbols: Record<string, typeof Check> = {
  暂不评级: Minus,
  正常: Check,
  轻微: Leaf,
  中等: CircleAlert,
  严重: TriangleAlert,
  复查: RefreshCw,
  延续治疗: Repeat2,
  体检: ShieldCheck,
  专项检查: FileText,
  疫苗接种: Syringe,
};
export function Badge({ v }: { v: string }) {
  const Icon = symbols[v] ?? Folder;
  return (
    <span className="badge" data-label={v}>
      <Icon aria-hidden="true" size={15} />
      {v}
    </span>
  );
}
export function Tags({ v }: { v: Visit }) {
  return (
    <span className="tags">
      <Badge v={v.visitType} />
      <Badge v={v.severity ?? "暂不评级"} />
    </span>
  );
}
export function Modal({
  title,
  close,
  children,
  kind = "",
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  kind?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className={kind}
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const r = ref.current.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            close();
        }
      }}
    >
      <div className="dialogHead">
        <h2>{title}</h2>
        <button aria-label="关闭" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
