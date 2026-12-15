# データチェック（元データと配信データの照合）

配信中のデータ（`data/records/<id>.json`）が、市の公開ファイルを今取り直して同じ変換をかけた結果と一致しているかを確かめる手順。作業ルール全般は [AGENTS.md](../AGENTS.md)。

## いつやるか

- 定期: GitHub Actions が毎月20日 9:00 JST に全件照合する（下の「GitHub Actions」。LinkData の月次データは毎月中旬に新しい月のファイルが出る）
- 変換スクリプト（`scripts/convert.ts`, `scripts/lib.ts`）を変えたとき（意図しない変化が無いかの確認）
- 利用者から「元データと違う」と言われたとき（`npm run check -- <id>`）

## 手順（手元で）

```sh
npm run catalog                 # 1. 一覧を取り直す（新しい年・月のファイルが出ていないか）
git diff --stat data/catalog.json
npm run check                   # 2. 全件照合。結果は標準出力
git checkout data/catalog.json  # 3. 照合のための一覧の変更は戻す
```

1. `npm run catalog` の差分を見る。`files` が増えた・変わった（新しい月のファイル）、`license` が変わった、データセットが増減した、を確認する。デジタルまっぷの `updatedAt` は毎日変わるので、それだけなら気にしなくてよい
2. `npm run check` は `data/catalog.json` の `files` を取りに行くので、1 の後に走らせれば新しいファイルの分も差分として出る
3. NG・注意があれば、下の「差分が出たとき」の手順で対応する。照合の結果はコミットしない

一部だけ見るときは `npm run check -- <id> <id>...`。PDF のデータ（`chiku-chokai-ichiran`・`gomi-shushu-bi`）の照合には Docker が要る。

終了コードは NG が1件でもあれば 1、なければ 0。かかる時間は全件で1分ほど（2026-10-24 時点で111件、58秒）。環境変数 `CHECK_REPORT=<path>` を付けると結果を Markdown でそのファイルに書く。

## GitHub Actions

[.github/workflows/data-check.yml](../.github/workflows/data-check.yml) が毎月20日 9:00 JST（と手動実行）に `npm run catalog` → `npm run check` を全件で行う。

- 結果は実行の Job Summary に出す
- NG があれば Issue「データチェックで NG（日付）」を立てる。対応は下の「差分が出たとき」で、手元で行う
- データ・ブランチ・記録はどれも push しない（PR も作らない）。公開リポジトリでは PR のブランチも誰でも見られるため、データの更新は内容と利用条件を確認してから人が行う
- 権限は `contents: read` と `issues: write` だけ
- ワークフローか `scripts/check-data.ts` を変えた PR でも動く（Issue は立てない）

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
| レコード内容 | 並び順を無視して、片方にだけある行がある（差分は件数のみ記録）。行は同じで順番だけ違うときもNG | 元データの更新、または変換の不具合 |

「注意」は、NG があるデータについて元ファイルの `Last-Modified` やカタログの `updatedAt` も新しくなっているときに出る（＝元データが更新された証拠）。内容が同じでこれらだけ新しいものは問題なしとして件数だけ出す（デジタルまっぷの CSV は毎日書き出し直され、`Last-Modified` だけ変わる。LinkData は `Last-Modified` を返さない）。

API の出力（`/datasets/:id/records`）は `data/records/<id>.json` をそのまま返すので、ここでは照合しない。全データセットが API から読めて件数が合うことは `npm test`（「served の全データセットのレコードが読める」）で確かめている。

## 差分が出たとき

まず「元データが変わった」のか「こちらの変換が悪い」のかを見分ける。手がかり:

- 注意に `Last-Modified` / 更新日の変化が出ている、`files` に新しい月が増えた → 元データの更新の可能性が高い
- ローカルで元ファイルを開き、配信中のファイルと比較する。取得・変換エラーの詳細は `npm run check -- <id>` で確認する。個別実行時のエラーには生データが含まれることがあるので、ログをそのまま公開しない
- 変換スクリプトを最近変えた、列の型だけが変わった、全行が変わった → 変換の不具合を疑う

| 原因 | 対応 |
|---|---|
| 元データの更新（新しい月・行の追加修正など） | `npm run catalog`（必要なら）→ `npm run data -- <id>` → 出力を目で確認 → `npm run progress` → `npm test` → `data/…` ブランチで PR。PR 本文には対象 ID・件数・変更の理由を書く |
| 変換の不具合 | `scripts/convert.ts` などを直し、再発を防ぐテスト・確認を足し、`npm run data -- <id>` で作り直して `fix/…` で PR |
| 元ファイルが取れない・形式が変わった | URL を一次情報（`sourcePageUrl`）で確かめ、カタログ・converter を直す。直せなければ Issue に状況を書く |
| ライセンス・出典表記の変化（`license` の差分、公開元ページの文言変更） | **データを更新せずオーナーに確認**。Issue と PR 本文に「何がどう変わったか」を書く |
| 新しいデータセット・新しい列に個人名などが入った | **ブランチを push する前にオーナーに確認**（AGENTS.md「ライセンスのルール」） |

## やってはいけないこと

- main・develop に直接 push しない・force push しない。ブランチを切って develop への PR を出す（main へのマージは本番リリース。docs/DEPLOY.md）
- PR を自分でマージしない
- 手でデプロイしない（`wrangler deploy` など。AGENTS.md「絶対に守ること」）
- 個人名を含む新しいデータ、ライセンスが変わったデータを、オーナーの確認なしに配信しない
- チェックの結果を見ずにデータを丸ごと作り直さない（差分の理由が分からなくなる）
