import {
  check,
  Problem,
  plan,
  validate,
  type Snapshot,
  type Change,
  type Data,
} from "./model.ts";
export function parseRepo(input: string) {
  const path = input
    .trim()
    .replace(/\/$/, "")
    .replace(/\.git$/, "");
  const parts = path.match(/^https:\/\/gitee\.com\/([\w.-]+)\/([\w.-]+)$/i);
  check(
    parts && parts.slice(1).every((v) => !/^\.+$/.test(v)),
    "请填写完整的 HTTPS Gitee 仓库地址，不含分支、参数或凭证。",
  );
  return "https://gitee.com/api/v5/repos/" + parts[1] + "/" + parts[2];
}
function bytes(content: string) {
  check(
    typeof content === "string" && content.length,
    "文件内容缺失，可能超出接口读取限制。",
  );
  try {
    const bin = atob(content);
    const a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return a;
  } catch {
    throw new Problem("文件编码无效");
  }
}
async function base64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = () => reject(new Problem("无法读取所选文件"));
    r.readAsDataURL(file);
  });
}
const shaOf = (row: any) => {
  check(
    /^[0-9a-f]{40,64}$/i.test(row?.sha),
    "无法确认提交版本，请检查分支和仓库权限。",
  );
  return row.sha as string;
};
export class Repo {
  private root: string;
  private token: string;
  private branch = "";
  private life = new AbortController();
  private auth = "token";
  close() {
    this.life.abort();
    this.root = this.token = this.branch = "";
  }
  constructor(url: string, key: string) {
    this.root = parseRepo(url);
    this.token = key.trim();
    check(/^[!-~]+$/.test(this.token), "请填写有效的 Access Token");
  }
  async request(path: string, body?: object, signal?: AbortSignal) {
    const ctrl = new AbortController(),
      abort = () => ctrl.abort(),
      timer = setTimeout(abort, body ? 120000 : 45000);
    const signals = [this.life.signal, ...(signal ? [signal] : [])];
    try {
      for (const s of signals) {
        s.throwIfAborted();
        s.addEventListener("abort", abort);
      }
      const res = await fetch(this.root + path, {
        method: body ? "POST" : "GET",
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        redirect: "error",
        headers: {
          Authorization: this.auth + " " + this.token,
          Accept: "application/json",
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
      });
      if (!res.ok)
        throw Object.assign(
          new Problem(
            (
              {
                401: "凭证无效或认证方式不受支持",
                403: "权限不足或接口限流",
                404: "未找到仓库或文件，请检查地址、分支和读取权限",
                409: "版本已变更",
                413: "本次附件总量超出接口限制",
                422: "提交校验失败，请核对版本和文件限制",
                429: "请求过于频繁，请稍后重试",
              } as Record<number, string>
            )[res.status] || "Gitee 请求未完成（" + res.status + "）",
          ),
          { status: res.status },
        );
      return await res.json();
    } catch (e) {
      if (e instanceof Problem) throw e;
      throw new Problem(
        "连接中断或请求未获响应，请检查网络及 Gitee 跨域访问权限。",
      );
    } finally {
      clearTimeout(timer);
      signals.forEach((s) => s.removeEventListener("abort", abort));
    }
  }
  async open() {
    const info = await this.request("").catch((e) => {
      if (![401, 404].includes(e.status)) throw e;
      this.auth = "Bearer";
      return this.request("");
    });
    this.branch = info?.default_branch || "master";
    return this.read();
  }
  async read(write = false): Promise<Snapshot> {
    const head = shaOf(
      (
        await this.request(
          "/commits?per_page=1&sha=" + encodeURIComponent(this.branch),
        )
      )[0],
    );
    const [raw, history] = await Promise.all([
      this.request("/contents/records.json?ref=" + head),
      write
        ? this.request("/commits?per_page=1&path=records.json&sha=" + head)
        : null,
    ]);
    const text = new TextDecoder("utf-8", { fatal: true }).decode(
      bytes(raw.content),
    );
    let data: Data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Problem("records.json 不是有效 JSON，未执行写入。");
    }
    const legacy = validate(data, !write);
    return { data, legacy, sha: head, last: write ? shaOf(history[0]) : "" };
  }
  async file(path: string, sha: string, signal: AbortSignal) {
    const response = await this.request(
      "/contents/" + path + "?ref=" + sha,
      undefined,
      signal,
    );
    const raw = response.content
      ? response
      : await this.request("/git/blobs/" + shaOf(response), undefined, signal);
    const b = bytes(raw.content);
    check(
      response.size == null || Number(response.size) === b.length,
      "文件大小不一致，请重试。",
    );
    const ext = path.split(".").pop()!.toLowerCase();
    return new Blob([b], {
      type:
        ext === "pdf"
          ? "application/pdf"
          : "image/" + (ext === "jpg" ? "jpeg" : ext),
    });
  }
  async save(change: Change, choose: Parameters<typeof plan>[2]) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const snap = await this.read(true);
      const { data, created, deleted } = plan(snap.data, change, choose);
      const actions: object[] = [
        {
          action: "update",
          path: "records.json",
          encoding: "text",
          content: JSON.stringify(data, null, 2),
          last_commit_id: snap.last,
        },
        ...deleted.map((path) => ({ action: "delete", path })),
      ];
      for (const { path, file } of created)
        actions.push({
          action: "create",
          path,
          content: await base64(file),
          encoding: "base64",
        });
      try {
        const result = await this.request("/commits", {
          branch: this.branch,
          message: "更新个人档案",
          actions,
        });
        const sha = result?.sha || result?.id || result?.commit?.sha;
        if (typeof sha === "string" && /^[a-f0-9]{40,64}$/i.test(sha))
          return { sha, last: sha, data, legacy: false };
      } catch (e: any) {
        if (e.status && e.status < 500 && ![409, 422, 408].includes(e.status))
          throw e;
        if ([409, 422].includes(e.status) && !attempt) {
          const checkVersion = await this.read(true);
          if (checkVersion.last !== snap.last) continue;
          throw e;
        }
      }
      const next = await this.read().catch(() => null);
      const find = (d: Data) => d.cases.find((v) => v.id === change.draft.id);
      if (
        next &&
        JSON.stringify(find(data)) === JSON.stringify(find(next.data))
      )
        return next;
      throw new Problem(
        "提交结果尚未确认。请保留表单并核对远端记录，避免重复提交。",
      );
    }
    throw new Problem("版本持续变化，请刷新后核对。");
  }
}
