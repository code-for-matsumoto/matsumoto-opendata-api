# データチェック（元データと配信データの照合）

配信中のデータ（`data/records/<id>.json`）が、市の公開ファイルを今取り直して同じ変換をかけた結果と一致しているかを確かめる手順。人でもエージェントでも、この文書だけで実行・判断・記録までできるように書いている。作業ルール全般は [AGENTS.md](../AGENTS.md)。

## いつやるか

- 定期: 月に1回程度（LinkData の月次データは毎月中旬に新しい月のファイルが出る）
- 変換スクリプト（`scripts/convert.ts`, `scripts/lib.ts`）を変えたとき（意図しない変化が無いかの確認）
- 利用者から「元データと違う」と言われたとき（`npm run check -- <id>`）

## 手順

```sh
export PATH=/path/to/node22/bin:$PATH   # Node 22 以上
git switch develop && git pull --ff-only
git switch -c docs/check-YYYY-MM-DD
npm ci

npm run catalog                 # 1. 一覧を取り直す（新しい年・月のファイルが出ていないか）
git diff --stat data/catalog.json
npm run check                   # 2. 全件照合。結果は標準出力と docs/checks/YYYY-MM-DD.md
```

1. `npm run catalog` の差分を見る。`files` が増えた・変わった（新しい月のファイル）、`license` が変わった、データセットが増減した、を確認する。デジタルまっぷの `updatedAt` は毎日変わるので、それだけなら気にしなくてよい
2. `npm run check` は `data/catalog.json` の `files` を取りに行くので、1 の後に走らせれば新しいファイルの分も差分として出る
3. `docs/checks/YYYY-MM-DD.md` の「判断・対応」に、NG・注意ごとの原因と対応を書く（下の「差分が出たとき」）
4. `git checkout data/catalog.json` で一覧の変更を戻し、記録ファイルだけをコミットして PR を出す（`docs/check-YYYY-MM-DD` など）。データの更新が要るなら、下の「差分が出たとき」の手順で別の PR にする（チェックの記録とデータ更新を混ぜない）

一部だけ見るときは `npm run check -- <id> <id>...`（標準出力だけ。記録ファイルは書かない）。

終了コードは NG が1件でもあれば 1、なければ 0。かかる時間は全件で1分ほど（2026-10-24 時点で111件、58秒）。環境変数 `CHECK_NG_FILE=<path>` を付けると NG の id をそのファイルに1行1件で書く。

## GitHub Actions

`docs/ci/data-check.yml`（GitHub Actions のワークフロー。Actions の「データチェック」→ Run workflow で手動起動）が上の手順を回す。

**まだ動いていない**: 本来の置き場所 `.github/workflows/` へのファイル追加は `workflow` 権限のあるトークンでないと push できず、作業用トークンに無かったため `docs/ci/` に置いてある。原さんが `git mv docs/ci/data-check.yml .github/workflows/` を PR にする（または GitHub の画面でファイルを作る）と使える。

1. `npm run catalog` → `npm run check`（`CHECK_NG_FILE` 付き）
2. 一覧の変更を戻し、`docs/checks/YYYY-MM-DD.md` だけの PR（`docs/check-YYYY-MM-DD-run<N>`）を作る。本文に結果と一覧の違い（追加・削除・updatedAt 以外の変更）
3. NG があれば、実行時の develop から別ブランチ（`data/update-YYYY-MM-DD-run<N>`）を切り、NG の id だけ `npm run catalog -- <id>...` → `npm run data -- <id>...` → `npm run progress` → `npm test` して**下書き** PR を作る

どちらの PR も人が中身を見て、記録の「判断・対応」を書いてからマージする。下書きのデータ更新は「差分が出たとき」の表で原因を確かめてから（変換の不具合なら閉じて `fix/…` で直す）。

- 定期実行（`schedule`）はコメントアウトしてある。有効にするかは原さんが決める（案: 毎月20日 9:00 JST）
- Actions が PR を作るには、リポジトリの Settings → Actions → General → Workflow permissions で「Allow GitHub Actions to create and approve pull requests」を有効にする必要がある（未設定。原さんの判断）
- `GITHUB_TOKEN` で作った PR では他のワークフローが動かない（今は PR で動くワークフローが無いので影響なし）
- デプロイはしない

## 確かめる項目

データセットごとに OK / 注意 / NG を出す。

| 項目 | NG になる条件 | 意味 |
|---|---|---|
| 出典・ライセンス項目 | `title`, `publisher`, `sourcePageUrl`（http(s)）, `license.id/name/url/basis` のどれかが空 | API の `attribution`（CC BY の出典表示）が作れない |
| レコードファイルの有無 | 配信対象（`openData: true` かつ converter 実装済み）なのに `data/records/<id>.json` が無い／配信対象でないのにある（全件実行時のみ） | 配信の状態とファイルが食い違っている |
| 索引の整合 | `data/records-index.json` の件数・列・取得日などがレコードファイルと違う | `npm run data` の後に索引だけ古い |
| 取得・変換 | 元ファイルが取れない（404 等）、変換で例外、0件 | 公開元の URL 変更・形式変更 |
| 元ファイルの一覧 | 記録の `sourceFiles` の URL とカタログの `files` が違う | 新しい月・年のファイルが出た（`npm run catalog` 後） |
| 件数 | 記録と取り直した結果で件数が違う | |
| 列名と型 | 列名・`string`/`number` の並びが違う。説明・単位だけ違うときもNG | 元データの列変更、または数値判定が変わった |
| 加工内容 | `processing` の文言が違う | 変換スクリプトを変えたのにデータを作り直していない |
| レコード内容 | 並び順を無視して、片方にだけある行がある（例を3件ずつ表示）。行は同じで順番だけ違うときもNG | 元データの更新、または変換の不具合 |

「注意」は、NG があるデータについて元ファイルの `Last-Modified` やカタログの `updatedAt` も新しくなっているときに出る（＝元データが更新された証拠）。内容が同じでこれらだけ新しいものは問題なしとして件数だけ出す（デジタルまっぷの CSV は毎日書き出し直され、`Last-Modified` だけ変わる。LinkData は `Last-Modified` を返さない）。

API の出力（`/datasets/:id/records`）は `data/records/<id>.json` をそのまま返すので、ここでは照合しない。全データセットが API から読めて件数が合うことは `npm test`（「served の全データセットのレコードが読める」）で確かめている。

## 差分が出たとき

まず「元データが変わった」のか「こちらの変換が悪い」のかを見分ける。手がかり:

- 注意に `Last-Modified` / 更新日の変化が出ている、`files` に新しい月が増えた → 元データの更新の可能性が高い
- 元ファイルをブラウザ・`curl` で開いて、差分の例に出た行が本当にそうなっているかを見る
- 変換スクリプトを最近変えた、列の型だけが変わった、全行が変わった → 変換の不具合を疑う

| 原因 | 対応 |
|---|---|
| 元データの更新（新しい月・行の追加修正など） | `npm run catalog`（必要なら）→ `npm run data -- <id>` → 出力を目で確認 → `npm run progress` → `npm test` → `data/…` ブランチで PR。PR 本文に check の結果を貼る |
| 変換の不具合 | `scripts/convert.ts` などを直し、再発を防ぐテスト・確認を足し、`npm run data -- <id>` で作り直して `fix/…` で PR |
| 元ファイルが取れない・形式が変わった | URL を一次情報（`sourcePageUrl`）で確かめ、カタログ・converter を直す。直せなければ Issue に状況を書く |
| ライセンス・出典表記の変化（`license` の差分、公開元ページの文言変更） | **データを更新せず原さんに確認**。記録と PR 本文に「何がどう変わったか」を書く |
| 新しいデータセット・新しい列に個人名などが入った | **配信する前に原さんに確認**（AGENTS.md「ライセンスのルール」） |

## 結果の記録

- 全件実行すると `docs/checks/YYYY-MM-DD.md`（JST の日付）が作られる。同じ日に再実行すると上書きされる
- 「判断・対応」の行を手で書き換えて、原因・対応・出した PR を残す。NG が無くても「NGなし」と書く
- 記録ファイルはコミットする（後から「いつ何を確かめたか」を追えるように）

## やってはいけないこと

- main・develop に直接 push しない・force push しない。ブランチを切って develop への PR を出す（main へのマージは本番リリース。docs/DEPLOY.md）
- PR を自分でマージしない
- 手でデプロイしない（`wrangler deploy` など。AGENTS.md「絶対に守ること」）
- 個人名を含む新しいデータ、ライセンスが変わったデータを、原さんの確認なしに配信しない
- チェックの結果を見ずにデータを丸ごと作り直さない（差分の理由が分からなくなる）
