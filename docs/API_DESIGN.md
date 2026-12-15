# API 設計（API 利用者向け）

> この文書は **API を使う側**（人間の開発者、および API を呼び出す AI エージェント）向けの約束ごとです。
> このリポジトリで作業する人・エージェント向けの手順は [AGENTS.md](../AGENTS.md) にあります。
> エンドポイントごとのパラメータと実際の応答の例は [API_SPEC.md](API_SPEC.md)（仕様書）にあります。

機械可読な仕様は `GET /openapi.json`（OpenAPI 3.1、`src/index.ts` のルート定義から自動生成）。各操作の説明・パラメータの範囲と既定値・応答の各項目・エラーコードと次にすべきこと・実データの例を含む。データセットごとのレコードの形は `components.schemas` の `Record_<id>`（`data/records-index.json` の列定義から生成。列定義の正は `GET /datasets/:id` の `columns`）。

ルートや応答の項目を変えたら OpenAPI の定義（zod スキーマと説明）も同じ PR で直す。`test/openapi.test.ts` が実際の応答・ルート一覧と OpenAPI の食い違いを検出する。

## 方針: AI エージェントが使いやすいこと

AI エージェントが事前知識なしで「何があるか調べる → 意味を理解する → 取得する → 出典を表示する」を迷わずできることを目指す。

1. **安定した ID**: データセット ID（例 `nenreibetsu-danjobetsu`、`wagmap-32`）は一度公開したら変えない。年が変わっても同じ ID で最新年を返す
2. **一貫した形**: 成功時は必ず `{ "data": ..., "meta"?: ... }`、失敗時は必ず RFC 9457 の `application/problem+json`
3. **自己記述的なメタデータ**: 詳細とレコードのレスポンスに、列定義（`columns`: Table Schema の形で名前・型・説明・単位・英語名・コード表）、ライセンス（`license`、判定根拠 `basis` 付き）、出典（`attribution`）を含める
4. **予測できるエラー**: `code` は下表の固定値。`title`・`detail` は日本語で、次に何をすればよいかを書く。近い候補（`didYouMean`）・使える値（`validValues`）・正しいリクエストの例（`example`）を返す。未知のパラメータは黙って無視せず 400
5. **リンクをたどれる**: 一覧・詳細に `links`（絶対 URL）を含める。ベース URL は環境変数 `PUBLIC_BASE_URL` で決まる（未設定時はリクエストのオリジン）
6. **作りすぎない**: 必要になったものから足す（下の「今後のアイデア」）

## エンドポイント

| メソッド・パス                                       | 内容                                                                                                                                           |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /`                                              | API の入口（使い方の手順 `usage` と主要リンク）                                                                                                |
| `GET /datasets?q=&status=&category=&format=&source=` | データセット一覧と検索。`meta.counts` に状態別件数（絞り込み前）                                                                               |
| `GET /errors`                                        | エラーの code の一覧（problem+json の `type` の参照先）                                                                                        |
| `GET /datasets/:id`                                  | 詳細（説明、元ファイル、列定義、出典、ライセンス）                                                                                             |
| `GET /datasets/:id/records?limit=50`                 | レコード。`limit` は 1〜1000（既定 50）。`q` / `filter[列名]` / `min[列名]` / `max[列名]` で絞り込み、`fields` で列の選択。続きは `links.next` |
| `GET /datasets/:id/aggregate?groupBy=&metrics=`      | 集計（グループごとの count・sum・avg・min・max・distinct）。絞り込みは records と同じ。下の「集計」                                           |
| `GET /datasets/:id/download?format=csv`              | 全件の一括ダウンロード（`csv` / `parquet` / `json`）。下の「一括ダウンロード」                                                                 |
| `GET /openapi.json`                                  | OpenAPI 3.1                                                                                                                                    |
| `GET /llms.txt`                                      | LLM 向けの短い案内（概要・使い方・主要リンク。詳しくは OpenAPI）                                                                               |
| `POST /mcp`                                          | MCP サーバー（Streamable HTTP、状態なし）。下の「MCP」                                                                                         |

`status`:

- `served`: レコードを配信中
- `pending`: オープンデータだが未整備（レコードは 404 `records_not_available`）
- `out_of_scope`: オープンデータとして公開されていない（一覧にのみ載せる）

## ページ送り・列の選択

- 既定は 50 件（`limit` は最大 1000）。`meta.hasMore` が true の間、`links.next`（同じ条件と `cursor` 付きの絶対 URL）をたどれば全件を重複なく取れる
- `cursor` は「どこまで読んだか」と「どの絞り込み条件か」を詰めた不透明な文字列で、サーバーに状態は持たない。条件を変えて使うと 400。`offset`（`meta.nextOffset`）も使えるが、`cursor` と同時には使えない
- `fields=列名,列名` で返す列を選ぶ（`meta.columns` も選んだ列だけになる）
- 結果が複数ページになる最初のページには `meta.hints`（列ごとの値の例と数値列の最小・最大）が付く。絞り込みの手がかりに使う

## 検索・絞り込み

- 条件はすべて AND。`total` は絞り込み後の件数で、`limit` / `offset` のページ送りとそのまま組み合わせられる
- `q`: 部分一致のキーワード。空白区切りは AND。全角半角（NFKC）・大文字小文字・ひらがなカタカナの違いは無視する
  - `/datasets` では ID・タイトル・説明・分類・公開元・形式・列名・列の説明が対象。`category`（完全一致）、`format`（部分一致）、`source`、`status` も使える
  - `/records` では全列の値が対象
- `filter[列名]=値`: 列の完全一致（同じ列を繰り返すと OR）。`min[列名]` / `max[列名]`: 数値（`number`/`integer`/`year`）・日付時刻（`date`/`yearmonth`/`time`/`datetime`、ISO 形式の文字列どうしで比べる）の列の以上・以下で、値が `null` の行は対象外
  - 列名を角括弧の中に入れるのは、`limit` などの予約名や将来のパラメータと衝突させないため。列名・値は URL エンコードする（例 `filter%5B%E5%B9%B4%E9%BD%A2%5D=0%E6%AD%B3` は `filter[年齢]=0歳`）
- 存在しない列名・数値列に数値でない値・文字列の列に `min`/`max`・未知のパラメータは 400 `invalid_parameter`（使える列名・パラメータを message に返す）。知らないパラメータを黙って無視しない

## 列の説明（columns）

`GET /datasets/:id` の `columns`（と `meta.columns`）は Table Schema の field descriptor の形: `name`・`type`・`format`・`title`（日本語ラベル）・`description`・`constraints.enum` に、拡張の `titleEn`（英語の項目名）・`unit`・`codes`（コード値 → 意味）・`standard`（定義のよりどころ）を足したもの。推測では埋めず、出典のあるものだけ入れる。

| 出典                                                          | 入るもの                                                                                | 置き場所                                             |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| 変換スクリプト                                                | 足した列（`_注記`・`_西暦`・`基準年月` 等）の説明、単位                                 | `scripts/convert.ts`                                 |
| デジタル庁「自治体標準オープンデータセット」データ項目定義書A | 列名が項目名と一致する列の `titleEn`（項目名英語）、`standard`                          | `catalog/ods-terms.json`（`npm run terms` で取得）   |
| GTFS Schedule リファレンス（gtfs.org 日本語版）               | GTFS 各テーブルの列の `description`（最初の一文）、列挙型の `codes`・`constraints.enum` | `catalog/gtfs-fields.json`（同上）                   |
| 手書き                                                        | 上で足りない分（出典を確かめたものだけ）                                                | `catalog/columns.json`（`"*"` は全データセット共通） |

外部資料の出典と利用条件は [データの出典と利用条件](../data/README.md) を参照。これらは `npm run index`（取得なし）か `npm run data` で `data/records-index.json` に反映する。

## 集計

`GET /datasets/{id}/aggregate` は全件をサーバーで集計する（エージェントがページ送りで全部取って数えなくてよい）。

- `groupBy=列,列`（3 つまで）。省くと全体で 1 行。`groupBy=列` だけなら、その列の値ごとの件数（`filter` に使える値の一覧）
- `metrics=count,sum:列,avg:列,min:列,max:列,distinct:列`（10 個まで、既定 `count`）。sum / avg は数値の列、min / max は数値・日付・時刻の列。null は対象外（count は行数）。avg・sum は 1e-9 で丸める
- `data` の各行のキーは groupBy の列名と metrics の名前（`{"年齢": "0歳", "count": 8, "sum:総数": 10207}`）
- `sort=-sum:総数`（groupBy の列か metrics の名前。`-` で降順、null は最後）。省略時はグループが最初に現れた順
- `limit`（既定 100、最大 1000）・`offset` と `meta.nextOffset` / `links.next`。`meta.totalRecords`（絞り込み後）・`meta.totalGroups`
- 絞り込み（`q` / `filter[列名]` / `min[列名]` / `max[列名]`）は records と同じで、集計の前にかかる
- 誤りは records と同じ problem+json（列名の候補、文字列の列に sum なら使える `sum:列` を validValues に）

## 一括ダウンロード

**データセット全体を分析するなら、records をページ送りせずこれを 1 回だけ取る**（`/`・llms.txt・OpenAPI・MCP の説明と 429 の detail でもそう案内する）。

`GET /datasets/{id}/download?format=csv|parquet|json`（既定 `csv`）は全レコードを 1 ファイルで返す（ページ送り不要、`Content-Disposition: attachment`）。URL は詳細の `downloads` にもある（served 以外は null）。全形式で `Link` ヘッダーから詳細（`rel="describedby"`）とライセンス（`rel="license"`）をたどれる。

- CSV: RFC 4180、UTF-8（BOM 付き）・CRLF、1 行目は列名、null は空欄。Excel でそのまま開ける
- Parquet: integer / year は INT64、number は DOUBLE、それ以外（日付・時刻も ISO の文字列）は UTF-8 文字列。key-value メタデータに datasetId・title・publisher・sourcePageUrl・license・licenseUrl・retrievedAt・processing
- JSON: 配信の元ファイル（`data/records/<id>.json`）そのもの
- CSV / Parquet は `scripts/build-bulk.ts`（`npm run bulk`、hyparquet-writer）でビルド時に `data/records/bulk/` に作り、静的アセットとして返す（コミットしない）。`wrangler dev` / `wrangler deploy` の前に `build.command` で、テストの前に vitest の globalSetup で自動で走る。リクエストごとに変換しないので CPU はほぼ使わない（Parquet を都度作ると大きいデータで 30 ms 超）。ETag はアセットのものをそのまま使う
- サイズ（112 件合計）: CSV 8.5 MB、Parquet 1.8 MB。最大は GTFS バス1 stop-times の CSV 1.5 MB。静的アセットの上限（1 ファイル 25 MiB、Free で 20,000 ファイル）に十分収まるので R2 は使わない
- 絞り込みはできない（絞るなら records / aggregate）

## 利用回数の制限

Workers の Rate Limiting バインディング（`RATE_LIMITER`、`src/ratelimit.ts`）で送信元ごとに数える。**本番（wrangler.jsonc の `env.production`）だけ有効**。バインディングが無ければ何もしない（トップレベルの設定・`npm run dev`・テストは無し）。

- 上限は送信元 IP ごとに 60 秒あたり 600 回（オーナーの決定）。値は `src/ratelimit-config.ts` の `RATE_LIMIT` と `wrangler.jsonc` の `env.production.ratelimits` の 2 か所にあり、テストの前に `scripts/test-setup.ts` が食い違いを検出する（Worker は実行時にバインディングの上限を読めないので 1 か所にできない）
- キーは `CF-Connecting-IP`（認証が無いのでほかに安定した識別子が無い。公式は共有 IP の巻き添えから IP を勧めていないので、上限は緩めにした）
- Cloudflare の拠点ごとの概算（拠点をまたいだ合計ではなく、上限を少し超えて通ることもある）。厳密にするなら Durable Objects が要る（しない）
- 超えたら 429 `rate_limited`（problem+json）と `Retry-After: 60`・`RateLimit: "default";r=0;t=60`・`RateLimit-Policy: "default";q=600;w=60`（IETF draft-ietf-httpapi-ratelimit-headers）、`Cache-Control: no-store`。detail で一括ダウンロードを勧める。CORS のヘッダーも付くのでブラウザから読める
- 成功応答には `RateLimit-Policy` だけ付ける（バインディングは残り回数を返さないので `RateLimit` は 429 のときだけ）
- OPTIONS（preflight）は数えない。`/mcp` は POST 1 回を 1 回と数え、ツールの内部呼び出し（REST）は数えない
- OpenAPI は全操作に 429 を載せている

設定: `env.production` に `"ratelimits": [{ "name": "RATE_LIMITER", "namespace_id": "1001", "simple": { "limit": 600, "period": 60 } }]`（[Rate Limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)）。`namespace_id` はアカウント内で一意の整数（別の Worker と同じ値だと数を共有する）。事前に作るリソースや dashboard の操作は無い（wrangler 4.36.0 以上）。料金は公式の Rate Limiting・Workers の料金ページに別立ての記載が無く、Workers のリクエスト・CPU 時間の料金に含まれる（Free でも使える）。dashboard には表示されないので、監視は Workers Logs の 429 で見る

## MCP

`/mcp` は MCP（Model Context Protocol）の Streamable HTTP エンドポイント。Cloudflare Agents SDK の `createMcpHandler`（`agents/mcp/server`）で、リクエストごとにサーバーを作る（セッション・Durable Objects なし）。旧来のクライアント（initialize から始めるもの）も受ける。`GET /mcp` は 405。

ツールは REST の操作を内部で呼ぶだけ（`src/mcp.ts`）。絞り込み・検証・エラーの中身は REST と同じで、二重に実装しない。すべて読み取り専用（`readOnlyHint: true`）。

| ツール             | 中身                                    | 返すもの                                                                                      |
| ------------------ | --------------------------------------- | --------------------------------------------------------------------------------------------- |
| `search_datasets`  | `GET /datasets`（既定 `status=served`） | id・データ名・分類・status・件数・時点だけ（ライセンス・リンクは省く）                        |
| `describe_dataset` | `GET /datasets/{id}`                    | 説明・列定義（columns）・ライセンス・出典表記の文・一括ダウンロードの URL（downloads）        |
| `query_records`    | `GET /datasets/{id}/records`            | レコード・件数・`nextCursor`・（1 ページ目で続きがあれば）hints・出典表記。`limit` は最大 200 |
| `aggregate_records` | `GET /datasets/{id}/aggregate`         | グループごとの集計・グループ数・`nextOffset`・出典表記。`limit` は最大 200（既定 50）        |

- `filter` / `min` / `max` は `{列名: 値}` の形（`filter` は配列で OR）。REST の `filter[列名]` などに変える
- 誤りは `isError: true` で、problem+json から `type`・`instance`・`example`（REST の URL）を除いたもの（`code`・`detail`・`errors[]`・`didYouMean`・`validValues`）を `error` に入れて返す
- Origin のある（ブラウザからの）リクエストは、localhost・workers.dev・`PUBLIC_BASE_URL` のホスト以外は 403（DNS リバインディング対策。SDK の既定）。CORS・ETag・Cache-Control は /mcp には付けない

## キャッシュ・ライセンス表記

- 成功応答（200）には `ETag` と `Cache-Control: public, max-age=300`。`If-None-Match` が一致すれば 304。エラーは `Cache-Control: no-store`
- データはデプロイでしか変わらない。取得日は一覧・詳細の `retrievedAt`、出典表記は一覧の各項目と詳細・レコードの `attribution`
- `license.spdx` は SPDX License List の識別子（`CC-BY-4.0` など）。SPDX に無いもの・不明は `null`（`license.id` は SPDX 風の独自値 `unknown` なども含む）

## エラー（RFC 9457 problem+json）

失敗時は `Content-Type: application/problem+json` で次の形を返す（旧形式 `{ "error": { "code", "message" } }` は廃止）。

```json
{
  "type": "https://<ベースURL>/errors#invalid_parameter",
  "title": "リクエストのパラメータが正しくありません",
  "status": 400,
  "detail": "filter[年令]: 列「年令」はありません。列名は validValues（GET /datasets/{id} の columns[].name）から選んでください",
  "instance": "/datasets/nenreibetsu-danjobetsu/records?filter%5B年令%5D=0歳",
  "code": "invalid_parameter",
  "errors": [
    {
      "parameter": "filter[年令]",
      "detail": "…",
      "didYouMean": ["年齢"],
      "validValues": ["年齢", "総数", "男", "女", "基準年月"]
    }
  ],
  "example": "https://<ベースURL>/datasets/nenreibetsu-danjobetsu/records?filter%5B年齢%5D=0歳"
}
```

- `type`・`title`・`status`・`detail`・`instance` は RFC 9457 の標準メンバー。`code`・`errors`・`didYouMean`・`validValues`・`example` は拡張
- `errors[]` はパラメータごとの問題（`limit` の範囲外、`status` の値違い、未知のパラメータ、存在しない列など）。zod の英語メッセージは使わず日本語に直す
- 404 のデータセット ID は編集距離が近い ID を `didYouMean` に返す。未定義のパスは使えるパスを `validValues` に返す
- `GET /errors` に code の一覧（`type` の参照先）

| HTTP | code                    | 意味                                                          |
| ---- | ----------------------- | ------------------------------------------------------------- |
| 400  | `invalid_parameter`     | クエリの値が不正・未知のパラメータ                            |
| 404  | `not_found`             | そのパス・ID が無い                                           |
| 404  | `records_not_available` | データセットはあるがレコードを配信していない（理由は detail） |
| 500  | `internal_error`        | サーバー側の不具合                                            |

## レコードの値

- 列名は公開元の表記をそのまま使う（例 `世帯数`、`経度`）。独自に変換したデータ（観光統計など）は縦持ちにして `年`・`月` 等の列を足している。内容は `columns[].description` と `meta.attribution.changes` を参照
- JSON の値は `string` / `number` / `null` のみ。空欄は `null`。コード・番号・電話番号などは数字でも文字列のまま
- 列の型（`columns[].type`）は Frictionless Table Schema の型名: `number` / `integer` / `year`（値は数値）、`string` / `date`（`YYYY-MM-DD`）/ `yearmonth`（`YYYY-MM`）/ `time`（`hh:mm:ss`、`format: "%H:%M"` なら `hh:mm`）/ `datetime`（値は文字列）。日付・時刻の型は、値がすべて ISO 形式の列にだけ付ける（`scripts/columns.ts` が値から判定）。和暦などの元表記の列は `string` のまま。GTFS の時刻は 24:00 を超えうるので `string`
- 単位がわかるものは `columns[].unit`（例: `経度` は `度`、宿泊者数は `人泊`）
- 月次データは `基準年月`（`YYYY-MM`）列で区別する
- 日付・数値の表記は原則公開元のまま。直すとき・列を足すときは列定義（`description`）と加工内容（`attribution.changes`）に書く（例: 元ファイルで指数表記 `1.3620000651E10` になっている許可番号は、数字の並びの文字列 `13620000651` に戻している。和暦の年は `<列名>_西暦` を足す）
- 数値の列に統計の記号が混ざるとき（`…` 該当なし・秘匿、`不詳`、`不明`、`<0.5` 下限値未満、`>30` 測定上限超え）は、列を `number` のままにして、そのセルを `null` にする。元の表記はすぐ後ろの文字列列 `<列名>_注記` に残す（記号のある列だけに足し、記号でないセルの注記は `null`）。`2.4×10^2`・`4.4×10` のような書き方は数値（240、44）に直し、注記に元の表記を残す。下限値未満を 0 や下限値に置き換えることはしない（使う側で決められるよう、注記から下限値が読める）。`18名` のような単位付きの値は、対応表（`scripts/fixes.ts`）で決めた列だけ数値にして単位を `columns[].unit` に入れ、元の表記を `<列名>_注記` に残す（wagmap-34 の `定員`、public-facility・wagmap-24・wagmap-33 の `料金_基本`。`無料` は 0、1つの数にできない値は `null`）。それ以外の文字（文章など）が混ざる列は文字列のまま
- 年・年度が和暦だけの列（`H12`、`平成25年度` など）は元の列を残し、すぐ後ろに西暦の数値列 `<列名>_西暦` を足す。`年度_西暦` は年度の始まる年（`平成25年度` → `2013`）、`年次_西暦` は暦年

## 出典表示（CC BY）

共有時には詳細の `data.attribution.text`、レコード・集計の `meta.attribution.text`、または MCP の `attribution` を表示してください。公開元・データ名・出典 URL・ライセンス名と URL・取得日・この API での加工内容が入っています。利用者が追加で加工した場合は、その旨も追記してください。

## 今後のアイデア（未実装）

- **形式**: CSV / GeoJSON（緯度経度を持つデータ）での出力
- **過去年**: `?period=` で過去年のデータを選べるようにする
