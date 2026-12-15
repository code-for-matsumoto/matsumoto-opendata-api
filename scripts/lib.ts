// スクリプト共通処理（Node 22 で実行。Worker には含めない）
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { inflateRawSync } from "node:zlib";

export const UA = "matsumoto-opendata-api/0.1 (+https://github.com/code-for-matsumoto/matsumoto-opendata-api)";

export async function get(url: string): Promise<{ body: Buffer; lastModified: string | null }> {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return { body: Buffer.from(await res.arrayBuffer()), lastModified: res.headers.get("last-modified") };
    } catch (e) {
      if (i >= 2) throw e;
      await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
    }
  }
}

/** UTF-8（BOM付き可）か Shift_JIS(cp932) かを判定してデコード */
export function decodeText(buf: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf).replace(/^\uFEFF/, "");
  } catch {
    return new TextDecoder("shift_jis").decode(buf);
  }
}

/** LinkData の「#LINK」形式 TSV を読む。ヘッダ行（#key\tvalue...）と表データを返す */
export function parseLinkData(text: string) {
  const meta: Record<string, string[]> = {};
  const rows: string[][] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cells = line.split("\t");
    if (line.startsWith("#")) meta[cells[0].slice(1)] = cells.slice(1);
    else rows.push(cells);
  }
  const columns = meta.property ?? [];
  // 先頭列は LinkData の行番号（サブジェクト）なので除く
  return { meta, columns, rows: rows.map((r) => columns.map((_, i) => r[i + 1] ?? "")) };
}

/** RFC 4180 程度の CSV パーサ（ダブルクォート・改行入りセル対応） */
export function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); out.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); out.push(row); }
  return out.filter((r) => r.some((v) => v !== ""));
}

// レコードファイルの列（string/number だけ。細かい型・説明は scripts/columns.ts が索引を作るときに足す）
export type Column = { name: string; type: "string" | "number"; description?: string; unit?: string };
export type Rec = Record<string, string | number | null>;

// コード・番号類は先頭ゼロや桁の意味があるので数値にしない
const KEEP_STRING = /コード|番号|電話|FAX|ＦＡＸ|郵便|〒|ID|ＩＤ|No|許可|届出/i;
const NUM = /^-?(0|[1-9]\d*)(\.\d+)?$/;

/** 「1.3610136707E10」→「13610136707」。文字列のまま桁をずらすだけ（小数が残るもの・それ以外はそのまま） */
export function expandExp(v: string): string {
  const m = v.match(/^(\d)\.(\d+)E(\d+)$/i);
  if (!m || Number(m[3]) < m[2].length) return v;
  return m[1] + m[2] + "0".repeat(Number(m[3]) - m[2].length);
}

/** 統計の記号（「…」該当なし・秘匿、「不詳」「不明」、「<0.5」下限値未満、「>30」測定上限超え）→ 数値にせず null */
const NOTE_ONLY = /^(…+|・・・|不詳|不明|[<>＜＞]\s*\d+(\.\d+)?)$/;
/** 「2.4×10^2」「4.4×10」→ 数値（小数点を文字列のままずらすので丸めない）。それ以外は null */
export function sciToNumber(v: string): number | null {
  const m = v.normalize("NFKC").match(/^(\d+)(?:\.(\d+))?×10(?:\^(\d+))?$/);
  if (!m) return null;
  const [int, frac = ""] = [m[1], m[2]];
  const e = m[3] === undefined ? 1 : Number(m[3]);
  const digits = int + frac.padEnd(e, "0");
  return Number(`${digits.slice(0, int.length + e)}.${digits.slice(int.length + e) || "0"}`);
}

/**
 * 表（見出し＋文字列行）をレコードに。空文字は null、数値だけの列は number にする。
 * 数値の中に統計の記号（「…」「不詳」「<0.5」など）や「×10^n」表記が混ざる列も number にし、
 * 記号のセルは null、元の表記はすぐ後ろの「<列名>_注記」列に残す（その列に記号があるときだけ足す）
 */
export function toRecords(columns: string[], rows: string[][]): { columns: Column[]; records: Rec[] } {
  const names = uniqueNames(columns);
  const cleaned = rows.map((r) => names.map((_, i) => { const v = (r[i] ?? "").trim(); return v === "" ? null : v; }));
  type Plan = { col: Column; src: number; kind: "value" | "note" };
  const plan: Plan[] = [];
  names.forEach((name, i) => {
    const vals = cleaned.map((r) => r[i]).filter((v): v is string => v !== null);
    const isNum = (v: string) => NUM.test(v.replace(/,/g, ""));
    const isNote = (v: string) => NOTE_ONLY.test(v) || sciToNumber(v) !== null;
    const keep = KEEP_STRING.test(name);
    const numeric = vals.length > 0 && !keep && vals.every(isNum);
    const noted = !numeric && !keep && vals.some(isNum) && vals.every((v) => isNum(v) || isNote(v));
    const col: Column = { name, type: numeric || noted ? "number" : "string" };
    // 番号・コード類が元ファイルで指数表記（1.3610136707E10）になっているものは、数字の並びをそのまま整数の表記に戻す
    if (keep) {
      const n = vals.filter((v) => expandExp(v) !== v).length;
      if (n) col.description = `元ファイルで指数表記（例: ${vals.find((v) => expandExp(v) !== v)}）になっていた${n}件は、仮数の数字をそのまま並べて整数の表記に戻した（計算はしていない）`;
    }
    plan.push({ col, src: i, kind: "value" });
    if (noted) {
      const notes = vals.filter((v) => !isNum(v));
      const sci = notes.some((v) => sciToNumber(v) !== null);
      const nul = notes.filter((v) => sciToNumber(v) === null);
      const exn = [...new Set(nul)].slice(0, 3).map((v) => `「${v}」`).join("");
      col.description = (sci ? `「×10^n」の表記${notes.length - nul.length}件は数値に直した（例: ${notes.find((v) => sciToNumber(v) !== null)} → ${sciToNumber(notes.find((v) => sciToNumber(v) !== null)!)}）。` : "") + (nul.length ? `数値でない表記（${exn}など計${nul.length}件）は null にした。` : "") + `元の表記は「${name}_注記」`;
      plan.push({ col: { name: `${name}_注記`, type: "string", description: `「${name}」の元の表記（数値でなかったセルだけ。ほかは null）` }, src: i, kind: "note" });
    }
  });
  const records = cleaned.map((r) => {
    const o: Rec = {};
    for (const { col: c, src, kind } of plan) {
      const v = r[src];
      if (v === null) o[c.name] = null;
      else if (kind === "note") o[c.name] = NUM.test(v.replace(/,/g, "")) ? null : v;
      else if (c.type === "number") o[c.name] = NUM.test(v.replace(/,/g, "")) ? Number(v.replace(/,/g, "")) : sciToNumber(v);
      else o[c.name] = KEEP_STRING.test(c.name) ? expandExp(v) : v;
    }
    return o;
  });
  return { columns: plan.map((p) => p.col), records };
}

function uniqueNames(cols: string[]) {
  const seen = new Map<string, number>();
  return cols.map((c, i) => {
    const base = (c ?? "").trim() || `列${i + 1}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}_${n}`;
  });
}

export function writeJson(path: string, data: unknown) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, 1) + "\n");
}

export const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());

/** zip を展開して ファイル名 → 中身 にする（無圧縮・deflate のみ。GTFS 用） */
export function unzip(buf: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error("zip ではない");
  let p = buf.readUInt32LE(eocd + 16); // 中央ディレクトリの位置
  for (let i = buf.readUInt16LE(eocd + 10); i > 0; i--) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), nameLen = buf.readUInt16LE(p + 28);
    const extra = buf.readUInt16LE(p + 30), comment = buf.readUInt16LE(p + 32), local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    if (method !== 0 && method !== 8) throw new Error(`未対応の圧縮方式 ${method}: ${name}`);
    if (!name.endsWith("/")) out.set(name.split("/").pop()!, method === 8 ? inflateRawSync(data) : data);
    p += 46 + nameLen + extra + comment;
  }
  return out;
}
