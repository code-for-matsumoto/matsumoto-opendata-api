# API 設計（API 利用者向け）

> この文書は **API を使う側**（人間の開発者、および API を呼び出す AI エージェント）向けの約束ごとです。
> このリポジトリで作業する人・エージェント向けの手順は [AGENTS.md](../AGENTS.md) にあります。

機械可読な仕様は `GET /openapi.json`（OpenAPI 3.1、`src/index.ts` のルート定義から自動生成）。各操作の説明・パラメータの範囲と既定値・応答の各項目・エラーコードと次にすべきこと・実データの例を含む。データセットごとのレコードの形は `components.schemas` の `Record_<id>`（`data/records-index.json` の列定義から生成。列定義の正は `GET /datasets/:id` の `columns`）。

ルートや応答の項目を変えたら OpenAPI の定義（zod スキーマと説明）も同じ PR で直す。`test/openapi.test.ts` が実際の応答・ルート一覧と OpenAPI の食い違いを検出する。

## 方針: AI エージェントが使いやすいこと

AI エージェントが事前知識なしで「何があるか調べる → 意味を理解する → 取得する → 出典を表示する」を迷わずできることを目指す。

1. **安定した ID**: データセット ID（例 `nenreibetsu-danjobetsu`、`wagmap-32`）は一度公開したら変えない。年が変わっても同じ ID で最新年を返す
2. **一貫した形**: 成功時は必ず `{ "data": ..., "meta"?: ... }`、失敗時は必ず `{ "error": { "code", "message" } }`
3. **自己記述的なメタデータ**: 詳細とレコードのレスポンスに、列定義（`columns`: 名前・型・説明・単位）、ライセンス（`license`、判定根拠 `basis` 付き）、出典（`attribution`）を含める
4. **予測できるエラー**: `code` は下表の固定値。`message` は日本語で、次に何をすればよいかを書く
5. **リンクをたどれる**: 一覧・詳細に `links`（絶対 URL）を含める。ベース URL は環境変数 `PUBLIC_BASE_URL` で決まる（未設定時はリクエストのオリジン）
6. **作りすぎない**: 必要になったものから足す（下の「今後のアイデア」）

## エンドポイント

| メソッド・パス | 内容 |
|---|---|
| `GET /` | API の入口（主要リンク） |
| `GET /datasets?status=served\|pending\|out_of_scope` | データセット一覧。`meta.counts` に状態別件数 |
| `GET /datasets/:id` | 詳細（説明、元ファイル、列定義、出典、ライセンス） |
| `GET /datasets/:id/records?limit=100&offset=0` | レコード。`limit` は 1〜1000（既定 100）。`meta.nextOffset` が `null` なら最後のページ |
| `GET /openapi.json` | OpenAPI 3.1 |

`status`:
- `served`: レコードを配信中
- `pending`: オープンデータだが未整備（レコードは 404 `records_not_available`）
- `out_of_scope`: オープンデータとして公開されていない（一覧にのみ載せる）

## エラーコード

| HTTP | code | 意味 |
|---|---|---|
| 400 | `invalid_parameter` | クエリやパスの値が不正 |
| 404 | `not_found` | そのパス・ID が無い |
| 404 | `records_not_available` | データセットはあるがレコードを配信していない（理由は message） |
| 500 | `internal_error` | サーバー側の不具合 |

## レコードの値

- 列名は公開元の表記をそのまま使う（例 `世帯数`、`経度`）。独自に変換したデータ（観光統計など）は縦持ちにして `年`・`月` 等の列を足している。内容は `columns[].description` と `meta.attribution.changes` を参照
- 型は `string` / `number` / `null` のみ。空欄は `null`。コード・番号・電話番号などは数字でも文字列のまま
- 単位がわかるものは `columns[].unit`（例: `経度` は `度`、宿泊者数は `人泊`）
- 月次データは `基準年月`（`YYYY-MM`）列で区別する
- 日付・数値の表記ゆれ（例 `1.3620000651E10` のような許可番号）は公開元のまま。直すときは列定義に書く

## 出典表示（CC BY）

レコードを使うときは `meta.attribution.text` を表示してください。公開元・データ名・出典 URL・ライセンス・取得日・このAPIでの加工内容が入っています。このAPIは松本市の公式サービスではありません。

## 今後のアイデア（未実装）

- **`/llms.txt`**: エージェント向けに、API の使い方とデータセット一覧の要約をプレーンテキストで返す
- **MCP サーバー**: `list_datasets` / `get_dataset` / `get_records` を MCP ツールとして公開
- **検索・絞り込み**: `/datasets?q=` のキーワード検索、`category` 絞り込み、レコードの列での絞り込み（`?filter[地区名]=第一` など）、`fields=` で列の選択
- **形式**: CSV / GeoJSON（緯度経度を持つデータ）での出力
- **過去年**: `?period=` で過去年のデータを選べるようにする
