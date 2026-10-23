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
  /** scripts/fetch-data.ts の変換方式。null は未対応 */
  converter: string | null;
};

export type Column = { name: string; type: "string" | "number"; description?: string; unit?: string };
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
