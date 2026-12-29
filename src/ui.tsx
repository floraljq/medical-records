import {
  useLayoutEffect,
  type RefObject,
  type MouseEvent,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import {
  Layers,
  X,
  CircleCheck,
  Minus,
  Leaf,
  CircleAlert,
  TriangleAlert,
} from "lucide-react";
import { type Visit } from "./model";
export function Logo() {
  return (
    <span className="brand">
      <Layers aria-hidden="true" size={36} strokeWidth={2.3} />
      个人就诊档案
    </span>
  );
}
const symbols: Record<string, typeof CircleCheck> = {
  暂不评级: Minus,
  正常: CircleCheck,
  轻微: Leaf,
  中等: CircleAlert,
  严重: TriangleAlert,
};
export function Badge({ v }: { v: string }) {
  const Icon = Object.hasOwn(symbols, v) ? symbols[v] : null;
  return (
    <span className={Icon ? "badge level" : "badge kind"} data-label={v}>
      {Icon && <Icon aria-hidden="true" size={16} />}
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

// Save the scroll offset before the route unmounts, while the element is still laid out.
export function usePageScroll(
  ref: RefObject<HTMLElement | null>,
  memory: { top: number },
) {
  useLayoutEffect(() => {
    const el = ref.current!;
    el.scrollTop = memory.top;
    return () => {
      memory.top = el.scrollTop;
    };
  }, [ref, memory]);
}
export function clippedTitle(e: MouseEvent<HTMLElement>) {
  const el = e.currentTarget;
  el.title = el.scrollWidth > el.clientWidth ? el.textContent || "" : "";
}
