// records-index.json（Worker に同梱する索引）の列の説明を作る。ネットワークは使わない
// - 型: レコードファイルの string/number を、値がすべて ISO 形式などに当てはまるときだけ Table Schema の細かい型にする
// - 説明: 変換スクリプトが付けた description/unit ＋ catalog/columns.json（手書き）＋ 自治体標準オープンデータセットの項目名英語 ＋ GTFS リファレンス
import { readFileSync, readdirSync } from "node:fs";
import type { Column, ColumnType, Dataset, RecordsFile } from "../src/types.ts";

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const manual = read("../catalog/columns.json") as Record<string, Record<string, Partial<Column>>>;
const ods = read("../catalog/ods-terms.json").terms as Record<string, { en: string }>;
const gtfs = read("../catalog/gtfs-fields.json").files as Record<string, Record<string, { description: string; codes?: Record<string, string> }>>;

const validDate = (s: string) => {
  const d = new Date(`${s.slice(0, 10)}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s.slice(0, 10);
};
const RULES: { type: ColumnType; format?: string; re: RegExp; ok?: (s: string) => boolean }[] = [
  { type: "date", re: /^\d{4}-\d{2}-\d{2}$/, ok: validDate },
  { type: "yearmonth", re: /^\d{4}-(0[1-9]|1[0-2])$/ },
  { type: "datetime", re: /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?(Z|[+-]\d{2}:\d{2})$/, ok: validDate },
  { type: "time", re: /^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/ },
  { type: "time", format: "%H:%M", re: /^([01]\d|2[0-3]):[0-5]\d$/ },
];

function detectType(col: RecordsFile["columns"][number], values: (string | number | null)[], gtfsTime = false): { type: ColumnType; format?: string } {
  const vs = values.filter((v) => v !== null);
  if (!vs.length) return { type: col.type };
  if (col.type === "number") {
    if (!vs.every((v) => Number.isInteger(v))) return { type: "number" };
    // 西暦年の列（変換スクリプトが付けた「<年次>_西暦」と、元から西暦の「年」）
    const yearName = /_西暦$/.test(col.name) || (col.name === "年" && /西暦/.test(col.description ?? ""));
    if (yearName && vs.every((v) => (v as number) >= 1000 && (v as number) <= 9999)) return { type: "year" };
    return { type: "integer" };
  }
  // GTFS の時刻は 24:00 を超えることがある（翌日にまたがる便）ので time にしない
  if (!gtfsTime)
    for (const r of RULES)
      if (vs.every((v) => typeof v === "string" && r.re.test(v) && (!r.ok || r.ok(v)))) return { type: r.type, ...(r.format && { format: r.format }) };
  return { type: "string" };
}

/** GTFS の個別テーブル（gtfs-<フィード>-<テーブル>）なら GTFS のファイル名（stop_times など） */
function gtfsTable(d: Dataset | undefined, id: string): string | null {
  if (d?.converter !== "gtfs") return null;
  const m = id.match(/^gtfs-[a-z0-9]+-(.+)$/);
  return m ? m[1].replace(/-/g, "_") : null;
}

export function describeColumns(file: RecordsFile, d: Dataset | undefined): Column[] {
  const table = gtfsTable(d, file.datasetId);
  return file.columns.map((c) => {
    const { type, format } = detectType(
      c,
      file.records.map((r) => r[c.name]),
      !!table,
    );
    const out: Column = { name: c.name, type, ...(format && { format }) };
    const g = table ? gtfs[table]?.[c.name] : undefined;
    const t = !table ? ods[c.name] : undefined;
    const m = { ...manual["*"]?.[c.name], ...manual[file.datasetId]?.[c.name] };
    if (m.title) out.title = m.title;
    const titleEn = m.titleEn ?? t?.en;
    if (titleEn) out.titleEn = titleEn;
    const description = m.description ?? c.description ?? g?.description;
    if (description) out.description = description;
    const unit = m.unit ?? c.unit;
    if (unit) out.unit = unit;
    const codes = m.codes ?? g?.codes;
    if (codes) {
      out.codes = codes;
      out.constraints = { enum: Object.keys(codes).map((k) => (type === "string" ? k : Number(k))) };
    }
    if (m.standard) out.standard = m.standard;
    else if (g) out.standard = "GTFS";
    else if (t && !m.titleEn) out.standard = "自治体標準オープンデータセット";
    return out;
  });
}

/** data/records/ の全ファイルから索引を作る（部分実行でも全ファイルから作り直す） */
export function buildIndex(catalog: Dataset[]): Record<string, Omit<RecordsFile, "records"> & { total: number }> {
  const recDir = new URL("../data/records/", import.meta.url);
  const index: Record<string, Omit<RecordsFile, "records"> & { total: number }> = {};
  for (const name of readdirSync(recDir)
    .filter((n) => n.endsWith(".json"))
    .sort()) {
    const file = JSON.parse(readFileSync(new URL(name, recDir), "utf8")) as RecordsFile;
    const d = catalog.find((x) => x.id === file.datasetId);
    if (!d?.license.openData || !d.converter) throw new Error(`配信対象でないレコードファイルがある: ${name}（削除すること）`);
    const { records, ...head } = file;
    index[file.datasetId] = { ...head, columns: describeColumns(file, d), total: records.length };
  }
  return index;
}
