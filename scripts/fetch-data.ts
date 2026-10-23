// 配信対象（openData: true かつ converter あり）のデータを取得し、正規化した JSON を data/records/<id>.json に書く
// 使い方: npm run data            → すべて
//         npm run data -- <id>...  → 指定したものだけ
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import * as XLSX from "xlsx";
import { get, decodeText, parseLinkData, parseCsv, toRecords, today, writeJson } from "./lib.ts";
import type { Column, Dataset, Rec, RecordsFile } from "../src/types.ts";

type Out = { columns: Column[]; records: Rec[]; processing: string };
type Fetched = { url: string; body: Buffer; lastModified: string | null };

const sheetRows = (buf: Buffer, sheet?: string | number) => {
  const wb = XLSX.read(buf);
  const name = typeof sheet === "number" ? wb.SheetNames.at(sheet)! : sheet ?? wb.SheetNames[0];
  return { name, rows: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: null }), wb };
};
const clean = (v: unknown) => (v == null ? "" : String(v).replace(/\s+/g, "").trim());
const num = (v: unknown) => (typeof v === "number" ? v : null); // 「－」などは null
const MONTHS = ["１月", "２月", "３月", "４月", "５月", "６月", "７月", "８月", "９月", "１０月", "１１月", "１２月"];

/** 和暦の年（H7, R元, R7 など）→ 西暦 */
function seireki(w: string): number {
  const m = w.match(/^([HR])(元|\d+)$/);
  if (!m) throw new Error(`和暦を解釈できない: ${w}`);
  return (m[1] === "H" ? 1988 : 2018) + (m[2] === "元" ? 1 : Number(m[2]));
}

const converters: Record<string, (files: Fetched[]) => Out> = {
  // LinkData の #LINK 形式 TSV。月次ファイルは「基準年月」列を足して縦に連結
  linkdata(files) {
    const all: Rec[] = [];
    let columns: Column[] = [];
    for (const f of files) {
      const t = parseLinkData(decodeText(f.body));
      const r = toRecords(t.columns, t.rows);
      const ym = f.url.match(/_(20\d{2})(\d{2})\.txt$/);
      if (ym) {
        r.records.forEach((x) => (x["基準年月"] = `${ym[1]}-${ym[2]}`));
        r.columns.push({ name: "基準年月", type: "string", description: "データの基準日（各月1日現在）の年月。ファイル名から付与" });
      }
      if (columns.length && columns.map((c) => c.name).join() !== r.columns.map((c) => c.name).join()) throw new Error(`列が月ごとに違う: ${f.url}`);
      columns = r.columns;
      all.push(...r.records);
    }
    return { columns, records: all, processing: files.length > 1 ? "LinkDataのTSVをJSONに変換し、月別ファイルを「基準年月」列付きで連結。空欄はnull、数値だけの列は数値型に変換" : "LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換" };
  },
  // 松本デジタルまっぷの CSV（UTF-8 BOM付き）。複数ファイルは同じ列構成なら連結
  "wagmap-csv"(files) {
    const csvs = files.filter((f) => f.url.endsWith(".csv"));
    const all: Rec[] = [];
    let columns: Column[] = [];
    for (const f of csvs) {
      const [head, ...rows] = parseCsv(decodeText(f.body));
      const r = toRecords(head, rows);
      if (columns.length && columns.map((c) => c.name).join() !== r.columns.map((c) => c.name).join()) throw new Error(`列構成が違う: ${f.url}`);
      columns = r.columns;
      all.push(...r.records);
    }
    columns = columns.map((c) => (c.name === "経度" || c.name === "緯度" ? { ...c, type: "number", description: `${c.name}（世界測地系、度）`, unit: "度" } : c));
    return { columns, records: all, processing: `松本デジタルまっぷのCSVをJSONに変換${csvs.length > 1 ? `（${csvs.length}ファイルを連結）` : ""}。空欄はnull、数値だけの列は数値型に変換` };
  },
  // 市サイトのページ内の HTML 表。見出し（th）が同じ表は連結し、表が複数なら直前の h2 を「分類」列に、セル内リンクを「リンク」列に入れる
  "html-table"([f]) {
    const html = decodeText(f.body);
    const text = (s: string) => s.replace(/<span class="external_link_text">.*?<\/span>/g, "").replace(/<[^>]+>/g, "").replace(/\s*\n\s*/g, "")
      .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&");
    const tables = [...html.matchAll(/<table[\s\S]*?<\/table>/g)];
    let head: string[] = [];
    const rows: string[][] = [];
    for (const t of tables) {
      const h = [...t[0].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => text(m[1]));
      if (head.length && head.join() !== h.join()) throw new Error(`見出しが表ごとに違う: ${h}`);
      head = h;
      const h2 = [...html.slice(0, t.index).matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].at(-1)?.[1] ?? "";
      for (const tr of t[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
        const tds = [...tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
        if (!tds.length) continue;
        if (tds.length !== h.length) throw new Error(`列数が見出しと違う行: ${text(tds.join(" | "))}`);
        const href = tr[1].match(/<a [^>]*href="([^"]+)"/)?.[1];
        const link = href ? new URL(href, f.url).href : "";
        rows.push([...(tables.length > 1 ? [text(h2)] : []), ...tds.map(text), link]);
      }
    }
    const r = toRecords([...(tables.length > 1 ? ["分類"] : []), ...head, "リンク"], rows);
    r.columns.forEach((c) => {
      if (c.name === "分類") c.description = "表の直前の見出し（h2）";
      if (c.name === "リンク") c.description = "行内のリンク先URL（公開元の表でリンクが張られているもの。相対URLは絶対URLに変換）";
    });
    return { ...r, processing: `ページ内のHTMLの表${tables.length > 1 ? `（${tables.length}表）を連結し、直前の見出しを「分類」列に、行内のリンク先を「リンク」列に追加` : "をJSONに変換し、行内のリンク先を「リンク」列に追加"}。「＜外部リンク＞」の表示とセル内改行は除去、空欄はnull` };
  },
  // 観光地延利用者数（年別）: 2シート（H7～H27, H28～R7）の施設×年のクロス表 → 縦持ち
  "kanko-nenbetsu"([f]) {
    const wb = XLSX.read(f.body);
    const records: Rec[] = [];
    for (const name of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: null });
      const hi = rows.findIndex((r) => clean(r[0]) === "施設名");
      const years = rows[hi].map(clean);
      for (const r of rows.slice(hi + 1)) {
        const facility = clean(r[0]);
        if (!facility || facility === "合計" || facility === "前年比") continue;
        years.forEach((y, i) => { if (/^[HR](元|\d+)$/.test(y)) records.push({ 施設名: facility, 年: seireki(y), 和暦: y, 延利用者数: num(r[i]) }); });
      }
    }
    return {
      columns: [
        { name: "施設名", type: "string", description: "観光地・施設名（セル内改行は除去）" },
        { name: "年", type: "number", description: "西暦年（各年1〜12月）" },
        { name: "和暦", type: "string", description: "元ファイルの年表記（H=平成, R=令和）" },
        { name: "延利用者数", type: "number", unit: "人", description: "延利用者数（観光入込客数）。元ファイルで「－」の年は null" },
      ],
      records,
      processing: "Excelのクロス表（施設×年）を縦持ちに変換。和暦を西暦に変換、「－」をnullに、合計行・前年比の行と列を除外",
    };
  },
  // 観光地延利用者数（月別）: 最終シート（前年/当年の2段組）の下段＝最新年だけ
  "kanko-riyosha-getsubetsu"([f]) {
    const { name, rows } = sheetRows(f.body, -1);
    const year = 2018 + Number(clean(rows.find((r) => /^令和/.test(clean(r[1])))?.[1]).match(/令和(\d+|[０-９]+)年/)![1].replace(/[０-９]/g, (c) => String(c.charCodeAt(0) - 0xff10)));
    const hi = rows.findIndex((r) => clean(r[1]) === "施設名");
    const records: Rec[] = [];
    let facility = "";
    for (const r of rows.slice(hi + 1)) {
      if (clean(r[1])) { facility = clean(r[1]); continue; } // 上段（前年）は施設名つき → 飛ばす
      if (!facility || /^(合計|前年比)$/.test(facility) || typeof r[2] !== "number") continue;
      MONTHS.forEach((_, i) => records.push({ 施設名: facility, 年: year, 月: i + 1, 延利用者数: num(r[2 + i]) }));
      facility = "";
    }
    return {
      columns: [
        { name: "施設名", type: "string" },
        { name: "年", type: "number", description: "西暦年" },
        { name: "月", type: "number", description: "1〜12" },
        { name: "延利用者数", type: "number", unit: "人" },
      ],
      records,
      processing: `Excelの最終シート「${name}」の当年（下段）だけを取り出し、施設×月を縦持ちに変換。計・対前年比・合計行・前年比行を除外`,
    };
  },
  // 外国人宿泊者数（年別）: 国・地域別シート（結合セルで地域区分）とエリア別シート
  "gaikokujin-nenbetsu"([f]) {
    const wb = XLSX.read(f.body);
    const records: Rec[] = [];
    const [s1, s2] = wb.SheetNames;
    const r1 = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[s1], { header: 1, raw: true, defval: null });
    const h1 = r1.findIndex((r) => clean(r[0]) === "国");
    let region = "";
    for (const r of r1.slice(h1 + 1)) {
      if (clean(r[0])) region = clean(r[0]);
      if (/^(合計|対前年比)$/.test(region) ) break;
      const country = clean(r[1]) || region;
      r1[h1].forEach((y, i) => { if (/^[HR](元|\d+)$/.test(clean(y))) records.push({ 集計区分: "国・地域別", 地域: region, 国・地域: country, 年: seireki(clean(y)), 宿泊者数: num(r[i]) }); });
    }
    const r2 = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[s2], { header: 1, raw: true, defval: null });
    const h2 = r2.findIndex((r) => clean(r[0]) === "エリア");
    for (const r of r2.slice(h2 + 1)) {
      const area = clean(r[0]);
      if (!area || area === "合計") continue;
      r2[h2].forEach((y, i) => { if (/^[HR](元|\d+)$/.test(clean(y))) records.push({ 集計区分: "エリア別", 地域: area, 国・地域: null, 年: seireki(clean(y)), 宿泊者数: num(r[i]) }); });
    }
    return {
      columns: [
        { name: "集計区分", type: "string", description: "「国・地域別」（元シート1）または「エリア別」（元シート2、市内の宿泊エリア）" },
        { name: "地域", type: "string", description: "国・地域別のときは東アジア等の大区分、エリア別のときは市内エリア名" },
        { name: "国・地域", type: "string", description: "国・地域名（エリア別のときは null）" },
        { name: "年", type: "number", description: "西暦年（各年1〜12月）" },
        { name: "宿泊者数", type: "number", unit: "人泊", description: "延宿泊者数。元ファイルで空欄の年は null" },
      ],
      records,
      processing: "Excelの2シート（国・地域別、エリア別）を縦持ちに変換し連結。結合セルの地域区分を各行に展開、和暦を西暦に変換、合計行・対前年比行を除外",
    };
  },
  // 外国人宿泊者数（月別）: 最新年のシートだけ
  "gaikokujin-getsubetsu"([f]) {
    const { name, rows } = sheetRows(f.body, -1);
    const year = Number(name.match(/^(20\d{2})/)![1]);
    const hi = rows.findIndex((r) => clean(r[0]) === "国・地域");
    const records: Rec[] = [];
    let region = "";
    for (const r of rows.slice(hi + 1)) {
      if (clean(r[0])) region = clean(r[0]);
      if (region === "合計" || typeof r[2] !== "number") continue;
      const country = clean(r[1]) || region;
      MONTHS.forEach((_, i) => records.push({ 地域: region, 国・地域: country, 年: year, 月: i + 1, 宿泊者数: num(r[2 + i]) }));
    }
    return {
      columns: [
        { name: "地域", type: "string", description: "東アジア等の大区分" },
        { name: "国・地域", type: "string" },
        { name: "年", type: "number", description: "西暦年" },
        { name: "月", type: "number", description: "1〜12" },
        { name: "宿泊者数", type: "number", unit: "人泊" },
      ],
      records,
      processing: `Excelの最新年シート「${name}」だけを取り出し、国・地域×月を縦持ちに変換。結合セルの地域区分を各行に展開、合計列・合計行を除外`,
    };
  },
};

const catalog = JSON.parse(readFileSync(new URL("../data/catalog.json", import.meta.url), "utf8")) as Dataset[];
const only = process.argv.slice(2);
const targets = catalog.filter((d) => d.license.openData && d.converter && converters[d.converter] && (!only.length || only.includes(d.id)));
let ok = 0;
for (const d of targets) {
  try {
    const files: Fetched[] = [];
    for (const f of d.files.filter((f) => d.converter !== "wagmap-csv" || f.format === "CSV")) files.push({ url: f.url, ...(await get(f.url)) });
    const out = converters[d.converter!](files);
    if (!out.records.length) throw new Error("レコード0件");
    const file: RecordsFile = {
      datasetId: d.id,
      retrievedAt: today(),
      sourceFiles: files.map((f) => ({ url: f.url, lastModified: f.lastModified ? new Date(f.lastModified).toISOString() : null })),
      processing: out.processing,
      columns: out.columns,
      records: out.records,
    };
    // 1レコード1行で書く（差分を追いやすく、インデントより小さい）
    const { records, ...head } = file;
    const json = JSON.stringify(head).slice(0, -1) + ',"records":[\n' + records.map((r) => JSON.stringify(r)).join(",\n") + "\n]}\n";
    writeFileSync(new URL(`../data/records/${d.id}.json`, import.meta.url), json);
    ok++;
    console.log(`ok   ${d.id} ${out.records.length}件`);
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
