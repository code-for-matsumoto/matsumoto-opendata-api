// 元データの「確実な誤字」だけを変換時に直す対応表。
// 直したものは列の description と加工内容（processing）に元の表記を残す。
// 件数（count）が元データと合わなくなったら（元が直った・増えた）変換を止めて見直す。
import type { Rec } from "./lib.ts";
import type { Column } from "../src/types.ts";

type ColumnFix = { from: string; to: string; why: string };
type ValueFix = { column: string; from: string; to: string; count: number; why: string };
export const FIXES: Record<string, { columns?: ColumnFix[]; values?: ValueFix[] }> = {
  "river-suishitsu": { columns: [{ from: "メチレンブル一活性物質[MBAS](mg/L)", to: "メチレンブルー活性物質[MBAS](mg/L)", why: "長音が漢字の「一」" }] },
  "tokubetsu-haikibutsu-unpan": { columns: [{ from: "許可番号,", to: "許可番号", why: "末尾に余計なカンマ" }] },
  "cashless-public-list": { columns: [{ from: "施設名,", to: "施設名", why: "末尾に余計なカンマ" }] },
  "ivento-itiran": { values: [{ column: "主なイベント事業名", from: "Sustianable", to: "Sustainable", count: 1, why: "綴りの誤り" }] },
  "wagmap-24": { values: [{ column: "利用可能曜日", from: "人口芝", to: "人工芝", count: 1, why: "「天然芝」と並ぶ「人工芝」の誤変換" }] },
  "public-facility": { values: [{ column: "利用可能曜日", from: "人口芝", to: "人工芝", count: 1, why: "「天然芝」と並ぶ「人工芝」の誤変換" }] },
  "homevisitmassage": { values: [{ column: "業務の種類", from: "はり、きゅうきゅう", to: "はり、きゅう", count: 1, why: "「きゅう」の重複" }] },
};

/** 対応表を当てる。加工内容に足す文を返す（対象がなければ null） */
export function applyFixes(id: string, columns: Column[], records: Rec[]): string | null {
  const fx = FIXES[id];
  if (!fx) return null;
  const notes: string[] = [];
  for (const f of fx.columns ?? []) {
    const c = columns.find((x) => x.name === f.from);
    if (!c) throw new Error(`${id}: 直す列「${f.from}」が無い（元データが直った？）`);
    // 「<列名>_注記」「<列名>_西暦」など派生した列と、説明文の中の列名もあわせて直す
    for (const x of columns) {
      const old = x.name;
      if (old !== f.from && !old.startsWith(`${f.from}_`)) { if (x.description) x.description = x.description.split(f.from).join(f.to); continue; }
      x.name = f.to + old.slice(f.from.length);
      if (x.description) x.description = x.description.split(f.from).join(f.to);
      for (const r of records) { r[x.name] = r[old]; delete r[old]; }
    }
    c.description = [c.description, `元の列名は「${f.from}」（${f.why}のため直した）`].filter(Boolean).join("。");
    notes.push(`列名「${f.from}」→「${f.to}」`);
  }
  // 列の順番を保つため、列名を変えたらキーを並べ直す
  if (fx.columns?.length) records.forEach((r, i) => { const o: Rec = {}; for (const c of columns) o[c.name] = r[c.name]; records[i] = o; });
  for (const f of fx.values ?? []) {
    const c = columns.find((x) => x.name === f.column);
    if (!c) throw new Error(`${id}: 列「${f.column}」が無い`);
    const hit = records.filter((r) => typeof r[f.column] === "string" && (r[f.column] as string).includes(f.from));
    if (hit.length !== f.count) throw new Error(`${id}: 「${f.from}」が ${hit.length} 件（対応表は ${f.count} 件）。元データを確認して対応表を直す`);
    for (const r of hit) r[f.column] = (r[f.column] as string).split(f.from).join(f.to);
    c.description = [c.description, `元の表記「${f.from}」を「${f.to}」に直した（${f.why}、${f.count}件）`].filter(Boolean).join("。");
    notes.push(`「${f.column}」の「${f.from}」→「${f.to}」（${f.count}件）`);
  }
  return `誤字を直した: ${notes.join("、")}`;
}
