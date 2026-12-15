// data/catalog.json と data/records-index.json から docs/PROGRESS.md の一覧と data/ATTRIBUTION.md を作り直す
// 使い方: npm run progress（データを更新したら必ず実行してコミット）
import { readFileSync, writeFileSync } from "node:fs";
import { attributionMarkdown } from "./attribution.ts";
import type { Dataset, RecordsFile } from "../src/types.ts";

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const catalog = read("../data/catalog.json") as Dataset[];
type Meta = Omit<RecordsFile, "records"> & { total: number };
const index = read("../data/records-index.json") as Record<string, Meta>;
const LABEL = { served: "整備済み", pending: "未着手", out_of_scope: "対象外(ライセンス)" } as const;
const status = (d: Dataset) => (index[d.id] ? "served" : d.license.openData ? "pending" : "out_of_scope");
const cell = (s: string | null | undefined) => (s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");

const counts = { served: 0, pending: 0, out_of_scope: 0 };
catalog.forEach((d) => counts[status(d)]++);

const rows = [...catalog]
  .sort((a, b) => a.category.localeCompare(b.category, "ja") || a.id.localeCompare(b.id))
  .map((d) => {
    const s = status(d);
    const memo = [s === "served" ? `${index[d.id].total}件・${index[d.id].retrievedAt}取得` : "", ...d.notes].filter(Boolean).join(" / ");
    return `| ${LABEL[s]} | \`${d.id}\` | ${cell(d.title)} | ${cell(d.category)} | ${cell(d.publisher)} | ${cell(d.license.id)} | ${cell(d.latestPeriod)} | ${cell(memo)} |`;
  });

const generated = [
  "<!-- この区間は scripts/progress.ts が生成する。手で編集しない -->",
  `全 ${catalog.length} 件: 整備済み ${counts.served} / 未着手 ${counts.pending} / 対象外(ライセンス) ${counts.out_of_scope}`,
  "",
  "| 状態 | id | データ名 | 分類 | 担当課 | ライセンス | 最新の時点 | メモ |",
  "|---|---|---|---|---|---|---|---|",
  ...rows,
  "<!-- /generated -->",
].join("\n");

const attribution = attributionMarkdown(catalog, index);
const path = new URL("../docs/PROGRESS.md", import.meta.url);
const doc = readFileSync(path, "utf8");
const out = doc.replace(/<!-- この区間は[\s\S]*<!-- \/generated -->/, generated);
if (out === doc && !doc.includes(generated)) throw new Error("docs/PROGRESS.md に生成区間の目印がない");
writeFileSync(path, out);
writeFileSync(new URL("../data/ATTRIBUTION.md", import.meta.url), attribution);
console.log(`data/ATTRIBUTION.md: ${counts.served}件`);
console.log(`docs/PROGRESS.md: ${catalog.length}件`);
