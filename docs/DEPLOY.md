# 本番リリース

本番は [api.code4matsumoto.org](https://api.code4matsumoto.org/) です。普段の PR は `develop` 宛てに出します。**`main` へのマージにはオーナーの承認が必要です。** マージすると Cloudflare Workers Builds が自動でデプロイします。両ブランチへの直接 push、force push、手動デプロイは禁止です。

## ビルド設定の確認

リポジトリの移管や再接続時に、オーナーが [Workers Builds の設定](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) を確認します。

- GitHub 連携は対象リポジトリに限定。Worker 名は [wrangler.jsonc](../wrangler.jsonc) の `name` に合わせます。
- **本番ブランチは `main`**。リポジトリの既定値 `develop` を指定すると、開発中の変更が本番に反映されます。Preview Builds は無効にします。
- [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/) は、Node.js のバージョンを [.node-version](../.node-version) から、npm のバージョンを [package.json](../package.json) の `packageManager` から取得します。
- 本番の Deploy command は Workers Builds 用の `npx wrangler deploy --env production`。CSV と Parquet は `build.command` で生成するため、ビルドログで `npm run bulk` の成功を確認します。
- ローカルとテストはトップレベルの設定、本番は `env.production` を使います。利用回数の上限を変更する際は [src/ratelimit-config.ts](../src/ratelimit-config.ts) も合わせてください。`npm test` が一致を確認します。

## リリース

1. `develop` で `npm test`・`npm run typecheck`・`npm run check`・`npx wrangler deploy --dry-run --env production --outdir /tmp/dryrun` が通っていることを確かめる
2. `develop` → `main` の PR を出す（題に「リリース」と日付）。本文に前回のリリースからの変更をまとめる
3. オーナーが承認してマージする。マージで Workers Builds が本番にデプロイする（ビルドの状態は GitHub のチェックか、ダッシュボードの **Deployments** の **View build history**）
4. 下の「デプロイ後の確認」をする

## デプロイ後の確認

`jq` を使う。上から順に、期待どおりかを見る。

```sh
BASE=${BASE:-https://api.code4matsumoto.org}
# 1. トップ（200・JSON）
curl -sS -o /dev/null -w '%{http_code} %{content_type}\n' "$BASE/"
# 2. データ一覧（件数）
curl -sS "$BASE/datasets" | jq '.data | length'
# 3. レコードと cursor（links が https://api.code4matsumoto.org で始まり、2 ページ目が取れる）
NEXT=$(curl -sS "$BASE/datasets/nenreibetsu-danjobetsu/records?limit=2" | jq -r '.links.next'); echo "$NEXT"
curl -sS "$NEXT" | jq -c '.data[0], .meta.hasMore'
# 4. 集計
curl -sS "$BASE/datasets/nenreibetsu-danjobetsu/aggregate?groupBy=基準年月&metrics=count,sum:総数" | jq -c '.data[0]'
# 5. 一括ダウンロード（200・Content-Type・サイズ）
curl -sS -D - -o /dev/null -w '%{http_code} %{content_type} %{size_download}\n' "$BASE/datasets/nenreibetsu-danjobetsu/download?format=csv"
curl -sS -o /dev/null -w '%{http_code} %{content_type} %{size_download}\n' "$BASE/datasets/nenreibetsu-danjobetsu/download?format=parquet"
# 6. OpenAPI
curl -sS "$BASE/openapi.json" | jq -r '.openapi, .servers[0].url'
# 7. MCP initialize
curl -sS -X POST "$BASE/mcp" -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl","version":"0"}}}' | head -c 300; echo
# 8. llms.txt
curl -sS "$BASE/llms.txt" | head -3
# 9. ETag と 304
ETAG=$(curl -sS -D - -o /dev/null "$BASE/datasets/nenreibetsu-danjobetsu" | tr -d '\r' | awk -F': ' 'tolower($1)=="etag"{print $2}'); echo "$ETAG"
curl -sS -o /dev/null -w '%{http_code}\n' -H "If-None-Match: $ETAG" "$BASE/datasets/nenreibetsu-danjobetsu"
# 10. エラー（404・application/problem+json）
curl -sS -w '\n%{http_code} %{content_type}\n' "$BASE/datasets/nope"
# 11. 文字コードと http からの転送
curl -sS -o /dev/null -w '%{content_type}\n' "$BASE/"
curl -sS -o /dev/null -w '%{http_code} %{redirect_url}\n' "http://api.code4matsumoto.org/datasets"
```

期待する結果:

1. `200 application/json`
2. データ一覧の件数がリリース対象の `data/catalog.json` と一致
3. `links.next` が `https://api.code4matsumoto.org/` で始まる。2 ページ目の 1 行目（`2歳`）と `true`
4. `{"基準年月":…,"count":…,"sum:総数":…}` の 1 行
5. どちらも `200`。`text/csv` と `application/vnd.apache.parquet`、サイズが 0 でない。CSV の `Link` に詳細とライセンスの URL がある
6. `3.1.0` と `https://api.code4matsumoto.org`
7. `event: message` と `"serverInfo":{"name":"matsumoto-opendata"…}`
8. `# 松本市オープンデータ API（非公式）`
9. ETag の値と `304`（`curl -sI "$BASE/datasets" | grep -i ratelimit-policy` で `"default";q=600;w=60` も見る）
10. `type` が `https://api.code4matsumoto.org/errors#not_found` の JSON と `404 application/problem+json`
11. `application/json; charset=UTF-8` と `301 https://api.code4matsumoto.org/datasets`

## ロールバック

障害時はオーナーの承認を得て、[Cloudflare のロールバック手順](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/) に従い、直前の正常なバージョンに戻します。上記の確認を再実施し、原因を直した変更を通常のリリース手順で反映します。
