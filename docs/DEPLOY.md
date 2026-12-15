# デプロイ（本番公開）の手順

本番は `https://api.code4matsumoto.org`。Cloudflare Workers Builds が `main` ブランチを自動でデプロイする。

## ブランチ

- `develop`: 普段の作業先（既定のブランチ）。PR はすべて `develop` に出す
- `main`: 本番。**`main` へのマージ＝本番リリース**で、オーナーの承認が要る。`main` に直接 push しない

## 設定ファイル

- `wrangler.jsonc` のトップレベル: ローカル（`npm run dev`）とテスト用。`PUBLIC_BASE_URL` は空
- `wrangler.jsonc` の `env.production`: 本番用。Worker 名 `matsumoto-opendata-api`（`name` を書かないと `-production` が付く）、`PUBLIC_BASE_URL`、Custom Domain `api.code4matsumoto.org`、`workers_dev: false`
  - 利用回数の制限 `ratelimits`（60 秒あたり 600 回。下の「利用回数の制限」）
  - `vars` やバインディング（`ratelimits` など）は継承されないので env の中に書く。`main`・`build`・`assets` などは継承されるが、同じ値を env の中にも書いてある（[Environments](https://developers.cloudflare.com/workers/wrangler/environments/)、[継承される・されないキー](https://developers.cloudflare.com/workers/wrangler/configuration/#inheritable-keys)）
- [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/) は Node.js の版を [.node-version](../.node-version)、npm の版を [package.json](../package.json) の `packageManager` から選ぶ
- 一括ダウンロードの CSV / Parquet は `wrangler deploy` が `build.command`（`npm run bulk`）で作る

## 最初の設定（オーナーが 1 回だけ）

順番に注意: `main` に `env.production` が入る前に接続すると、最初のビルドが `--env production` で失敗するか、本番用でない設定で出る。先に下の「リリース」で `develop` を `main` に入れてから接続する。

1. GitHub と Cloudflare をつなぐ。Cloudflare のダッシュボードの **Workers & Pages** から **Create application** → **GitHub** を選び、Worker 名 `matsumoto-opendata-api` で、このリポジトリを選ぶ（[Builds](https://developers.cloudflare.com/workers/ci-cd/builds/)）
   - GitHub 側で Cloudflare のアプリに許すリポジトリは **Only select repositories** でこのリポジトリだけにする（[GitHub integration](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/github-integration/)）
   - ダッシュボードの Worker 名と `wrangler.jsonc` の `name` が違うとビルドが失敗する。どちらも `matsumoto-opendata-api`
2. ビルドの設定（**Settings > Build**。[Configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)）
   - **Git branch**（本番のブランチ。**Settings > Build > Branch control** でも変えられる）: `main`
     - リポジトリをつないだ直後は、リポジトリの既定のブランチ（`develop`）が本番のブランチになっている。必ず `main` に変える。`develop` のままだと、`develop` へのマージがそのまま本番にデプロイされ、`main` へのマージは Preview command（`npx wrangler preview`）で動いて「`previews` block がない」と失敗する（2026-10-25 に起きた）
     - 確かめ方: `develop` にマージしたときに GitHub のチェックに「Workers Builds」が出ない（Preview Builds がオフのとき）、`main` にマージしたときにビルドのログが `Executing user deploy command: npx wrangler deploy --env production` になっている
   - **Build command**: 空のまま（`wrangler deploy` が `npm run bulk` を実行する。ビルドのログに `[custom build] Running: npm run bulk` と `bulk: 112件` が出ることを確かめる。出なければ `npm run bulk` を入れる）
   - **Deploy command**: `npx wrangler deploy --env production`
   - **Root directory**: 既定（空）
   - **API token**: 既定のまま（自動で作られる）
   - **Build variables and secrets**: なし
3. **Enable Preview Builds**（本番以外のブランチのビルド。**Settings > Build > Branch control**）: **オフを勧める**
   - オンにすると、`main` 以外のブランチ（`develop` や作業ブランチ）に push するたびにビルドし、Preview command（既定 `npx wrangler preview`）で、ブランチごとの Preview と URL を作る（[Build branches](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/)、[Previews](https://developers.cloudflare.com/workers/previews/)）
   - Preview の URL は既定で誰でも見られる。Preview は本番の設定を引き継がず、`wrangler.jsonc` の `previews` で別に設定する（このリポジトリには無い）。`npm test` で実ルートを確かめているので、今は要らない。使うときは Previews の説明に従って `previews` を設定してから
4. 最初のデプロイが終わったら、下の「デプロイ後の確認」をする。Custom Domain の DNS レコードと証明書は Cloudflare が作る（[Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)）

秘密情報（secret）は要らない。Workers Builds は API トークンを自動で作るので、GitHub に Cloudflare のトークンを置く必要もない。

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
curl -sS "$BASE/datasets/nenreibetsu-danjobetsu/records?limit=2&cursor=${NEXT##*cursor=}" | jq -c '.data[0], .meta.hasMore'
# 4. 集計
curl -sS "$BASE/datasets/nenreibetsu-danjobetsu/aggregate?groupBy=基準年月&metrics=count,sum:総数" | jq -c '.data[0]'
# 5. 一括ダウンロード（200・Content-Type・サイズ）
curl -sS -o /dev/null -w '%{http_code} %{content_type} %{size_download}\n' "$BASE/datasets/nenreibetsu-danjobetsu/download?format=csv"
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
2. データ一覧の件数（いまは 120）
3. `links.next` が `https://api.code4matsumoto.org/` で始まる。2 ページ目の 1 行目（`2歳`）と `true`
4. `{"基準年月":…,"count":…,"sum:総数":…}` の 1 行
5. どちらも `200`。`text/csv` と `application/vnd.apache.parquet`、サイズが 0 でない（0 や 404 なら bulk が作られていない）
6. `3.1.0` と `https://api.code4matsumoto.org`
7. `event: message` と `"serverInfo":{"name":"matsumoto-opendata"…}`
8. `# 松本市オープンデータ API（非公式）`
9. ETag の値と `304`（`curl -sI "$BASE/datasets" | grep -i ratelimit-policy` で `"default";q=600;w=60` も見る）
10. `type` が `https://api.code4matsumoto.org/errors#not_found` の JSON と `404 application/problem+json`
11. `application/json; charset=UTF-8` と `301 https://api.code4matsumoto.org/datasets`

## ロールバック

ダッシュボードの Worker の **Deployments** で、前の版の三点メニューから **Rollback**（または `wrangler rollback`）。すぐに前の版に戻る。そのあと原因を直した PR を `develop` から `main` に出す（[Rollbacks](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/)）。

## 費用

公式の料金表を見る。

- Workers: https://developers.cloudflare.com/workers/platform/pricing/
- Workers Builds（ビルド時間）: https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/
- 静的アセット: https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/

注意: `assets.run_worker_first: true` なので、すべてのリクエストが Worker を通り、Worker のリクエストとして数えられる（静的アセットの無料分にはならない）。無料プランは 1 回あたりの CPU 時間の上限が小さい。大きなデータの records や aggregate がそれを超えないかは本番で確かめていない。

## 課金を抑える設定（wrangler.jsonc の env.production）

- `preview_urls: false`・`workers_dev: false`：workers.dev とプレビュー URL を出さない（WAF を通らない入口を閉じる）
- `observability.head_sampling_rate: 0.01`：Workers Logs は 100 件に 1 件。障害を調べるときは一時的に 1 にする
- `limits.cpu_ms: 500`：1 リクエストの CPU 時間の上限。いちばん重い問い合わせがローカルで 60 ms 未満（2026-10-25）。上限に当たると 503 になるので、ダッシュボードの Metrics で CPU 時間の p99 を見て、近づいたら上げる

## 利用回数の制限

本番は送信元 IP ごとに 60 秒あたり 600 回（オーナーの決定）。`wrangler.jsonc` の `env.production` に次がある。事前に作るリソースやダッシュボードの操作は要らない（wrangler 4.36.0 以上。[Rate Limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)）。

```jsonc
"ratelimits": [{ "name": "RATE_LIMITER", "namespace_id": "1001", "simple": { "limit": 600, "period": 60 } }]
```

- 値を変えるときは `src/ratelimit-config.ts` の `RATE_LIMIT` も同じにする（違うと `npm test` の前に止まる）
- トップレベル（ローカル・テスト）には書かない（テストが上限に当たる）
- Cloudflare の拠点ごとの概算で、少し超えて通ることもある。dry-run の bindings に `env.RATE_LIMITER (600 requests/60s)` が出ることを確かめる
