# API 仕様書（松本市オープンデータ API）

松本市のオープンデータを JSON で返す、読み取り専用の API です（非公式）。

- 設計の理由・細かい約束: [API_DESIGN.md](API_DESIGN.md)
- 機械が読む完全な仕様: `GET /openapi.json`（OpenAPI 3.1）

応答例は収録データを使った実行結果の抜粋です。件数や対象期間はデータの更新に伴い変わります。

## 1. 概要

- **ベース URL**: [https://api.code4matsumoto.org](https://api.code4matsumoto.org/)
- **認証**: 不要
- **メソッド**: GET だけ（`/mcp` は POST）
- **成功**: `{ "data": ..., "meta": ..., "links": ... }`
- **失敗**: `application/problem+json`（[4. エラー](#4-エラー)）
- **CORS**: `Access-Control-Allow-Origin: *`

### 対象データ

- 一覧に 120 件
  - 配信中（`served`）112 件
  - 未整備（`pending`）2 件
  - 一覧のみ（`out_of_scope`）6 件
- 各データは最新年のみ

### ライセンス

- データセットごとの利用条件は `license.url`、判定根拠は `license.basis` で確認できます。`license.spdx` は SPDX 識別子（例 `CC-BY-4.0`）で、未登録・不明のときは `null` です。
- 出典文は詳細の `data.attribution.text`、レコード・集計の `meta.attribution.text`、MCP の `attribution` にあります。追加の加工をした場合はその内容も記載してください。
- OpenAPI の `info.license` は実装コードの [MIT License](../LICENSE) を示します。[データの出典と利用条件](../data/README.md) も参照してください。

### 利用回数の制限

- 送信元 IP ごとに **60 秒あたり 600 回**
- 本番だけ有効
- Cloudflare の拠点ごとの概算
- 超えると 429（[4. エラー](#429-回数制限)）

## 2. エンドポイント一覧

- `GET /` … 入口。使い方の手順と主なリンク
- `GET /datasets` … データセットの一覧と検索
- `GET /datasets/{id}` … 詳細（列定義・ライセンス・出典）
- `GET /datasets/{id}/records` … レコード（絞り込み・列の選択・ページ送り）
- `GET /datasets/{id}/aggregate` … 集計（件数・合計・平均など）
- `GET /datasets/{id}/download` … 全件の一括ダウンロード
- `GET /errors` … エラーの code の一覧
- `GET /llms.txt` … LLM 向けの短い案内
- `GET /openapi.json` … OpenAPI 3.1 の仕様
- `POST /mcp` … MCP サーバー

ほかのパスは 404 `not_found`（使えるパスを `validValues` に返す）。

例では次のように書きます。日本語はそのままで動きます（`-g` は `[ ]` を使うため）。

```sh
B=https://api.code4matsumoto.org
```

## 3. 主なエンドポイント

### GET /

使い方の手順（`usage`）と主なリンクを返します。

```sh
curl "$B/"
```

```json
{
  "data": {
    "name": "松本市オープンデータ API（非公式）",
    "links": {
      "datasets": "https://api.code4matsumoto.org/datasets",
      "openapi": "https://api.code4matsumoto.org/openapi.json",
      "errors": "https://api.code4matsumoto.org/errors",
      "llms": "https://api.code4matsumoto.org/llms.txt",
      "mcp": "https://api.code4matsumoto.org/mcp"
    }
  }
}
```

### GET /datasets

一覧と検索。ページ送りは無く、該当する全件を返します。

パラメータ（すべて省略可、AND）:

- `q` … キーワード。ID・タイトル・説明・列名などの部分一致。空白区切りは AND
- `status` … `served` / `pending` / `out_of_scope`
- `category` … 分類の完全一致（例 `人口・世帯`）
- `format` … 公開元の形式の部分一致（例 `CSV`、`PDF`）
- `source` … 取得元の種類

全角半角・大文字小文字・ひらがなカタカナの違いは無視します。

```sh
curl -g "$B/datasets?q=ごみ&status=served"
```

```json
{
  "data": [
    {
      "id": "gomi-shushu-nittei",
      "title": "ごみ・資源物収集日程表（令和8年度）",
      "category": "福祉・保健・衛生",
      "status": "served",
      "recordCount": 41,
      "retrievedAt": "2026-10-24"
    }
  ],
  "meta": {
    "total": 2,
    "counts": { "served": 112, "pending": 2, "out_of_scope": 6 }
  }
}
```

- `meta.total` … 絞り込み後の件数
- `meta.counts` … 絞り込み前の status 別件数
- 2 件目は `gomi-shushu-bi`（省略）

### GET /datasets/{id}

説明・列定義（`columns`）・ライセンス・出典・一括ダウンロードの URL。列の意味・型・単位はここが正です。

```sh
curl "$B/datasets/river-suishitsu"
```

```json
{
  "data": {
    "id": "river-suishitsu",
    "title": "河川水質調査状況",
    "status": "served",
    "recordCount": 789,
    "license": {
      "spdx": "CC-BY-4.0",
      "url": "https://creativecommons.org/licenses/by/4.0/deed.ja"
    },
    "attribution": {
      "sourceUrl": "https://linkdata.org/work/rdf1s8720i",
      "retrievedAt": "2026-10-24"
    },
    "columns": [
      { "name": "所管", "type": "string" },
      { "name": "測定川", "type": "string" }
    ],
    "downloads": {
      "csv": "https://api.code4matsumoto.org/datasets/river-suishitsu/download?format=csv"
    }
  }
}
```

列の `type` は `string` / `integer` / `number` / `year` / `date` / `yearmonth` / `time` / `datetime` のどれか。空欄は `null`。

### GET /datasets/{id}/records

レコードを返します（`served` のデータだけ）。**データセット全体が要るなら、ページ送りせず [download](#get-datasetsiddownload) を 1 回** 使ってください。

パラメータ:

- `q` … どれかの列に部分一致
- `filter[列名]=値` … 完全一致。同じ列を繰り返すと OR
- `min[列名]=値` … 以上（数値・日付・時刻の列）
- `max[列名]=値` … 以下（同上）
- `fields=列,列` … 返す列を選ぶ
- `limit` … 1〜1000（既定 50）
- `cursor` … 続きを取る（`links.next` に入っている）
- `offset` … 何件飛ばすか（`cursor` と同時は不可）

日付は `YYYY-MM-DD`、年月は `YYYY-MM`、時刻は `hh:mm`。条件はすべて AND。知らないパラメータは 400 です。

例: 第一地区の 11 月以降のごみ収集日を 3 件。

```sh
curl -g "$B/datasets/gomi-shushu-bi/records?filter[地区]=第一&min[日付]=2026-11-01&fields=日付,曜日,品目,品目の説明&limit=3"
```

```json
{
  "data": [
    {
      "日付": "2026-11-02",
      "曜日": "月",
      "品目": "可",
      "品目の説明": "可燃ごみ（毎週月・金曜日）"
    },
    {
      "日付": "2026-11-05",
      "曜日": "木",
      "品目": "プラ資・破",
      "品目の説明": "プラスチック資源と破砕ごみ"
    }
  ],
  "meta": {
    "datasetId": "gomi-shushu-bi",
    "total": 77,
    "limit": 3,
    "offset": 0,
    "hasMore": true,
    "nextOffset": 3
  }
}
```

`meta` のほかの項目:

- `nextCursor` … 次ページの cursor（最後は `null`）
- `columns` … 列定義（`fields` で選んだ列だけ）
- `hints` … 列ごとの値の例と最小・最大（続きがある最初のページだけ）
- `license`・`attribution` … ライセンスと出典表記

`links.next` をたどると、同じ条件で続きを取れます。

### GET /datasets/{id}/aggregate

サーバーで集計します。全件を取って数える必要はありません。絞り込み（`q`・`filter`・`min`・`max`）は records と同じです。

パラメータ:

- `groupBy` … グループにする列（3 つまで）。省くと全体で 1 行
- `metrics` … 既定 `count`。10 個まで
  - `count` … 行数
  - `sum:列`・`avg:列` … 数値の列
  - `min:列`・`max:列` … 数値・日付・時刻の列
  - `distinct:列` … 値の種類の数
- `sort` … `groupBy` の列か metrics の名前。`-` で降順
- `limit` … 1〜1000（既定 100）
- `offset` … 何グループ飛ばすか

例: 河川ごとの測定回数と pH の平均（回数の多い順）。

```sh
curl -g "$B/datasets/river-suishitsu/aggregate?groupBy=測定川&metrics=count,avg:pH&sort=-count&limit=3"
```

```json
{
  "data": [
    { "測定川": "会田川", "count": 75, "avg:pH": 7.912 },
    { "測定川": "田川", "count": 72, "avg:pH": 7.858333333 },
    { "測定川": "奈良井川", "count": 72, "avg:pH": 7.945833333 }
  ],
  "meta": {
    "groupBy": ["測定川"],
    "metrics": ["count", "avg:pH"],
    "sort": "-count",
    "totalRecords": 789,
    "totalGroups": 23,
    "hasMore": true,
    "nextOffset": 3
  }
}
```

`groupBy=列` だけなら、その列の値ごとの件数（`filter` に使える値）が分かります。

```sh
curl -g "$B/datasets/gomi-shushu-bi/aggregate?filter[地区]=第一&groupBy=品目の説明&sort=-count&limit=2"
```

```json
{
  "data": [
    { "品目の説明": "可燃ごみ（毎週月・金曜日）", "count": 103 },
    { "品目の説明": "プラスチック資源（毎週木曜日）", "count": 15 }
  ],
  "meta": { "totalRecords": 191, "totalGroups": 9 }
}
```

### GET /datasets/{id}/download

全件を 1 ファイルで返します。絞り込みはできません（絞るなら records か aggregate）。

- `format` … `csv`（既定）/ `parquet` / `json`

形式:

- `csv` … UTF-8（BOM 付き）、CRLF、1 行目は列名、null は空欄
- `parquet` … 型付き。ファイルのメタデータに出典・ライセンス名と URL（`licenseUrl`）・取得日・加工内容
- `json` … 配信の元ファイル（records と columns など）

```sh
curl -D - -O -J "$B/datasets/river-suishitsu/download?format=csv"
```

```http
HTTP/1.1 200 OK
Content-Type: text/csv; charset=UTF-8; header=present
Content-Disposition: attachment; filename="river-suishitsu.csv"
Link: <https://api.code4matsumoto.org/datasets/river-suishitsu>; rel="describedby", <https://creativecommons.org/licenses/by/4.0/deed.ja>; rel="license"
Cache-Control: public, max-age=300
ETag: "b64d85d3f71208af58e99d1d15d3451e"
```

どの形式でも `Link` ヘッダーからデータセット詳細（`describedby`）とライセンス（`license`）を確認できます。CSV や JSON を保存する場合は、詳細の出典文も一緒に保存してください。

ファイルの大きさ（実測）:

- gomi-shushu-bi（7,959 行）
  - CSV 1.2 MB / Parquet 27 KB / JSON 2.0 MB
- river-suishitsu（789 行）
  - CSV 70 KB / Parquet 14 KB / JSON 496 KB

URL は詳細の `downloads` にも入っています。

## 4. エラー

失敗はすべて RFC 9457 の `application/problem+json` です。

- `type`・`title`・`status`・`detail`・`instance` … 標準の項目
- `code` … 固定の値（一覧は `GET /errors`）
- `errors[]` … パラメータごとの問題
- `didYouMean` … 近い候補
- `validValues` … 使える値
- `example` … 正しいリクエストの例

code の一覧:

- `invalid_parameter`（400）… パラメータの誤り
- `not_found`（404）… ID・パスが無い
- `records_not_available`（404）… レコードを配信していない
- `rate_limited`（429）… 回数制限
- `internal_error`（500）… サーバーの誤り

### 例: 無いデータセット

```sh
curl "$B/datasets/gomi-shushu/records"
```

```json
{
  "type": "https://api.code4matsumoto.org/errors#not_found",
  "title": "見つかりません",
  "status": 404,
  "detail": "データセット「gomi-shushu」はありません。didYouMean の ID か、GET /datasets?q=キーワード で ID を探してください",
  "code": "not_found",
  "didYouMean": [
    "gomi-shushu-bi",
    "gomi-shushu-nittei",
    "gomi-wakekata",
    "gomi-shori-jiten"
  ],
  "example": "https://api.code4matsumoto.org/datasets/gomi-shushu-bi"
}
```

### 例: 無い列名

```sh
curl -g "$B/datasets/gomi-shushu-bi/records?filter[地域]=第一"
```

```json
{
  "status": 400,
  "code": "invalid_parameter",
  "errors": [
    {
      "parameter": "filter[地域]",
      "detail": "列「地域」はありません。列名は validValues（GET /datasets/{id} の columns[].name）から選んでください",
      "didYouMean": ["地区"],
      "validValues": [
        "日程表の区分",
        "地区",
        "日付",
        "曜日",
        "品目",
        "品目の説明",
        "日程表PDF"
      ]
    }
  ]
}
```

### 429 回数制限

60 秒に 600 回を超えたときの応答です。

```http
HTTP/1.1 429 Too Many Requests
Content-Type: application/problem+json; charset=UTF-8
Cache-Control: no-store
Retry-After: 60
RateLimit: "default";r=0;t=60
RateLimit-Policy: "default";q=600;w=60
```

```json
{
  "type": "https://api.code4matsumoto.org/errors#rate_limited",
  "title": "リクエストが多すぎます",
  "status": 429,
  "detail": "リクエストが多すぎます（60 秒あたり 600 回まで）。60 秒ほど待ってから再試行してください。データセット全体が要るなら、records をページ送りせず GET /datasets/{id}/download?format=csv|parquet|json で 1 回で取ってください",
  "instance": "/datasets/river-suishitsu",
  "code": "rate_limited"
}
```

- `Retry-After` の秒数だけ待ってから再試行
- 成功応答にも `RateLimit-Policy` が付きます（`RateLimit` は 429 のときだけ）

## 5. キャッシュ

- 成功（200）: `ETag` と `Cache-Control: public, max-age=300`
- `If-None-Match` が一致すれば 304（本文なし）
- エラー: `Cache-Control: no-store`
- `/mcp` には付けません

```sh
etag=$(curl -fsSI "$B/datasets/river-suishitsu" | tr -d '\r' | awk -F': ' 'tolower($1)=="etag"{print $2}')
curl -I -H "If-None-Match: $etag" "$B/datasets/river-suishitsu"
```

```http
HTTP/1.1 304 Not Modified
```

データはデプロイでしか変わりません。

## 6. 使い方

### まず一括ダウンロード

データセット全体を分析するなら、records をページ送りせず、download を 1 回だけ取ってください。

- 回数制限にかかりにくい
- ファイルが小さい（Parquet は gomi-shushu-bi で CSV の約 45 分の 1）
- 一部の行だけなら records、件数・合計なら aggregate

```sh
curl -O -J "$B/datasets/gomi-shushu-bi/download?format=parquet"
```

### MCP

AI エージェント（Claude、Cursor など）から使えます。

- URL: `https://api.code4matsumoto.org/mcp`
- Streamable HTTP、状態なし、認証なし

設定の例（Cursor の `mcp.json` など）:

```json
{
  "mcpServers": {
    "matsumoto-opendata": {
      "url": "https://api.code4matsumoto.org/mcp"
    }
  }
}
```

Claude Code:

```sh
claude mcp add --transport http matsumoto-opendata https://api.code4matsumoto.org/mcp
```

ツール（すべて読み取り専用）:

- `search_datasets` … キーワード・分類でデータを探す
- `describe_dataset` … 列・ライセンス・出典・ダウンロード URL
- `query_records` … 条件でレコードを取る（一部の行を見る用）
- `aggregate_records` … 件数・合計・平均などを集計

中身は REST と同じです。`aggregate_records` の結果の例:

```json
{
  "totalRecords": 789,
  "totalGroups": 23,
  "nextOffset": 2,
  "groups": [
    { "測定川": "会田川", "count": 75, "avg:pH": 7.912 },
    { "測定川": "田川", "count": 72, "avg:pH": 7.858333333 }
  ]
}
```

（引数 `{"id":"river-suishitsu","groupBy":["測定川"],"metrics":["count","avg:pH"],"sort":"-count","limit":2}`。実際は `attribution` も付きます）

### llms.txt

`GET /llms.txt` は LLM 向けの短い案内（プレーンテキスト）です。概要・使い方の手順・主なリンク・注意を書いています。

```sh
curl "$B/llms.txt"
```

```text
# 松本市オープンデータ API（非公式）

> 松本市が公開するオープンデータ 120 件の一覧と、オープンデータとして公開された 112 件のレコードを JSON で返す読み取り専用の API。認証不要。松本市の公式サービスではない。
```

## 7. 完全な仕様

- OpenAPI 3.1: `https://api.code4matsumoto.org/openapi.json`
  - 全操作・パラメータ・応答・エラーの定義
  - データセットごとのレコードの形は `components.schemas` の `Record_<id>`
- 人が読む画面（Swagger UI・Scalar など）は **API にはありません**
  - OpenAPI を [Swagger Editor](https://editor.swagger.io/) などに読み込めば見られます
- 設計の理由: [API_DESIGN.md](API_DESIGN.md)
