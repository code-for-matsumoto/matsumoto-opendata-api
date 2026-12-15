import { readdirSync } from "node:fs";
import type { Dataset, RecordsFile } from "../src/types.ts";

/** 出典一覧の生成と、配信前に行う更新漏れの検査で共用する。 */
export function attributionMarkdown(
  catalog: Dataset[],
  index: Record<string, Pick<RecordsFile, "datasetId" | "retrievedAt" | "processing">>,
) {
  // カタログにだけ載せた資料は対象外。ファイルと索引の片方だけにある ID は見落とさずに止める。
  const ids = readdirSync(new URL("../data/records/", import.meta.url))
    .filter((name) => name.endsWith(".json"))
    .map((name) => name.slice(0, -5))
    .sort();
  const byId = new Map(catalog.map((d) => [d.id, d]));
  if (byId.size !== catalog.length) throw new Error("カタログの ID が重複しています");
  // 「[MBAS](mg/L)」などの列名を Markdown のリンクとして解釈させない。
  const plain = (s: string) => s.replace(/[&<>\[\]]/g, (ch) => `&#${ch.charCodeAt(0)};`);
  const sections = ids.map((id) => {
    const d = byId.get(id);
    const m = index[id];
    if (!d || !d.converter || !d.license.openData || !m || m.datasetId !== id)
      throw new Error(`配信対象とレコードが一致しません: ${id}`);
    if (
      !d.title || !d.publisher || !m.retrievedAt || !m.processing ||
      !d.license.name || !d.license.basis || !d.license.id || d.license.id === "unknown" ||
      ![d.sourcePageUrl, d.license.url].every((url) => url && /^https?:\/\//.test(url) && URL.canParse(url))
    )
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
  return [
    "# データセット別の出典",
    "<!-- npm run progress で生成。手で編集しない -->",
    `Code for Matsumoto が加工した [同梱レコード](records/) 全 ${ids.length} 件を ID 順に掲載しています。[利用条件と出典の記載例](README.md)`,
    ...sections,
  ].join("\n\n") + "\n";
}
