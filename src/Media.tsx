import { useState, useEffect, useRef } from "react";
import { Modal } from "./ui";
import {
  type Snapshot,
  type Visit,
  files,
  day,
  beijing,
  money,
  cents,
  explain,
  check,
} from "./model";
import type { Repo } from "./repo";
function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  const clear = () => {
    URL.revokeObjectURL(url);
    window.removeEventListener("clearDownloads", clear);
  };
  window.addEventListener("clearDownloads", clear);
  setTimeout(clear, 30000);
}
function Pdf({ blob }: { blob: Blob }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    [page, flip] = useState(1),
    [doc, setDoc] = useState<import("pdfjs-dist").PDFDocumentProxy>(),
    [err, fail] = useState(false);
  useEffect(() => {
    let disposed = false,
      stop = () => {};
    async function draw() {
      const [pdf, worker] = await Promise.all([
        import("pdfjs-dist"),
        import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
      ]);
      pdf.GlobalWorkerOptions.workerSrc = worker.default;
      const data = await blob.arrayBuffer();
      if (disposed) return;
      const root = new URL(
        import.meta.env.DEV ? "./node_modules/pdfjs-dist/" : "./assets/pdf/",
        document.baseURI,
      ).href;
      const task = pdf.getDocument({
        data,
        useSystemFonts: true,
        cMapUrl: root + "cmaps/",
        cMapPacked: true,
        standardFontDataUrl: root + "standard_fonts/",
        wasmUrl: root + "wasm/",
        iccUrl: root + "iccs/",
      });
      stop = () => void task.destroy();
      const loaded = await task.promise;
      if (!disposed) setDoc(loaded);
    }
    draw().catch(() => {
      if (!disposed) fail(true);
    });
    return () => {
      disposed = true;
      stop();
    };
  }, [blob]);
  useEffect(() => {
    if (!doc) return;
    let disposed = false;
    let task: import("pdfjs-dist").RenderTask | undefined;
    async function render(pdf: import("pdfjs-dist").PDFDocumentProxy) {
      const p = await pdf.getPage(page);
      if (disposed || !canvas.current) return;
      const base = p.getViewport({ scale: 1 });
      const viewport = p.getViewport({
        scale: Math.min(2, 1600 / base.width, 3000 / base.height),
      });
      const c = canvas.current;
      c.width = viewport.width;
      c.height = viewport.height;
      task = p.render({ canvas: c, viewport });
      await task.promise;
    }
    render(doc).catch(() => {
      if (!disposed) fail(true);
    });
    return () => {
      disposed = true;
      task?.cancel();
    };
  }, [doc, page]);
  const n = doc?.numPages ?? 0;
  return err ? (
    <p>无法显示 PDF，请下载原件。</p>
  ) : (
    <>
      <div className="pager">
        <button disabled={page === 1} onClick={() => flip(page - 1)}>
          上一页
        </button>
        {page} / {n || "…"}
        <button disabled={page >= n} onClick={() => flip(page + 1)}>
          下一页
        </button>
      </div>
      <canvas key={page} ref={canvas} />
    </>
  );
}
type Common = { repo: Repo; snap: Snapshot; close: () => void };
export function Preview({
  repo,
  snap,
  close,
  paths,
  index,
}: Common & { paths: string[]; index: number }) {
  const [at, move] = useState(index),
    [zoom, scale] = useState(1),
    [angle, rotate] = useState(0),
    [raw, set] = useState<Blob>(),
    [src, url] = useState(""),
    [err, fail] = useState(""),
    [retry, again] = useState(0);
  const path = paths[at];
  useEffect(() => {
    const c = new AbortController();
    let object = "";
    scale(1);
    rotate(0);
    fail("");
    set(undefined);
    url("");
    async function read() {
      const blob = await repo.file(path, snap.sha, c.signal);
      c.signal.throwIfAborted();
      set(blob);
      if (blob.type === "application/pdf") return;
      object = URL.createObjectURL(blob);
      if (/heic|heif/i.test(blob.type)) {
        const img = new Image();
        img.src = object;
        try {
          await img.decode();
        } catch {
          URL.revokeObjectURL(object);
          const { heicTo } = await import("heic-to/csp");
          const out = await heicTo({ blob, type: "image/jpeg", quality: 0.9 });
          c.signal.throwIfAborted();
          object = URL.createObjectURL(out);
        }
      }
      if (!c.signal.aborted) url(object);
    }
    read().catch((e) => {
      if (!c.signal.aborted) fail(explain(e));
    });
    return () => {
      c.abort();
      URL.revokeObjectURL(object);
    };
  }, [path, retry]);
  return (
    <Modal
      title={
        "预览 · " +
        path.split("/").pop() +
        " （" +
        (at + 1) +
        "/" +
        paths.length +
        "）"
      }
      close={close}
      kind="viewer"
    >
      <div className="toolbar">
        <button disabled={!at} onClick={() => move(at - 1)}>
          上一份
        </button>
        <button disabled={at === paths.length - 1} onClick={() => move(at + 1)}>
          下一份
        </button>
        <button
          aria-label="缩小"
          onClick={() => scale(Math.max(0.5, zoom - 0.25))}
        >
          −
        </button>
        {Math.round(zoom * 100)}%
        <button
          aria-label="放大"
          onClick={() => scale(Math.min(4, zoom + 0.25))}
        >
          ＋
        </button>
        {src && <button onClick={() => rotate(angle + 90)}>旋转</button>}
        <button
          disabled={!raw}
          onClick={() => raw && download(raw, path.split("/").pop()!)}
        >
          下载原件
        </button>
      </div>
      <div className="stage">
        <div style={{ width: zoom * 100 + "%" }}>
          {err ? (
            <p>
              {err} <button onClick={() => again(retry + 1)}>重试</button>
            </p>
          ) : raw?.type === "application/pdf" ? (
            <Pdf key={path} blob={raw} />
          ) : src ? (
            <img
              src={src}
              alt="附件预览"
              style={{ transform: "rotate(" + angle + "deg)" }}
              onError={() => fail("预览失败，可下载原件。")}
              onDoubleClick={() => scale(zoom === 1 ? 2 : 1)}
            />
          ) : (
            <p>正在加载…</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
function html(v: Visit) {
  const esc = (s: string) =>
    s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return (
    '<!doctype html><meta charset="utf-8"><title>就诊详情</title><style>body{max-width:48em;margin:3em auto;font:16px/1.8 sans-serif;white-space:pre-wrap}b{color:#5641d3}</style><h1>就诊详情</h1>' +
    Object.entries({
      北京时间: beijing(v.date).replace("T", " "),
      地点: v.location,
      科室: v.department,
      就诊原因: v.symptom,
      类型: v.visitType,
      程度: v.severity || "暂不评级",
      报销前费用: money(cents(v)),
      病情详述: v.description,
      备注: v.remarks,
    })
      .map(([k, s]) => "<p><b>" + k + "</b>　" + esc(s || "—") + "</p>")
      .join("") +
    files(v)
      .map((p) => '<a href="' + p + '">' + p + "</a><br>")
      .join("")
  );
}
export function Export({
  repo,
  snap,
  close,
  visit,
}: Common & { visit?: Visit }) {
  const [status, msg] = useState("准备文件…"),
    [zip, ready] = useState<Blob>(),
    [err, fail] = useState(""),
    [retry, again] = useState(0);
  useEffect(() => {
    const c = new AbortController(),
      signal = c.signal;
    fail("");
    msg("正在打包…");
    async function run() {
      const { Zip, ZipPassThrough, strToU8 } = await import("fflate");
      const parts: BlobPart[] = [];
      const pack = new Zip((error, data, final) => {
        if (error) throw error;
        parts.push(new Blob([data as Uint8Array<ArrayBuffer>]));
        if (final && !signal.aborted)
          ready(new Blob(parts, { type: "application/zip" }));
      });
      const push = (p: string, b: Uint8Array) => {
        const entry = new ZipPassThrough(p);
        pack.add(entry);
        entry.push(b, true);
      };
      const actual = snap.data.cases.find((v) => v.id === visit?.id);
      check(!visit || actual, "快照中找不到该记录");
      push(
        visit ? "record.json" : "records.json",
        strToU8(JSON.stringify(actual || snap.data, null, 2)),
      );
      if (visit) push("就诊详情.html", strToU8(html(visit)));
      const paths = [
        ...new Set((visit ? [visit] : snap.data.cases).flatMap(files)),
      ];
      const failed: string[] = [];
      for (const [i, p] of paths.entries()) {
        signal.throwIfAborted();
        msg("正在读取附件 " + (i + 1) + " / " + paths.length);
        let blob: Blob;
        try {
          blob = await repo.file(p, snap.sha, signal);
        } catch {
          failed.push(p);
          continue;
        }
        push(p, new Uint8Array(await blob.arrayBuffer()));
      }
      check(!failed.length, "未生成完整压缩包，读取失败：" + failed.join("、"));
      pack.end();
    }
    run().catch((e) => {
      if (!signal.aborted) fail(explain(e));
    });
    return () => c.abort();
  }, [retry]);
  return (
    <Modal
      kind="export"
      title={visit ? "导出单次档案" : "打包下载全部数据"}
      close={close}
    >
      <div className="detailsBody">
        <strong>
          {visit
            ? day(visit) + "　" + visit.symptom
            : snap.data.cases.length + " 条就诊记录"}
        </strong>
        <p>
          {visit
            ? "本次就诊详情、原始记录及 " + files(visit).length + " 份附件。"
            : "包含 records.json 与全部关联附件。"}
        </p>
        <p className="sub">压缩包未加密，下载后请妥善保管。</p>
        {zip ? (
          <button
            className="primary"
            onClick={() =>
              download(zip, (visit?.id || "个人就诊档案") + ".zip")
            }
          >
            下载 ZIP · {(zip.size / 1048576).toFixed(2)} MB
          </button>
        ) : err ? (
          <>
            <p className="error">{err}</p>
            <button onClick={() => again(retry + 1)}>重新打包</button>
          </>
        ) : (
          <p aria-live="polite">{status}</p>
        )}
        　<button onClick={close}>{zip ? "完成" : "取消"}</button>
      </div>
    </Modal>
  );
}
