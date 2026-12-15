# 松本市オープンデータの出典と利用条件

[データセット別の出典一覧](ATTRIBUTION.md) から、同梱した各 JSON の公開元、ライセンス、取得日、加工内容を確認できます。ID はファイル名の `.json` を除いた部分です。

## 利用条件

[松本市オープンデータサイト](https://www.city.matsumoto.nagano.jp/soshiki/5/4172.html) と [バス情報データの公開ページ](https://www.city.matsumoto.nagano.jp/soshiki/222/88191.html) の表示を根拠に、現在同梱しているレコードを [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja) として扱っています。この条件は実装コードや、一覧にだけ掲載している資料には一律に適用されません。

[松本市オープンデータ利用規約の第 2 項（PDF）](https://www.city.matsumoto.nagano.jp/uploaded/attachment/13394.pdf) と [CC BY 4.0 の第 3 条](https://creativecommons.org/licenses/by/4.0/legalcode.ja) に従い、共有時には出典とライセンスへのリンク、加工履歴を残してください。自分で集計・編集した場合はその旨も追記します。第三者の権利やプライバシーにも配慮してください。

## 出典の記載例

> 出典　松本市 DX推進本部「[年齢別男女別人口](https://linkdata.org/work/rdf1s10410i)」（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得）。Code for Matsumoto が月別の TSV を JSON に変換し、基準年月を付けて結合。空欄を null、数値だけの列を数値型に変換。

## GitHub から直接使う場合

1. [records/](records/) の JSON から `datasetId` を確認し、**同じコミット**の [出典一覧](ATTRIBUTION.md) で ID を探します。例えば [年齢別男女別人口の出典](ATTRIBUTION.md#nenreibetsu-danjobetsu) を参照してください。
2. 機械処理では [catalog.json](catalog.json) の `id` と照合します。名称・担当課・出典ページは `title`、`publisher`、`sourcePageUrl`、利用条件と判定根拠は `license` にあります。取得日・元ファイル・加工内容はレコードファイルの `retrievedAt`、`sourceFiles`、`processing` を参照してください。

[カタログ](catalog.json) には未配信の資料も載っています。`license.openData` が `false` の資料は再配布の許諾を確認できていないため、レコードを収録していません。公開元ごとの表記の違いは [データに関する記録](../docs/DATA_ISSUES.md#ライセンス出典の表記) を参照してください。
