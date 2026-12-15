// 一括ダウンロード用のファイルを作る（npm run bulk）。data/records/<id>.json から data/records/bulk/<id>.csv と <id>.parquet を生成する。
// 生成物はコミットしない（.gitignore）。wrangler dev / deploy の前に build.command で、テストの前に vitest の globalSetup（scripts/test-setup.ts）で自動で走る。
// 列の順と型は data/records-index.json の columns（GET /datasets/{id} と同じ）
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parquetWriteBuffer } from "hyparquet-writer";
import { attributionMarkdown } from "./attribution.ts";
import type { Column, Dataset, RecordsFile } from "../src/types.ts";

const root = new URL("../", import.meta.url);
const read = <T>(p: string) =>
  JSON.parse(readFileSync(new URL(p, root), "utf8")) as T;

const cell = (v: unknown) => {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV（RFC 4180、UTF-8 BOM 付き・CRLF。Excel でそのまま開ける）。null は空欄 */
export function toCsv(cols: Column[], recs: RecordsFile["records"]) {
  const lines = [cols.map((c) => cell(c.name)).join(",")];
  for (const r of recs) lines.push(cols.map((c) => cell(r[c.name])).join(","));
  return "\ufeff" + lines.join("\r\n") + "\r\n";
}

/** Parquet。integer / year は INT64、number は DOUBLE、それ以外（日付・時刻も）は文字列（JSON と同じ ISO の形） */
export function toParquet(
  cols: Column[],
  recs: RecordsFile["records"],
  meta: Record<string, string>,
) {
  const columnData = cols.map((c) => {
    const vals = recs.map((r) => r[c.name] ?? null);
    if (c.type === "integer" || c.type === "year" || c.type === "number") {
      const bad = vals.find((v) => v !== null && typeof v !== "number");
      if (bad !== undefined)
        throw new Error(
          `${c.name}: 数値の列に数値でない値 ${JSON.stringify(bad)}`,
        );
      return c.type === "number"
        ? { name: c.name, data: vals, type: "DOUBLE" as const }
        : {
            name: c.name,
            data: vals.map((v) => (v === null ? null : BigInt(v as number))),
            type: "INT64" as const,
          };
    }
    return {
      name: c.name,
      data: vals.map((v) => (v === null ? null : String(v))),
      type: "STRING" as const,
    };
  });
  return parquetWriteBuffer({
    columnData,
    kvMetadata: Object.entries(meta).map(([key, value]) => ({ key, value })),
  });
}

export function buildBulk() {
  const t = performance.now();
  const catalog = read<Dataset[]>("data/catalog.json");
  const index = read<Record<string, Omit<RecordsFile, "records">>>(
    "data/records-index.json",
  );
  const attribution = readFileSync(new URL("data/ATTRIBUTION.md", root), "utf8");
  if (attribution.replaceAll("\r\n", "\n") !== attributionMarkdown(catalog, index))
    throw new Error("出典一覧が古くなっています。npm run progress で更新してください");
  const out = new URL("data/records/bulk/", root);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  let csvBytes = 0;
  let pqBytes = 0;
  for (const d of catalog) {
    const m = index[d.id];
    if (!m) continue;
    const f = read<RecordsFile>(`data/records/${d.id}.json`);
    if (f.datasetId !== d.id || f.retrievedAt !== m.retrievedAt || f.processing !== m.processing)
      throw new Error(`レコードと索引の出典が一致しません: ${d.id}（npm run index → npm run progress）`);
    const csv = toCsv(m.columns, f.records);
    const pq = toParquet(m.columns, f.records, {
      datasetId: d.id,
      title: d.title,
      publisher: d.publisher === "松本市" ? d.publisher : `松本市 ${d.publisher}`,
      sourcePageUrl: d.sourcePageUrl,
      license: `${d.license.id}（${d.license.name}）`,
      licenseUrl: d.license.url!, // attributionMarkdown で確認済み
      retrievedAt: f.retrievedAt,
      processing: f.processing,
    });
    writeFileSync(new URL(`${d.id}.csv`, out), csv);
    writeFileSync(new URL(`${d.id}.parquet`, out), new Uint8Array(pq));
    csvBytes += Buffer.byteLength(csv);
    pqBytes += pq.byteLength;
  }
  return `bulk: ${Object.keys(index).length}件 CSV ${(csvBytes / 1e6).toFixed(1)} MB / Parquet ${(pqBytes / 1e6).toFixed(1)} MB（${Math.round(performance.now() - t)} ms）`;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  console.log(buildBulk());
