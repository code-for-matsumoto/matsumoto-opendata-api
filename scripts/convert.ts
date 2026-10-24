// 元ファイルの取得と変換（converter ごとの関数）。fetch-data.ts（書き出し）と check-data.ts（照合）が使う
import * as XLSX from "xlsx";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { get, decodeText, parseLinkData, parseCsv, toRecords, today, unzip } from "./lib.ts";
import type { Column, Dataset, Rec, RecordsFile } from "../src/types.ts";
import { applyFixes } from "./fixes.ts";
import { parseCalendar, parseAzumiCalendar } from "./gomi-calendar.ts";

type Out = { columns: Column[]; records: Rec[]; processing: string };
type Fetched = { url: string; label?: string; body: Buffer; lastModified: string | null };

const sheetRows = (buf: Buffer, sheet?: string | number) => {
  const wb = XLSX.read(buf);
  const name = typeof sheet === "number" ? wb.SheetNames.at(sheet)! : sheet ?? wb.SheetNames[0];
  return { name, rows: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: null }), wb };
};
const clean = (v: unknown) => (v == null ? "" : String(v).replace(/\s+/g, "").trim());
const num = (v: unknown) => (typeof v === "number" ? v : null); // 「－」などは null
const MONTHS = ["１月", "２月", "３月", "４月", "５月", "６月", "７月", "８月", "９月", "１０月", "１１月", "１２月"];

/** HTML の断片 → 文字列（タグ・「＜外部リンク＞」・セル内改行・ゼロ幅空白を除き、文字参照を戻す） */
const text = (s: string) => s.replace(/<span class="external_link_text">.*?<\/span>/g, "").replace(/<[^>]+>/g, "").replace(/\s*\n\s*/g, "").replace(/\u200b/g, "")
  .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&");

/** PDF → テキスト（poppler-utils の pdftotext -layout。表の列位置を保つ） */
function pdfText(buf: Buffer): string {
  const file = join(mkdtempSync(join(tmpdir(), "pdf-")), "in.pdf");
  writeFileSync(file, buf);
  return execFileSync("pdftotext", ["-layout", file, "-"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
}

/** 和暦の年（H7, R元, R7 など）→ 西暦 */
function seireki(w: string): number {
  const m = w.match(/^([HR])(元|\d+)$/);
  if (!m) throw new Error(`和暦を解釈できない: ${w}`);
  return (m[1] === "H" ? 1988 : 2018) + (m[2] === "元" ? 1 : Number(m[2]));
}

/** 和暦の年・年度（H12, Ｒ5, 平成25年度, 令和元年度）→ 西暦。解釈できなければ null */
function warekiToYear(w: string): number | null {
  const m = w.normalize("NFKC").trim().match(/^(H|R|平成|令和)(元|\d+)(年度?)?$/);
  if (!m) return null;
  return (m[1] === "H" || m[1] === "平成" ? 1988 : 2018) + (m[2] === "元" ? 1 : Number(m[2]));
}

/** 「年次」「年度」列が和暦だけのとき、すぐ後ろに西暦の数値列「<列名>_西暦」を足す（元の列は残す） */
function addSeireki(columns: Column[], records: Rec[]): { columns: Column[]; records: Rec[]; added: string[] } {
  const added: string[] = [];
  const out: Column[] = [];
  for (const c of columns) {
    out.push(c);
    if (c.type !== "string" || !/^(年次|年度|年)$/.test(c.name) || columns.some((x) => x.name === `${c.name}_西暦`)) continue;
    const vals = records.map((r) => r[c.name]).filter((v): v is string => typeof v === "string");
    if (!vals.length || !vals.every((v) => warekiToYear(v) !== null)) continue;
    const fiscal = c.name === "年度" || vals.every((v) => v.endsWith("年度"));
    out.push({ name: `${c.name}_西暦`, type: "number", description: fiscal ? `「${c.name}」を西暦にしたもの（年度の始まる年。平成25年度→2013）` : `「${c.name}」を西暦にしたもの（H12→2000）` });
    added.push(c.name);
  }
  if (!added.length) return { columns, records, added };
  const recs = records.map((r) => {
    const o: Rec = {};
    for (const c of out) {
      const base = c.name.replace(/_西暦$/, "");
      o[c.name] = c.name !== base && added.includes(base) ? (typeof r[base] === "string" ? warekiToYear(r[base] as string) : null) : r[c.name];
    }
    return o;
  });
  return { columns: out, records: recs, added };
}

export const converters: Record<string, (files: Fetched[], d: Dataset) => Out> = {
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
    const sr = addSeireki(columns, all);
    const notes = [files.length > 1 ? "LinkDataのTSVをJSONに変換し、月別ファイルを「基準年月」列付きで連結。空欄はnull、数値だけの列は数値型に変換" : "LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換"];
    if (sr.added.length) notes.push(`和暦の${sr.added.map((n) => `「${n}」`).join("")}に西暦の数値列（${sr.added.map((n) => `${n}_西暦`).join("、")}）を追加（元の列はそのまま）`);
    return { columns: sr.columns, records: sr.records, processing: notes.join("。") };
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
    return { ...r, processing: `ページ内のHTMLの表${tables.length > 1 ? `（${tables.length}表）を連結し、直前の見出しを「分類」列に、行内のリンク先を「リンク」列に追加` : "をJSONに変換し、行内のリンク先を「リンク」列に追加"}。「＜外部リンク＞」の表示とセル内改行・ゼロ幅空白は除去、空欄はnull` };
  },
  // 松本市地区別町会一覧（PDF）。「（地区名）番号 町会名 ふりがな」の行と「計 N 町会」の行が地区ごとに並ぶ
  "chiku-chokai-pdf"([f]) {
    const lines = pdfText(f.body).split("\n");
    const end = lines.findIndex((l) => /全\s*\S+\s*地区\s*\S+\s*町会/.test(l));
    if (end < 0) throw new Error("「全 N 地区 N 町会」の行が無い");
    const records: Rec[] = [];
    let block: { 番号: number; 町会名: string; ふりがな: string }[] = [];
    let label: string[] = [];
    for (const l of lines.slice(0, end)) {
      let m = l.match(/^\s*(\S+地区)?\s*(\d+)\s+(\S+)\s+(\S+)\s*$/);
      if (m) {
        if (m[1]) label.push(m[1]);
        block.push({ 番号: Number(m[2]), 町会名: m[3], ふりがな: m[4] });
      } else if ((m = l.match(/^\s*(\S+地区)\s*$/))) label.push(m[1]);
      else if ((m = l.match(/^\s*計\s*(\S+)\s*町会/))) {
        // 地区名は表の左の結合セルなので、計の行で区切った中にちょうど1つあるはず。件数も計と照らす
        const n = Number(m[1].normalize("NFKC"));
        if (label.length !== 1 || n !== block.length) throw new Error(`地区の区切りが読めない: ${label} 計${n} 実際${block.length}`);
        records.push(...block.map((r) => ({ 地区: label[0], ...r })));
        block = [];
        label = [];
      } else if (l.trim() && !/^\s*(地 区|松本市地区別町会一覧)/.test(l)) throw new Error(`読めない行: ${l}`);
    }
    const [, d, c] = lines[end].normalize("NFKC").match(/全\s*(\d+)\s*地区\s*(\d+)\s*町会/)!;
    if (records.length !== Number(c) || new Set(records.map((r) => r.地区)).size !== Number(d)) throw new Error(`合計が合わない: ${records.length}町会`);
    return {
      columns: [
        { name: "地区", type: "string" },
        { name: "番号", type: "number", description: "一覧の通し番号" },
        { name: "町会名", type: "string" },
        { name: "ふりがな", type: "string" },
      ],
      records,
      processing: "PDFの表をテキスト化（pdftotext -layout）して1町会1行に変換。地区ごとの「計 N 町会」と末尾の「全 N 地区 N 町会」で件数を照合。末尾の町会合併の注記は含めない",
    };
  },
  // ごみ・資源物収集日程表のページ。地区名→町会名の表（2つ目の表）を日程表の区分ごとに1行にし、日程表 PDF（1つ目の表のリンク）を付ける
  "gomi-nittei-chokai"([f]) {
    const html = decodeText(f.body);
    const [links, table] = [...html.matchAll(/<table[\s\S]*?<\/table>/g)].map((m) => m[0]);
    if (!table) throw new Error("表が2つ無い");
    // 区分名はセル全体の文字（「本郷A」のリンクの外に「1」があるセルがある）
    const pdf = new Map([...links.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].flatMap((m) => {
      const href = m[1].match(/<a [^>]*href="([^"]+\.pdf)"/)?.[1];
      return href ? [[text(m[1]).trim(), new URL(href, f.url).href] as const] : [];
    }));
    const records: Rec[] = [];
    for (const tr of table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
      const tds = [...tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
      if (!tds.length) continue;
      if (tds.length !== 2) throw new Error(`列数が2でない行: ${text(tds.join(" | "))}`);
      const chiku = text(tds[0]).trim();
      // 「（Ａ）…（Ｂ）…」のように日程表が分かれる地区がある。区分なしは地区名そのもの
      for (const part of text(tds[1]).split(/(?=（[^）]+）)/)) {
        const g = part.match(/^（([^）]+)）/)?.[1].normalize("NFKC") ?? "";
        const key = chiku + g;
        const url = pdf.get(key) ?? [...pdf].find(([k]) => k.startsWith(chiku) && !g)?.[1];
        if (!url) throw new Error(`日程表PDFが見つからない: ${key}`);
        // 町会名は元の表記のまま（「・」は区切りにも「千手・駒越」のような1町会の名前にも使われていて分けられない）
        records.push({ 地区: chiku, 日程表の区分: key, 町会名: part.replace(/^（[^）]+）/, "").trim(), 日程表PDF: url });
      }
    }
    const used = new Set(records.map((r) => r.日程表PDF));
    const unused = [...pdf].filter(([, u]) => !used.has(u));
    if (unused.length) throw new Error(`町会の表に出てこない日程表: ${unused.map(([k]) => k)}`);
    return {
      columns: [
        { name: "地区", type: "string" },
        { name: "日程表の区分", type: "string", description: "日程表が地区内で分かれる場合は「中央A」「波田1班」など。分かれない地区は地区名" },
        { name: "町会名", type: "string", description: "この区分の町会（「・」または「、」区切り。ただし「千手・駒越」のように「・」を含む町会名もある）" },
        { name: "日程表PDF", type: "string", description: "その町会の収集日程表（PDF）のURL" },
      ],
      records,
      processing: "ページ内の「地区名・町会名」の表を日程表の区分（（Ａ）（Ｂ）など）ごとに1行にし、地区別の日程表PDFへのリンクを付けた。町会名は元の表記のまま（市の町会一覧と字が違うものだけ後述のとおり直した）。収集日（日付×品目）は gomi-shushu-bi にPDFのカレンダーから取り出している",
    };
  },
  // 地区別の収集日程表 PDF（build で日程表ページのリンクから取ってくる。files[0] は日程表ページ、以降が PDF で label は日程表の区分）
  "gomi-calendar"([page, ...pdfs], d) {
    const areas = converters["gomi-nittei-chokai"]([page], d).records;
    const records: Rec[] = [];
    const skipped: string[] = [];
    let period = "";
    for (const a of areas) {
      const f = pdfs.find((p) => p.url === a.日程表PDF);
      if (!f) throw new Error(`日程表PDFを取っていない: ${a.日程表の区分}`);
      // ほとんどの地区は「ごみ・資源物収集日程表」（月ごとのカレンダー）。安曇だけ「くらしのカレンダー」（1日1行の表）
      let c = parseCalendar(f.body);
      if (!c.title) { const z = parseAzumiCalendar(f.body); if (z.title) c = z; }
      // 表題の地区名と対応表の地区名が合うかも確かめる（「令和8年度島内地区Bごみ・資源物収集日程表」）
      const titleOk = c.title.replace(/\s/g, "").includes(`${a.地区}地区`);
      if (c.problems.length || !titleOk) {
        skipped.push(`${a.日程表の区分}（${c.problems[0] ?? "表題の地区名が合わない"}${c.problems.length > 1 ? ` ほか${c.problems.length - 1}件` : ""}）`);
        continue;
      }
      period ||= c.title.match(/^(令和\d+年度)/)?.[1] ?? "";
      for (const r of c.rows.sort((p, q) => p.日付.localeCompare(q.日付))) {
        const desc = c.legend.find((l) => l.品目 === r.品目)?.説明 || null;
        records.push({ 日程表の区分: a.日程表の区分, 地区: a.地区, 日付: r.日付, 曜日: r.曜日, 品目: r.品目, 品目の説明: desc, 日程表PDF: f.url });
      }
    }
    return {
      columns: [
        { name: "日程表の区分", type: "string", description: "ごみ・資源物収集日程表（gomi-shushu-nittei）の「日程表の区分」。町会名からこの区分を引ける" },
        { name: "地区", type: "string" },
        { name: "日付", type: "string", description: "収集日（YYYY-MM-DD）。収集の無い日の行は無い" },
        { name: "曜日", type: "string" },
        { name: "品目", type: "string", description: "カレンダーのマスに書かれた略号のまま（「可」「プラ資・埋」など。地区により略号が違う）。「※」は特別収集（有料）、「◎」は粗大ごみの戸別収集（有料、奈川・安曇）。安曇は「可燃」「ペット・大型」のように別の書き方（2行以上の文字は「・」でつないだ）" },
        { name: "品目の説明", type: "string", description: "同じPDFの凡例の文字（「雑びん・ペットボトル・小型家電・電池類」など）。凡例から確実に取れない略号は null。「◎」は欄外の案内（「◎松本市指定粗大ごみ収集（有料）」「◯月◯日（◯） 戸別収集」）の日付と◎のマスの日付が全部合うときだけ説明を付けた。安曇の日程表には凡例が無いので「◎」以外は null" },
        { name: "日程表PDF", type: "string" },
      ],
      records,
      processing: `地区別の日程表PDF（${period}）のカレンダーを pdftotext -bbox の文字の座標で読み、日付の数字のマスに品目の略号を割り当てて1日1品目1行にした。全日付が1回ずつあること・曜日・凡例にある略号か・凡例の「毎週◯曜日」の抜けが祝日と年末年始だけかを確かめ、確かめられない日程表は配信していない（${skipped.join("、") || "なし"}）。奈川はカレンダーの空きマスにある粗大ごみ戸別収集の案内を読み飛ばし、案内の日付を「◎」のマスと照合した。安曇は様式の違う「くらしのカレンダー」（1日1行の表）で、日付・曜日の行ごとに品目欄の文字を割り当て、全日付・曜日・「◎」の日付を確かめた（7月の見出しの英字が「JUN」になっているため、月は和風月名「ふみづき」などで決めた）。奈川・安曇は全12か月をPDFの画像と目で突き合わせた。マスの中の「休」の印と、行事・粗大ごみの申し込み方法など欄外の案内は含まない`,
    };
  },
  // GTFS-JP の zip。files[0].label がテーブル名（stops 等）ならそのテーブル、無ければテーブルの一覧（親データセット）
  gtfs([f], d) {
    const tables = gtfsTables(f.body);
    const table = f.label;
    if (!table) {
      return {
        columns: [
          { name: "テーブル", type: "string", description: "GTFS のファイル名（拡張子なし）" },
          { name: "データセットID", type: "string", description: "このテーブルのレコードを配信しているデータセット（/datasets/{id}/records）" },
          { name: "件数", type: "number" },
        ],
        records: [...tables].map(([t, rows]) => ({ テーブル: t, データセットID: gtfsChildId(d.id, t), 件数: rows.length - 1 })),
        processing: "GTFS-JP の zip に含まれるテーブル（中身が空のものを除く）の一覧を作成",
      };
    }
    const [head, ...rows] = tables.get(table) ?? [];
    if (!head) throw new Error(`zip に ${table}.txt が無い`);
    // GTFS の値は基本的に文字列（ID・日付・色など）。数値として扱う列だけ number にする
    const columns: Column[] = head.map((name) => ({ name, type: GTFS_NUMBER.test(name) && rows.every((r) => !r[head.indexOf(name)] || /^-?\d+(\.\d+)?$/.test(r[head.indexOf(name)])) ? "number" : "string" }));
    const records = rows.map((r) => Object.fromEntries(columns.map((c, i) => { const v = (r[i] ?? "").trim(); return [c.name, v === "" ? null : c.type === "number" ? Number(v) : v]; })));
    return { columns, records, processing: `GTFS-JP の zip から ${table}.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）` };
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

// GTFS で数値として扱う列（GTFS リファレンスで数値・列挙型のもの）
const GTFS_NUMBER = /_lat$|_lon$|_sequence$|_dist_traveled$|^(price|direction_id|location_type|wheelchair_boarding|wheelchair_accessible|bikes_allowed|route_type|pickup_type|drop_off_type|timepoint|exception_type|payment_method|transfers|transfer_duration|transfer_type|min_transfer_time|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/;

/** GTFS zip の中身: テーブル名 → 行（見出し込み）。中身が空のテーブルは除く */
export function gtfsTables(zip: Buffer) {
  const out = new Map<string, string[][]>();
  for (const [name, body] of unzip(zip)) {
    if (!name.endsWith(".txt")) continue;
    const rows = parseCsv(decodeText(body));
    if (rows.length > 1) out.set(name.slice(0, -4), rows);
  }
  return out;
}
export const gtfsChildId = (parent: string, table: string) => `${parent}-${table.replace(/_/g, "-")}`;

/** 配信対象（openData: true かつ converter が実装済み） */
export const isTarget = (d: Dataset) => !!(d.license.openData && d.converter && converters[d.converter]);

/** 元ファイルを取得して RecordsFile の形にする（書き出しはしない） */
const fetched = new Map<string, ReturnType<typeof get>>(); // 同じ URL（GTFS の zip）は1回だけ取る
export async function build(d: Dataset): Promise<RecordsFile> {
  const files: Fetched[] = [];
  for (const f of d.files.filter((f) => d.converter !== "wagmap-csv" || f.format === "CSV")) {
    if (!fetched.has(f.url)) fetched.set(f.url, get(f.url));
    files.push({ url: f.url, label: f.label, ...(await fetched.get(f.url)!) });
  }
  // 日程表ページからリンクされた地区別 PDF も取る（gomi-calendar）
  if (d.converter === "gomi-calendar") {
    for (const a of converters["gomi-nittei-chokai"]([files[0]], d).records) {
      const url = String(a.日程表PDF);
      if (files.some((f) => f.url === url)) continue;
      if (!fetched.has(url)) fetched.set(url, get(url));
      files.push({ url, label: String(a.日程表の区分), ...(await fetched.get(url)!) });
    }
  }
  const out = converters[d.converter!](files, d);
  if (!out.records.length) throw new Error("レコード0件");
  const symbolNotes = out.columns.some((c) => c.name.endsWith("_注記")); // 対応表で足す注記（単位など）より前に判定する
  const fixed = applyFixes(d.id, out.columns, out.records);
  if (fixed) out.processing = `${out.processing}。${fixed}`;
  return {
    datasetId: d.id,
    retrievedAt: today(),
    sourceFiles: files.map((f) => ({ url: f.url, lastModified: f.lastModified ? new Date(f.lastModified).toISOString() : null })),
    processing: symbolNotes
      ? `${out.processing}。数値の列に混ざる「…」「不詳」「<0.5」などの記号はnull（「×10^n」は数値に直す）にして、元の表記を「<列名>_注記」列に残した`
      : out.processing,
    columns: out.columns,
    records: out.records,
  };
}
