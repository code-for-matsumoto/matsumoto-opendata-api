// 列の説明に使う外部の語彙を取得して catalog/ に書く（npm run terms）。推測は入れず、出典の表記をそのまま使う
// - catalog/ods-terms.json: デジタル庁「自治体標準オープンデータセット」データ項目定義書A の 項目名 → 項目名英語
// - catalog/gtfs-fields.json: GTFS Schedule リファレンス（gtfs.org 日本語版）のファイル → フィールド → 説明・列挙値
import { writeJson, get, today } from "./lib.ts";
import * as XLSX from "xlsx";

const ODS_PAGE = "https://www.digital.go.jp/resources/open_data/municipal-standard-data-set-test";
const ODS_XLSX =
  "https://www.digital.go.jp/assets/contents/node/basic_page/field_ref_resources/5345f63e-62aa-4ef5-b979-287b6f343e2a/9ba1a134/20260801_resources_open_data_municipal-standard-open-dataset_table_a.xlsx";
const GTFS_REF = "https://gtfs.org/ja/documentation/schedule/reference/";

// ---- 自治体標準オープンデータセット ----
const wb = XLSX.read((await get(ODS_XLSX)).body);
const terms: Record<string, { en: string; datasets: string[] }> = {};
for (const sheet of wb.SheetNames.filter((s) => /^\d/.test(s))) {
  const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheet], { header: 1, defval: "" });
  const head = rows.findIndex((r) => r.includes("項目名"));
  if (head < 0) continue;
  const iName = rows[head].indexOf("項目名");
  const iEn = rows[head].findIndex((c, i) => i > iName && /^項目名/.test(String(c)) && /[A-Za-z]/.test(String(rows[head + 1]?.[i] ?? "")));
  if (iEn < 0) continue;
  for (const r of rows.slice(head + 1)) {
    const name = String(r[iName] ?? "").trim();
    const en = String(r[iEn] ?? "").trim();
    if (!name || !/^[A-Za-z][A-Za-z0-9]*$/.test(en)) continue;
    const t = (terms[name] ??= { en, datasets: [] });
    if (t.en !== en) continue; // 定義書の中で英語名が割れる項目は最初のものだけ（下で件数を出す）
    t.datasets.push(sheet.replace(/^[\d-]+\./, ""));
  }
}
writeJson(new URL("../catalog/ods-terms.json", import.meta.url).pathname, {
  source: "デジタル庁「自治体標準オープンデータセット」データ項目定義書A（2026-08-01 時点）",
  sourceUrl: ODS_PAGE,
  file: ODS_XLSX,
  retrievedAt: today(),
  terms,
});
console.log(`ods-terms: ${Object.keys(terms).length}項目`);

// ---- GTFS（gtfs.org 日本語版リファレンス）----
const html = (await get(GTFS_REF)).body.toString("utf8");
const text = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
const files: Record<string, Record<string, { description: string; codes?: Record<string, string> }>> = {};
for (const m of html.matchAll(/<h3 id="([a-z_]+)txt"[^>]*>[\s\S]*?<\/h3>([\s\S]*?)<\/table>/g)) {
  const fields: (typeof files)[string] = {};
  for (const row of m[2].matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
    const cells = [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => text(c[1]));
    if (cells.length < 4) continue;
    const [name, type, , desc] = cells;
    const first = desc.split(/(?<=。)/)[0];
    const f: (typeof fields)[string] = { description: first };
    if (type === "列挙型") {
      const codes: Record<string, string> = {};
      for (const c of desc.matchAll(/(?:^|[\s。:：])(\d+)(?: ?\(?(?:または)? ?空\)?)? ?[-–] ?([^。]+?)(?:。|$)/g)) codes[c[1]] = c[2].trim();
      if (Object.keys(codes).length) f.codes = codes;
    }
    fields[name] = f;
  }
  files[m[1]] = fields;
}
writeJson(new URL("../catalog/gtfs-fields.json", import.meta.url).pathname, {
  source: "GTFS Schedule リファレンス（gtfs.org 日本語版）",
  sourceUrl: GTFS_REF,
  retrievedAt: today(),
  files,
});
console.log(`gtfs-fields: ${Object.keys(files).length}ファイル`);
