// data/records を走査して、元データの不備・表記ゆれの候補を出す（読むだけ）。目で確かめてから docs/DATA_ISSUES.md に書く
// 使い方: npm run scan [-- <id>...]
import { readFileSync, readdirSync } from "node:fs";
import type { RecordsFile } from "../src/types.ts";

const dir = new URL("../data/records/", import.meta.url);
const only = process.argv.slice(2);
const NUMLIKE = /^-?[0-9,]+(\.[0-9]+)?$/;
const ex = (a: unknown[]) => [...new Set(a)].slice(0, 2).map((v) => JSON.stringify(String(v).slice(0, 40))).join(", ");

for (const name of readdirSync(dir).filter((n) => n.endsWith(".json")).sort()) {
  const f = JSON.parse(readFileSync(new URL(name, dir), "utf8")) as RecordsFile;
  if (only.length && !only.includes(f.datasetId)) continue;
  const out: string[] = [];
  const n = f.records.length;
  const allNum: string[] = [];
  for (const c of f.columns) {
    const vals = f.records.map((r) => r[c.name]);
    const strs = vals.filter((v): v is string => typeof v === "string");
    const nulls = vals.filter((v) => v === null).length;
    if (/_\d+$/.test(c.name) || /[,、。\s]$/.test(c.name)) out.push(`列名「${c.name}」（見出しの重複・余計な記号）`);
    if (nulls === n) { out.push(`列「${c.name}」が全件 null`); continue; }
    if (nulls >= n * 0.5) out.push(`列「${c.name}」の空欄 ${nulls}/${n}`);
    const exp = strs.filter((v) => /^\d(\.\d+)?E\+?\d+$/i.test(v));
    if (exp.length) out.push(`列「${c.name}」が指数表記 ${exp.length}/${n} 例: ${ex(exp)}`);
    const wa = strs.filter((v) => /^(昭和|平成|令和)|^[SHR](元|\d{1,2})(年|$)/.test(v));
    if (/年/.test(c.name) && wa.length && !f.columns.some((x: { name: string }) => x.name === `${c.name}_西暦`)) out.push(`列「${c.name}」が和暦 ${wa.length}/${n} 例: ${ex(wa)}`);
    if (c.type === "string" && strs.length > 5 && !/コード|番号|郵便|〒|ID|No/i.test(c.name)) {
      const bad = strs.filter((v) => !NUMLIKE.test(v));
      if (bad.length && bad.length <= strs.length * 0.2) out.push(`列「${c.name}」は数値だが一部が文字（${bad.length}件）で文字列型 例: ${ex(bad)}`);
      if (!bad.length) allNum.push(c.name);
    }
  }
  if (allNum.length) out.push(`全部数値なのに文字列型の列 ${allNum.length}列（lib.ts の KEEP_STRING に当たる列名か、GTFS の日付・ID のように変換で文字列にしている列） 例: ${ex(allNum)}`);
  const seen = new Map<string, number>();
  for (const r of f.records) seen.set(JSON.stringify(r), (seen.get(JSON.stringify(r)) ?? 0) + 1);
  const dup = [...seen.values()].reduce((a, v) => a + v - 1, 0);
  if (dup) out.push(`完全に同じ行が ${dup} 件重複`);
  if (out.length) console.log(`## ${f.datasetId}（${n}件）\n${out.map((x) => `- ${x}`).join("\n")}\n`);
}
