// 元データの「確実な誤字」だけを変換時に直す対応表。
// 直したものは列の description と加工内容（processing）に元の表記を残す。
// 件数（count）が元データと合わなくなったら（元が直った・増えた）変換を止めて見直す。
import type { Rec } from "./lib.ts";
import type { Column } from "../src/types.ts";

/** note は description に足す補足（出典・値の意味など） */
type ColumnFix = { from: string; to: string; why: string; note?: string };
type ValueFix = { column: string; from: string; to: string; count: number; why: string };
/** 緯度・経度が2組あってずれている行で、どちらの組が正しいかを決めた表。name は名前の列の値（完全一致）、pick は 1（緯度・経度）か 2（緯度_2・経度_2） */
type CoordPick = { name: string; pick: 1 | 2; why: string };
type CoordFix = { nameColumn: string; picks: CoordPick[] };
/** 「18名」のような単位付きの値を数値にする列。patterns の1つ目の () が数値、words は決まった語の値（「無料」→ 0 など）。どれにも合わない文字列は null にする。元の表記は「<列名>_注記」に残す。count は数値になる件数（0 を含む） */
type UnitFix = { column: string; unit: string; patterns: RegExp[]; words?: Record<string, number>; example: string; count: number; nulls: number; why: string };
/** 先頭の0が落ちた番号に0を補う（値は完全一致で置き換え、元の値は残さない）。count は値ごとの件数 */
type PadFix = { column: string; values: { from: string; count: number }[]; why: string };
export const FIXES: Record<string, { columns?: ColumnFix[]; values?: ValueFix[]; coords?: CoordFix; units?: UnitFix[]; pads?: PadFix[] }> = {
  "river-suishitsu": { columns: [{ from: "メチレンブル一活性物質[MBAS](mg/L)", to: "メチレンブルー活性物質[MBAS](mg/L)", why: "長音が漢字の「一」" }] },
  // 2つ目の「積替え保管あり　許可品目の限定あり」は「積替え保管なし許可品目(…)」の列のすぐ後ろにある。同じ市の産業廃棄物収集運搬業（haikibutsu-unpan、
  // https://linkdata.org/work/rdf1s9890i ）では同じ位置が「積替え保管なし　許可品目の限定あり」。値（0/1）は変えない
  "tokubetsu-haikibutsu-unpan": { columns: [
    { from: "許可番号,", to: "許可番号", why: "末尾に余計なカンマ" },
    { from: "積替え保管あり　許可品目の限定あり_2", to: "積替え保管なし　許可品目の限定あり", why: "元ファイルでは「積替え保管あり　許可品目の限定あり」が2回あり（APIでは2つ目に _2 を付けていた）、2つ目は「積替え保管なし」の品目の列の後ろにあって、同じ市の産業廃棄物収集運搬業（haikibutsu-unpan）では同じ位置が「積替え保管なし　許可品目の限定あり」であること" },
  ] },
  // 市の統計書「J 農林水産業」1009 地区別農地転用の状況 https://www.city.matsumoto.nagano.jp/uploaded/attachment/22419.pdf
  // （https://www.city.matsumoto.nagano.jp/soshiki/5/6009.html ）の見出しは …道路敷地（件数・面積）、その他の敷設用地（件数・面積）。
  // 平成30年の本庁管内（2・747・17・12,546）、島内（2・118・3・11,382）などが元ファイルの値と一致
  "nouchi-tenyo": { columns: [
    { from: "道路敷地面積(㎡)_2", to: "その他の敷設用地件数", why: "元ファイルでは「道路敷地面積(㎡)」が3回あり（APIでは _2 _3）、市の統計書（1009 地区別農地転用の状況）ではこの位置が「その他の敷設用地」の件数であること" },
    { from: "道路敷地面積(㎡)_3", to: "その他の敷設用地面積(㎡)", why: "元ファイルでは「道路敷地面積(㎡)」が3回あり（APIでは _2 _3）、市の統計書（1009 地区別農地転用の状況）ではこの位置が「その他の敷設用地」の面積であること" },
  ] },
  // 許可番号の10桁の値: 平成12年度までの都道府県の許可番号は10桁（都道府県番号2桁、長野県=20）で、11桁の様式では都道府県番号が3桁（長野県=020）。
  //   環境省「産業廃棄物処理業者及び特別管理産業廃棄物処理業者に係る許可番号取扱要領について」（平成12年3月17日 衛環21号）https://www.env.go.jp/hourei/11/000164.html
  //   環境省「産業廃棄物処理業者及び特別管理産業廃棄物処理業者に係る許可番号等取扱要領について（通知）」（令和3年1月29日）https://www.env.go.jp/content/900479564.pdf
  //     （許可番号は11桁、1〜3桁目が都道府県市番号で別紙1の長野県は「020」、4桁目が業の種類。この4件の4桁目は収集運搬が1、処分が4・2で業の種類と合う）
  //   産廃情報ネット（さんぱいくん）許可業者検索 https://www2.sanpainet.or.jp/sanpai/search.php/ に「10桁の許可番号の場合、先頭に0を付けて11桁としてください」とある（2026-10-24 11:40 JST ごろ閲覧）
  // オーナーの判断で元の10桁は残さない
  "haikibutsu-unpan": { pads: [
    { column: "許可番号", values: [{ from: "2014184281", count: 1 }], why: "長野県の許可番号（020…）の先頭の0が数値化で落ちた10桁の値" },
  ] },
  "haikibutsu-shobun": { pads: [
    { column: "許可番号", values: [{ from: "2043039520", count: 1 }, { from: "2024143821", count: 6 }, { from: "2024033844", count: 2 }], why: "長野県の許可番号（020…）の先頭の0が数値化で落ちた10桁の値" },
  ] },
  "cashless-public-list": { columns: [{ from: "施設名,", to: "施設名", why: "末尾に余計なカンマ" }] },
  "ivento-itiran": { values: [{ column: "主なイベント事業名", from: "Sustianable", to: "Sustainable", count: 1, why: "綴りの誤り" }] },
  // 料金_基本: 「310円」などを数値（円）にし、「無料」は 0（オーナーの判断）。「未定」は null。
  // 料金_詳細（「大人310円、小中学生無料」など、区分ごとに複数の料金を書いた文）は1つの数にできないので文字列のまま
  "wagmap-24": { values: [{ column: "利用可能曜日", from: "人口芝", to: "人工芝", count: 1, why: "「天然芝」と並ぶ「人工芝」の誤変換" }], units: [
    { column: "料金_基本", unit: "円", patterns: [/^(\d+)円?$/], words: { 無料: 0 }, example: "310円", count: 14, nulls: 1, why: "「310円」「無料」のように単位や語の値が混ざり、列が文字列だった" },
  ] },
  "wagmap-33": { units: [
    { column: "料金_基本", unit: "円", patterns: [/^(\d+)円?$/], words: { 無料: 0 }, example: "310円", count: 14, nulls: 1, why: "「310円」「無料」のように単位や語の値が混ざり、列が文字列だった" },
  ] },
  "public-facility": { values: [{ column: "利用可能曜日", from: "人口芝", to: "人工芝", count: 1, why: "「天然芝」と並ぶ「人工芝」の誤変換" }], units: [
    { column: "料金_基本", unit: "円", patterns: [/^(\d+)円?$/], words: { 無料: 0 }, example: "310円", count: 21, nulls: 0, why: "「310円」「無料」のように単位や語の値が混ざり、列が文字列だった" },
  ] },
  "homevisitmassage": { values: [{ column: "業務の種類", from: "はり、きゅうきゅう", to: "はり、きゅう", count: 1, why: "「きゅう」の重複" }] },
  // 2組の緯度・経度（決め方は docs/DATA_ISSUES.md）。出典:
  //   OSM = OpenStreetMap の施設（Nominatim https://nominatim.openstreetmap.org/ の名前検索・逆ジオコーディング、2026-10-24）
  //   GSI = 国土地理院「地理院地図」住所検索 https://msearch.gsi.go.jp/address-search/AddressSearch （住居表示・番地の代表点）
  //   沢渡 = 上高地公式ウェブサイト「沢渡（さわんど）駐車場周辺案内」https://www.kamikochi.or.jp/access/sawando/ （第1=いっぷく平、第4=岩見平）
  //   波田 = 松本市「松本市波田公民館」https://www.city.matsumoto.nagano.jp/site/chiku-info/4248.html （波田支所の1〜3階）
  // 列名の切れ（Shapefile の列名の長さ制限）: 市の「松本市の避難場所　一覧表」https://www.city.matsumoto.nagano.jp/uploaded/attachment/125155.pdf
  // （旧版 https://www.city.matsumoto.nagano.jp/uploaded/attachment/10374.pdf ）の見出しは「要援護者優先」「想定収容人数」
  // wagmap-66「想定収容人」は見出しの付け違い: 値（○122・×3・-34）が旧版（令和3年5月10日現在）の「洪水（100年に1度）」の列と、
  //   名前が一致した154施設すべてで同じ。ほかの列とは合わず、一覧表の想定収容人数の列はどれも数字。「-」は四賀・安曇・奈川の施設だけで、凡例に意味が無い
  // wagmap-67「崖崩れ_土」: 災害対策基本法 第49条の4 https://laws.e-gov.go.jp/law/336AC0000000223 と同法施行令 第20条の4第2号
  //   https://laws.e-gov.go.jp/law/337CO0000000288 の災害の種類「崖崩れ、土石流及び地滑り」。値は現行の一覧表（125155.pdf）の同じ列と合う。
  //   Shapefile の列名の長さ制限（Shift_JIS で10バイト）で「崖崩れ、土」で切れ、「、」が「_」になったとみられる（原因は推測）
  "wagmap-66": { columns: [
    { from: "要援護者優", to: "要援護者優先", why: "列名が途中で切れている（市の「松本市の避難場所　一覧表」の見出しは「要援護者優先」）" },
    { from: "想定収容人", to: "洪水（100年に1度）", why: "見出しの付け違い（中身は洪水（100年に1度）のときの避難場所としての可否の印）",
      note: "根拠: 値（○122件・×3件・-34件）が市の「松本市の避難場所　一覧表」旧版（令和3年5月10日現在）https://www.city.matsumoto.nagano.jp/uploaded/attachment/10374.pdf の「洪水（100年に1度）」の列と、施設名が一致した154施設のすべてで同じ。ほかの列とは合わず、一覧表の想定収容人数の列はどれも数字。「-」は四賀・安曇・奈川の施設だけにあり、意味は一覧表の凡例に無い" },
  ], coords: { nameColumn: "施設名", picks: [
    { name: "松本平広域公園体育館", pick: 2, why: "2組目はOSMの「松本平広域公園体育館」から約17m、1組目は約255m（道路上）" },
    { name: "上高地観光センター\n※冬期は除く", pick: 2, why: "2組目はOSMの「上高地観光センター」から約4m、1組目は約809m（清水橋付近）" },
    { name: "上高地アルペンホテル\n※冬期は除く", pick: 2, why: "2組目はOSMの「上高地アルペンホテル」から約3m、1組目は約123m（隣の上高地西糸屋山荘の位置）" },
    { name: "里山辺公民館", pick: 2, why: "1組目が (0, 0)（値の欠け）。2組目は大字里山辺の中（GSI）" },
    { name: "松本第一高等学校", pick: 2, why: "1組目が (0, 0)（値の欠け）。2組目はOSMの「松本第一高等学校」から約1m、GSIの浅間温泉一丁目4番17号から約47m" },
    { name: "梓川保健センター", pick: 2, why: "1組目が (0, 0)（値の欠け）。2組目はGSIの梓川梓2288番地から約104m" },
    { name: "波田公民館", pick: 2, why: "1組目が (0, 0)（値の欠け）。波田公民館は波田支所の中にあり（波田）、2組目はOSMの「松本市役所波田支所」から約25m" },
  ] } },
  "wagmap-67": { columns: [
    { from: "想定収容人", to: "想定収容人数", why: "列名が途中で切れている（市の「松本市の避難場所　一覧表」の見出しは「想定収容人数」で、値も同じ人数。例: 駅前記念公園 1,820、松本城公園 14,540）" },
    { from: "崖崩れ_土", to: "崖崩れ・土石流・地滑り", why: "列名の途中での切れ（Shapefile の列名の長さ制限（Shift_JIS で10バイト）で「崖崩れ、土」で切れ、「、」が「_」になったとみられる）",
      note: "根拠: 災害対策基本法 第49条の4 https://laws.e-gov.go.jp/law/336AC0000000223 と同法施行令 第20条の4第2号 https://laws.e-gov.go.jp/law/337CO0000000288 の災害の種類「崖崩れ、土石流及び地滑り」。値（○41件・×16件・※1件）は市の「松本市の避難場所　一覧表」https://www.city.matsumoto.nagano.jp/uploaded/attachment/125155.pdf の同じ列と合う" },
  ], coords: { nameColumn: "施設名", picks: [
    { name: "臨空工業団地体育館", pick: 2, why: "1組目が (0, 0)（値の欠け）。2組目はGSIの和田4010番地から約298m" },
    { name: "沢渡駐車場(第1駐車場)", pick: 2, why: "第1駐車場はいっぷく平駐車場（沢渡）。2組目はOSMの「いっぷく平駐車場」の中、1組目は約11.6km東（島々）" },
    { name: "沢渡駐車場(第4駐車場)", pick: 2, why: "第4駐車場は岩見平駐車場（沢渡）。2組目はOSMの「岩見平駐車場」の中、1組目は約400m西の白骨温泉線上" },
    { name: "横尾山荘", pick: 2, why: "2組目はOSMの「横尾山荘」から約24m、1組目は約7.3km離れている" },
  ] } },
  // 町会名の字の違い: 市の「松本市地区別町会一覧（令和５年４月１日現在）」https://www.city.matsumoto.nagano.jp/uploaded/attachment/70201.pdf と
  // 「お住まいの地区名を知りたい場合」https://www.city.matsumoto.nagano.jp/site/chiku-info/57661.html の表記に合わせる（地区名を前に付けない短い形はこの表のまま）。
  // 寺家は「神林地区」https://www.city.matsumoto.nagano.jp/site/chiku-info/50806.html 、大仏・一の海は「入山辺地区地域づくりセンターからのお知らせ」
  // https://www.city.matsumoto.nagano.jp/site/chiku-info/122754.html にも同じ表記。「同心口張町」は町会一覧では「同心口張」だが、
  // 避難所の一覧や町会一覧のふりがな（どうしんこうばりちょう）では「町」付きもあり決められないので直さない
  "gomi-shushu-nittei": { values: [
    { column: "町会名", from: "東源地", to: "東源池", count: 1, why: "市の町会一覧の表記（ひがしげんち。源池小学校と同じ字）" },
    { column: "町会名", from: "梅が枝町", to: "梅ヶ枝町", count: 1, why: "市の町会一覧の表記" },
    { column: "町会名", from: "寺屋", to: "寺家", count: 1, why: "市の町会一覧（神林寺家、かんばやしじけ）と神林地区のページの表記" },
    { column: "町会名", from: "竹淵", to: "竹渕", count: 1, why: "市の町会一覧の表記（寿竹渕）" },
    { column: "町会名", from: "一ノ海", to: "一の海", count: 1, why: "市の町会一覧（入山辺大仏・一の海）と入山辺地区のページの表記" },
  ] },
  // 定員: 「18名」などを数値（人）にする。「1ユニット9名」は9。「登録29、通い15、宿泊9」（小規模多機能型の3種類の定員）は1つの数にできないので null
  "wagmap-34": { units: [
    { column: "定員", unit: "人", patterns: [/^(\d+)名?$/, /^1ユニット(\d+)名$/], example: "18名", count: 134, nulls: 2, why: "「18名」「1ユニット9名」のように単位や文章付きの値が混ざり、列が文字列だった" },
  ] },
  "wagmap-123": { coords: { nameColumn: "施設名", picks: [
    { name: "デイサービスセンター　ツクイ松本", pick: 2, why: "2組目はGSIの井川城三丁目4番43号から約21m、1組目は約2.3km離れた松本市役所の位置" },
  ] } },
  "wagmap-261": { coords: { nameColumn: "名称", picks: [
    { name: "善五郎の滝", pick: 2, why: "2組目はOSMの「善五郎の滝」から約9m、1組目は約142m（乗鞍岳線の第3駐車場付近）" },
    { name: "中山古墳群（中山14号古墳）", pick: 2, why: "1組目の緯度が「136.1926」で緯度の範囲外（2組目 36.1925… の打ち間違いとみられる。経度はほぼ同じ）" },
    { name: "下今井諏訪神社諏訪社", pick: 2, why: "1組目の緯度 36.459… は池田町（北安曇郡）。所在地の今井2971番地2（GSIの大字今井から約433m）に合うのは2組目の 36.158…（経度はほぼ同じ）" },
  ] } },
};

/** 番号の先頭に0を補う（完全一致の値だけ） */
function applyPad(id: string, f: PadFix, columns: Column[], records: Rec[]): string {
  const c = columns.find((x) => x.name === f.column);
  if (!c) throw new Error(`${id}: 列「${f.column}」が無い`);
  let total = 0;
  for (const { from, count } of f.values) {
    const hit = records.filter((r) => r[f.column] === from);
    if (hit.length !== count) throw new Error(`${id}: 「${f.column}」の「${from}」が ${hit.length} 件（対応表は ${count} 件）。元データを確認して対応表を直す`);
    for (const r of hit) r[f.column] = `0${from}`;
    total += count;
  }
  const ex = f.values[0].from;
  c.description = [c.description, `${f.why}（${total}件、例: ${ex} → 0${ex}）は先頭に0を補って11桁にした。根拠は環境省の許可番号取扱要領（旧様式は都道府県番号2桁の10桁、現行は3桁の11桁で長野県は020）と産廃情報ネットの案内`].filter(Boolean).join("。");
  return `「${f.column}」の10桁の値${total}件に先頭の0を補って11桁にした`;
}

/** 単位付きの値を数値にして、元の表記（数字だけでない値）を「<列名>_注記」に残す */
function applyUnit(id: string, u: UnitFix, columns: Column[], records: Rec[]): string {
  const i = columns.findIndex((c) => c.name === u.column);
  if (i < 0) throw new Error(`${id}: 列「${u.column}」が無い`);
  const note = `${u.column}_注記`;
  let num = 0;
  let nulls = 0;
  for (const r of records) {
    const v = r[u.column];
    const o: Rec = {};
    for (const [k, x] of Object.entries(r)) { o[k] = x; if (k === u.column) o[note] = null; }
    if (typeof v === "string") {
      const m = u.patterns.map((p) => v.match(p)).find(Boolean);
      const w = u.words?.[v];
      o[u.column] = m ? Number(m[1]) : w ?? null;
      if (m || w !== undefined) num++; else nulls++;
      if (!/^\d+$/.test(v)) o[note] = v;
    } else if (typeof v === "number") num++;
    for (const k of Object.keys(r)) delete r[k];
    Object.assign(r, o);
  }
  if (num !== u.count || nulls !== u.nulls) throw new Error(`${id}: 「${u.column}」の数値 ${num} 件・null ${nulls} 件（対応表は ${u.count} 件・${u.nulls} 件）。元データを確認して対応表を直す`);
  const c = columns[i];
  c.type = "number";
  c.unit = u.unit;
  const words = Object.entries(u.words ?? {}).map(([k, x]) => `「${k}」は ${x}`).join("、");
  c.description = [c.description, `単位は${u.unit}。元は文字列（${u.why}）。数値にし${words ? `（${words}）` : ""}、数字だけでない元の表記は「${note}」に残した${nulls ? `。1つの数にできない値（${nulls}件）は null` : ""}`].filter(Boolean).join("。");
  columns.splice(i + 1, 0, { name: note, type: "string", description: `「${u.column}」の元の表記（数字だけの値は null）` });
  return `「${u.column}」の単位付きの値（「${u.example}」など）を数値（${u.unit}）にし${words ? `（${words}）` : ""}、元の表記を「${note}」に残した${nulls ? `（${nulls}件は1つの数にできないので null）` : ""}`;
}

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
    c.description = [c.description, `元の列名は「${f.from}」（${f.why}のため直した）`, f.note].filter(Boolean).join("。");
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
  for (const f of fx.pads ?? []) out.push(applyPad(id, f, columns, records));
  for (const u of fx.units ?? []) out.push(applyUnit(id, u, columns, records));
  if (fx.coords) out.push(applyCoordPicks(id, fx.coords, columns, records));
  return out.join("。");
}
