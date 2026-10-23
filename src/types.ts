// データ一覧（data/catalog.json）とレコードファイル（data/records/<id>.json）の型。
// API利用者に返す形でもあるので、項目名は変えない（変えるときは API_DESIGN.md も直す）。

export type License = {
  /** SPDX 風の識別子。CC-BY-4.0 / unknown / all-rights-reserved など */
  id: string;
  name: string;
  url: string | null;
  /** true のものだけ API でレコードを配信する */
  openData: boolean;
  /** この判定の根拠（どのページに何と書いてあるか） */
  basis: string;
};

export type SourceFile = { url: string; format: string; label?: string };

export type Dataset = {
  id: string;
  title: string;
  category: string;
  publisher: string;
  source: "linkdata" | "wagmap" | "city-site" | "gtfs-data-jp" | "g-spatial";
  sourcePageUrl: string;
  /** 最新年のファイル（配信対象にするファイル） */
  files: SourceFile[];
  format: string;
  license: License;
  /** データが表す最新の時点・期間（例: "2026年1〜8月（各月1日現在）"） */
  latestPeriod: string | null;
  /** 公開元の最終更新日（YYYY-MM-DD） */
  updatedAt: string | null;
  description: string | null;
  notes: string[];
  /** scripts/convert.ts の変換方式。null は未対応 */
  converter: string | null;
};

/**
 * 列の型。Frictionless Table Schema の型名に合わせる。JSON 上の値は number/integer/year が数値、それ以外は文字列（空欄はどれも null）。
 * レコードファイル（data/records/<id>.json）の列は string/number だけで、細かい型は索引を作るときに値から決める（scripts/columns.ts）
 */
export type ColumnType = "string" | "number" | "integer" | "year" | "date" | "yearmonth" | "time" | "datetime";

/** 列の説明。Table Schema の field descriptor（name/title/type/format/description/constraints）に、titleEn・unit・codes・standard を足したもの */
export type Column = {
  name: string;
  type: ColumnType;
  /** Table Schema の format（time で hh:mm のときの "%H:%M" など。既定の書式なら省略） */
  format?: string;
  /** 日本語のラベル（列名が略号などで分かりにくいときだけ） */
  title?: string;
  /** 英語の項目名（自治体標準オープンデータセットの「項目名英語」など） */
  titleEn?: string;
  description?: string;
  unit?: string;
  /** コード値 → 意味 */
  codes?: Record<string, string>;
  constraints?: { enum?: (string | number)[] };
  /** 列の定義のよりどころ（"自治体標準オープンデータセット" / "GTFS"） */
  standard?: string;
};
export type Rec = Record<string, string | number | null>;

export type RecordsFile = {
  datasetId: string;
  /** 取得日（JST, YYYY-MM-DD） */
  retrievedAt: string;
  sourceFiles: { url: string; lastModified: string | null }[];
  /** 加工内容（CC BY の「変更した旨」の表示に使う） */
  processing: string;
  columns: Column[];
  records: Rec[];
};

export type Status = "served" | "pending" | "out_of_scope";
