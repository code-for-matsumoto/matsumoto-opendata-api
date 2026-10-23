# 配信方式と Workers の制約

レコード本体（`data/records/<id>.json`）は Workers の静的アセットとして同梱し、`/datasets/{id}/records` のたびに Worker が `ASSETS` から JSON 全体を読み込んで `JSON.parse` し、`limit`（最大1000）・`offset` で切り出して返している。索引（`data/records-index.json`）は Worker にバンドルしている。

## 計測（2026-10-24、111件を配信）

| 項目 | 値 | 上限（Cloudflare Workers、[Limits](https://developers.cloudflare.com/workers/platform/limits/) 2026-10 時点） |
|---|---|---|
| Worker のバンドル（`wrangler deploy --dry-run`、アップロードはしない） | 1,327.57 KiB（gzip 179.88 KiB） | 64 MiB（非圧縮） |
| 静的アセットのファイル数 | 111 | Free 20,000 / Paid 100,000 |
| 静的アセットの合計 | 22.2 MB | （合計の上限なし） |
| 静的アセットの最大ファイル | `wagmap-250`（消火栓）4.0 MB、6,802件 | 1ファイル 25 MiB |
| 2番目以降 | `gtfs-guruttomatsumotobus1-stop-times` 3.5 MB（15,538件）、`gtfs-guruttomatsumotobus2-stop-times` 1.9 MB、`choukaijinkou-setai` 1.4 MB | |
| `records-index.json`（バンドル内） | 156 KB | |
| 1リクエストの CPU（`JSON.parse` の目安。Node 22 で計測、5回平均） | `wagmap-250` 11.5 ms、GTFS バス1 stop-times 9.0 ms、`choukaijinkou-setai` 4.0 ms | Free 10 ms / Paid 既定 30 秒 |
| `wrangler dev` での応答（limit=1000、ローカル） | `wagmap-250` 25〜44 ms、stop-times 24〜26 ms、小さいデータ 7 ms | |
| メモリ | `wagmap-250` を parse するとヒープが約 14 MB 増える | isolate あたり 128 MB（同じ isolate の同時リクエストで共有） |

## 判断

- **Paid プランなら今の方式（静的アセット）のままでよい。** ファイル数・サイズ・バンドルとも上限に遠く、CPU も上限（30秒）に対して数十 ms 以下
- **Free プランだと、大きいファイル（3 MB 超の3件）の `JSON.parse` だけで CPU 10 ms 前後**になり、上限超え（Error 1102）が起きうる。本番の CPU 時間（Workers Logs）で確かめるまで断定はできない（isolate には多少の猶予がある）
- そのときの案（**提案のみ。未実装・Cloudflare のリソースは作っていない**）: レコードを1000件ずつの静的アセット（`<id>/<n>.json`）に分け、`offset` から該当する1〜2ファイルだけ読む。`limit` の上限が1000なので、1リクエストで parse するのは最大でも約 0.6 MB（`wagmap-250` で約 2 ms）。追加のサービス（R2・KV・D1）は要らず、API の形も変わらない
- 一括ダウンロード（2026-10-24 追加）: CSV / Parquet はビルド時に静的アセットとして作る（112 件で CSV 8.5 MB・Parquet 1.8 MB、最大ファイルは CSV 1.5 MB、生成は全件で約 1 秒）。1 ファイル 25 MiB・Free 20,000 ファイルの上限に収まるので R2 は不要。リクエスト時は ASSETS から返すだけ。都度 Parquet を作ると `wagmap-250` で 33〜36 ms かかり Free の CPU 上限を超えるため、ビルド時に作る
- 検索・絞り込み（2026-10-24 追加）は、読み込んだ全件を Worker 内で絞り込む（今の配信方式のまま）。`wrangler dev` での応答は `wagmap-250`（4.0 MB）で `q` 33〜46 ms・`min[経度]` 24〜30 ms（絞り込みなし 29〜42 ms）、GTFS バス1 stop-times（15,538件）で `q` 34〜50 ms（絞り込みなし 18〜21 ms）。Node 22 での CPU の目安は `JSON.parse` 8〜11 ms に対して `q` の照合が +10〜15 ms、`filter`/`min`/`max` は +1〜2 ms。Paid なら問題ないが、Free（10 ms）では大きいデータの `q` は上限を超えうる。そのときは正規化済みの検索用文字列を `npm run data` で作っておく、上の分割案と組み合わせるなどで減らせる（未実装）
- R2 / KV は「ファイルを置く場所」が変わるだけで parse の CPU は減らないので、今の規模では不要。D1 は検索・絞り込み（「今後のアイデア」）をやるときに検討する
- PLATEAU（3D都市モデル、未着手）のような大容量の原本は R2 に置く案（PROGRESS.md）
