# 松本市オープンデータ API

Code for Matsumoto が運営する**非公式の読み取り専用 API** です。松本市が公開する人口統計、バスの時刻表、ごみ収集日などを、共通の形式で検索・集計できます。認証は不要です。

[公開 API](https://api.code4matsumoto.org/) · [配信中のデータ](https://api.code4matsumoto.org/datasets?status=served) · [API 仕様書](docs/API_SPEC.md) · [OpenAPI](https://api.code4matsumoto.org/openapi.json)

## 年齢別男女別人口を取得する

[先頭の 3 件をブラウザで見る](https://api.code4matsumoto.org/datasets/nenreibetsu-danjobetsu/records?limit=3)。コマンドラインでは、同じ ID で列の説明や出典の確認、全件の取得もできます。

```sh
url="https://api.code4matsumoto.org/datasets/nenreibetsu-danjobetsu"
curl -fsS "$url"                             # 列の説明・対象期間・出典
curl -fsS "$url/records?limit=3"             # 先頭の 3 件
curl -fsS "$url/download?format=csv" -o population.csv
```

- 全件を使うときは一括ダウンロード（CSV・Parquet・JSON）、件数や合計だけなら [集計 API](docs/API_SPEC.md#get-datasetsidaggregate) を使えます。
- 公開 API の上限は送信元 IP ごとに 60 秒あたり 600 回です。429 が返ったら `Retry-After` の秒数だけ待ってください。
- MCP クライアントの接続先は `https://api.code4matsumoto.org/mcp`（Streamable HTTP）です。[ツールと使用例](docs/API_SPEC.md#mcp)

データは取得時点の内容です。対象期間は詳細の `data.latestPeriod`、取得日は `data.retrievedAt` で確認できます。[整備状況](docs/PROGRESS.md) には未配信の資料も含まれます。最新情報は各データの公開元で確認してください。

## ライセンスと出典

- **実装コード**には [MIT License](LICENSE) を適用します。第三者のライブラリや外部資料にはそれぞれの利用条件があります。
- **同梱レコード**は、松本市が [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja) で公開するデータを Code for Matsumoto が加工したものです。共有するときは出典とライセンスへのリンク、加工履歴を残し、追加で加工した内容も記載してください。

[データの利用方法と出典の記載例](data/README.md) · [データセット別の出典・取得日・加工内容](data/ATTRIBUTION.md)

## ローカルで動かす

TypeScript、Hono、Cloudflare Workers を使っています。収録済みのデータで起動でき、元ファイルの再取得や Cloudflare のアカウントは不要です。

Node.js は [.node-version](.node-version)、npm は [package.json](package.json) の `packageManager` で指定したバージョンを使います。依存パッケージの設定は[セットアップ手順](AGENTS.md#セットアップ)をご覧ください。

```sh
npm ci
npm run dev
```

[http://localhost:8787/](http://localhost:8787/) を開きます。上の例の `https://api.code4matsumoto.org` を `http://localhost:8787` に置き換えて試せます。

## 不具合の報告・開発への参加

通常の不具合は [Issues](https://github.com/code-for-matsumoto/matsumoto-opendata-api/issues) に、データセット ID と再現手順を添えてください。個人情報や脆弱性に関わる報告は [非公開の連絡先](SECURITY.md) へお願いします。

変更後は `npm test` と `npm run typecheck` を実行し、`develop` 宛てに PR を出してください。`main` は本番用です。[開発手順](AGENTS.md) · [API 設計](docs/API_DESIGN.md) · [データの照合手順](docs/DATA_CHECK.md)
