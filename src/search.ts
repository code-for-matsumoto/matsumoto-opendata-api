// 検索・絞り込み（GET /datasets の q など、GET /datasets/{id}/records の q / filter / min / max）
import type { Column, Rec } from "./types.ts";

/** 比較用の正規化: 全角半角（NFKC）、大文字小文字、カタカナ→ひらがな */
export const norm = (s: string) =>
  !/[^\x00-\x7f]/.test(s) // ASCII だけなら小文字化だけ（大きいデータの q を速くする）
    ? s.toLowerCase()
    : s
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));

/** q を空白で区切った語（すべて含むものに一致 = AND） */
export const terms = (q: string | undefined) => (q ? norm(q).split(/\s+/).filter(Boolean) : []);
export const matchesAll = (haystack: string, ts: string[]) => ts.every((t) => haystack.includes(t));

/** 許可していないクエリ名を返す（予約名 + 角括弧つきの名前） */
export function unknownParams(url: string, allowed: string[], bracketed: string[] = []) {
  const re = bracketed.length ? new RegExp(`^(${bracketed.join("|")})\\[.+\\]$`) : null;
  return [...new URL(url).searchParams.keys()].filter((k) => !allowed.includes(k) && !re?.test(k));
}

type Cond = {
  col: Column;
  eq?: (string | number)[];
  min?: number;
  max?: number;
};
export type RecordFilter = { q: string[]; conds: Cond[] };

/** filter[列名]=値（完全一致。繰り返すと OR）、min[列名] / max[列名]（数値列の以上・以下。null は対象外）を読む。エラーなら文字列 */
export function parseRecordFilter(url: string, q: string | undefined, columns: Column[]): RecordFilter | string {
  const byName = new Map(columns.map((c) => [c.name, c]));
  const byNorm = new Map(columns.map((c) => [norm(c.name), c]));
  const conds = new Map<string, Cond>();
  const errors: string[] = [];
  for (const [key, value] of new URL(url).searchParams) {
    const m = key.match(/^(filter|min|max)\[(.+)\]$/);
    if (!m) continue;
    const [, op, name] = m;
    const col = byName.get(name) ?? byNorm.get(norm(name));
    if (!col) {
      errors.push(`${key}: 列「${name}」はありません。使える列: ${columns.map((c) => c.name).join(", ")}`);
      continue;
    }
    const cond = conds.get(col.name) ?? { col };
    conds.set(col.name, cond);
    const n = Number(value);
    if (col.type === "number" && (value.trim() === "" || !Number.isFinite(n))) {
      errors.push(`${key}: 列「${col.name}」は数値の列なので数値を指定してください（値: ${value}）`);
      continue;
    }
    if (op === "filter") (cond.eq ??= []).push(col.type === "number" ? n : norm(value));
    else if (col.type !== "number")
      errors.push(`${key}: min / max は数値の列だけに使えます（列「${col.name}」は文字列）。文字列は filter[列名] か q を使ってください`);
    else cond[op as "min" | "max"] = n;
  }
  return errors.length ? errors.join("; ") : { q: terms(q), conds: [...conds.values()] };
}

export function applyRecordFilter(records: Rec[], f: RecordFilter): Rec[] {
  if (!f.q.length && !f.conds.length) return records;
  return records.filter((r) => {
    for (const { col, eq, min, max } of f.conds) {
      const v = r[col.name];
      if (eq && !eq.includes(typeof v === "string" ? norm(v) : (v as number))) return false;
      if (min !== undefined || max !== undefined) {
        if (typeof v !== "number") return false; // null（と数値でない値）は範囲の対象外
        if (min !== undefined && v < min) return false;
        if (max !== undefined && v > max) return false;
      }
    }
    if (f.q.length) {
      if (!matchesAll(norm(Object.values(r).join("\u0000")), f.q)) return false; // null は空文字になる
    }
    return true;
  });
}

// ---- ページ送り（cursor）と列の選択（fields）----

/** 絞り込み条件（q / filter / min / max）を正規の文字列にする。cursor が別の条件で使われていないかの確認用 */
export function conditionKey(url: string) {
  const ps = [...new URL(url).searchParams].filter(([k]) => k === "q" || /^(filter|min|max)\[/.test(k));
  return ps
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join("&");
}

const b64url = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (ch) => ch.charCodeAt(0)));

/** cursor は「どこまで読んだか（offset）」と「どの条件か」を詰めた不透明な文字列。サーバーに状態は持たない */
export const encodeCursor = (offset: number, key: string) => b64url(JSON.stringify({ o: offset, k: key }));
export function decodeCursor(cursor: string, key: string): number | string {
  try {
    const { o, k } = JSON.parse(unb64url(cursor));
    if (!Number.isInteger(o) || o < 0) throw new Error();
    if (k !== key) return "cursor: 別の絞り込み条件で発行された cursor です。前の応答と同じ q / filter / min / max を付けるか、links.next の URL をそのまま使ってください";
    return o;
  } catch {
    return "cursor: 不正な値です。前の応答の meta.nextCursor か links.next の URL をそのまま使ってください";
  }
}

/** fields=列名,列名（繰り返しも可）。未指定なら null（全列） */
export function parseFields(url: string, columns: Column[]): Column[] | null | string {
  const raw = new URL(url).searchParams.getAll("fields");
  if (!raw.length) return null;
  const byName = new Map(columns.map((c) => [c.name, c]));
  const byNorm = new Map(columns.map((c) => [norm(c.name), c]));
  const picked: Column[] = [];
  const missing: string[] = [];
  for (const name of raw.flatMap((v) => v.split(",")).map((s) => s.trim()).filter(Boolean)) {
    const col = byName.get(name) ?? byNorm.get(norm(name));
    if (!col) missing.push(name);
    else if (!picked.includes(col)) picked.push(col);
  }
  if (missing.length) return `fields: 列「${missing.join("」「")}」はありません。使える列: ${columns.map((c) => c.name).join(", ")}`;
  if (!picked.length) return "fields: 列名をカンマ区切りで指定してください";
  return picked;
}

export const pick = (r: Rec, cols: Column[]) => Object.fromEntries(cols.map((c) => [c.name, r[c.name] ?? null]));

/** 結果が多いときの絞り込みのヒント: 列ごとの値の例（先頭 500 件から重複なしで 3 つ）と数値列の最小・最大 */
export function refineHints(records: Rec[], columns: Column[]) {
  return columns.map((col) => {
    const examples: (string | number)[] = [];
    for (const r of records.slice(0, 500)) {
      const v = r[col.name];
      if (v !== null && v !== undefined && !examples.includes(v)) examples.push(v);
      if (examples.length >= 3) break;
    }
    if (col.type !== "number") return { name: col.name, type: col.type, examples };
    let min = Infinity;
    let max = -Infinity;
    for (const r of records) {
      const v = r[col.name];
      if (typeof v === "number") {
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
    return { name: col.name, type: col.type, examples, ...(min <= max ? { min, max } : {}) };
  });
}
