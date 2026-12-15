# AGENTS.md（このリポジトリで作業する人・エージェント向け）

松本市のオープンデータを JSON API として配信する Cloudflare Workers アプリ（TypeScript + Hono）。
API の使い方・形の約束は [docs/API_DESIGN.md](docs/API_DESIGN.md)（仕様書は [docs/API_SPEC.md](docs/API_SPEC.md)。応答を変えたら例も直す）、整備状況は [docs/PROGRESS.md](docs/PROGRESS.md)。

## 絶対に守ること

- **ブランチ**: `develop` が普段の作業先（既定のブランチ）、`main` が本番。PR は `develop` に出す。**`main` へのマージは本番リリースで、オーナーの承認が要る**（Workers Builds が `main` を `api.code4matsumoto.org` に自動でデプロイする。[docs/DEPLOY.md](docs/DEPLOY.md)）
- **手でデプロイしない**。`wrangler deploy`（`--dry-run` を除く）、Cloudflare のアカウント・ダッシュボード・ドメインの変更は、オーナーの明示的な指示があるまでしない
- **main・develop に直接 push しない・force push しない**。作業はブランチを切り、`develop` への PR を出す（`feat/…`, `data/…`, `fix/…`, `docs/…`）
- **オープンデータとして明示されたものだけ配信する**（下の「ライセンスのルール」）
- 秘密情報・`node_modules`・`.wrangler` などをコミットしない。コミット前に著者名とメールアドレスが公開用か確認する（個人メールを非公開にする場合は GitHub の `noreply` を使う）

## セットアップ

Node.js 22 以上（wrangler の要件）。PDF のデータ（`chiku-chokai-ichiran`・`gomi-shushu-bi`）を取り直す・照合するときだけ Docker も要る。npm は 11 系を推奨（npm 10.9 で `edgesOut` のエラーが出る環境があった）。

```sh
npm ci            # 失敗したら npx -y npm@11 ci
npm test          # vitest（Workers ランタイム上で実ルートを叩く）
npm run typecheck
npm run lint      # oxlint（設定は .oxlintrc.json。型情報を使うルールも動かす）
npm run dev       # wrangler dev → http://localhost:8787
```

`xlsx`（SheetJS）は `vendor/xlsx-<版>.tgz` をコミットして `file:` で参照している。npm レジストリの `xlsx` は 0.18.5 で止まっていて、正式な配布元は SheetJS の CDN（[公式の案内](https://docs.sheetjs.com/docs/getting-started/installation/nodejs/#vendoring)）。CDN の URL を直接指定すると npm 12 では既定で拒否され（`EALLOWREMOTE`）、CDN が落ちるとビルドも止まるため。更新するときは CDN から新しい tgz を取ってきて `vendor/` に置き、古いものを消して `npm i -D file:vendor/xlsx-<版>.tgz` を実行する。

## コマンド

| コマンド | 内容 |
|---|---|
| `npm run catalog [-- <id>...]` | 公開元を取得して `data/catalog.json`（データ一覧）を作り直す。id を指定するとその項目だけ差し替え（デジタルまっぷの `updatedAt` の毎日の揺れを持ち込まない）。どちらも今の一覧との違いを表示 |
| `npm run data [-- <id>...]` | 配信対象のデータを取得・変換して `data/records/<id>.json` と `data/records-index.json` を作る（PDF の変換は `pdftotext` を Docker で動かす。`docker/pdftotext`） |
| `npm run index` | 取得せずに `data/records/` から `data/records-index.json` を作り直す（列の型の判定と説明の付与。`catalog/columns.json` などを変えたとき） |
| `npm run terms` | 列の説明に使う外部の語彙（自治体標準オープンデータセットの項目名英語、GTFS リファレンス）を取得して `catalog/ods-terms.json`・`catalog/gtfs-fields.json` を作り直す |
| `npm run check [-- <id>...]` | 元ファイルを取り直して配信中のデータと照合する（書き換えない）。`CHECK_REPORT=<path>` で結果を Markdown に書く |
| `npm run scan [-- <id>...]` | `data/records` から元データの不備の候補（全件空の列・重複行・指数表記など）を出す |
| `npm run progress` | `docs/PROGRESS.md` の一覧と `data/ATTRIBUTION.md` を作り直す |
| `npm test` / `npm run typecheck` / `npm run lint` / `npm run dev` | 上記。`lint` はエラー（await し忘れた Promise など）があると失敗する。警告は止めない |

データを更新したら `npm run data && npm run progress && npm test` を通してからコミットする。

## 構成

```
catalog/manual.json     LinkData・デジタルまっぷ以外（市サイト、GTFS、PLATEAU 等）を手で書いた一覧
catalog/columns.json    列の説明の手書き分（出典を確かめたものだけ。推測で埋めない）
catalog/ods-terms.json  自治体標準オープンデータセットの項目名 → 英語名（npm run terms）
catalog/gtfs-fields.json GTFS の列の説明・コード表（npm run terms）
scripts/columns.ts       索引（records-index.json）の列の型の判定と説明の付与
scripts/build-catalog.ts 一覧の生成（LinkData 一覧 TSV、デジタルまっぷの一覧ページ、manual.json）
scripts/convert.ts       取得と変換（converter ごとの関数）
scripts/fetch-data.ts    変換結果を data/records と records-index.json に書く
scripts/check-data.ts    元データと data/records の照合（docs/DATA_CHECK.md）
scripts/scan-records.ts  元データの不備の候補を出す（docs/DATA_ISSUES.md）
scripts/progress.ts      docs/PROGRESS.md と data/ATTRIBUTION.md の生成
scripts/attribution.ts   同梱レコードの出典一覧を生成。ビルド時にも一覧の更新漏れを検査
scripts/build-bulk.ts    一括ダウンロードの CSV / Parquet を data/records/bulk/ に作る（npm run bulk。wrangler の build.command とテストの globalSetup で自動）
data/catalog.json        データ一覧（生成物・コミットする）
data/records/*.json      レコード（生成物・コミットする）。Worker の静的アセットとして同梱
data/records/bulk/       一括ダウンロードの CSV / Parquet（生成物・コミットしない）
data/records-index.json  レコードの列定義・件数など（生成物）。Worker にバンドル
src/index.ts             API（@hono/zod-openapi。OpenAPI はルート定義から生成）
src/types.ts             catalog / records の型
src/search.ts            検索・絞り込み・ページ送り（q / filter / min / max / fields / cursor）
src/problem.ts           エラー応答（RFC 9457 problem+json）と近い候補（didYouMean）
src/aggregate.ts         集計（/datasets/:id/aggregate の groupBy / metrics / sort）
src/ratelimit.ts         利用回数の制限（RATE_LIMITER バインディング。本番だけ。無ければ何もしない。429 rate_limited・Retry-After・RateLimit ヘッダー）
src/ratelimit-config.ts  上限の値（60 秒 600 回。wrangler.jsonc の env.production.ratelimits と同じにする。scripts/test-setup.ts が検査）
src/mcp.ts               MCP ツール（/mcp。REST を内部で呼ぶだけ。ロジックを足すなら REST 側に）
test/api.test.ts         API テスト
test/ratelimit.test.ts   利用回数の制限（バインディングをモックにして app.fetch を直接呼ぶ）
test/openapi.test.ts     OpenAPI と実装の食い違いの検出（実際の応答をスキーマで検証、未記載ルート、Record_<id>）
.github/workflows/test.yml PR と develop・main への push で npm test
.github/workflows/lint.yml PR と develop・main への push で npm run lint
.github/workflows/data-check.yml 毎月20日に全件照合。結果は Job Summary、NG なら Issue（push はしない）
docs/DELIVERY.md         配信方式と Workers の制約（計測値）
```

## データセットを追加・整備する手順

1. 一覧に無ければ追加する。LinkData・デジタルまっぷにあるものは `npm run catalog` で自動で入る。それ以外は `catalog/manual.json` に書く（`id`, `title`, `category`, `publisher`, `source`, `sourcePageUrl`, `files`, `format`, `license`, `latestPeriod`, `updatedAt`, `description`, `notes`, `converter`）
2. ライセンスを一次情報で確認し、`license.basis` に「どのページに何と書いてあったか」を書く
3. 既存の converter（`linkdata`, `wagmap-csv`）で足りなければ `scripts/convert.ts` に関数を足す。返す `processing` には加工内容を日本語で書く（CC BY の「変更した旨」の表示に使われる）。列に単位・説明が必要なら `columns` に書く
4. `npm run data -- <id>` → 出力を目で確認 → `npm run progress` → `npm test`
5. ブランチを切ってコミットし、PR を出す。対応する GitHub Issue をリンクする

## データチェック

配信中のデータが元データ（市の公開ファイル）と合っているかの確認は [docs/DATA_CHECK.md](docs/DATA_CHECK.md) の手順で行う。GitHub Actions が毎月20日に `npm run catalog` → `npm run check` を行い、NG があれば Issue を立てる（データも記録も push しない）。データの更新は人が手元で内容を確かめてから別の PR にする。ライセンス表記の変化や個人名を含む新データはオーナーに確認する。

## 規約

- **ID**: 英小文字・数字・ハイフン。一度公開したら変えない。LinkData は作品ファイル名から年月を除いたもの（`nenreibetsu-danjobetsu`）、デジタルまっぷは `wagmap-<レイヤーID>`
- **最新年のみ**: 各データの最新年のファイルだけを対象にする（月次なら最新年の全月）。過去年は別 Issue
- **列名**: 公開元の表記を保つ。独自変換するときは縦持ちにし、単位を `unit` に書く
- **値**: 空欄は `null`。数値列の判定は `scripts/lib.ts` の `toRecords`（コード・番号・電話等は文字列のまま）
- **日付・時刻**: 取得日は JST の `YYYY-MM-DD`
- **ドキュメントは日本語**
- 元データの不備・表記ゆれ・改善したい点に気づいたら [docs/DATA_ISSUES.md](docs/DATA_ISSUES.md) に書く（データを直す前に、事実と根拠を残す。個人名や連絡先は転載しない）
- エラーは `src/index.ts` の `fail` / `invalid`（problem+json）で返し、`c.json` で独自の形を返さない。メッセージは日本語で、直し方・候補（`didYouMean` / `validValues`）・正しい例（`example`）を付ける
- **ルートや応答の項目を変えたら OpenAPI 定義（`src/index.ts` の zod スキーマ・説明・例）も更新する**。食い違いは `npm test` が検出する。列の説明は `columns`（records-index.json）から生成するので手で二重に書かない
- 小さく書く。足す前に削れないか考える。完了と言う前に実データ・実ルートで確かめる

## ライセンスのルール

実装コードは [MIT](LICENSE)。[データと外部資料の利用条件](data/README.md) は個別に確認する。

- `license.openData: true` は、公開元がオープンデータ（CC BY 4.0 など再配布可能なライセンス）として**明示**しているものだけ
- 明示が無い・不明なものは `openData: false`（`license.id: "unknown"`）にして一覧にだけ載せる。推測で true にしない
- 個人名を含むなど、ライセンス上は可能でも配信に注意が要るものは、公開ブランチへの push や配信の前にオーナーに確認する。配信する場合は `scripts/build-catalog.ts` の `CAUTION` に注意書きを足す（例: `homevisitmassage`、`shimin-katsudo-dantai`（市民活動団体）は 2026-10-24 に配信と決定）。保留する場合は `converter: null` にして `notes` に理由を書く
- 配信するデータには出典・ライセンス・取得日・加工内容が必ずレスポンスに入る（`src/index.ts` の `attribution`）
