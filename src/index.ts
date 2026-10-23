// 松本市オープンデータ API（Hono + @hono/zod-openapi on Cloudflare Workers）
// 形の約束（API 利用者向け）は docs/API_DESIGN.md を参照。
// GET /openapi.json はこのファイルのルート定義（zod スキーマ）から生成する。ルートや項目を変えたらここの説明も直す（test/openapi.test.ts が食い違いを検出する）
import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";
import { cors } from "hono/cors";
import catalogJson from "../data/catalog.json";
import indexJson from "../data/records-index.json";
import {
  applyRecordFilter,
  conditionKey,
  decodeCursor,
  encodeCursor,
  matchesAll,
  norm,
  parseFields,
  parseRecordFilter,
  isNumeric,
  pick,
  refineHints,
  terms,
  unknownParams,
} from "./search.ts";
import type { Dataset, RecordsFile, Status } from "./types.ts";

type Env = { ASSETS: Fetcher; PUBLIC_BASE_URL?: string };
type Meta = Omit<RecordsFile, "records"> & { total: number };

const catalog = catalogJson as Dataset[];
const index = indexJson as Record<string, Meta>;
const byId = new Map(catalog.map((d) => [d.id, d]));

const statusOf = (d: Dataset): Status => (index[d.id] ? "served" : d.license.openData ? "pending" : "out_of_scope");

// ---- エラー ----
/** error.code の一覧。意味と次にすべきことは OpenAPI の Error スキーマに載る */
export const ERROR_CODES = {
  invalid_parameter: "400。クエリの値が不正（未知のパラメータ、範囲外、存在しない列名など。message に項目名・理由・使える列名）。値を直して再リクエストする",
  not_found: "404。そのパス・データセット ID が無い。GET /datasets で ID を確かめる",
  records_not_available:
    "404。データセットはあるがレコードを配信していない（status が pending か out_of_scope）。message の理由と出典ページを見て、必要なら公開元から直接取得する",
  internal_error: "500。サーバー側の不具合。時間をおいて再試行し、続くなら報告する",
} as const;
type ErrorCode = keyof typeof ERROR_CODES;

const ErrorSchema = z
  .object({
    error: z.object({
      code: z.enum(Object.keys(ERROR_CODES) as [ErrorCode, ...ErrorCode[]]).openapi({
        description:
          "固定のエラーコード。\n" +
          Object.entries(ERROR_CODES)
            .map(([k, v]) => `- \`${k}\`: ${v}`)
            .join("\n"),
        example: "not_found",
      }),
      message: z.string().openapi({ description: "日本語の説明。次に何をすればよいかを含む", example: "そのIDのデータセットはありません" }),
    }),
  })
  .openapi("Error", { description: "失敗時は必ずこの形" });

// ---- スキーマ ----
const LicenseSchema = z
  .object({
    id: z.string().openapi({ description: "SPDX 風の識別子。CC-BY-4.0 / unknown / all-rights-reserved など", example: "CC-BY-4.0" }),
    name: z.string().openapi({ description: "ライセンス名", example: "クリエイティブ・コモンズ 表示 4.0 国際" }),
    url: z.string().nullable().openapi({ description: "ライセンス本文の URL。不明なら null" }),
    openData: z.boolean().openapi({ description: "公開元がオープンデータとして明示しているか。true のデータだけレコードを配信する" }),
    basis: z.string().openapi({ description: "ライセンス判定の根拠（どのページに何と書いてあるか）" }),
  })
  .openapi("License", { description: "公開元が示すライセンス" });
const StatusSchema = z.enum(["served", "pending", "out_of_scope"]).openapi({
  description:
    "served=レコード配信中 / pending=オープンデータだが未整備（レコードは 404 records_not_available） / out_of_scope=オープンデータとして公開されていない（一覧のみ）",
  example: "served",
});
const AttributionSchema = z
  .object({
    text: z.string().openapi({ description: "そのまま表示に使える出典表記（CC BY の表示義務を満たす文）。レコードを使うときはこれを表示する" }),
    publisher: z.string().openapi({ description: "公開元", example: "松本市 DX推進本部" }),
    sourceUrl: z.string().openapi({ description: "公開元のページ URL" }),
    license: z.string().openapi({ description: "License.id と同じ", example: "CC-BY-4.0" }),
    retrievedAt: z.string().nullable().openapi({ description: "このAPIが元データを取得した日（JST, YYYY-MM-DD）。未配信なら null", example: "2026-10-23" }),
    changes: z.string().nullable().openapi({ description: "このAPIでの加工内容（CC BY の「変更した旨」）。未配信なら null" }),
  })
  .openapi("Attribution", { description: "出典表記" });
const ColumnTypeSchema = z.enum(["string", "number", "integer", "year", "date", "yearmonth", "time", "datetime"]).openapi("ColumnType", {
  description:
    "値の型（Table Schema の型名）。JSON の値は number / integer / year が数値、それ以外は文字列。date（YYYY-MM-DD）・yearmonth（YYYY-MM）・time（hh:mm[:ss]）・datetime は全値が ISO 形式の列だけで、和暦などの元表記の列は string。どの型でも空欄は null",
});
const ColumnSchema = z
  .object({
    name: z.string().openapi({ description: "列名。レコードのキー。公開元の表記のまま", example: "総数" }),
    type: ColumnTypeSchema,
    format: z.string().optional().openapi({ description: 'Table Schema の format。既定の書式でないときだけ（time で hh:mm なら "%H:%M"）' }),
    title: z.string().optional().openapi({ description: "日本語のラベル（列名が略号・URI などで分かりにくいときだけ）", example: "緯度" }),
    titleEn: z
      .string()
      .optional()
      .openapi({ description: "英語の項目名（自治体標準オープンデータセットの「項目名英語」など、出典があるものだけ）", example: "latitude" }),
    description: z.string().optional().openapi({ description: "列の説明（出典があるものだけ。推測では埋めない）" }),
    unit: z.string().optional().openapi({ description: "単位（わかるものだけ）", example: "人" }),
    codes: z
      .record(z.string(), z.string())
      .optional()
      .openapi({ description: "コード値 → 意味（GTFS の列挙型など）", example: { "0": "停留所", "1": "駅" } }),
    constraints: z
      .object({
        enum: z
          .array(z.union([z.string(), z.number()]))
          .optional()
          .openapi({ description: "取りうる値（codes のキー）" }),
      })
      .optional()
      .openapi({ description: "Table Schema の constraints" }),
    standard: z.string().optional().openapi({ description: "列の定義のよりどころ", example: "自治体標準オープンデータセット" }),
  })
  .openapi("Column", {
    description:
      "列定義。Frictionless Table Schema の field descriptor（name/title/type/format/description/constraints）に titleEn・unit・codes・standard を足したもの。説明は出典（変換時の注記、デジタル庁「自治体標準オープンデータセット」、GTFS リファレンス、手書きの catalog/columns.json）があるものだけ入る",
  });
const LinksSchema = z.object({
  self: z.string().openapi({ description: "このデータセットの詳細（GET /datasets/{id}）の絶対 URL" }),
  records: z.string().nullable().openapi({ description: "レコード（GET /datasets/{id}/records）の絶対 URL。served 以外は null" }),
});
const SummarySchema = z
  .object({
    id: z.string().openapi({ description: "データセット ID（英小文字・数字・ハイフン）。一度公開したら変えない", example: "nenreibetsu-danjobetsu" }),
    title: z.string().openapi({ description: "公開元のデータ名", example: "年齢別男女別人口" }),
    category: z.string().openapi({ description: "分類（公開元の分類に準じる）", example: "人口・世帯" }),
    publisher: z.string().openapi({ description: "公開元の部署", example: "DX推進本部" }),
    status: StatusSchema,
    license: LicenseSchema,
    latestPeriod: z.string().nullable().openapi({ description: "データが表す最新の時点・期間（自由記述）", example: "2026年1〜8月（各月1日現在）" }),
    updatedAt: z.string().nullable().openapi({ description: "公開元の最終更新日（YYYY-MM-DD）", example: "2026-08-12" }),
    recordCount: z.number().int().nullable().openapi({ description: "配信しているレコード数。served 以外は null", example: 880 }),
    links: LinksSchema,
  })
  .openapi("DatasetSummary", { description: "一覧の 1 件" });
const DetailSchema = SummarySchema.extend({
  description: z.string().nullable().openapi({ description: "公開元の説明" }),
  source: z.enum(["linkdata", "wagmap", "city-site", "gtfs-data-jp", "g-spatial"]).openapi({
    description:
      "取得元の種類。linkdata=LinkData / wagmap=松本デジタルまっぷ / city-site=市サイト / gtfs-data-jp=GTFSデータリポジトリ / g-spatial=G空間情報センター",
  }),
  sourcePageUrl: z.string().openapi({ description: "公開元のページ URL" }),
  files: z
    .array(
      z.object({
        url: z.string().openapi({ description: "元ファイルの URL" }),
        format: z.string().openapi({ description: "元ファイルの形式" }),
        label: z.string().optional().openapi({ description: "ファイルの名前・説明" }),
      }),
    )
    .openapi({ description: "配信対象にしている元ファイル（最新年のもの）" }),
  format: z.string().openapi({ description: "公開元の提供形式", example: "TSV / Excel / RDF（LinkData）" }),
  notes: z.array(z.string()).openapi({ description: "注意事項（配信しない理由、データの癖など）" }),
  columns: z.array(ColumnSchema).nullable().openapi({ description: "レコードの列定義（正）。served 以外は null" }),
  sourceFiles: z
    .array(
      z.object({
        url: z.string().openapi({ description: "実際に取得したファイルの URL" }),
        lastModified: z.string().nullable().openapi({ description: "取得時の Last-Modified（無ければ null）" }),
      }),
    )
    .nullable()
    .openapi({ description: "このAPIが取得した元ファイル。served 以外は null" }),
  attribution: AttributionSchema,
}).openapi("Dataset", { description: "データセットの詳細" });
const RecordSchema = z.record(z.string(), z.union([z.string(), z.number(), z.null()])).openapi("Record", {
  description:
    "1 行。キーは columns[].name、値は string / number / null（空欄）。データセットごとの列は components.schemas の `Record_<id>` か GET /datasets/{id} の columns を参照",
});

// ---- 組み立て ----
const base = (c: { env: Env; req: { url: string } }) => (c.env.PUBLIC_BASE_URL || new URL(c.req.url).origin).replace(/\/$/, "");

function attribution(d: Dataset) {
  const m = index[d.id];
  const text =
    `出典：${d.publisher === "松本市" ? "" : "松本市 "}${d.publisher}「${d.title}」（${d.sourcePageUrl}）` +
    `、${d.license.name}` +
    (m ? `、${m.retrievedAt}取得。matsumoto-opendata-api で加工（${m.processing}）` : "");
  return {
    text,
    publisher: `松本市 ${d.publisher}`,
    sourceUrl: d.sourcePageUrl,
    license: d.license.id,
    retrievedAt: m?.retrievedAt ?? null,
    changes: m?.processing ?? null,
  };
}

function summary(d: Dataset, b: string) {
  const status = statusOf(d);
  return {
    id: d.id,
    title: d.title,
    category: d.category,
    publisher: d.publisher,
    status,
    license: d.license,
    latestPeriod: d.latestPeriod,
    updatedAt: d.updatedAt,
    recordCount: index[d.id]?.total ?? null,
    links: { self: `${b}/datasets/${d.id}`, records: status === "served" ? `${b}/datasets/${d.id}/records` : null },
  };
}

function detail(d: Dataset, b: string) {
  const m = index[d.id];
  const { converter: _, ...rest } = d;
  return { ...rest, ...summary(d, b), columns: m?.columns ?? null, sourceFiles: m?.sourceFiles ?? null, attribution: attribution(d) };
}

const err = (code: ErrorCode, message: string) => ({ error: { code, message } });

// OpenAPI の example は実データから作る（ベース URL は wrangler dev の既定）
const EX_BASE = "http://localhost:8787";
const EX_ID = "nenreibetsu-danjobetsu";
const exDataset = byId.get(EX_ID);
const exRecords = [
  { 年齢: "0歳", 総数: 1253, 男: 675, 女: 578, 基準年月: "2026-01" },
  { 年齢: "1歳", 総数: 1425, 男: 710, 女: 715, 基準年月: "2026-01" },
];

const app = new OpenAPIHono<{ Bindings: Env }>({
  defaultHook: (r, c) => {
    if (!r.success) return c.json(err("invalid_parameter", r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")), 400);
  },
});
app.use("*", cors());
app.notFound((c) => c.json(err("not_found", `${new URL(c.req.url).pathname} はありません。GET /datasets から始めてください`), 404));
app.onError((e, c) => {
  console.error(e);
  return c.json(err("internal_error", "サーバー内部のエラーです"), 500);
});

const json = (schema: z.ZodType, description: string, example?: unknown) => ({
  content: { "application/json": { schema, ...(example === undefined ? {} : { example }) } },
  description,
});
const errors = {
  404: json(ErrorSchema, "not_found: 未定義のパス", err("not_found", "/nothing はありません。GET /datasets から始めてください")),
  500: json(ErrorSchema, "internal_error: サーバー側の不具合", err("internal_error", "サーバー内部のエラーです")),
};
const IdParam = z.object({
  id: z.string().openapi({
    param: { name: "id", in: "path" },
    description: "データセット ID（GET /datasets の data[].id）",
    example: EX_ID,
  }),
});

// データセットごとのレコードの形（data/records-index.json の columns から生成。手で書かない）
for (const [id, m] of Object.entries(index)) {
  const shape = Object.fromEntries(
    m.columns.map((col) => {
      const t =
        col.type === "integer" || col.type === "year" ? z.number().int().nullable() : isNumeric(col.type) ? z.number().nullable() : z.string().nullable();
      const desc = [
        col.title,
        col.titleEn,
        col.description,
        col.unit && `単位: ${col.unit}`,
        col.type !== "string" && col.type !== "number" && col.type !== "integer" && `型: ${col.type}`,
        col.codes &&
          `コード: ${Object.entries(col.codes)
            .map(([k, v]) => `${k}=${v}`)
            .join(", ")}`,
      ]
        .filter(Boolean)
        .join("。");
      return [col.name, desc ? t.openapi({ description: desc }) : t];
    }),
  );
  app.openAPIRegistry.register(
    `Record_${id}`,
    z.object(shape).openapi({
      description: `${byId.get(id)?.title ?? id}（${id}）の 1 行。GET /datasets/${id}/records の data の要素。列定義の正は GET /datasets/${id} の columns`,
    }),
  );
}

// ---- ルート ----
export const routes = {
  root: createRoute({
    method: "get",
    path: "/",
    operationId: "getRoot",
    tags: ["meta"],
    summary: "API の入口",
    description: "API の名前・説明と、データセット一覧・OpenAPI への絶対 URL を返す",
    responses: {
      200: json(
        z.object({
          data: z.object({
            name: z.string().openapi({ description: "API の名前" }),
            description: z.string().openapi({ description: "API の説明" }),
            links: z.object({
              datasets: z.string().openapi({ description: "GET /datasets の絶対 URL" }),
              openapi: z.string().openapi({ description: "GET /openapi.json の絶対 URL" }),
            }),
          }),
        }),
        "入口",
      ),
      500: errors[500],
    },
  }),
  listDatasets: createRoute({
    method: "get",
    path: "/datasets",
    operationId: "listDatasets",
    tags: ["datasets"],
    summary: "データセット一覧",
    description:
      "松本市が公開するデータセットの一覧（オープンデータでないものも含む）。最初にここで ID と status を調べ、served のものは links.records からレコードを取得する。q と各条件で絞り込める（条件はすべて AND）。ページングは無く該当する全件を返す",
    request: {
      query: z.object({
        q: z.string().optional().openapi({
          description:
            "キーワード。ID・タイトル・説明・分類・公開元・形式・列名・列の説明の部分一致。空白区切りは AND。全角半角・大文字小文字・ひらがなカタカナの違いは無視する",
          example: "人口",
        }),
        status: StatusSchema.optional().openapi({ description: "status で絞り込む（配信中だけなら served）。省略時は全件" }),
        category: z.string().optional().openapi({ description: "分類の完全一致（data[].category の値。q と同じく正規化して比べる）", example: "人口・世帯" }),
        format: z.string().optional().openapi({ description: "公開元の提供形式の部分一致（例 CSV、PDF、GTFS）", example: "CSV" }),
        source: DetailSchema.shape.source.optional().openapi({ description: "取得元の種類で絞り込む" }),
      }),
    },
    responses: {
      200: json(
        z.object({
          data: z.array(SummarySchema),
          meta: z.object({
            total: z.number().int().openapi({ description: "data の件数（絞り込み後）" }),
            counts: z
              .object({ served: z.number().int(), pending: z.number().int(), out_of_scope: z.number().int() })
              .openapi({ description: "絞り込み前の status 別件数" }),
          }),
        }),
        "一覧",
        exDataset && { data: [summary(exDataset, EX_BASE)], meta: { total: 1, counts: countStatus() } },
      ),
      400: json(
        ErrorSchema,
        "invalid_parameter: status / source の値が不正、または未知のパラメータ",
        err("invalid_parameter", 'status: Invalid option: expected one of "served"|"pending"|"out_of_scope"'),
      ),
      500: errors[500],
    },
  }),
  getDataset: createRoute({
    method: "get",
    path: "/datasets/{id}",
    operationId: "getDataset",
    tags: ["datasets"],
    summary: "データセットの詳細（列定義・出典・ライセンス）",
    description: "説明、元ファイル、列定義（columns）、出典表記（attribution）、ライセンスを返す。レコードの列の意味・型・単位はここの columns が正",
    request: { params: IdParam },
    responses: {
      200: json(z.object({ data: DetailSchema }), "詳細", exDataset && { data: detail(exDataset, EX_BASE) }),
      404: json(ErrorSchema, "not_found: その ID のデータセットが無い", err("not_found", "そのIDのデータセットはありません")),
      500: errors[500],
    },
  }),
  listRecords: createRoute({
    method: "get",
    path: "/datasets/{id}/records",
    operationId: "listRecords",
    tags: ["records"],
    summary: "レコード（絞り込み・列の選択・ページ送り）",
    description:
      "status が served のデータセットのレコード。data の各要素の形はデータセットごとに異なり、meta.columns（GET /datasets/{id} の columns と同じ）か components.schemas の `Record_<id>` に列ごとの型・説明がある。" +
      "q（全列の部分一致）、filter[列名]=値（完全一致）、min[列名] / max[列名]（数値・日付・時刻の列の以上・以下）で絞り込める。条件はすべて AND で、meta.total は絞り込み後の件数。列名は meta.columns の name。" +
      "fields で返す列を選べる。既定は 50 件で、続きは meta.hasMore が true の間 links.next（cursor 付きの URL）をたどる（offset でも可）。結果が複数ページになる最初のページでは meta.hints に列ごとの値の例と数値の範囲を返す。" +
      "使うときは meta.attribution.text を表示する（CC BY）",
    request: {
      params: IdParam,
      query: z.object({
        limit: z.coerce.number().int().min(1).max(1000).default(50).openapi({ description: "1 ページの件数。1〜1000（既定 50）", example: 50 }),
        offset: z.coerce
          .number()
          .int()
          .min(0)
          .optional()
          .openapi({
            description: "先頭から何件飛ばすか。0 以上（既定 0）。cursor と同時には使えない。前の応答の meta.nextOffset を入れる（絞り込み条件は同じまま）",
            example: 0,
          }),
        cursor: z.string().optional().openapi({
          description:
            "続きを取るための不透明な文字列。前の応答の meta.nextCursor をそのまま入れる（links.next に入っている）。同じ絞り込み条件（q / filter / min / max）と一緒に使う。offset と同時には使えない",
        }),
        fields: z.string().optional().openapi({
          description:
            "返す列をカンマ区切りで選ぶ（繰り返しも可）。省略時は全列。存在しない列名は 400（使える列名を message に返す）。meta.columns も選んだ列だけになる",
          example: "年齢,総数,基準年月",
        }),
        q: z.string().optional().openapi({
          description: "キーワード。どれかの列の値に部分一致する行（空白区切りは AND）。全角半角・大文字小文字・ひらがなカタカナの違いは無視する",
          example: "0歳",
        }),
        filter: z
          .record(z.string(), z.string())
          .optional()
          .openapi({
            param: { style: "deepObject", explode: true },
            description:
              "列ごとの完全一致。`filter[列名]=値`（列名・値は URL エンコードする。例 `filter%5B%E5%B9%B4%E9%BD%A2%5D=0%E6%AD%B3` は filter[年齢]=0歳）。同じ列を繰り返すと OR。文字列は q と同じ正規化で比べ、数値列は数値として比べる。存在しない列名は 400（使える列名を message に返す）",
            example: { 基準年月: "2026-08" },
          }),
        min: z
          .record(z.string(), z.string())
          .optional()
          .openapi({
            param: { style: "deepObject", explode: true },
            description:
              "数値・日付・時刻の列の下限（以上）。`min[列名]=値`（数値、date は YYYY-MM-DD、yearmonth は YYYY-MM、time は hh:mm）。値が null の行は対象外。type が string の列に使うと 400",
            example: { 総数: "1000" },
          }),
        max: z
          .record(z.string(), z.string())
          .optional()
          .openapi({
            param: { style: "deepObject", explode: true },
            description: "数値・日付・時刻の列の上限（以下）。`max[列名]=値`（形は min と同じ）。値が null の行は対象外。type が string の列に使うと 400",
            example: { 総数: "2000" },
          }),
      }),
    },
    responses: {
      200: json(
        z.object({
          data: z.array(RecordSchema),
          meta: z.object({
            datasetId: z.string().openapi({ description: "データセット ID" }),
            total: z.number().int().openapi({ description: "絞り込み後のレコード数" }),
            limit: z.number().int().openapi({ description: "適用した limit" }),
            offset: z.number().int().openapi({ description: "このページの先頭の位置（cursor を使ったときも入る）" }),
            hasMore: z.boolean().openapi({ description: "続きがあるか" }),
            nextOffset: z.number().int().nullable().openapi({ description: "次ページの offset。最後のページなら null" }),
            nextCursor: z.string().nullable().openapi({ description: "次ページの cursor。最後のページなら null" }),
            columns: z.array(ColumnSchema).openapi({ description: "列定義（GET /datasets/{id} の columns と同じ。fields を指定したときは選んだ列だけ）" }),
            hints: z
              .array(
                z.object({
                  name: z.string().openapi({ description: "列名（filter[列名] などに使う）" }),
                  type: ColumnTypeSchema,
                  examples: z.array(z.union([z.string(), z.number()])).openapi({ description: "この列の値の例（絞り込み後の先頭 500 件から最大 3 つ）" }),
                  min: z.union([z.number(), z.string()]).optional().openapi({ description: "数値・日付・時刻の列の最小値（絞り込み後、null を除く）" }),
                  max: z.union([z.number(), z.string()]).optional().openapi({ description: "数値・日付・時刻の列の最大値（絞り込み後、null を除く）" }),
                }),
              )
              .optional()
              .openapi({
                description: "絞り込みのヒント。結果が複数ページになる最初のページだけに入る。filter[列名] / min[列名] / max[列名] / q / fields で絞れる",
              }),
            license: LicenseSchema,
            attribution: AttributionSchema,
          }),
          links: z.object({
            self: z.string().openapi({ description: "このページの絶対 URL" }),
            next: z.string().nullable().openapi({ description: "次のページの絶対 URL（同じ条件と cursor 付き）。最後のページなら null" }),
          }),
        }),
        "レコード",
        exDataset &&
          index[EX_ID] && {
            data: exRecords,
            meta: {
              datasetId: EX_ID,
              total: index[EX_ID].total,
              limit: 2,
              offset: 0,
              hasMore: true,
              nextOffset: 2,
              nextCursor: encodeCursor(2, ""),
              columns: index[EX_ID].columns,
              license: exDataset.license,
              attribution: attribution(exDataset),
            },
            links: { self: `${EX_BASE}/datasets/${EX_ID}/records?limit=2`, next: `${EX_BASE}/datasets/${EX_ID}/records?limit=2&cursor=${encodeCursor(2, "")}` },
          },
      ),
      400: json(
        ErrorSchema,
        "invalid_parameter: limit / offset が範囲外・整数でない、cursor が不正・条件違い、offset と cursor の同時指定、fields や filter に存在しない列名、存在しない列名、数値列に数値でない値、文字列の列に min / max、未知のパラメータ",
        err("invalid_parameter", "filter[地区]: 列「地区」はありません。使える列: 年齢, 総数, 男, 女, 基準年月"),
      ),
      404: json(
        ErrorSchema,
        "not_found: その ID のデータセットが無い / records_not_available: データセットはあるがレコードを配信していない（理由と出典ページは message）",
        err(
          "records_not_available",
          "このデータセットのレコードは配信していません: オープンデータとして公開されていない（ライセンス: 不明）。出典ページ: https://...",
        ),
      ),
      500: errors[500],
    },
  }),
};

// 一覧の q の検索対象（起動時に 1 回だけ作る）
const haystacks = catalog.map((d) =>
  norm(
    [d.id, d.title, d.description ?? "", d.category, d.publisher, d.format, ...(index[d.id]?.columns ?? []).flatMap((c) => [c.name, c.description ?? ""])].join(
      "\u0000",
    ),
  ),
);

function countStatus() {
  const counts = { served: 0, pending: 0, out_of_scope: 0 };
  for (const d of catalog) counts[statusOf(d)]++;
  return counts;
}

app.openapi(routes.root, (c) => {
  const b = base(c);
  return c.json(
    {
      data: {
        name: "松本市オープンデータ API（非公式）",
        description: "松本市が公開するオープンデータの一覧と、オープンデータとして公開されたデータのレコードを JSON で返す",
        links: { datasets: `${b}/datasets`, openapi: `${b}/openapi.json` },
      },
    },
    200,
  );
});

app.openapi(routes.listDatasets, (c) => {
  const unknown = unknownParams(c.req.url, ["q", "status", "category", "format", "source"]);
  if (unknown.length)
    return c.json(err("invalid_parameter", `${unknown.join(", ")}: 未知のパラメータです。使えるのは q, status, category, format, source`), 400);
  const { q, status, category, format, source } = c.req.valid("query");
  const ts = terms(q);
  const b = base(c);
  const all = catalog.map((d) => summary(d, b));
  const data = all.filter(
    (s, i) =>
      (!status || s.status === status) &&
      (!category || norm(s.category) === norm(category)) &&
      (!format || norm(catalog[i].format).includes(norm(format))) &&
      (!source || catalog[i].source === source) &&
      matchesAll(haystacks[i], ts),
  );
  return c.json({ data, meta: { total: data.length, counts: countStatus() } }, 200);
});

app.openapi(routes.getDataset, (c) => {
  const d = byId.get(c.req.valid("param").id);
  if (!d) return c.json(err("not_found", "そのIDのデータセットはありません"), 404);
  return c.json({ data: detail(d, base(c)) }, 200);
});

app.openapi(routes.listRecords, async (c) => {
  const d = byId.get(c.req.valid("param").id);
  if (!d) return c.json(err("not_found", "そのIDのデータセットはありません"), 404);
  const m = index[d.id];
  if (!m) {
    const why = d.license.openData ? "オープンデータだがまだ整備していない" : `オープンデータとして公開されていない（ライセンス: ${d.license.name}）`;
    return c.json(err("records_not_available", `このデータセットのレコードは配信していません: ${why}。出典ページ: ${d.sourcePageUrl}`), 404);
  }
  const unknown = unknownParams(c.req.url, ["limit", "offset", "cursor", "fields", "q"], ["filter", "min", "max"]);
  if (unknown.length)
    return c.json(
      err("invalid_parameter", `${unknown.join(", ")}: 未知のパラメータです。使えるのは limit, offset, cursor, fields, q, filter[列名], min[列名], max[列名]`),
      400,
    );
  const { limit, offset: rawOffset, cursor, q } = c.req.valid("query");
  if (cursor !== undefined && rawOffset !== undefined)
    return c.json(err("invalid_parameter", "offset と cursor は同時に使えません。続きを取るなら cursor（links.next）だけを使ってください"), 400);
  const filter = parseRecordFilter(c.req.url, q, m.columns);
  if (typeof filter === "string") return c.json(err("invalid_parameter", filter), 400);
  const fields = parseFields(c.req.url, m.columns);
  if (typeof fields === "string") return c.json(err("invalid_parameter", fields), 400);
  const key = conditionKey(c.req.url);
  const offset = cursor === undefined ? (rawOffset ?? 0) : decodeCursor(cursor, key);
  if (typeof offset === "string") return c.json(err("invalid_parameter", offset), 400);
  const res = await c.env.ASSETS.fetch(`https://assets.local/${d.id}.json`);
  if (!res.ok) throw new Error(`asset ${d.id}: ${res.status}`);
  const records = applyRecordFilter(((await res.json()) as RecordsFile).records, filter);
  const next = offset + limit < records.length ? offset + limit : null;
  const cols = fields ?? m.columns;
  const page = records.slice(offset, offset + limit);
  const nextCursor = next === null ? null : encodeCursor(next, key);
  const self = new URL(c.req.url);
  const nextUrl = new URL(`${base(c)}${self.pathname}${self.search}`);
  nextUrl.searchParams.delete("offset");
  nextUrl.searchParams.delete("cursor");
  if (nextCursor) nextUrl.searchParams.set("cursor", nextCursor);
  return c.json(
    {
      data: fields ? page.map((r) => pick(r, fields)) : page,
      meta: {
        datasetId: d.id,
        total: records.length,
        limit,
        offset,
        hasMore: next !== null,
        nextOffset: next,
        nextCursor,
        columns: cols,
        ...(next !== null && offset === 0 ? { hints: refineHints(records, m.columns) } : {}),
        license: d.license,
        attribution: attribution(d),
      },
      links: { self: `${base(c)}${self.pathname}${self.search}`, next: nextCursor ? nextUrl.toString() : null },
    },
    200,
  );
});

// /openapi.json 自体も paths に載せる（doc31 は自分を登録しないため）
app.openAPIRegistry.registerPath({
  method: "get",
  path: "/openapi.json",
  operationId: "getOpenApi",
  tags: ["meta"],
  summary: "この API の OpenAPI 3.1 定義",
  description: "ルート定義から生成。データセットごとのレコードの形は components.schemas の `Record_<id>`",
  responses: { 200: json(z.looseObject({ openapi: z.string().openapi({ example: "3.1.0" }) }), "OpenAPI 3.1 ドキュメント") },
});

const categories = [...new Set(catalog.map((d) => d.category))];
const counts = countStatus();
const INFO_DESCRIPTION = `松本市が公開するオープンデータを JSON で返す **非公式** の API です（松本市の公式サービスではありません）。

## 対象データ
松本市のオープンデータ（LinkData、松本デジタルまっぷ、市サイト、GTFS-JP のバス情報など）${catalog.length} 件を一覧にし、うち公開元がオープンデータとして明示している ${counts.served} 件のレコードを配信しています（未整備 ${counts.pending} 件、オープンデータでないため一覧のみ ${counts.out_of_scope} 件）。各データは最新年のみ。
分類: ${categories.join(" / ")}

## 使い方
1. \`GET /datasets\` で ID と \`status\` を調べる（\`?status=served\` で配信中だけ）
2. \`GET /datasets/{id}\` で説明・列定義（\`columns\`）・ライセンス・出典を確認する
3. \`GET /datasets/{id}/records\` でレコードを取得する。\`filter[列名]\`・\`min[列名]\`・\`max[列名]\`・\`q\` で絞り、\`fields\` で列を選ぶ。続きは \`meta.hasMore\` が true の間 \`links.next\` をたどる（既定 50 件、\`limit\` は最大 1000）

成功時は必ず \`{ "data": ..., "meta"?: ... }\`、失敗時は必ず \`{ "error": { "code", "message" } }\`（code は Error スキーマの固定値）。

## ライセンスと出典表記
配信するデータは公開元が CC BY 4.0 などで公開しているものだけです。各データのライセンスは \`license\`（判定根拠 \`basis\` 付き）を見てください。
CC BY のデータを使うときは出典の表示が必要です。レコード応答の \`meta.attribution.text\`（公開元・データ名・出典 URL・ライセンス・取得日・このAPIでの加工内容）をそのまま表示してください。`;

app.doc31("/openapi.json", (c) => ({
  openapi: "3.1.0",
  info: {
    title: "松本市オープンデータ API（非公式）",
    version: "0.1.0",
    description: INFO_DESCRIPTION,
    license: {
      name: "API が返すデータ: 各データセットの license に従う（配信するものは主に CC BY 4.0）",
      url: "https://creativecommons.org/licenses/by/4.0/deed.ja",
    },
  },
  servers: [{ url: base(c), description: "この API（環境変数 PUBLIC_BASE_URL、未設定ならリクエストのオリジン）" }],
  security: [], // 認証は不要
  tags: [
    { name: "meta", description: "入口と仕様" },
    { name: "datasets", description: "データセットの一覧と詳細" },
    { name: "records", description: "レコードの取得" },
  ],
}));

export default app;
