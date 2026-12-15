# 元データの不備・表記ゆれ・改善したい点

市の公開データについて気づいたことを書きためる場所。データを直す前に、まずここに事実と根拠を残す。

- 書き方: 1件1行。**id**（全体に関わるものは「全体」）、**事実**、**根拠**（URL・行・列など、確かめ直せるもの）、**提案**、**対応**
- 対応の区分: **市へ**（公開元で直してもらうのがよい。連絡はオーナーが判断）／**API側**（このリポジトリで直せる。直したら PR を書き添える）／**記録のみ**（いまは何もしない）
- 候補は `npm run scan [-- <id>...]`（`scripts/scan-records.ts`、`data/records` を読むだけ）で拾える。個人名や連絡先は転載せず、該当する列と問題点だけを書く
- 片付いたら行を消さず、対応欄に「済: PR #…」と書く
- 確実な誤字だけ `scripts/fixes.ts` の対応表で変換時に直す（元の表記は列の description と加工内容に残る）。「とみられる」程度のものは直さない

## ライセンス・出典の表記

[松本市オープンデータサイト](https://www.city.matsumoto.nagano.jp/soshiki/5/4172.html) の明示を根拠に、次の表記の違いがある配信データを CC BY 4.0 として扱う（2026-10-24、[Issue #6](https://github.com/code-for-matsumoto/matsumoto-opendata-api/issues/6)）。

| id | 事実 | 根拠 | 提案 | 対応 |
|---|---|---|---|---|
| 全体（LinkData） | ファイルの見出しのライセンスが「CC BY 3.0」 | LinkData の各ファイル（例 https://linkdata.org/work/rdf1s10410i ）。市サイト https://www.city.matsumoto.nagano.jp/soshiki/5/4172.html は CC-BY4.0 | 市サイトの表記に揃えてもらう | 記録のみ（#6） |
| 全体（デジタルまっぷ） | 利用規約は CC BY 4.0 だが、著作物について CC BY 2.1 JP に触れる条項がある | 松本デジタルまっぷの利用規約 | 同上 | 記録のみ（#6） |
| 全体（LinkData 一覧） | 古い年のファイル 2 件が「PD」表記 | LinkData の公式一覧 https://linkdata.org/download/rdf1s9163i/link/matsumoto_opendata_list_linkdata.txt の「ライセンス」列 | 同上 | 記録のみ（#6） |
| `kanko-riyosha-nenbetsu` ほか観光 | オープンデータ一覧の担当課「観光プロモーション課」・「延利用客数」と、ページ上の「観光ブランド課」・「延利用者数」が食い違う | https://www.city.matsumoto.nagano.jp/soshiki/76/70854.html 、catalog の notes | 一覧を現行の課名・用語に揃えてもらう。API はページ上の表記（延利用者数）を使っている | 市へ（#6） |

## 更新の検出

| id | 事実 | 根拠 | 提案 | 対応 |
|---|---|---|---|---|
| 全体（デジタルまっぷ） | CSV が毎日書き出し直され、中身が同じでも `Last-Modified` と一覧の更新日（`updatedAt`）が毎日変わる | `npm run check` の記録 [checks/2026-10-24.md](checks/2026-10-24.md)（30件が内容同じで日付だけ新しい） | 更新の判定は日付でなく中身の照合（`npm run check`）で行う。`npm run catalog` は、デジタルまっぷの updatedAt をほかが変わらない限り前の値のまま残す | API側（対処済み） |
| 全体（LinkData） | ダウンロード URL が `Last-Modified` を返さない | `curl -I https://linkdata.org/download/rdf1s8757i/link/matsumoto_barber.txt` | 更新は一覧の「最終更新日」と中身の照合で判断する | 記録のみ |
| `shimin-katsudo-dantai` | ページの「更新日」は 2026-10-14 のままだが、サーバーの `Last-Modified` は 2026-10-24 01:03 JST | https://www.city.matsumoto.nagano.jp/soshiki/49/3539.html | `updatedAt` はページの表記のまま。中身の照合で判断 | 記録のみ |
| `opendata-list-matsumoto-city-digital-map` | 「登録日」「最終更新日」列が全件空 | `npm run scan -- opendata-list-matsumoto-city-digital-map` | 埋めてもらえると更新の検出に使える | 市へ |

## 一覧（データの目録）の誤り

| id | 事実 | 根拠 | 提案 | 対応 |
|---|---|---|---|---|
| `opendata-list-matsumoto-city-digital-map` | 「消火栓」（opendata_250）の URL が `lid=123`（別レイヤー）を指している | 同データの 消火栓 の行。正しくは https://www2.wagmap.jp/matsumoto/OpenDataDetail?lid=250&mids=9 | URL の修正 | 市へ（#8） |
| `opendata-list-matsumoto-city-digital-map` | 「避難場所_地震時」（opendata_68, lid=68）が載っているが、現行のデジタルまっぷの一覧に無い | 同データの行と https://www2.wagmap.jp/matsumoto/OpenData | 一覧から外すか、公開を再開するか | 市へ（#8） |
| `wagmap-bus-routes` | バス路線（map_8）の一部レイヤーで、一覧上のデータ名と説明（路線）が食い違う | https://www2.wagmap.jp/matsumoto/OpenData?mids=8&pno=1 、`scripts/build-catalog.ts` の bus の処理 | API は1データセットに統合し、行の「バス系統」「分類」を見るよう notes に書いた | API側（済） / 市へ |

## 個別データの中身

| id | 事実 | 根拠 | 提案 | 対応 |
|---|---|---|---|---|
| `haikibutsu-shobun` `haikibutsu-unpan` `tokubetsu-haikibutsu-unpan` `tokubetsu-haikibutsu-shobun` | 「許可番号」が指数表記（`1.3620005407E10`）。**元ファイル（LinkData の txt）にこの文字列のまま入っている**（変換側ではない）。仮数は11桁ぶんの数字が全部残っていて（`1.361000133E10` のような末尾0の省略だけ）、桁は失われていない。全124件とも `E10`、戻すと 136… で始まる11桁 | 各元ファイル（https://linkdata.org/work/rdf1s9890i ）の許可番号列。全データの文字列列を走査して、指数表記はこの4件の許可番号だけ | 市に文字列で出し直してもらう | API側 済: PR #17（数字の並びのまま `13620005407` に戻す。計算・推測はしない。列の description に記載） |
| `haikibutsu-unpan` `haikibutsu-shobun` | 許可番号に指数表記でない10桁の値が10件（`2014184281`、`2024143821` など）。ほかは11桁で、先頭の0（長野県の許可の `020…`）が数値化で落ちたもの | 元ファイルの許可番号列 | 先頭に0を補って11桁に | API側 済: PR #40（`2014184281`（unpan 1件）、`2043039520`（1件）・`2024143821`（6件）・`2024033844`（2件、以上 shobun）を `0` + 値に置き換え。オーナーの判断で元の10桁は残さない。根拠: 環境省「産業廃棄物処理業者及び特別管理産業廃棄物処理業者に係る許可番号取扱要領について」（平成12年 衛環21号） https://www.env.go.jp/hourei/11/000164.html （平成12年度までの都道府県は都道府県番号2桁の10桁）、環境省「…許可番号等取扱要領について（通知）」（令和3年） https://www.env.go.jp/content/900479564.pdf （11桁、1〜3桁目の都道府県市番号は長野県 020、4桁目の業の種類もこの4件と合う）、産廃情報ネット（さんぱいくん）許可業者検索 https://www2.sanpainet.or.jp/sanpai/search.php/ （「10桁の許可番号の場合、先頭に0を付けて11桁としてください」とある。2026-10-24 11:40 JST ごろ閲覧）） |
| `tokubetsu-haikibutsu-unpan` | 列名が「許可番号,」（末尾にカンマ）。「積替え保管あり　許可品目の限定あり」が2回あり、2つ目は「なし」の誤りとみられる（API では `_2` を付けて区別） | 元ファイルの #property 行 | 列名の修正 | 列名は API側 済: PR #21（`許可番号`）、PR #39（2つ目の「あり」→ `積替え保管なし　許可品目の限定あり`。「積替え保管なし」の品目の列の後ろにあり、同じ市の haikibutsu-unpan では同じ位置が「積替え保管なし　許可品目の限定あり」のため。値の 0/1 は元のまま、元の列名は列の description）。元ファイルの修正は市へ |
| `haikibutsu-*` | 「許可品目(…)」の 0/1 列が文字列型（列名の「許可」で数値化を止めている） | `scripts/lib.ts` の `KEEP_STRING`。`npm run scan` | `KEEP_STRING` の「許可」を「許可番号」などに絞る（型が変わるので利用者への影響に注意） | API側 |
| `haikibutsu-shobun` `tokubetsu-haikibutsu-shobun` `public-facility` `river-suishitsu` `wagmap-1106` `wagmap-223` `wagmap-25` | 完全に同じ行が重複（11 / 2 / 227 / 60 / 2 / 2 / 1 件） | `npm run scan` | 元データの重複か、区別する列が抜けているかを市に確認。API は元のまま | 市へ |
| `cashless-public-list` | 列名が「施設名,」（末尾にカンマ）、「備考」が全件空 | 元ファイルの #property 行 | 列名の修正 | 列名は API側 済: PR #21（`施設名`）。備考の全件空は市へ |
| `nouchi-tenyo` | 「道路敷地面積(㎡)」が3回ある（API では `_2` `_3`）。区分の見出しが抜けているとみられる | 元ファイルの #property 行 | 列名の修正 | API側 済: PR #39（`_2` → `その他の敷設用地件数`、`_3` → `その他の敷設用地面積(㎡)`。市の統計書「J 農林水産業」1009 地区別農地転用の状況 https://www.city.matsumoto.nagano.jp/uploaded/attachment/22419.pdf の見出しと値（平成30年 本庁管内 17件・12,546㎡ など）で確認）。元ファイルの修正は市へ |
| `wagmap-66` `wagmap-67` `wagmap-123` `wagmap-261` | 「緯度」「経度」が2組ある（API では2組目に `_2`）。多くの行はほぼ同じ値（例 137.959673 と 137.959673000003）だが、緯度か経度で 0.0005 度（約50m）超ずれる行が 避難所 159行中25行・避難場所 58行中17行・福祉避難所 60行中1行・指定文化財 398行中13行ある。福祉避難所「デイサービスセンター　ツクイ松本」は (137.972034, 36.238038) と (137.964221…, 36.218655…) で約2km。1組目が (0, 0) の行（避難所4行・避難場所1行）や、1組目の緯度が「136.1926」（2組目は 36.1925…、指定文化財）の行もある | 元 CSV（`data/records` の `緯度`・`緯度_2` などを突き合わせ） | どちらが正しいか市に確認。API は2組とも元のまま | 一部 API側 済: PR #38。2組とも元のまま残し、決められた15行（避難所7・避難場所4・福祉避難所1・指定文化財3）に `緯度経度_採用`（1か2）と `緯度経度_採用_根拠`（理由と出典）を付けた。決め方: 片方が (0, 0) や緯度の範囲外・別の町の値なら他方。そうでなければ OpenStreetMap の同名施設（Nominatim https://nominatim.openstreetmap.org/ ）や国土地理院の住所検索（号・番地まで当たったもの https://msearch.gsi.go.jp/address-search/AddressSearch ）、上高地公式ウェブサイト「沢渡（さわんど）駐車場周辺案内」 https://www.kamikochi.or.jp/access/sawando/ 、松本市「松本市波田公民館」 https://www.city.matsumoto.nagano.jp/site/chiku-info/4248.html で、片方がはっきり近く他方が遠いときだけ。対応表は `scripts/fixes.ts`。**決めていない41行**（`緯度経度_採用` は null、根拠の列に2組の距離）: 2組とも同じ敷地の中か、住所検索が大字までしか当たらず差（50〜300m）を判断できないもの。市への報告 docs/CITY_REPORT.md 項目28（避難所18行・避難場所13行）・項目31（指定文化財10行）で、どちらの組が正しいか尋ねている。大きく離れて未決: 避難場所「穴沢運動公園」（1690m、取出121）・「白骨運動場」（925m）・「波田学院校庭」（381m）、避難所「信州大学」（342m、2組とも構内）、指定文化財「黒川堰追平隧道」（289m）・「入山の御殿桜」（285m）・「矢久のアカマツ」（229m）。市に確認 |
| `wagmap-66` `wagmap-67` | 列名が途中で切れている（「要援護者優」「想定収容人」）。Shapefile の列名の長さ制限によるとみられる | 元 CSV の見出し | 列名の修正 | 一部 API側 済: PR #39（wagmap-66「要援護者優」→「要援護者優先」、wagmap-67「想定収容人」→「想定収容人数」。市の「松本市の避難場所　一覧表」 https://www.city.matsumoto.nagano.jp/uploaded/attachment/125155.pdf の見出し。wagmap-67 は値も一覧表の人数と同じ）。PR #44: wagmap-66「想定収容人」→「洪水（100年に1度）」（見出しの付け違い。値「○」122・「×」3・「-」34 が一覧表の旧版（令和3年5月10日現在）https://www.city.matsumoto.nagano.jp/uploaded/attachment/10374.pdf の「洪水（100年に1度）」の列と、施設名が一致した154施設のすべてで同じ。ほかの列とは合わず、一覧表の想定収容人数の列はどれも数字。「-」は四賀・安曇・奈川の施設だけで、凡例に意味が無い）。wagmap-67「崖崩れ_土」→「崖崩れ・土石流・地滑り」（災害対策基本法 第49条の4 https://laws.e-gov.go.jp/law/336AC0000000223 ・同法施行令 第20条の4第2号 https://laws.e-gov.go.jp/law/337CO0000000288 の「崖崩れ、土石流及び地滑り」。値「○」41・「×」16・「※」1 は現行の一覧表 125155.pdf の同じ列と合う。Shapefile の列名の長さ制限（Shift_JIS で10バイト）で切れ、「、」が「_」になったとみられる（原因は推測））。元の列名と出典は列の description。見出しの付け違いと「-」の意味は市へ（CITY_REPORT.md 項目29） |
| `wagmap-67` | 「想定収容人」（API では PR #39 から「想定収容人数」）に「10,000 第1～4駐車場合わせて」があり、列全体が文字列型 | 元 CSV | 注記は備考へ | 市へ |
| `gakkou-souran` `koukou-seitosu` | 統計の「…」（該当なし・秘匿）が数値列に混ざり、列全体が文字列型 | 例: gakkou-souran の短期大学・私立の行 | API で「…」を null にして数値型にする案（加工内容に書く） | API側 済: PR #20（「…」は null、元の表記は `<列名>_注記`。nogyo の「…」も同様） |
| `river-suishitsu` | 「<0.5」「>30」「2.4×10^2」「5.9×１0」（全角混じり）など不等号・指数の文字があり、測定値の列が文字列型。列名「メチレンブル一活性物質」は長音が漢字の「一」 | 元ファイル https://linkdata.org/work/rdf1s8720i | 列名の修正は市へ。値は文字列のまま（意味があるため） | 値は API側 済: PR #20（`<0.5` `>30` は null、`2.4×10^2` `4.4×10` は数値に直し、元の表記は `<列名>_注記`）。列名は API側 済: PR #21（`メチレンブルー活性物質[MBAS](mg/L)`） |
| `river-suishitsu` | 「溶存酸素[DO]」の `<0.5` 36件はすべて支所（安曇24・奈川6・梓川6）の H27〜H29。この3年の支所の90行は DO が 0.5〜1、SS が 10 前後で、他の年（DO 10 前後、SS 1〜4）と逆。BOD にも他の年は SS に多い `<1` が入る（例: 元ファイル行番号 581 奈川・寄合渡 H27 は BOD `<1`・SS 9.8・DO `<0.5`、H26 の 580 は BOD `<0.5`・SS 3・DO 9.8）。SS と DO（または BOD・SS・DO の3列）が入れ替わっているとみられる。「透視度」の `<30` 121件は 120件が旧松本市管内の H12〜H18（H12〜H17 は `>30` が0件、H19 以降は `<30` が0件）と H30 の1件で、`>30` の誤記の可能性 | 元ファイル https://linkdata.org/download/rdf1s8720i/link/river_suishitsu.txt | 市に確認。API は値も扱い（`<0.5` `<30` は null と注記）も元のまま | 市へ: docs/CITY_REPORT.md 項目19・20 |
| `wagmap-251` | 「容量（台帳）」に「不明」が4件、「水利管理番号」に全角・半角の数字が混在 | 元 CSV | 表記の統一 | 市へ |
| `jinkou-nenreibetsu` | 「年齢」に「不詳」（7件）があり列が文字列型 | 元ファイル | 元の表記のまま。必要なら列の説明に書く | API側 済: PR #20（年齢は数値型、「不詳」の行は null で `年齢_注記` に「不詳」） |
| `wagmap-251` | 「容量（台帳）」に「不明」4件 | 元 CSV | — | API側 済: PR #20（null と `容量（台帳）_注記`） |
| `wagmap-34` | 「定員」が「18名」「1ユニット9名」のように単位や文章付きで、数値の列にならない | 元 CSV | 数値と単位を分けてもらう | API側 済: PR #39（「定員」を数値・単位「人」にし、数字だけでない元の表記 36件は `定員_注記`。「1ユニット9名」は 9。「登録29、通い15、宿泊9」2件は1つの数にできないので null で注記に残す）。元ファイルは市へ |
| `public-facility` `wagmap-24` `wagmap-33` | 「料金_基本」が「310円」「無料」「未定」のように単位や語付きで、数値の列にならない。「料金_詳細」は「大人310円、小中学生無料」のように区分ごとの料金を書いた文 | 元ファイル（public-facility は LinkData、wagmap-24・33 は CSV） | 数値と単位を分けてもらう | API側 済: PR #42（「料金_基本」を数値・単位「円」にし、「無料」は 0（オーナーの判断）。数字だけでない元の表記は `料金_基本_注記`（public-facility 17件・wagmap-24 15件・wagmap-33 15件）。「未定」（wagmap-24・33 各1件）は null。public-facility の「700」4件は数字だけで注記なし）。「料金_詳細」は1つの数にできないので文字列のまま。元ファイルは市へ |
| 全体（LinkData の統計） | 「年次」「年度」が和暦（`H12`、`平成25年度` など）で西暦の列が無い（iryou-byousho, iryou-shisetsu, kogyo, koukou-seitosu, koukou-teacher, museum-jyoukyo, nouchi-tenyo, noyochi-riyoken, river-suishitsu, tennyu-todoufuken, kenchiku-kensuu, matsumotojou-riyoujoukyou） | `npm run scan` | API で西暦の列を足す案（観光の Excel では済） | API側 済: PR #18（12件に `年次_西暦` / `年度_西暦` の数値列を追加、元の列は残す） |
| `wagmap-901` | 「住所」が全件空（シェアサイクルステーション） | 元 CSV https://www2.wagmap.jp/matsumoto/matsumoto/opendata/map_29/CSV/opendata_901.csv | 住所を埋めてもらう | 市へ |
| `wagmap-25` `wagmap-23` `wagmap-26` `wagmap-28` `wagmap-29` `wagmap-250` `wagmap-27` ほか | 全件空の列が多い（wagmap-250 消火栓は 36 列、wagmap-25 は電話番号・利用可能曜日など 8 列） | `npm run scan` | API で全件空の列を落とす案（列が変わるので慎重に） | 記録のみ |
| `medicalcorporation-clinic` `medicalcorporation-hospital` | 緯度・経度の列（`http://www.w3.org/2003/01/geo/wgs84_pos#lat` など）が全件空で、列名が URI のまま | 元ファイル | 位置を埋めるか列を外してもらう | 市へ |
| `elementary-and-junior-high-school-district-choukaibetsu` | 「学校ID」「ポリゴン_ファイル名」など 7 列が全件空 | 元ファイル | 記録のみ | 記録のみ |
| `homevisitmassage` | 「業務の種類」が 17 件空。表記が「あん摩ﾏｯｻｰｼﾞ指圧」（半角カナ）「あん摩マッサ－ジ指圧」（全角ハイフン）「あん摩マッサージ指圧」と揺れ、区切りも「、」「・」が混在。「はり、きゅうきゅう」という誤記らしき値もある | 元ファイル https://linkdata.org/work/rdf1s9152i | 表記の統一を市へ。API は元のまま | 「はり、きゅうきゅう」は API側 済: PR #21（「はり、きゅう」）。表記の揺れ・空欄は市へ（API は元のまま） |
| `homevisitmassage` `medicalcorporation-*` `shimin-katsudo-dantai` ほか | 氏名が「姓　名」の全角スペース区切り。施設名・営業者名にも全角スペースが多い（「株式会社　○○」） | `npm run scan` 以前の走査 | 元の表記のまま（検索するときは空白を無視するよう利用者向けに書く案） | 記録のみ |
| `shimin-katsudo-dantai` | 住所欄に代表者以外の個人名と役割が含まれる行がある。代表者欄に複数名（「、」「・」区切り、「（共同代表）」）や肩書き（「理事長　」）が混在。市外（長野市・塩尻市・安曇野市・横浜市など）の住所を含む。空欄は代表者 33・〒と住所 74・リンク 104 件。活動分野 5・18・20 の表は 0 件 | https://www.city.matsumoto.nagano.jp/soshiki/49/3539.html 、PR #11 | 住所欄の個人名は市へ伝える候補。API は元の表記のまま（2026-10-24 配信と決定） | 市へ |
| `ivento-itiran` | 「開催時期」に全角・半角数字や空白の混在（「10月末～  　　11月１０日頃」）、事業名の誤記らしき「Sustianable」 | 元ファイル | 表記の統一 | 「Sustianable」は API側 済: PR #21（「Sustainable」）。数字・空白の混在は市へ |
| `wagmap-24` `public-facility` | 「①天然芝…、②人口芝」（人工芝の誤記）、時間に「土；日」（全角セミコロン）や「：」が混在 | 元 CSV | 表記の統一 | 「人口芝」は API側 済: PR #21（「人工芝」）。「；」「：」の混在は市へ（誤字ではなく表記の揺れなので元のまま） |
| `gtfs-guruttomatsumotobus1` `gtfs-guruttomatsumotobus2` | shapes.txt はあるが、trips.txt の shape_id がほぼ空（バス1: 588便中0便、バス2: 360便中2便）。shapes の点（バス1 4545点）を便・経路の線として使えない | 各 feed.zip の trips.txt・shapes.txt（2026-10-24 取得、feed_version「2026/08/01改正-見える化ver2.6d」） | trips に shape_id を入れてもらう。API は元のまま | 市へ |
| `chiku-chokai-ichiran` | 一覧が「令和５年４月１日現在」のまま（掲載ページの更新日も 2023年4月1日）。ごみ収集日程表（令和8年度）の対応表には一覧に無い「市営浅間南団地」（本郷）がある | https://www.city.matsumoto.nagano.jp/soshiki/49/3577.html 、https://www.city.matsumoto.nagano.jp/soshiki/53/104597.html | 最新の一覧を出してもらう | 市へ |
| `chiku-chokai-ichiran` `gomi-shushu-nittei` | 同じ町会の表記が2つの資料で違う: 「東源池」/「東源地」（町会一覧・「お住まいの地区名…」・避難所の一覧がいずれも「池」なので、収集日程表の「地」が誤記）、「梅ヶ枝町」/「梅が枝町」、「同心口張」/「同心口張町」、「神林寺家」/「寺屋」、「寿竹渕」/「竹淵」、「大仏・一の海」/「一ノ海」。町会一覧は地区名を付けた名前（「今井上新田」）、対応表は付けない名前（「上新田」）で、そのままでは突き合わせられない | 各元ファイル（`npm run data` の出力を突き合わせ） | 表記の統一。町会コードがあれば両方に付けてもらう | 一部 API側 済: PR #39（gomi-shushu-nittei の「東源地」→「東源池」、「梅が枝町」→「梅ヶ枝町」、「寺屋」→「寺家」、「竹淵」→「竹渕」、「一ノ海」→「一の海」。市の「松本市地区別町会一覧」 https://www.city.matsumoto.nagano.jp/uploaded/attachment/70201.pdf と「お住まいの地区名を知りたい場合」 https://www.city.matsumoto.nagano.jp/site/chiku-info/57661.html の表記。東源池は避難の一時集合場所の一覧などでも「池」で、ふりがなからの「地」の推測は採らなかった。元の表記は列の description）。**未決**: 「同心口張」/「同心口張町」は町会一覧が「同心口張」、避難所の一覧（ https://www.city.matsumoto.nagano.jp/uploaded/attachment/121774.pdf ）と「お住まいの地区名…」のふりがな（どうしんこうばりちょう）が「町」付きで決められないので元のまま。地区名を付けるかどうかの違いと町会コードは市へ。市への報告 docs/CITY_REPORT.md: 項目36（以前「東源池」を誤記としていたのを「東源地」が誤記に訂正）、項目37（「同心口張」/「同心口張町」のどちらが正式か） |
| `gomi-shushu-nittei` | 対応表の町会名が「・」区切りだが、「千手・駒越」「三反田・奈良尾」のように「・」を含む町会名もあり（町会一覧では1町会）、1町会ずつに分けられない。安曇だけ「、」区切り | ページ内の「地区名・町会名」の表 | 区切りを変えるか1町会1行の表にしてもらう。API は区分ごとに元の表記のまま | 市へ |
| `gomi-shushu-nittei` `gomi-wakekata` | 収集日（日付×品目）と分け方（品目×区分）が、レイアウトされたPDF（カレンダー・イラスト入りチラシ）にしかなく、表として取り出せない。日程表の「本郷A1」はセルのリンクが「本郷A」の部分だけ | 各PDF（pdftotext -layout で列がずれる） | CSV 等でも出してもらう（アプリ「さんあ～る」用のデータがあるはず） | 収集日は API側 済: PR #25（`gomi-shushu-bi`、pdftotext -bbox の座標で 39/41 区分）、PR #37（奈川・安曇を足して 41/41 区分）。CSV 化は市へ |
| `gomi-wakekata` `gomi-shori-jiten` | 品目別の分け方は「ごみ処理辞典（ごみだす）」（五十音別10ページ）に品目・形態・区分・収集・持ち込み・備考のHTMLの表があるが、オープンデータ一覧に載っているのは分け方・出し方のPDF（2831）だけ。サイトの著作権・免責事項は許可のない転載・改変を認めていない | https://www.city.matsumoto.nagano.jp/life/5/40/266/ 、https://www.city.matsumoto.nagano.jp/soshiki/5/4172.html 、https://www.city.matsumoto.nagano.jp/site/userguide/58387.html | ごみ処理辞典をオープンデータ一覧に載せる（できれば CSV）よう市に確認。API はカタログだけ（openData: false、converter: null） | 市へ |
| `gomi-shushu-bi`（奈川） | 奈川の日程表だけ、カレンダーのマス（日付の無いマス）に「◎ 6月25日（木） 粗大ごみ 戸別収集」などの案内が入っていて、品目とマスの対応を確かめられない | https://www.city.matsumoto.nagano.jp/uploaded/attachment/124223.pdf | 案内は欄外に出してもらう。API は奈川を配信していない | API側 済: PR #37（空きマスの案内を読み飛ばし、案内の日付と「◎」のマスを照合。185件。全12か月を画像と目視で照合）。案内を欄外に出すのは市へ（記録のみ） |
| `gomi-shushu-bi`（安曇） | 安曇は「くらしのカレンダー」（9ページ、別の様式）で、他の 40 区分と同じ読み方ができない。凡例が無く、略号（「プラ資」「大プラ」など）の説明をPDFから確かめられない。表紙の「令和8年度」は画像で文字が無い。7月の見出しの英字が「JUN」（和風月名は「ふみづき」）になっている | https://www.city.matsumoto.nagano.jp/uploaded/attachment/124181.pdf （3ページ目の右上） | 様式を揃えるか CSV を出してもらう | API側 済: PR #37（1日1行の表として日付・曜日の行に品目欄を割り当て、月は和風月名で決めた。201件。全12か月を画像と目視で照合。品目の説明は「◎」以外 null）。「JUN」の誤記・凡例が無いことは記録のみ |
| `gomi-shushu-bi` | 同じ品目の略号が地区で違う（「雑・ペ・蛍・ス」「雑・蛍・ス・ラ」「小・電・蛍・体」、「プラ資・埋」「プラ資・埋・ペ」「プラ資・埋ペ・生」など）。2行に折り返した略号（「スチール缶・その他金属」「雑・ペ・蛍・小・ス」など）や四賀の「資源」「雑・蛍・ス・ラ」は凡例から説明を確かめられない。「休」の印は文字でなく取れない | 各日程表PDFの凡例 | 品目コードの表を出してもらう。API は略号のまま、説明は確実なものだけ（それ以外は null、94件） | 記録のみ |
| `gomi-shushu-nittei` `gomi-shushu-bi` `gomi-wakekata` | 日程表PDFに「令和８年４月１日から、組織改革により「環境業務課」から「資源循環推進課」に変わります」とあるが、オープンデータ一覧・カタログの担当課は「環境業務課」 | 各日程表PDFの下端 | 一覧の担当課を直してもらう | API側 済: PR #29（カタログの担当課を資源循環推進課に）。一覧は市へ |
| `chiku-chokai-ichiran` `shimin-katsudo-dantai` | カタログの担当課が「地域づくり課」だったが、掲載ページのお問い合わせ先は「地域づくり支援課」 | https://www.city.matsumoto.nagano.jp/soshiki/49/3577.html 、https://www.city.matsumoto.nagano.jp/soshiki/49/3539.html （2026-10-24 確認） | ページの表記に合わせる | API側 済: PR #29 |
| `shimin-katsudo-dantai` | 団体名にゼロ幅空白（U+200B）が入っている（「労働者協同組合​ワーカーズコープ…」） | ページの HTML | API で除去（html-table converter） | API側 済: PR #15 |
