# matsumoto-opendata-api

長野県松本市のオープンデータを JSON で返す API（非公式）。TypeScript + Hono、Cloudflare Workers で動く。

- データ一覧: 松本市が公開するオープンデータ（LinkData、松本デジタルまっぷ、市サイト、GTFS、PLATEAU）
- 配信: CC BY 4.0 などオープンデータとして明示されたものだけ、各データの最新年分を配信。出典とライセンスはレスポンスに含む

開発には [.node-version](.node-version) の Node.js と [package.json](package.json) の `packageManager` に指定した npm を使います。[依存パッケージの設定と手順](AGENTS.md#セットアップ)も参照してください。

```sh
npm ci && npm run dev
curl http://localhost:8787/datasets
curl http://localhost:8787/datasets/nenreibetsu-danjobetsu/records?limit=10
# データセット全体を使うなら、records をページ送りせず一括ダウンロードを 1 回
curl -O -J "http://localhost:8787/datasets/nenreibetsu-danjobetsu/download?format=csv"
```

本番の利用回数の制限は送信元 IP ごとに 60 秒あたり 600 回（超えると 429）。

本番のドメインは `api.code4matsumoto.org`（`main` ブランチを Cloudflare Workers Builds でデプロイ。手順と確認は [docs/DEPLOY.md](docs/DEPLOY.md)）。普段の作業は `develop` ブランチ。リンクのベース URL は環境変数 `PUBLIC_BASE_URL` で変えられる。

- API 仕様書（エンドポイント・パラメータ・実際の応答の例）: [docs/API_SPEC.md](docs/API_SPEC.md)
- 使い方と設計方針（API 利用者向け）: [docs/API_DESIGN.md](docs/API_DESIGN.md)
- 整備状況: [docs/PROGRESS.md](docs/PROGRESS.md)
- 開発に参加する人・エージェント向け: [AGENTS.md](AGENTS.md)

## データの出典と利用条件

同梱レコードの出典は松本市です。市の公開データを [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja) に基づいて Code for Matsumoto が加工しています。データの利用条件と実装コードのライセンスは別です。

[データの利用方法と出典の記載例](data/README.md) · [データセット別の出典・取得日・加工内容](data/ATTRIBUTION.md)
