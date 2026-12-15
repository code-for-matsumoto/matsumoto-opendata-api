// データ一覧を作る: LinkData の公式ファイル一覧 + 松本デジタルまっぷ + 手書き分（catalog/manual.json）
// 使い方: npm run catalog             → data/catalog.json を上書き
//         npm run catalog -- <id>...  → 指定した id の項目だけ差し替え・追加（ほかは今の data/catalog.json のまま）
// どちらも並びは同じで、今の data/catalog.json との違い（追加・削除・updatedAt 以外の変更）を表示する
import { existsSync, readFileSync } from "node:fs";
import { get, decodeText, parseLinkData, writeJson } from "./lib.ts";
import { gtfsChildId, gtfsTables } from "./convert.ts";
import type { Dataset, License } from "../src/types.ts";

const CITY_OD = "https://www.city.matsumoto.nagano.jp/soshiki/5/4172.html";
const LD_LIST = "https://linkdata.org/download/rdf1s9163i/link/matsumoto_opendata_list_linkdata.txt";
const WAGMAP = "https://www2.wagmap.jp/matsumoto/OpenData";

export const CC_BY_4: Omit<License, "basis"> = {
  id: "CC-BY-4.0",
  name: "クリエイティブ・コモンズ 表示 4.0 国際",
  url: "https://creativecommons.org/licenses/by/4.0/deed.ja",
  openData: true,
};

const slug = (s: string) => s.replace(/^matsumoto_(\d+_)?/, "").replace(/_matsumoto$/, "").replace(/_/g, "-").toLowerCase();
const shortTitle = (s: string) =>
  s.replace(/^松本市(_|の)/, "").replace(/^(令和|平成)[0-9０-９元]+年(度)?/, "").trim();

// 一覧の「データ概要」が説明文だけでタイトルに使えないもの
const TITLES: Record<string, string> = {
  "iryou-byousho": "医療施設の状況（病床数）",
  "iryou-shisetsu": "医療施設の状況（施設数）",
  "koukou-seitosu": "高等学校概況（生徒数）",
  "koukou-teacher": "高等学校概況（教員数）",
};

async function linkdata(): Promise<Dataset[]> {
  const { body } = await get(LD_LIST);
  const { columns, rows } = parseLinkData(decodeText(body));
  const col = (r: string[], name: string) => r[columns.indexOf(name)] ?? "";
  // シリーズ（年をまたいで続くデータ）ごとにまとめる。ファイル名から年月・年度の部分を除いたものをキーにする
  const series = new Map<string, string[][]>();
  for (const r of rows) {
    const key = col(r, "ファイル名").replace(/_20\d{4}$/, "").replace(/^[HR]\d+_/, "");
    series.set(key, [...(series.get(key) ?? []), r]);
  }
  const out: Dataset[] = [];
  for (const [key, rs] of series) {
    // 最新年のファイルだけ残す（月次は最新の年の全月、年度別ファイルは最新年度の1ファイル）
    const ym = (r: string[]) => col(r, "ファイル名").match(/_(20\d{2})(\d{2})$/);
    let latest = rs;
    let period: string | null = null;
    if (ym(rs[0])) {
      const year = Math.max(...rs.map((r) => Number(ym(r)![1])));
      latest = rs.filter((r) => Number(ym(r)![1]) === year).sort((a, b) => ym(a)![2].localeCompare(ym(b)![2]));
      period = `${year}年${Number(ym(latest[0])![2])}〜${Number(ym(latest.at(-1)!)![2])}月（各月1日現在）`;
    } else if (/^[HR]\d+_/.test(col(rs[0], "ファイル名"))) {
      latest = [rs.at(-1)!];
      period = col(latest[0], "データ概要").match(/(平成|令和)\d+年度/)?.[0] ?? null;
    }
    const last = latest.at(-1)!;
    const work = col(last, "URL").replace(/^http:/, "https:").replace("//ja.linkdata.org", "//linkdata.org");
    const workId = work.split("/").pop()!;
    const multi = rows.filter((r) => col(r, "URL") === col(last, "URL")).map((r) => col(r, "ファイル名").replace(/_20\d{4}$/, "").replace(/^[HR]\d+_/, "")).filter((v, i, a) => a.indexOf(v) === i).length > 1 && !ym(last);
    const declared = [...new Set(latest.map((r) => col(r, "ライセンス")))].join("/");
    const asOf = col(last, "データ概要").match(/^(.+)の(.+時点)データ$/);
    if (asOf) period = asOf[2];
    out.push({
      id: slug(key),
      title: TITLES[slug(key)] ?? (multi ? shortTitle(asOf?.[1] ?? col(last, "データ概要")) : shortTitle(col(last, "データ名称"))),
      category: col(last, "分類"),
      publisher: col(last, "データ提供所属"),
      source: "linkdata",
      sourcePageUrl: work,
      files: latest.map((r) => ({ url: `https://linkdata.org/download/${workId}/link/${col(r, "ファイル名")}.txt`, format: "TSV(LinkData)", label: col(r, "ファイル名") })),
      format: "TSV / Excel / RDF（LinkData）",
      license: {
        ...CC_BY_4,
        basis: `松本市オープンデータサイト（${CITY_OD}）に「公開しているデータについてはCC-BY4.0の下に提供」と記載。LinkDataの一覧上のライセンス欄は「${declared}」`,
      },
      latestPeriod: period ?? (col(last, "データ概要").match(/(平成|令和)\d+年度?(から|～)(令和|平成)\d+年度?/)?.[0] ?? null),
      updatedAt: col(last, "最終更新日") || col(last, "登録日") || null,
      description: col(last, "データ概要") || null,
      notes: declared.includes("PD") ? ["LinkData一覧ではPD表記"] : [],
      converter: "linkdata",
    });
  }
  return out;
}

async function wagmap(): Promise<Dataset[]> {
  const layers: { lid: string; mids: string; name: string; date: string; files: string[] }[] = [];
  for (let p = 1; p < 20; p++) {
    const html = decodeText((await get(`${WAGMAP}?mids=&pno=${p}`)).body);
    const trs = [...html.matchAll(/<tr class="tr-[^"]*" data-layerid="(\d+)">([\s\S]*?)<\/tr>/g)];
    const fresh = trs.filter(([, lid]) => !layers.some((l) => l.lid === lid));
    if (!fresh.length) break;
    for (const [, lid, tr] of fresh) {
      const tds = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
      layers.push({ lid, mids: tr.match(/mids=(\d+)/)?.[1] ?? "", name: tds[0], date: tds[2], files: [...tr.matchAll(/data-downloadpath="([^"]+)"/g)].map((m) => m[1]) });
    }
  }
  // LinkData にある「松本デジタルまっぷ掲載中のオープンデータ一覧」から担当課を引く
  const { columns, rows } = parseLinkData(decodeText((await get("https://linkdata.org/download/rdf1s9163i/link/matsumoto_opendata_list_matsumoto_city_digital_map.txt")).body));
  const dept = new Map(rows.map((r) => [r[columns.indexOf("ファイル名")].replace("opendata_", ""), r[columns.indexOf("データ提供所属")]]));
  const license: License = { ...CC_BY_4, basis: `松本デジタルまっぷの各データ詳細にCC BYのアイコン、同サイトの利用規約（平成30年10月1日策定の松本市オープンデータ利用規約）でCC BY 4.0に従った出典記載を求めている。松本市オープンデータサイト（${CITY_OD}）にもCC-BY4.0と記載` };
  const ds = (l: (typeof layers)[0]): Dataset => ({
    id: `wagmap-${l.lid}`,
    title: l.name,
    category: "地図データ（松本デジタルまっぷ）",
    publisher: (dept.get(l.lid) ?? "DX推進本部").replace("保険総務課", "保健総務課"),
    source: "wagmap",
    sourcePageUrl: `https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=${l.lid}&mids=${l.mids}`,
    files: l.files.map((u) => ({ url: u, format: u.split(".").pop()!.toUpperCase() })),
    format: l.files.map((u) => u.split(".").pop()!.toUpperCase().replace("ZIP", "Shapefile")).join(" / "),
    license,
    latestPeriod: null,
    updatedAt: l.date.replace(/\//g, "-") || null,
    description: null,
    notes: [],
    converter: "wagmap-csv",
  });
  // バス路線（map_8）は1路線1レイヤーで数が多く、名称と説明の食い違いもあるので1データセットにまとめる
  const bus = layers.filter((l) => l.files.some((f) => f.includes("/map_8/")) && l.name !== "バス停留所");
  const out = layers.filter((l) => !bus.includes(l)).map(ds);
  out.push({
    ...ds(bus[0]),
    id: "wagmap-bus-routes",
    title: `バス路線（${bus.length}レイヤー統合）`,
    sourcePageUrl: `${WAGMAP}?mids=8&pno=1`,
    files: bus.flatMap((l) => l.files.filter((f) => f.endsWith(".csv")).map((u) => ({ url: u, format: "CSV", label: l.name }))),
    format: "CSV / Shapefile / KML",
    notes: ["バス路線の各レイヤーを1つに統合。路線名は各行の「バス系統」「分類」列を参照（一覧上のデータ名と説明が食い違うレイヤーがあるため）"],
    converter: "wagmap-csv",
  });
  return out;
}

// 個人名を含むなど、利用者に知らせておくこと（配信するかの判断は AGENTS.md「ライセンスのルール」）
const CAUTION: Record<string, string> = {
  homevisitmassage: "個人の氏名と開業年月日を含む",
  "shimin-katsudo-dantai": "代表者の個人名を含む。番号453は住所欄に代表者以外の個人名と役割（副会長・事務局）を含む（市の表記のまま）",
};

// GTFS-JP のテーブル名（日本語）。GTFS-JP の仕様書の名称
const GTFS_TABLE_NAMES: Record<string, string> = {
  agency: "事業者情報", agency_jp: "事業者追加情報", stops: "停留所・標柱情報", routes: "経路情報", routes_jp: "経路追加情報", trips: "便情報", office_jp: "営業所情報",
  pattern_jp: "パターン情報", stop_times: "通過時刻情報", calendar: "運行区分情報", calendar_dates: "運行日情報", fare_attributes: "運賃属性情報",
  fare_rules: "運賃定義情報", shapes: "描画情報", frequencies: "運行間隔情報", transfers: "乗換情報", feed_info: "提供情報", translations: "翻訳情報",
};

/** GTFS の zip を1テーブル1データセットに展開する（親はテーブルの一覧） */
async function gtfsChildren(d: Dataset): Promise<Dataset[]> {
  const { body } = await get(d.files[0].url);
  return [...gtfsTables(body)].map(([table, rows]) => ({
    ...d,
    id: gtfsChildId(d.id, table),
    title: `${d.title}：${GTFS_TABLE_NAMES[table] ?? table}（${table}）`,
    files: [{ ...d.files[0], label: table }],
    description: `GTFS-JP の ${table}.txt（${rows.length - 1}行）。親データセット ${d.id} の一部`,
    notes: [],
  }));
}

const path = new URL("../data/catalog.json", import.meta.url).pathname;
const prev = existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as Dataset[]) : [];
const prevById = new Map(prev.map((d) => [d.id, d]));
const strip = ({ updatedAt: _, ...d }: Dataset) => JSON.stringify(d);

const manual = JSON.parse(readFileSync(new URL("../catalog/manual.json", import.meta.url), "utf8")) as Dataset[];
const manualAll = (await Promise.all(manual.map(async (d) => (d.converter === "gtfs" ? [d, ...(await gtfsChildren(d))] : [d])))).flat();
const all = [...(await linkdata()), ...(await wagmap()), ...manualAll].map((d) => {
  const c = CAUTION[d.id] ? { ...d, notes: [...d.notes, CAUTION[d.id]] } : d;
  // デジタルまっぷの日付は毎晩の書き出し直しの日で、データの更新日ではない。ほかが変わらなければ前の値を残す
  const p = prevById.get(c.id);
  return c.source === "wagmap" && p && strip(c) === strip(p) ? { ...c, updatedAt: p.updatedAt } : c;
});
const dup = all.map((d) => d.id).filter((id, i, a) => a.indexOf(id) !== i);
if (dup.length) throw new Error(`id重複: ${dup}`);
const allById = new Map(all.map((d) => [d.id, d]));
console.log(`追加: ${all.filter((d) => !prevById.has(d.id)).map((d) => d.id).join(", ") || "なし"}`);
console.log(`削除: ${prev.filter((d) => !allById.has(d.id)).map((d) => d.id).join(", ") || "なし"}`);
console.log(`変更（updatedAt 以外）: ${all.filter((d) => prevById.has(d.id) && strip(d) !== strip(prevById.get(d.id)!)).map((d) => d.id).join(", ") || "なし"}`);

const only = process.argv.slice(2);
const unknown = only.filter((id) => !allById.has(id));
if (unknown.length) throw new Error(`新しい一覧に無い id: ${unknown.join(", ")}`);
// id を指定したときも並びは全件のときと同じにする（新しい id を末尾に足すと、次に全件で作ったときに位置が動く）
const out = only.length
  ? [
      ...all.filter((d) => only.includes(d.id) || prevById.has(d.id)).map((d) => (only.includes(d.id) ? d : prevById.get(d.id)!)),
      ...prev.filter((d) => !allById.has(d.id)),
    ]
  : all;
writeJson(path, out);
console.log(`datasets: ${out.length} (openData ${out.filter((d) => d.license.openData).length})${only.length ? `（${only.length}件だけ更新）` : ""}`);
