# データセット別の出典

<!-- npm run progress で生成。手で編集しない -->

Code for Matsumoto が加工した [同梱レコード](records/) 全 112 件を ID 順に掲載しています。[利用条件と出典の記載例](README.md)

## barber

出典　松本市 食品・生活衛生課「[理容所のデータ](https://linkdata.org/work/rdf1s8757i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/barber.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## bath

出典　松本市 食品・生活衛生課「[公衆浴場のデータ](https://linkdata.org/work/rdf1s8757i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/bath.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## beauty

出典　松本市 食品・生活衛生課「[美容所のデータ](https://linkdata.org/work/rdf1s8757i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/beauty.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## cashless-public-list

出典　松本市 DX推進本部「[キャッシュレス決済導入窓口等一覧表](https://linkdata.org/work/rdf1s10182i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/cashless-public-list.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。誤字を直した: 列名「施設名,」→「施設名」

## chiku-chokai-ichiran

出典　松本市 地域づくり支援課「[松本市地区別町会一覧](https://www.city.matsumoto.nagano.jp/soshiki/49/3577.html)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/chiku-chokai-ichiran.json)

加工内容　PDFの表をテキスト化（pdftotext -layout）して1町会1行に変換。地区ごとの「計 N 町会」と末尾の「全 N 地区 N 町会」で件数を照合。末尾の町会合併の注記は含めない

## chikubetsu-nenreibetsu

出典　松本市 DX推進本部「[地区別年齢別人口](https://linkdata.org/work/rdf1s10407i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/chikubetsu-nenreibetsu.json)

加工内容　LinkDataのTSVをJSONに変換し、月別ファイルを「基準年月」列付きで連結。空欄はnull、数値だけの列は数値型に変換

## chikuchoukaibetsu

出典　松本市 DX推進本部「[地区町会別人口・世帯数](https://linkdata.org/work/rdf1s10409i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/chikuchoukaibetsu.json)

加工内容　LinkDataのTSVをJSONに変換し、月別ファイルを「基準年月」列付きで連結。空欄はnull、数値だけの列は数値型に変換

## choukaijinkou-setai

出典　松本市 DX推進本部「[町会別人口及び世帯数](https://linkdata.org/work/rdf1s8692i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/choukaijinkou-setai.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## chugakkou-gaikyou

出典　松本市 学校教育課「[中学校の概況](https://linkdata.org/work/rdf1s8708i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/chugakkou-gaikyou.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## cleaning

出典　松本市 食品・生活衛生課「[クリーニング場のデータ](https://linkdata.org/work/rdf1s8757i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/cleaning.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## elementary-and-junior-high-school-district-choukaibetsu

出典　松本市 学校教育課「[小中学校通学区域](https://linkdata.org/work/rdf1s9891i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/elementary-and-junior-high-school-district-choukaibetsu.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## gaikokujin-shukuhaku-getsubetsu

出典　松本市 観光ブランド課「[松本市外国人宿泊者数（月別・最新年）](https://www.city.matsumoto.nagano.jp/soshiki/76/70854.html)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/gaikokujin-shukuhaku-getsubetsu.json)

加工内容　Excelの最新年シート「2025R7」だけを取り出し、国・地域×月を縦持ちに変換。結合セルの地域区分を各行に展開、合計列・合計行を除外

## gaikokujin-shukuhaku-nenbetsu

出典　松本市 観光ブランド課「[松本市外国人宿泊者数（年別）](https://www.city.matsumoto.nagano.jp/soshiki/76/70854.html)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/gaikokujin-shukuhaku-nenbetsu.json)

加工内容　Excelの2シート（国・地域別、エリア別）を縦持ちに変換し連結。結合セルの地域区分を各行に展開、和暦を西暦に変換、合計行・対前年比行を除外

## gakkou-shisetsu

出典　松本市 学校教育課「[学校施設の概況](https://linkdata.org/work/rdf1s8719i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/gakkou-shisetsu.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## gakkou-souran

出典　松本市 DX推進本部「[学校総覧](https://linkdata.org/work/rdf1s8690i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gakkou-souran.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。数値の列に混ざる「…」「不詳」「&#60;0.5」などの記号はnull（「×10^n」は数値に直す）にして、元の表記を「&#60;列名&#62;_注記」列に残した

## gomi-shushu-bi

出典　松本市 資源循環推進課「[ごみ・資源物の収集日（令和8年度・地区別）](https://www.city.matsumoto.nagano.jp/soshiki/53/104597.html)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gomi-shushu-bi.json)

加工内容　地区別の日程表PDF（令和8年度）のカレンダーを pdftotext -bbox の文字の座標で読み、日付の数字のマスに品目の略号を割り当てて1日1品目1行にした。全日付が1回ずつあること・曜日・凡例にある略号か・凡例の「毎週◯曜日」の抜けが祝日と年末年始だけかを確かめ、確かめられない日程表は配信していない（なし）。奈川はカレンダーの空きマスにある粗大ごみ戸別収集の案内を読み飛ばし、案内の日付を「◎」のマスと照合した。安曇は様式の違う「くらしのカレンダー」（1日1行の表）で、日付・曜日の行ごとに品目欄の文字を割り当て、全日付・曜日・「◎」の日付を確かめた（7月の見出しの英字が「JUN」になっているため、月は和風月名「ふみづき」などで決めた）。奈川・安曇は全12か月をPDFの画像と目で突き合わせた。マスの中の「休」の印と、行事・粗大ごみの申し込み方法など欄外の案内は含まない

## gomi-shushu-nittei

出典　松本市 資源循環推進課「[ごみ・資源物収集日程表（令和8年度）](https://www.city.matsumoto.nagano.jp/soshiki/53/104597.html)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gomi-shushu-nittei.json)

加工内容　ページ内の「地区名・町会名」の表を日程表の区分（（Ａ）（Ｂ）など）ごとに1行にし、地区別の日程表PDFへのリンクを付けた。町会名は元の表記のまま（市の町会一覧と字が違うものだけ後述のとおり直した）。収集日（日付×品目）は gomi-shushu-bi にPDFのカレンダーから取り出している。誤字を直した: 「町会名」の「東源地」→「東源池」（1件）、「町会名」の「梅が枝町」→「梅ヶ枝町」（1件）、「町会名」の「寺屋」→「寺家」（1件）、「町会名」の「竹淵」→「竹渕」（1件）、「町会名」の「一ノ海」→「一の海」（1件）

## gtfs-guruttomatsumotobus1

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）松本駅・バスターミナル発着バス](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus1)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus1.json)

加工内容　GTFS-JP の zip に含まれるテーブル（中身が空のものを除く）の一覧を作成

## gtfs-guruttomatsumotobus1-agency

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）松本駅・バスターミナル発着バス：事業者情報（agency）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus1)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus1-agency.json)

加工内容　GTFS-JP の zip から agency.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus1-calendar

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）松本駅・バスターミナル発着バス：運行区分情報（calendar）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus1)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus1-calendar.json)

加工内容　GTFS-JP の zip から calendar.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus1-calendar-dates

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）松本駅・バスターミナル発着バス：運行日情報（calendar_dates）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus1)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus1-calendar-dates.json)

加工内容　GTFS-JP の zip から calendar_dates.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus1-fare-attributes

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）松本駅・バスターミナル発着バス：運賃属性情報（fare_attributes）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus1)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus1-fare-attributes.json)

加工内容　GTFS-JP の zip から fare_attributes.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus1-fare-rules

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）松本駅・バスターミナル発着バス：運賃定義情報（fare_rules）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus1)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus1-fare-rules.json)

加工内容　GTFS-JP の zip から fare_rules.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus1-feed-info

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）松本駅・バスターミナル発着バス：提供情報（feed_info）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus1)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus1-feed-info.json)

加工内容　GTFS-JP の zip から feed_info.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus1-routes

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）松本駅・バスターミナル発着バス：経路情報（routes）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus1)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus1-routes.json)

加工内容　GTFS-JP の zip から routes.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus1-shapes

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）松本駅・バスターミナル発着バス：描画情報（shapes）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus1)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus1-shapes.json)

加工内容　GTFS-JP の zip から shapes.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus1-stop-times

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）松本駅・バスターミナル発着バス：通過時刻情報（stop_times）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus1)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus1-stop-times.json)

加工内容　GTFS-JP の zip から stop_times.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus1-stops

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）松本駅・バスターミナル発着バス：停留所・標柱情報（stops）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus1)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus1-stops.json)

加工内容　GTFS-JP の zip から stops.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus1-translations

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）松本駅・バスターミナル発着バス：翻訳情報（translations）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus1)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus1-translations.json)

加工内容　GTFS-JP の zip から translations.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus1-trips

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）松本駅・バスターミナル発着バス：便情報（trips）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus1)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus1-trips.json)

加工内容　GTFS-JP の zip から trips.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus2

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）地域連携バス](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus2)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus2.json)

加工内容　GTFS-JP の zip に含まれるテーブル（中身が空のものを除く）の一覧を作成

## gtfs-guruttomatsumotobus2-agency

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）地域連携バス：事業者情報（agency）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus2)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus2-agency.json)

加工内容　GTFS-JP の zip から agency.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus2-calendar

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）地域連携バス：運行区分情報（calendar）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus2)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus2-calendar.json)

加工内容　GTFS-JP の zip から calendar.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus2-calendar-dates

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）地域連携バス：運行日情報（calendar_dates）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus2)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus2-calendar-dates.json)

加工内容　GTFS-JP の zip から calendar_dates.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus2-fare-attributes

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）地域連携バス：運賃属性情報（fare_attributes）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus2)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus2-fare-attributes.json)

加工内容　GTFS-JP の zip から fare_attributes.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus2-fare-rules

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）地域連携バス：運賃定義情報（fare_rules）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus2)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus2-fare-rules.json)

加工内容　GTFS-JP の zip から fare_rules.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus2-feed-info

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）地域連携バス：提供情報（feed_info）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus2)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus2-feed-info.json)

加工内容　GTFS-JP の zip から feed_info.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus2-routes

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）地域連携バス：経路情報（routes）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus2)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus2-routes.json)

加工内容　GTFS-JP の zip から routes.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus2-shapes

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）地域連携バス：描画情報（shapes）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus2)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus2-shapes.json)

加工内容　GTFS-JP の zip から shapes.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus2-stop-times

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）地域連携バス：通過時刻情報（stop_times）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus2)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus2-stop-times.json)

加工内容　GTFS-JP の zip から stop_times.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus2-stops

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）地域連携バス：停留所・標柱情報（stops）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus2)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus2-stops.json)

加工内容　GTFS-JP の zip から stops.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus2-translations

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）地域連携バス：翻訳情報（translations）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus2)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus2-translations.json)

加工内容　GTFS-JP の zip から translations.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## gtfs-guruttomatsumotobus2-trips

出典　松本市 公共交通課「[バス情報データ（GTFS-JP）地域連携バス：便情報（trips）](https://gtfs-data.jp/search?target_feed=matsumotocity/guruttomatsumotobus2)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/gtfs-guruttomatsumotobus2-trips.json)

加工内容　GTFS-JP の zip から trips.txt を取り出してJSONに変換。空欄はnull、緯度経度・順序・区分などの数値列だけ数値型に変換（ID・日付・時刻・色は文字列のまま）

## haikibutsu-shobun

出典　松本市 廃棄物対策課「[産業廃棄物処分業](https://linkdata.org/work/rdf1s9890i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/haikibutsu-shobun.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。「許可番号」の10桁の値9件に先頭の0を補って11桁にした

## haikibutsu-unpan

出典　松本市 廃棄物対策課「[産業廃棄物収集運搬業](https://linkdata.org/work/rdf1s9890i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/haikibutsu-unpan.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。「許可番号」の10桁の値1件に先頭の0を補って11桁にした

## hall

出典　松本市 食品・生活衛生課「[興行場のデータ](https://linkdata.org/work/rdf1s8757i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/hall.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## homevisitmassage

出典　松本市 保健総務課「[出張施術者](https://linkdata.org/work/rdf1s9152i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/homevisitmassage.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。誤字を直した: 「業務の種類」の「はり、きゅうきゅう」→「はり、きゅう」（1件）

## hotel

出典　松本市 食品・生活衛生課「[旅館業のデータ](https://linkdata.org/work/rdf1s8757i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/hotel.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## iryou-byousho

出典　松本市 保健総務課「[医療施設の状況（病床数）](https://linkdata.org/work/rdf1s8693i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/iryou-byousho.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。和暦の「年次」に西暦の数値列（年次_西暦）を追加（元の列はそのまま）

## iryou-shisetsu

出典　松本市 保健総務課「[医療施設の状況（施設数）](https://linkdata.org/work/rdf1s8693i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/iryou-shisetsu.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。和暦の「年次」に西暦の数値列（年次_西暦）を追加（元の列はそのまま）

## ivento-itiran

出典　松本市 DX推進本部「[イベント一覧](https://linkdata.org/work/rdf1s9164i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/ivento-itiran.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。誤字を直した: 「主なイベント事業名」の「Sustianable」→「Sustainable」（1件）

## jinkou-doutai

出典　松本市 DX推進本部「[人口動態](https://linkdata.org/work/rdf1s8703i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/jinkou-doutai.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## jinkou-nenreibetsu

出典　松本市 DX推進本部「[年齢別人口](https://linkdata.org/work/rdf1s8694i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/jinkou-nenreibetsu.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。数値の列に混ざる「…」「不詳」「&#60;0.5」などの記号はnull（「×10^n」は数値に直す）にして、元の表記を「&#60;列名&#62;_注記」列に残した

## kanko-riyosha-getsubetsu

出典　松本市 観光ブランド課「[松本市観光地延利用者数（月別・最新年）](https://www.city.matsumoto.nagano.jp/soshiki/76/70854.html)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/kanko-riyosha-getsubetsu.json)

加工内容　Excelの最終シート「R6~R7」の当年（下段）だけを取り出し、施設×月を縦持ちに変換。計・対前年比・合計行・前年比行を除外

## kanko-riyosha-nenbetsu

出典　松本市 観光ブランド課「[松本市観光地延利用者数（年別）](https://www.city.matsumoto.nagano.jp/soshiki/76/70854.html)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/kanko-riyosha-nenbetsu.json)

加工内容　Excelのクロス表（施設×年）を縦持ちに変換。和暦を西暦に変換、「－」をnullに、合計行・前年比の行と列を除外

## kenchiku-kensuu

出典　松本市 建築指導課「[建築確認・工事届・除却届件数](https://linkdata.org/work/rdf1s7816i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/kenchiku-kensuu.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。和暦の「年度」に西暦の数値列（年度_西暦）を追加（元の列はそのまま）

## kisho

出典　松本市 DX推進本部「[気象実況](https://linkdata.org/work/rdf1s8695i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/kisho.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## kogyo

出典　松本市 DX推進本部「[工業の状況](https://linkdata.org/work/rdf1s8220i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/kogyo.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。和暦の「年次」に西暦の数値列（年次_西暦）を追加（元の列はそのまま）

## koukou-seitosu

出典　松本市 学校教育課「[高等学校概況（生徒数）](https://linkdata.org/work/rdf1s8718i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/koukou-seitosu.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。和暦の「年度」に西暦の数値列（年度_西暦）を追加（元の列はそのまま）。数値の列に混ざる「…」「不詳」「&#60;0.5」などの記号はnull（「×10^n」は数値に直す）にして、元の表記を「&#60;列名&#62;_注記」列に残した

## koukou-teacher

出典　松本市 学校教育課「[高等学校概況（教員数）](https://linkdata.org/work/rdf1s8718i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/koukou-teacher.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。和暦の「年度」に西暦の数値列（年度_西暦）を追加（元の列はそのまま）

## matsumotojou-riyoujoukyou

出典　松本市 松本城管理課「[松本城利用状況](https://linkdata.org/work/rdf1s7815i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/matsumotojou-riyoujoukyou.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。和暦の「年度」に西暦の数値列（年度_西暦）を追加（元の列はそのまま）

## medicalcorporation-clinic

出典　松本市 保健総務課「[医療法人名簿（診察所）](https://linkdata.org/work/rdf1s9152i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/medicalcorporation-clinic.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## medicalcorporation-hospital

出典　松本市 保健総務課「[医療法人名簿（病院）](https://linkdata.org/work/rdf1s9152i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/medicalcorporation-hospital.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## menseki-jinkousetai

出典　松本市 DX推進本部「[地区別面積・人口及び世帯数](https://linkdata.org/work/rdf1s8696i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/menseki-jinkousetai.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## museum-jyoukyo

出典　松本市 博物館「[市立博物館観覧状況](https://linkdata.org/work/rdf1s8717i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/museum-jyoukyo.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。和暦の「年度」に西暦の数値列（年度_西暦）を追加（元の列はそのまま）

## nenreibetsu-danjobetsu

出典　松本市 DX推進本部「[年齢別男女別人口](https://linkdata.org/work/rdf1s10410i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/nenreibetsu-danjobetsu.json)

加工内容　LinkDataのTSVをJSONに変換し、月別ファイルを「基準年月」列付きで連結。空欄はnull、数値だけの列は数値型に変換

## nogyo

出典　松本市 DX推進本部「[農業の状況](https://linkdata.org/work/rdf1s8221i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/nogyo.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。数値の列に混ざる「…」「不詳」「&#60;0.5」などの記号はnull（「×10^n」は数値に直す）にして、元の表記を「&#60;列名&#62;_注記」列に残した

## nouchi-tenyo

出典　松本市 農業委員会事務局「[地区別農地転用の状況](https://linkdata.org/work/rdf1s8721i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/nouchi-tenyo.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。和暦の「年次」に西暦の数値列（年次_西暦）を追加（元の列はそのまま）。誤字を直した: 列名「道路敷地面積(㎡)_2」→「その他の敷設用地件数」、列名「道路敷地面積(㎡)_3」→「その他の敷設用地面積(㎡)」

## noyochi-riyoken

出典　松本市 農業委員会事務局「[農用地利用権設定状況](https://linkdata.org/work/rdf1s8722i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/noyochi-riyoken.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。和暦の「年次」に西暦の数値列（年次_西暦）を追加（元の列はそのまま）

## ooazachouchoubetsu

出典　松本市 DX推進本部「[大字町丁別人口・世帯数](https://linkdata.org/work/rdf1s10411i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/ooazachouchoubetsu.json)

加工内容　LinkDataのTSVをJSONに変換し、月別ファイルを「基準年月」列付きで連結。空欄はnull、数値だけの列は数値型に変換

## opendata-list-linkdata

出典　松本市 DX推進本部「[LINKDATAで掲載中のオープンデータ一覧](https://linkdata.org/work/rdf1s9163i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/opendata-list-linkdata.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## opendata-list-matsumoto-city-digital-map

出典　松本市 DX推進本部「[松本デジタルまっぷで掲載中のオープンデータ一覧](https://linkdata.org/work/rdf1s9163i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/opendata-list-matsumoto-city-digital-map.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## public-facility

出典　松本市 DX推進本部「[公共施設データ](https://linkdata.org/work/rdf1s9911i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/public-facility.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。誤字を直した: 「利用可能曜日」の「人口芝」→「人工芝」（1件）。「料金_基本」の単位付きの値（「310円」など）を数値（円）にし（「無料」は 0）、元の表記を「料金_基本_注記」に残した

## river-suishitsu

出典　松本市 環境保全課「[河川水質調査状況](https://linkdata.org/work/rdf1s8720i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/river-suishitsu.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。和暦の「年次」に西暦の数値列（年次_西暦）を追加（元の列はそのまま）。誤字を直した: 列名「メチレンブル一活性物質&#91;MBAS&#93;(mg/L)」→「メチレンブルー活性物質&#91;MBAS&#93;(mg/L)」。数値の列に混ざる「…」「不詳」「&#60;0.5」などの記号はnull（「×10^n」は数値に直す）にして、元の表記を「&#60;列名&#62;_注記」列に残した

## shimin-katsudo-dantai

出典　松本市 地域づくり支援課「[市民活動サポートセンター登録団体一覧](https://www.city.matsumoto.nagano.jp/soshiki/49/3539.html)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/shimin-katsudo-dantai.json)

加工内容　ページ内のHTMLの表（21表）を連結し、直前の見出しを「分類」列に、行内のリンク先を「リンク」列に追加。「＜外部リンク＞」の表示とセル内改行・ゼロ幅空白は除去、空欄はnull

## shogakkou-gaikyou

出典　松本市 学校教育課「[小学校の概況](https://linkdata.org/work/rdf1s8704i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/shogakkou-gaikyou.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## shokuhin-kyoka-eigyo

出典　松本市 食品・生活衛生課「[食品営業許可台帳](https://linkdata.org/work/rdf1s8748i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/shokuhin-kyoka-eigyo.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## syogyo

出典　松本市 DX推進本部「[商業の状況](https://linkdata.org/work/rdf1s8219i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/syogyo.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## tennyu-todoufuken

出典　松本市 DX推進本部「[都道府県別・月別転入転出者数](https://linkdata.org/work/rdf1s8691i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/tennyu-todoufuken.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。和暦の「年次」に西暦の数値列（年次_西暦）を追加（元の列はそのまま）

## tokubetsu-haikibutsu-shobun

出典　松本市 廃棄物対策課「[特別管理産業廃棄物処分業](https://linkdata.org/work/rdf1s9890i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/tokubetsu-haikibutsu-shobun.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## tokubetsu-haikibutsu-unpan

出典　松本市 廃棄物対策課「[特別管理産業廃棄物収集運搬業](https://linkdata.org/work/rdf1s9890i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/tokubetsu-haikibutsu-unpan.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。誤字を直した: 列名「許可番号,」→「許可番号」、列名「積替え保管あり　許可品目の限定あり_2」→「積替え保管なし　許可品目の限定あり」

## tosyokan-riyoujoukyou

出典　松本市 中央図書館「[図書館利用状況](https://linkdata.org/work/rdf1s7819i)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/tosyokan-riyoujoukyou.json)

加工内容　LinkDataのTSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-1100

出典　松本市 保健総務課「[医療救護所](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=1100&mids=41)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-1100.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-1101

出典　松本市 保健総務課「[病院](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=1101&mids=50)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-1101.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-1102

出典　松本市 保健総務課「[一般診療所](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=1102&mids=50)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-1102.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-1103

出典　松本市 保健総務課「[歯科診療所](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=1103&mids=50)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-1103.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-1104

出典　松本市 保健総務課「[助産所](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=1104&mids=50)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-1104.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-1105

出典　松本市 保健総務課「[あん摩マッサージ指圧・はり・きゅう施術所](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=1105&mids=50)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-1105.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-1106

出典　松本市 保健総務課「[柔道整復施術所](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=1106&mids=50)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-1106.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-1107

出典　松本市 保健総務課「[歯科技工所](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=1107&mids=50)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-1107.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-123

出典　松本市 消防防災課「[福祉避難所](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=123&mids=4)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/wagmap-123.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。緯度・経度の2組が約50m超ずれる1行のうち1行に、正しいとみられる組を「緯度経度_採用」で示した（根拠と出典は「緯度経度_採用_根拠」、元の2組はそのまま）

## wagmap-223

出典　松本市 公共交通課「[バス停留所](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=223&mids=8)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-223.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-23

出典　松本市 DX推進本部「[庁舎](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=23&mids=3)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-23.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-24

出典　松本市 DX推進本部「[教育・文化・スポーツ](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=24&mids=3)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/wagmap-24.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。誤字を直した: 「利用可能曜日」の「人口芝」→「人工芝」（1件）。「料金_基本」の単位付きの値（「310円」など）を数値（円）にし（「無料」は 0）、元の表記を「料金_基本_注記」に残した（1件は1つの数にできないので null）

## wagmap-25

出典　松本市 DX推進本部「[消防・防災](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=25&mids=3)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-25.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-250

出典　松本市 上水道課「[消火栓](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=250&mids=9)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-250.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-251

出典　松本市 消防防災課「[防火水槽](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=251&mids=9)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/wagmap-251.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。数値の列に混ざる「…」「不詳」「&#60;0.5」などの記号はnull（「×10^n」は数値に直す）にして、元の表記を「&#60;列名&#62;_注記」列に残した

## wagmap-26

出典　松本市 DX推進本部「[福祉・保健](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=26&mids=3)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-26.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-261

出典　松本市 文化財課「[指定文化財](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=261&mids=27)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/wagmap-261.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。緯度・経度の2組が約50m超ずれる13行のうち3行に、正しいとみられる組を「緯度経度_採用」で示した（根拠と出典は「緯度経度_採用_根拠」、元の2組はそのまま）。残る10行は決めていない

## wagmap-27

出典　松本市 保育課「[子育て施設](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=27&mids=25)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-27.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-28

出典　松本市 DX推進本部「[上下水道](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=28&mids=3)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-28.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-29

出典　松本市 DX推進本部「[その他](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=29&mids=3)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-29.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-30

出典　松本市 健康づくり課「[ＡＥＤ設置箇所](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=30&mids=21)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-30.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-31

出典　松本市 環境保全課「[公衆トイレ](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=31&mids=24)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-31.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-32

出典　松本市 DX推進本部「[公衆無線LANアクセスポイント](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=32&mids=23)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-32.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-33

出典　松本市 博物館「[博物館](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=33&mids=28)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/wagmap-33.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。「料金_基本」の単位付きの値（「310円」など）を数値（円）にし（「無料」は 0）、元の表記を「料金_基本_注記」に残した（1件は1つの数にできないので null）

## wagmap-34

出典　松本市 高齢福祉課「[介護サービス事業所](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=34&mids=22)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/wagmap-34.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。「定員」の単位付きの値（「18名」など）を数値（人）にし、元の表記を「定員_注記」に残した（2件は1つの数にできないので null）

## wagmap-35

出典　松本市 観光プロモーション課「[観光](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=35&mids=28)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-35.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-66

出典　松本市 消防防災課「[避難所](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=66&mids=4)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/wagmap-66.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。誤字を直した: 列名「要援護者優」→「要援護者優先」、列名「想定収容人」→「洪水（100年に1度）」。緯度・経度の2組が約50m超ずれる25行のうち7行に、正しいとみられる組を「緯度経度_採用」で示した（根拠と出典は「緯度経度_採用_根拠」、元の2組はそのまま）。残る18行は決めていない

## wagmap-67

出典　松本市 消防防災課「[避難場所](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=67&mids=5)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-24 取得） · [JSON](records/wagmap-67.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換。誤字を直した: 列名「想定収容人」→「想定収容人数」、列名「崖崩れ_土」→「崖崩れ・土石流・地滑り」。緯度・経度の2組が約50m超ずれる17行のうち4行に、正しいとみられる組を「緯度経度_採用」で示した（根拠と出典は「緯度経度_採用_根拠」、元の2組はそのまま）。残る13行は決めていない

## wagmap-901

出典　松本市 自転車推進課「[シェアサイクルステーション](https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=901&mids=29)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-901.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換。空欄はnull、数値だけの列は数値型に変換

## wagmap-bus-routes

出典　松本市 公共交通課「[バス路線（37レイヤー統合）](https://www2.wagmap.jp/matsumoto/OpenData?mids=8&pno=1)」（[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)、2026-10-23 取得） · [JSON](records/wagmap-bus-routes.json)

加工内容　松本デジタルまっぷのCSVをJSONに変換（37ファイルを連結）。空欄はnull、数値だけの列は数値型に変換
