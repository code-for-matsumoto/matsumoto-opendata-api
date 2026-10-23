// 配信中のデータを元ファイルと照合する（データは書き換えない）。手順と判断は docs/DATA_CHECK.md
// 使い方: npm run check            → 全件。結果を docs/checks/<今日>.md にも書く
//         npm run check -- <id>...  → 指定したものだけ（標準出力のみ）
// 終了コード: NG が1件でもあれば 1
// 環境変数 CHECK_NG_FILE を指定すると、NG の id を1行1件でそのファイルに書く（GitHub Actions でデータ更新の PR を作るため）
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { build, isTarget } from "./convert.ts";
import { describeColumns } from "./columns.ts";
import { today } from "./lib.ts";
import type { Dataset, Rec, RecordsFile } from "../src/types.ts";

type Level = "OK" | "注意" | "NG";
type Result = { id: string; level: Level; findings: { level: Level; msg: string }[]; touched?: boolean };

const root = new URL("../", import.meta.url);
const read = <T>(p: string) => JSON.parse(readFileSync(new URL(p, root), "utf8")) as T;
const catalog = read<Dataset[]>("data/catalog.json");
const index = read<Record<string, Omit<RecordsFile, "records"> & { total: number }>>("data/records-index.json");
const recordFiles = readdirSync(new URL("data/records/", root)).filter((n) => n.endsWith(".json")).map((n) => n.slice(0, -5));

const only = process.argv.slice(2);
const unknown = only.filter((id) => !catalog.some((d) => d.id === id));
if (unknown.length) throw new Error(`catalog に無い id: ${unknown.join(", ")}`);
const targets = catalog.filter((d) => isTarget(d) && (!only.length || only.includes(d.id)));
const SHOW = 3; // 差分の例を何件まで出すか
const j = (v: unknown) => JSON.stringify(v);

/** 並び順を無視して、片方にだけある行を数える */
function rowDiff(a: Rec[], b: Rec[]) {
  const count = new Map<string, number>();
  for (const r of a) count.set(j(r), (count.get(j(r)) ?? 0) + 1);
  const added: string[] = [];
  for (const r of b) {
    const k = j(r), n = count.get(k) ?? 0;
    if (n > 0) count.set(k, n - 1);
    else added.push(k);
  }
  const removed = [...count].flatMap(([k, n]) => Array(n).fill(k) as string[]);
  return { added, removed };
}

async function check(d: Dataset): Promise<Result> {
  const f: Result["findings"] = [];
  const ng = (msg: string) => f.push({ level: "NG", msg });

  // 出典・ライセンス表記に使う項目（src/index.ts の attribution）
  const missing = (["title", "publisher", "sourcePageUrl"] as const).filter((k) => !d[k]);
  if (!/^https?:\/\//.test(d.sourcePageUrl ?? "")) missing.push("sourcePageUrl");
  for (const k of ["id", "name", "url", "basis"] as const) if (!d.license[k]) missing.push(`license.${k}` as never);
  if (missing.length) ng(`カタログの出典・ライセンス項目が空: ${[...new Set(missing)].join(", ")}`);

  // 手元のファイル
  const path = new URL(`data/records/${d.id}.json`, root);
  if (!existsSync(path)) {
    ng("配信対象なのに data/records/<id>.json が無い（npm run data -- <id>）");
    return done(d.id, f);
  }
  const cur = read<RecordsFile>(`data/records/${d.id}.json`);
  const idx = index[d.id];
  if (!idx) ng("records-index.json に無い（npm run data で作り直す）");
  else {
    const { records, ...head } = cur;
    const { total, ...ihead } = idx;
    if (total !== records.length || j(ihead) !== j({ ...head, columns: describeColumns(cur, d) })) ng("records-index.json がレコードファイル・列の説明と食い違う（npm run index で作り直す）");
  }

  // 元ファイルを取り直して同じ変換をかける
  let fresh: RecordsFile;
  try {
    fresh = await build(d);
  } catch (e) {
    ng(`元ファイルの取得・変換に失敗: ${(e as Error).message}`);
    return done(d.id, f);
  }

  const urls = (r: RecordsFile) => r.sourceFiles.map((s) => s.url);
  if (j(urls(cur)) !== j(urls(fresh))) ng(`元ファイルの一覧がカタログと違う（記録 ${cur.sourceFiles.length} / カタログ ${fresh.sourceFiles.length}ファイル）`);
  const lm = cur.sourceFiles
    .map((s, i) => ({ url: s.url, was: s.lastModified, now: fresh.sourceFiles[i]?.lastModified ?? null }))
    .filter((x) => x.was !== x.now);
  // 更新の兆し。内容が同じなら件数だけ数える（デジタルまっぷは毎日書き出し直され、Last-Modified と更新日だけ変わる）
  const updMsgs = lm.slice(0, SHOW).map((x) => `Last-Modified が変わった: ${x.url.split("/").pop()} ${x.was ?? "なし"} → ${x.now ?? "なし"}`);
  if (lm.length > SHOW) updMsgs.push(`ほか ${lm.length - SHOW} ファイルも Last-Modified が変わった`);
  if (d.updatedAt && d.updatedAt > cur.retrievedAt) updMsgs.push(`カタログの更新日 ${d.updatedAt} が取得日 ${cur.retrievedAt} より新しい`);

  if (cur.records.length !== fresh.records.length) ng(`件数: 記録 ${cur.records.length} → 元データ ${fresh.records.length}`);
  const cols = (r: RecordsFile) => r.columns.map((c) => `${c.name}:${c.type}`);
  if (j(cols(cur)) !== j(cols(fresh))) ng(`列名・型: 記録 [${cols(cur).join(", ")}] → 元データ [${cols(fresh).join(", ")}]`);
  else if (j(cur.columns) !== j(fresh.columns)) ng("列の説明・単位が変換スクリプトと違う");
  if (cur.processing !== fresh.processing) ng(`加工内容の文言: 「${cur.processing}」→「${fresh.processing}」`);

  const { added, removed } = rowDiff(cur.records, fresh.records);
  if (added.length || removed.length) {
    ng(`レコード内容: 元データにだけある行 ${added.length}件 / 記録にだけある行 ${removed.length}件`);
    for (const r of removed.slice(0, SHOW)) f.push({ level: "NG", msg: `  - 記録のみ: ${r}` });
    for (const r of added.slice(0, SHOW)) f.push({ level: "NG", msg: `  + 元データのみ: ${r}` });
  } else if (j(cur.records) !== j(fresh.records)) ng("レコード内容は同じだが並び順が違う");
  if (f.some((x) => x.level === "NG")) for (const msg of updMsgs) f.push({ level: "注意", msg });
  return { ...done(d.id, f), touched: updMsgs.length > 0 };
}

function done(id: string, findings: Result["findings"]): Result {
  const level: Level = findings.some((x) => x.level === "NG") ? "NG" : findings.length ? "注意" : "OK";
  return { id, level, findings };
}

const started = new Date();
const results: Result[] = [];
for (const d of targets) {
  const r = await check(d);
  results.push(r);
  console.log(`${r.level.padEnd(r.level === "注意" ? 3 : 4)} ${d.id}`);
  for (const x of r.findings) console.log(`       ${x.msg}`);
}

// 配信対象でないのにレコードファイルがある（全件のときだけ見る）
if (!only.length) {
  for (const id of recordFiles.filter((id) => !targets.some((d) => d.id === id))) {
    results.push(done(id, [{ level: "NG", msg: "配信対象でない（openData でない・converter が無い・catalog に無い）のに data/records にある" }]));
    console.log(`NG   ${id}: 配信対象でないのにレコードファイルがある`);
  }
}

const n = (l: Level) => results.filter((r) => r.level === l).length;
const summary = `${results.length}件: OK ${n("OK")} / 注意 ${n("注意")} / NG ${n("NG")}`;
const touched = results.filter((r) => r.level === "OK" && r.touched).map((r) => r.id);
const touchedLine = `元ファイルの Last-Modified かカタログの更新日は新しいが、内容は記録と同じ: ${touched.length}件${touched.length ? `（${touched.join(", ")}）` : ""}`;
console.log(summary);
console.log(touchedLine);
if (n("NG")) process.exitCode = 1;
if (process.env.CHECK_NG_FILE) writeFileSync(process.env.CHECK_NG_FILE, results.filter((r) => r.level === "NG").map((r) => `${r.id}\n`).join(""));

if (!only.length) {
  const time = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo", dateStyle: "short", timeStyle: "short" }).format(started);
  const md = [
    `# データチェック ${today()}`,
    "",
    `- 実行: ${time} JST、\`npm run check\`（手順は [DATA_CHECK.md](../DATA_CHECK.md)）`,
    `- 結果: ${summary}`,
    "- 判断・対応: （ここに書く。例: NG の原因が元データ更新か変換バグか、出した PR）",
    "",
    "## NG・注意",
    "",
    ...(results.some((r) => r.level !== "OK")
      ? results.filter((r) => r.level !== "OK").flatMap((r) => [`### ${r.level} \`${r.id}\``, "", ...r.findings.map((x) => `- ${x.msg.trim().replace(/\|/g, "\\|")}`), ""])
      : ["なし", ""]),
    "## OK",
    "",
    results.filter((r) => r.level === "OK").map((r) => `\`${r.id}\``).join(" ") || "なし",
    "",
    touchedLine,
    "",
  ].join("\n");
  const out = new URL(`docs/checks/${today()}.md`, root);
  mkdirSync(new URL("docs/checks/", root), { recursive: true });
  writeFileSync(out, md);
  console.log(`記録: docs/checks/${today()}.md`);
}
