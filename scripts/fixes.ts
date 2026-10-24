// 元データの「確実な誤字」だけを変換時に直す対応表。
// 直したものは列の description と加工内容（processing）に元の表記を残す。
// 件数（count）が元データと合わなくなったら（元が直った・増えた）変換を止めて見直す。
import type { Rec } from "./lib.ts";
import type { Column } from "../src/types.ts";

type ColumnFix = { from: string; to: string; why: string };
type ValueFix = { column: string; from: string; to: string; count: number; why: string };
/** 緯度・経度が2組あってずれている行で、どちらの組が正しいかを決めた表。name は名前の列の値（完全一致）、pick は 1（緯度・経度）か 2（緯度_2・経度_2） */
type CoordPick = { name: string; pick: 1 | 2; why: string };
type CoordFix = { nameColumn: string; picks: CoordPick[] };
export const FIXES: Record<string, { columns?: ColumnFix[]; values?: ValueFix[]; coords?: CoordFix }> = {
  "river-suishitsu": { columns: [{ from: "メチレンブル一活性物質[MBAS](mg/L)", to: "メチレンブルー活性物質[MBAS](mg/L)", why: "長音が漢字の「一」" }] },
  "tokubetsu-haikibutsu-unpan": { columns: [{ from: "許可番号,", to: "許可番号", why: "末尾に余計なカンマ" }] },
  "cashless-public-list": { columns: [{ from: "施設名,", to: "施設名", why: "末尾に余計なカンマ" }] },
  "ivento-itiran": { values: [{ column: "主なイベント事業名", from: "Sustianable", to: "Sustainable", count: 1, why: "綴りの誤り" }] },
  "wagmap-24": { values: [{ column: "利用可能曜日", from: "人口芝", to: "人工芝", count: 1, why: "「天然芝」と並ぶ「人工芝」の誤変換" }] },
  "public-facility": { values: [{ column: "利用可能曜日", from: "人口芝", to: "人工芝", count: 1, why: "「天然芝」と並ぶ「人工芝」の誤変換" }] },
  "homevisitmassage": { values: [{ column: "業務の種類", from: "はり、きゅうきゅう", to: "はり、きゅう", count: 1, why: "「きゅう」の重複" }] },
  // 2組の緯度・経度（決め方は docs/DATA_ISSUES.md）。出典:
  //   OSM = OpenStreetMap の施設（Nominatim https://nominatim.openstreetmap.org/ の名前検索・逆ジオコーディング、2026-10-24）
  //   GSI = 国土地理院「地理院地図」住所検索 https://msearch.gsi.go.jp/address-search/AddressSearch （住居表示・番地の代表点）
  //   沢渡 = 上高地公式ウェブサイト「沢渡（さわんど）駐車場周辺案内」https://www.kamikochi.or.jp/access/sawando/ （第1=いっぷく平、第4=岩見平）
  //   波田 = 松本市「松本市波田公民館」https://www.city.matsumoto.nagano.jp/site/chiku-info/4248.html （波田支所の1〜3階）
  "wagmap-66": { coords: { nameColumn: "施設名", picks: [
    { name: "松本平広域公園体育館", pick: 2, why: "2組目はOSMの「松本平広域公園体育館」から約17m、1組目は約255m（道路上）" },
    { name: "上高地観光センター\n※冬期は除く", pick: 2, why: "2組目はOSMの「上高地観光センター」から約4m、1組目は約809m（清水橋付近）" },
    { name: "上高地アルペンホテル\n※冬期は除く", pick: 2, why: "2組目はOSMの「上高地アルペンホテル」から約3m、1組目は約123m（隣の上高地西糸屋山荘の位置）" },
    { name: "里山辺公民館", pick: 2, why: "1組目が (0, 0)（値の欠け）。2組目は大字里山辺の中（GSI）" },
    { name: "松本第一高等学校", pick: 2, why: "1組目が (0, 0)（値の欠け）。2組目はOSMの「松本第一高等学校」から約1m、GSIの浅間温泉一丁目4番17号から約47m" },
    { name: "梓川保健センター", pick: 2, why: "1組目が (0, 0)（値の欠け）。2組目はGSIの梓川梓2288番地から約104m" },
    { name: "波田公民館", pick: 2, why: "1組目が (0, 0)（値の欠け）。波田公民館は波田支所の中にあり（波田）、2組目はOSMの「松本市役所波田支所」から約25m" },
  ] } },
  "wagmap-67": { coords: { nameColumn: "施設名", picks: [
    { name: "臨空工業団地体育館", pick: 2, why: "1組目が (0, 0)（値の欠け）。2組目はGSIの和田4010番地から約298m" },
    { name: "沢渡駐車場(第1駐車場)", pick: 2, why: "第1駐車場はいっぷく平駐車場（沢渡）。2組目はOSMの「いっぷく平駐車場」の中、1組目は約11.6km東（島々）" },
    { name: "沢渡駐車場(第4駐車場)", pick: 2, why: "第4駐車場は岩見平駐車場（沢渡）。2組目はOSMの「岩見平駐車場」の中、1組目は約400m西の白骨温泉線上" },
    { name: "横尾山荘", pick: 2, why: "2組目はOSMの「横尾山荘」から約24m、1組目は約7.3km離れている" },
  ] } },
  "wagmap-123": { coords: { nameColumn: "施設名", picks: [
    { name: "デイサービスセンター　ツクイ松本", pick: 2, why: "2組目はGSIの井川城三丁目4番43号から約21m、1組目は約2.3km離れた松本市役所の位置" },
  ] } },
  "wagmap-261": { coords: { nameColumn: "名称", picks: [
    { name: "善五郎の滝", pick: 2, why: "2組目はOSMの「善五郎の滝」から約9m、1組目は約142m（乗鞍岳線の第3駐車場付近）" },
    { name: "中山古墳群（中山14号古墳）", pick: 2, why: "1組目の緯度が「136.1926」で緯度の範囲外（2組目 36.1925… の打ち間違いとみられる。経度はほぼ同じ）" },
    { name: "下今井諏訪神社諏訪社", pick: 2, why: "1組目の緯度 36.459… は池田町（北安曇郡）。所在地の今井2971番地2（GSIの大字今井から約433m）に合うのは2組目の 36.158…（経度はほぼ同じ）" },
  ] } },
};

/** 2組の緯度・経度が 0.0005 度（約50m）超ずれているか。(0, 0) や範囲外の値もずれに含める */
function coordsDiffer(r: Rec): boolean {
  const [a, b, c, d] = [r.緯度, r.経度, r.緯度_2, r.経度_2];
  if (typeof a !== "number" || typeof b !== "number" || typeof c !== "number" || typeof d !== "number") return false;
  return Math.abs(a - c) > 0.0005 || Math.abs(b - d) > 0.0005;
}

/** 2組の距離（m、だいたい）。片方が (0, 0) や範囲外なら null */
function coordsDistance(r: Rec): number | null {
  const [a, b, c, d] = [r.緯度, r.経度, r.緯度_2, r.経度_2] as number[];
  if ([a, c].some((x) => Math.abs(x) < 1 || Math.abs(x) > 90)) return null;
  const rad = Math.PI / 180;
  return Math.round(6371000 * Math.hypot((a - c) * rad, (b - d) * rad * Math.cos(a * rad)));
}

/** ずれている行に「緯度経度_採用」（1 か 2、決められない行は null）と「緯度経度_採用_根拠」を付ける。元の2組はそのまま */
function applyCoordPicks(id: string, fx: CoordFix, columns: Column[], records: Rec[]): string {
  const byName = new Map(fx.picks.map((p) => [p.name, p]));
  const used = new Set<string>();
  let picked = 0;
  let open = 0;
  for (const r of records) {
    const differ = coordsDiffer(r);
    const p = byName.get(String(r[fx.nameColumn]));
    if (p && !differ) throw new Error(`${id}: 「${p.name}」の2組の緯度・経度がずれていない（元データが直った？）`);
    if (p) used.add(p.name);
    const dist = differ ? coordsDistance(r) : null;
    r.緯度経度_採用 = p ? p.pick : null;
    r.緯度経度_採用_根拠 = p ? p.why : differ ? `2組が約${dist}mずれている。どちらが正しいか決める確かな資料が無いので決めていない（2組とも元のまま）` : null;
    if (p) picked++;
    else if (differ) open++;
  }
  const missing = fx.picks.filter((p) => !used.has(p.name));
  if (missing.length) throw new Error(`${id}: 対応表の「${missing.map((p) => p.name).join("」「")}」が見つからない`);
  columns.push(
    { name: "緯度経度_採用", type: "number", description: "緯度・経度が2組あり 0.0005 度（約50m）超ずれている行で、正しいとみられる組（1 = 緯度・経度、2 = 緯度_2・経度_2）。ずれていない行と、決められなかった行は null。元の2組はどちらも消さずに残す", constraints: { enum: [1, 2] } },
    { name: "緯度経度_採用_根拠", type: "string", description: "「緯度経度_採用」の根拠と出典（OpenStreetMap、国土地理院の住所検索、市や観光協会のページ）。決められなかった行は2組の距離。ずれていない行は null" },
  );
  return `緯度・経度の2組が約50m超ずれる${picked + open}行のうち${picked}行に、正しいとみられる組を「緯度経度_採用」で示した（根拠と出典は「緯度経度_採用_根拠」、元の2組はそのまま）${open ? `。残る${open}行は決めていない` : ""}`;
}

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
  const out = notes.length ? [`誤字を直した: ${notes.join("、")}`] : [];
  if (fx.coords) out.push(applyCoordPicks(id, fx.coords, columns, records));
  return out.join("。");
}
