# 松本市オープンデータの出典と利用条件

[データセット別の出典一覧](ATTRIBUTION.md) から、同梱した各 JSON の公開元、ライセンス、取得日、加工内容を確認できます。ID はファイル名の `.json` を除いた部分です。

## 利用条件

[松本市オープンデータサイト](https://www.city.matsumoto.nagano.jp/soshiki/5/4172.html) と [バス情報データの公開ページ](https://www.city.matsumoto.nagano.jp/soshiki/222/88191.html) の表示を根拠に、現在同梱しているレコードを [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja) として扱っています。一覧にだけ掲載している資料は個別に確認してください。実装コードの [MIT License](../LICENSE) は市のデータや外部資料には適用されません。

[松本市オープンデータ利用規約の第 2 項（PDF）](https://www.city.matsumoto.nagano.jp/uploaded/attachment/13394.pdf) と [CC BY 4.0 の第 3 条](https://creativecommons.org/licenses/by/4.0/legalcode.ja) に従い、共有時には出典とライセンスへのリンク、加工履歴を残してください。自分で集計・編集した場合はその旨も追記します。第三者の権利やプライバシーにも配慮してください。

## 出典の記載例

> 出典　松本市 DX推進本部「[年齢別男女別人口](https://linkdata.org/work/rdf1s10410i)」（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得）。Code for Matsumoto が月別の TSV を JSON に変換し、基準年月を付けて結合。空欄を null、数値だけの列を数値型に変換。

## API から使う場合

| 取得方法 | 出典・利用条件の確認先 |
| --- | --- |
| REST | 詳細の `data.attribution.text` と `data.license`。レコード・集計では `meta.attribution.text` と `meta.license` |
| MCP | `describe_dataset`、`query_records`、`aggregate_records` が返す `attribution` |
| CSV・Parquet・JSON | 同じ ID の `GET /datasets/{id}` で詳細を取得し、出典文をファイルと一緒に保存します。ダウンロード応答の `Link` ヘッダーがあれば、詳細とライセンスの URL を直接たどれます |

## GitHub から直接使う場合

1. [records/](records/) の JSON から `datasetId` を確認し、**同じコミット**の [出典一覧](ATTRIBUTION.md) で ID を探します。例えば [年齢別男女別人口の出典](ATTRIBUTION.md#nenreibetsu-danjobetsu) を参照してください。
2. 機械処理では [catalog.json](catalog.json) の `id` と照合します。名称・担当課・出典ページは `title`、`publisher`、`sourcePageUrl`、利用条件と判定根拠は `license` にあります。取得日・元ファイル・加工内容はレコードファイルの `retrievedAt`、`sourceFiles`、`processing` を参照してください。

[カタログ](catalog.json) には未配信の資料も載っています。`license.openData` が `false` の資料は再配布の許諾を確認できていないため、レコードを収録していません。公開元ごとの表記の違いは [データに関する記録](../docs/DATA_ISSUES.md#ライセンス出典の表記) を参照してください。

## 列の説明・位置の確認に使った資料

[索引](records-index.json) の列定義と API の `columns` には次の資料を使っています。列の `standard` で参照した規格を確認できます。

- [項目名の英訳](../catalog/ods-terms.json) は、デジタル庁「[自治体標準オープンデータセット・データ項目定義書 A](https://www.digital.go.jp/resources/open_data/municipal-standard-data-set-test)」から Code for Matsumoto が項目名と英語名を抽出・整理しました。[デジタル庁の利用条件（公共データ利用規約第 1.0 版）](https://www.digital.go.jp/copyright-policy)
- [GTFS の列の説明とコード表](../catalog/gtfs-fields.json) は、MobilityData が管理する [GTFS Schedule リファレンス日本語版](https://gtfs.org/ja/documentation/schedule/reference/) の説明の冒頭と列挙値を Code for Matsumoto が抜粋・整形しました。[サイトのライセンス表示](https://github.com/MobilityData/gtfs.org#license) に基づく [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) です。バスの時刻表など、松本市が提供するデータ自体の条件は上記を参照してください。
- 緯度・経度の項目名には [W3C Basic Geo Vocabulary](https://www.w3.org/2003/01/geo/) を参照しています。

一部の地図データには市の元ファイルに緯度・経度が 2 組あります。Code for Matsumoto は両方を残し、[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)（ODbL）や [国土地理院](https://maps.gsi.go.jp/) の住所検索結果などと照合して、採用候補と根拠を追記しています。[照合に使った資料と判定の詳細](../scripts/fixes.ts)
