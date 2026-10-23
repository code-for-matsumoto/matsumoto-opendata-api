// 集計（GET /datasets/{id}/aggregate）: groupBy（列）ごとに metrics（count・sum・avg・min・max・distinct）を計算する。
// 絞り込み（q / filter / min / max）は records と同じ（src/search.ts）。null は集計の対象外（count は行数なので数える）
import { isNumeric, norm, ORDERED } from "./search.ts";
import { suggest, type Fail, type Issue } from "./problem.ts";
import type { Column, Rec } from "./types.ts";

export const OPS = ["count", "sum", "avg", "min", "max", "distinct"] as const;
type Op = (typeof OPS)[number];
export type Metric = { key: string; op: Op; col?: Column };
export type AggregateSpec = {
  groupBy: Column[];
  metrics: Metric[];
  sort?: { key: string; desc: boolean };
};

const list = (v: string | null) =>
  (v ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

/** groupBy=列,列 と metrics=count,sum:列,avg:列 と sort=-count を読む */
export function parseAggregate(
  url: string,
  columns: Column[],
): AggregateSpec | Fail {
  const params = new URL(url).searchParams;
  const names = columns.map((c) => c.name);
  const find = (name: string) =>
    columns.find((c) => c.name === name) ??
    columns.find((c) => norm(c.name) === norm(name));
  const issues: Issue[] = [];
  const groupBy: Column[] = [];
  for (const name of list(params.get("groupBy"))) {
    const col = find(name);
    if (!col)
      issues.push({
        parameter: "groupBy",
        detail: `列「${name}」はありません。列名は validValues から選んでください`,
        didYouMean: suggest(name, names),
        validValues: names,
      });
    else if (!groupBy.includes(col)) groupBy.push(col);
  }
  if (groupBy.length > 3)
    issues.push({
      parameter: "groupBy",
      detail: "groupBy の列は 3 つまでです",
    });
  const metrics: Metric[] = [];
  const raw = list(params.get("metrics"));
  for (const m of raw.length ? raw : ["count"]) {
    const [opRaw, ...rest] = m.split(":");
    const op = opRaw.trim().toLowerCase() as Op;
    const name = rest.join(":").trim();
    if (!OPS.includes(op)) {
      issues.push({
        parameter: "metrics",
        detail: `「${m}」: 集計の種類は count・sum:列・avg:列・min:列・max:列・distinct:列 のどれかです`,
        didYouMean: suggest(opRaw, [...OPS]),
        validValues: [...OPS],
      });
      continue;
    }
    if (op === "count") {
      if (name)
        issues.push({
          parameter: "metrics",
          detail:
            "count は列を取りません（行数）。列の値の種類の数は distinct:列 を使ってください",
        });
      else if (!metrics.some((x) => x.key === "count"))
        metrics.push({ key: "count", op });
      continue;
    }
    const col = name ? find(name) : undefined;
    if (!col) {
      issues.push({
        parameter: "metrics",
        detail: name
          ? `「${m}」: 列「${name}」はありません`
          : `「${m}」: ${op}:列名 の形で列を指定してください`,
        didYouMean: name ? suggest(name, names).map((n) => `${op}:${n}`) : [],
        validValues: names,
      });
      continue;
    }
    const numeric = isNumeric(col.type);
    if ((op === "sum" || op === "avg") && !numeric) {
      issues.push({
        parameter: "metrics",
        detail: `「${m}」: ${op} は数値の列だけに使えます（列「${col.name}」は ${col.type}）`,
        validValues: columns
          .filter((c) => isNumeric(c.type))
          .map((c) => `${op}:${c.name}`),
      });
      continue;
    }
    if ((op === "min" || op === "max") && !numeric && !ORDERED[col.type]) {
      issues.push({
        parameter: "metrics",
        detail: `「${m}」: ${op} は数値・日付・時刻の列だけに使えます（列「${col.name}」は文字列）`,
        validValues: columns
          .filter((c) => isNumeric(c.type) || ORDERED[c.type])
          .map((c) => `${op}:${c.name}`),
      });
      continue;
    }
    const key = `${op}:${col.name}`;
    if (!metrics.some((x) => x.key === key)) metrics.push({ key, op, col });
  }
  if (metrics.length > 10)
    issues.push({ parameter: "metrics", detail: "metrics は 10 個までです" });
  let sort: AggregateSpec["sort"];
  const s = params.get("sort");
  if (s !== null) {
    const desc = s.startsWith("-");
    const key = (desc ? s.slice(1) : s).trim();
    const keys = [...groupBy.map((c) => c.name), ...metrics.map((m) => m.key)];
    const hit =
      keys.find((k) => k === key) ?? keys.find((k) => norm(k) === norm(key));
    if (!hit)
      issues.push({
        parameter: "sort",
        detail: `「${s}」: 並べ替えに使えるのは groupBy の列か metrics の名前です（降順は先頭に -）`,
        didYouMean: suggest(key, keys).map((k) => (desc ? `-${k}` : k)),
        validValues: keys.flatMap((k) => [k, `-${k}`]),
      });
    else sort = { key: hit, desc };
  }
  return issues.length ? { issues } : { groupBy, metrics, sort };
}

type Acc = {
  count: number;
  sum: number;
  n: number;
  min?: number | string;
  max?: number | string;
  set?: Set<unknown>;
};
export type Row = Record<string, string | number | null>;

/** 集計する。groupBy が空なら全体で 1 行。並びは sort が無ければグループが最初に現れた順 */
export function aggregate(records: Rec[], spec: AggregateSpec): Row[] {
  const groups = new Map<string, { key: Row; accs: Acc[]; count: number }>();
  for (const r of records) {
    const keyRow: Row = {};
    for (const c of spec.groupBy) keyRow[c.name] = r[c.name] ?? null;
    const k = JSON.stringify(spec.groupBy.map((c) => keyRow[c.name]));
    let g = groups.get(k);
    if (!g)
      groups.set(
        k,
        (g = {
          key: keyRow,
          accs: spec.metrics.map(() => ({ count: 0, sum: 0, n: 0 })),
          count: 0,
        }),
      );
    g.count++;
    spec.metrics.forEach((m, i) => {
      if (!m.col) return;
      const v = r[m.col.name];
      if (v === null || v === undefined) return;
      const a = g.accs[i];
      if (m.op === "distinct") (a.set ??= new Set()).add(v);
      else if (m.op === "sum" || m.op === "avg") {
        if (typeof v === "number") {
          a.sum += v;
          a.n++;
        }
      } else {
        if (a.min === undefined || v < a.min) a.min = v;
        if (a.max === undefined || v > a.max) a.max = v;
      }
    });
  }
  // 浮動小数の誤差（0.1+0.2）を丸める
  const round = (x: number) => Math.round(x * 1e9) / 1e9;
  const rows = [...groups.values()].map((g) => {
    const row: Row = { ...g.key };
    spec.metrics.forEach((m, i) => {
      const a = g.accs[i];
      row[m.key] =
        m.op === "count"
          ? g.count
          : m.op === "distinct"
            ? (a.set?.size ?? 0)
            : m.op === "sum"
              ? a.n
                ? round(a.sum)
                : null
              : m.op === "avg"
                ? a.n
                  ? round(a.sum / a.n)
                  : null
                : ((m.op === "min" ? a.min : a.max) ?? null);
    });
    return row;
  });
  if (spec.sort) {
    const { key, desc } = spec.sort;
    // null は常に最後
    rows.sort((x, y) => {
      const a = x[key];
      const b = y[key];
      if (a === b) return 0;
      if (a === null) return 1;
      if (b === null) return -1;
      return (a < b ? -1 : 1) * (desc ? -1 : 1);
    });
  }
  return rows;
}
