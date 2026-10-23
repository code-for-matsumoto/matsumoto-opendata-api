// 配信対象（openData: true かつ converter あり）のデータを取得し、正規化した JSON を data/records/<id>.json に書く
// 使い方: npm run data            → すべて
//         npm run data -- <id>...  → 指定したものだけ
// 取得・変換の中身は scripts/convert.ts
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { writeJson } from "./lib.ts";
import { build, isTarget } from "./convert.ts";
import type { Dataset, RecordsFile } from "../src/types.ts";

const catalog = JSON.parse(readFileSync(new URL("../data/catalog.json", import.meta.url), "utf8")) as Dataset[];
const only = process.argv.slice(2);
const targets = catalog.filter((d) => isTarget(d) && (!only.length || only.includes(d.id)));
let ok = 0;
for (const d of targets) {
  try {
    const file = await build(d);
    // 1レコード1行で書く（差分を追いやすく、インデントより小さい）
    const { records, ...head } = file;
    const json = JSON.stringify(head).slice(0, -1) + ',"records":[\n' + records.map((r) => JSON.stringify(r)).join(",\n") + "\n]}\n";
    writeFileSync(new URL(`../data/records/${d.id}.json`, import.meta.url), json);
    ok++;
    console.log(`ok   ${d.id} ${file.records.length}件`);
  } catch (e) {
    console.error(`FAIL ${d.id}: ${(e as Error).message}`);
  }
}
console.log(`${ok}/${targets.length} converted`);
if (ok < targets.length) process.exitCode = 1;

// Worker に同梱する索引（レコード本体は静的アセットとして別配信）。部分実行でも全ファイルから作り直す
const recDir = new URL("../data/records/", import.meta.url);
const index: Record<string, Omit<RecordsFile, "records"> & { total: number }> = {};
for (const name of readdirSync(recDir).filter((n) => n.endsWith(".json")).sort()) {
  const { records, ...head } = JSON.parse(readFileSync(new URL(name, recDir), "utf8")) as RecordsFile;
  const d = catalog.find((x) => x.id === head.datasetId);
  if (!d?.license.openData || !d.converter) throw new Error(`配信対象でないレコードファイルがある: ${name}（削除すること）`);
  index[head.datasetId] = { ...head, total: records.length };
}
writeJson(new URL("../data/records-index.json", import.meta.url).pathname, index);
console.log(`records-index: ${Object.keys(index).length}件`);
