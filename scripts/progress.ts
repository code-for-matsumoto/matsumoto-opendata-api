// data/catalog.json と data/records-index.json から docs/PROGRESS.md の一覧と data/ATTRIBUTION.md を作り直す
// 使い方: npm run progress（データを更新したら必ず実行してコミット）
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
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

// カタログにだけ載せた資料は対象外。ファイルと索引の片方だけにある ID は見落とさずに止める。
const ids = readdirSync(new URL("../data/records/", import.meta.url))
  .filter((name) => name.endsWith(".json"))
  .map((name) => name.slice(0, -5))
  .sort();
const byId = new Map(catalog.map((d) => [d.id, d]));
// 「[MBAS](mg/L)」などの列名を Markdown のリンクとして解釈させない。
const plain = (s: string) => s.replace(/[&<>\[\]]/g, (ch) => `&#${ch.charCodeAt(0)};`);
const sections = ids.map((id) => {
  const d = byId.get(id);
  const m = index[id];
  if (!d || !d.converter || !d.license.openData || !m || m.datasetId !== id)
    throw new Error(`配信対象とレコードが一致しません: ${id}`);
  if (!d.title || !d.publisher || !d.sourcePageUrl || !m.retrievedAt || !m.processing ||
      !d.license.url || !d.license.basis || !d.license.id || d.license.id === "unknown")
    throw new Error(`出典に必要な情報が不足しています: ${id}`);
  const publisher = d.publisher === "松本市" ? d.publisher : `松本市 ${d.publisher}`;
  return [
    `## ${id}`,
    "",
    `出典　${plain(publisher)}「[${plain(d.title)}](${d.sourcePageUrl})」（[${d.license.id}](${d.license.url})、${m.retrievedAt} 取得） · [JSON](records/${id}.json)`,
    "",
    `加工内容　${plain(m.processing)}`,
  ].join("\n");
});
if (ids.length !== Object.keys(index).length) throw new Error("索引にあるレコードファイルが不足しています");
const attribution = [
  "# データセット別の出典",
  "<!-- npm run progress で生成。手で編集しない -->",
  `Code for Matsumoto が加工した [同梱レコード](records/) 全 ${ids.length} 件を ID 順に掲載しています。[利用条件と出典の記載例](README.md)`,
  ...sections,
].join("\n\n");

const path = new URL("../docs/PROGRESS.md", import.meta.url);
const doc = readFileSync(path, "utf8");
const out = doc.replace(/<!-- この区間は[\s\S]*<!-- \/generated -->/, generated);
if (out === doc && !doc.includes(generated)) throw new Error("docs/PROGRESS.md に生成区間の目印がない");
writeFileSync(path, out);
writeFileSync(new URL("../data/ATTRIBUTION.md", import.meta.url), attribution + "\n");
console.log(`data/ATTRIBUTION.md: ${ids.length}件`);
console.log(`docs/PROGRESS.md: ${catalog.length}件`);
