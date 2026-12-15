// 松本市オープンデータ API（Hono + @hono/zod-openapi on Cloudflare Workers）
// 形の約束（API 利用者向け）は docs/API_DESIGN.md を参照。
// GET /openapi.json はこのファイルのルート定義（zod スキーマ）から生成する。ルートや項目を変えたらここの説明も直す（test/openapi.test.ts が食い違いを検出する）
import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";
import { cors } from "hono/cors";
import { etag } from "hono/etag";
import type { MiddlewareHandler } from "hono";
import { createMcpHandler } from "agents/mcp/server";
import { createServer as createMcp } from "./mcp.ts";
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
import {
  ERROR_CODES,
  isFail,
  problem,
  problemResponse,
  suggest,
  type ErrorCode,
  type Issue,
  type Problem,
} from "./problem.ts";
import type { Dataset, RecordsFile, Status } from "./types.ts";
import { aggregate, parseAggregate } from "./aggregate.ts";
import { POLICY, RATE_LIMIT, rateLimit } from "./ratelimit.ts";

/** 429 の detail。ページ送りで回数を使う代わりに一括ダウンロードを勧める */
const RATE_LIMITED_DETAIL = `リクエストが多すぎます（${RATE_LIMIT.period} 秒あたり ${RATE_LIMIT.limit} 回まで）。${RATE_LIMIT.period} 秒ほど待ってから再試行してください。データセット全体が要るなら、records をページ送りせず GET /datasets/{id}/download?format=csv|parquet|json で 1 回で取ってください`;

type Env = {
  ASSETS: Fetcher;
  PUBLIC_BASE_URL?: string;
  /** 利用回数の制限（任意。無ければ制限しない。src/ratelimit.ts） */
  RATE_LIMITER?: RateLimit;
};
type Meta = Omit<RecordsFile, "records"> & { total: number };

const catalog = catalogJson as Dataset[];
const index = indexJson as Record<string, Meta>;
const byId = new Map(catalog.map((d) => [d.id, d]));

const statusOf = (d: Dataset): Status =>
  index[d.id] ? "served" : d.license.openData ? "pending" : "out_of_scope";

// ---- エラー（RFC 9457 problem+json。中身は src/problem.ts）----
export { ERROR_CODES };
const IssueSchema = z
  .object({
    parameter: z
      .string()
      .openapi({
        description: "問題のあるパラメータ名（filter[地区]、limit など）",
        example: "filter[地区]",
      }),
    detail: z.string().openapi({
      description: "日本語の説明と直し方",
      example:
        "列「地区」はありません。列名は validValues（GET /datasets/{id} の columns[].name）から選んでください",
    }),
    didYouMean: z
      .array(z.string())
      .optional()
      .openapi({
        description: "近い候補（言い間違い・表記ゆれの可能性）",
        example: ["地区名"],
      }),
    validValues: z
      .array(z.union([z.string(), z.number()]))
      .optional()
      .openapi({ description: "使える値・列名の一覧" }),
  })
  .openapi("ProblemIssue", { description: "パラメータごとの問題" });
const ProblemSchema = z
  .object({
    type: z
      .string()
      .openapi({
        description:
          "エラーの種類を表す URI（`<ベースURL>/errors#<code>`。GET /errors に一覧）",
        example: "http://localhost:8787/errors#not_found",
      }),
    title: z
      .string()
      .openapi({
        description: "エラーの種類の日本語の短い説明（code ごとに固定）",
        example: ERROR_CODES.not_found.title,
      }),
    status: z
      .number()
      .int()
      .openapi({ description: "HTTP ステータス", example: 404 }),
    detail: z
      .string()
      .openapi({
        description:
          "今回のリクエストについての日本語の説明。次に何をすればよいかを含む",
      }),
    instance: z
      .string()
      .openapi({
        description: "リクエストのパスとクエリ",
        example: "/datasets/nenreibetu",
      }),
    code: z
      .enum(Object.keys(ERROR_CODES) as [ErrorCode, ...ErrorCode[]])
      .openapi({
        description:
          "固定のエラーコード（拡張メンバー）。\n" +
          Object.entries(ERROR_CODES)
            .map(
              ([k, v]) => `- \`${k}\`（${v.status}）: ${v.title}。${v.action}`,
            )
            .join("\n"),
        example: "not_found",
      }),
    errors: z
      .array(IssueSchema)
      .optional()
      .openapi({
        description: "パラメータごとの問題（invalid_parameter のとき）",
      }),
    didYouMean: z
      .array(z.string())
      .optional()
      .openapi({
        description: "近い候補（not_found のときの近いデータセット ID・パス）",
        example: ["nenreibetsu-danjobetsu"],
      }),
    validValues: z
      .array(z.union([z.string(), z.number()]))
      .optional()
      .openapi({ description: "使える値（not_found のときのパスの一覧など）" }),
    example: z
      .string()
      .optional()
      .openapi({
        description: "正しいリクエストの例（絶対 URL）",
        example: "http://localhost:8787/datasets?q=nenreibetu",
      }),
  })
  .openapi("Problem", {
    description:
      "失敗時は必ずこの形（RFC 9457 application/problem+json）。code で分岐し、errors / didYouMean / validValues / example を見て直す",
  });

// ---- スキーマ ----
const LicenseSchema = z
  .object({
    id: z
      .string()
      .openapi({
        description:
          "SPDX 風の識別子。CC-BY-4.0 / unknown / all-rights-reserved など",
        example: "CC-BY-4.0",
      }),
    name: z
      .string()
      .openapi({
        description: "ライセンス名",
        example: "クリエイティブ・コモンズ 表示 4.0 国際",
      }),
    url: z
      .string()
      .nullable()
      .openapi({ description: "ライセンス本文の URL。不明なら null" }),
    openData: z
      .boolean()
      .openapi({
        description:
          "公開元がオープンデータとして明示しているか。true のデータだけレコードを配信する",
      }),
    basis: z
      .string()
      .openapi({
        description: "ライセンス判定の根拠（どのページに何と書いてあるか）",
      }),
    spdx: z
      .string()
      .nullable()
      .openapi({
        description:
          "SPDX License List の識別子（https://spdx.org/licenses/）。SPDX に無いライセンス・不明なら null",
        example: "CC-BY-4.0",
      }),
  })
  .openapi("License", { description: "公開元が示すライセンス" });
const StatusSchema = z.enum(["served", "pending", "out_of_scope"]).openapi({
  description:
    "served=レコード配信中 / pending=オープンデータだが未整備（レコードは 404 records_not_available） / out_of_scope=オープンデータとして公開されていない（一覧のみ）",
  example: "served",
});
const AttributionSchema = z
  .object({
    text: z
      .string()
      .openapi({
        description:
          "公開元・データ名・出典 URL・ライセンスを含む出典文。配信中のデータはライセンス URL・取得日・加工内容も含む。追加で加工した場合はその旨も記載する",
      }),
    publisher: z
      .string()
      .openapi({ description: "公開元", example: "松本市 DX推進本部" }),
    sourceUrl: z.string().openapi({ description: "公開元のページ URL" }),
    license: z
      .string()
      .openapi({ description: "License.id と同じ", example: "CC-BY-4.0" }),
    retrievedAt: z
      .string()
      .nullable()
      .openapi({
        description:
          "このAPIが元データを取得した日（JST, YYYY-MM-DD）。未配信なら null",
        example: "2026-10-23",
      }),
    changes: z
      .string()
      .nullable()
      .openapi({
        description:
          "このAPIでの加工内容（CC BY の「変更した旨」）。未配信なら null",
      }),
  })
  .openapi("Attribution", { description: "出典表記" });
const ColumnTypeSchema = z
  .enum([
    "string",
    "number",
    "integer",
    "year",
    "date",
    "yearmonth",
    "time",
    "datetime",
  ])
  .openapi("ColumnType", {
    description:
      "値の型（Table Schema の型名）。JSON の値は number / integer / year が数値、それ以外は文字列。date（YYYY-MM-DD）・yearmonth（YYYY-MM）・time（hh:mm[:ss]）・datetime は全値が ISO 形式の列だけで、和暦などの元表記の列は string。どの型でも空欄は null",
  });
const ColumnSchema = z
  .object({
    name: z
      .string()
      .openapi({
        description: "列名。レコードのキー。公開元の表記のまま",
        example: "総数",
      }),
    type: ColumnTypeSchema,
    format: z
      .string()
      .optional()
      .openapi({
        description:
          'Table Schema の format。既定の書式でないときだけ（time で hh:mm なら "%H:%M"）',
      }),
    title: z
      .string()
      .optional()
      .openapi({
        description:
          "日本語のラベル（列名が略号・URI などで分かりにくいときだけ）",
        example: "緯度",
      }),
    titleEn: z
      .string()
      .optional()
      .openapi({
        description:
          "英語の項目名（自治体標準オープンデータセットの「項目名英語」など、出典があるものだけ）",
        example: "latitude",
      }),
    description: z
      .string()
      .optional()
      .openapi({
        description: "列の説明（出典があるものだけ。推測では埋めない）",
      }),
    unit: z
      .string()
      .optional()
      .openapi({ description: "単位（わかるものだけ）", example: "人" }),
    codes: z
      .record(z.string(), z.string())
      .optional()
      .openapi({
        description: "コード値 → 意味（GTFS の列挙型など）",
        example: { "0": "停留所", "1": "駅" },
      }),
    constraints: z
      .object({
        enum: z
          .array(z.union([z.string(), z.number()]))
          .optional()
          .openapi({ description: "取りうる値（codes のキー）" }),
      })
      .optional()
      .openapi({ description: "Table Schema の constraints" }),
    standard: z
      .string()
      .optional()
      .openapi({
        description: "列の定義のよりどころ",
        example: "自治体標準オープンデータセット",
      }),
  })
  .openapi("Column", {
    description:
      "列定義。Frictionless Table Schema の field descriptor（name/title/type/format/description/constraints）に titleEn・unit・codes・standard を足したもの。説明は出典（変換時の注記、デジタル庁「自治体標準オープンデータセット」、GTFS リファレンス、手書きの catalog/columns.json）があるものだけ入る",
  });
const LinksSchema = z.object({
  self: z
    .string()
    .openapi({
      description: "このデータセットの詳細（GET /datasets/{id}）の絶対 URL",
    }),
  records: z
    .string()
    .nullable()
    .openapi({
      description:
        "レコード（GET /datasets/{id}/records）の絶対 URL。served 以外は null",
    }),
});
const SummarySchema = z
  .object({
    id: z
      .string()
      .openapi({
        description:
          "データセット ID（英小文字・数字・ハイフン）。一度公開したら変えない",
        example: "nenreibetsu-danjobetsu",
      }),
    title: z
      .string()
      .openapi({
        description: "公開元のデータ名",
        example: "年齢別男女別人口",
      }),
    category: z
      .string()
      .openapi({
        description: "分類（公開元の分類に準じる）",
        example: "人口・世帯",
      }),
    publisher: z
      .string()
      .openapi({ description: "公開元の部署", example: "DX推進本部" }),
    status: StatusSchema,
    license: LicenseSchema,
    latestPeriod: z
      .string()
      .nullable()
      .openapi({
        description: "データが表す最新の時点・期間（自由記述）",
        example: "2026年1〜8月（各月1日現在）",
      }),
    updatedAt: z
      .string()
      .nullable()
      .openapi({
        description: "公開元の最終更新日（YYYY-MM-DD）",
        example: "2026-08-12",
      }),
    recordCount: z
      .number()
      .int()
      .nullable()
      .openapi({
        description: "配信しているレコード数。served 以外は null",
        example: 880,
      }),
    retrievedAt: z
      .string()
      .nullable()
      .openapi({
        description:
          "このAPIが元データを取得した日（JST, YYYY-MM-DD）。served 以外は null",
        example: "2026-10-24",
      }),
    attribution: AttributionSchema,
    links: LinksSchema,
  })
  .openapi("DatasetSummary", { description: "一覧の 1 件" });
const DetailSchema = SummarySchema.extend({
  description: z.string().nullable().openapi({ description: "公開元の説明" }),
  source: z
    .enum(["linkdata", "wagmap", "city-site", "gtfs-data-jp", "g-spatial"])
    .openapi({
      description:
        "取得元の種類。linkdata=LinkData / wagmap=松本デジタルまっぷ / city-site=市サイト / gtfs-data-jp=GTFSデータリポジトリ / g-spatial=G空間情報センター",
    }),
  sourcePageUrl: z.string().openapi({ description: "公開元のページ URL" }),
  files: z
    .array(
      z.object({
        url: z.string().openapi({ description: "元ファイルの URL" }),
        format: z.string().openapi({ description: "元ファイルの形式" }),
        label: z
          .string()
          .optional()
          .openapi({ description: "ファイルの名前・説明" }),
      }),
    )
    .openapi({ description: "配信対象にしている元ファイル（最新年のもの）" }),
  format: z
    .string()
    .openapi({
      description: "公開元の提供形式",
      example: "TSV / Excel / RDF（LinkData）",
    }),
  notes: z
    .array(z.string())
    .openapi({ description: "注意事項（配信しない理由、データの癖など）" }),
  columns: z
    .array(ColumnSchema)
    .nullable()
    .openapi({ description: "レコードの列定義（正）。served 以外は null" }),
  sourceFiles: z
    .array(
      z.object({
        url: z
          .string()
          .openapi({ description: "実際に取得したファイルの URL" }),
        lastModified: z
          .string()
          .nullable()
          .openapi({ description: "取得時の Last-Modified（無ければ null）" }),
      }),
    )
    .nullable()
    .openapi({
      description: "このAPIが取得した元ファイル。served 以外は null",
    }),
  downloads: z
    .object({
      csv: z.string().openapi({ description: "CSV（UTF-8 BOM 付き）の絶対 URL" }),
      parquet: z.string().openapi({ description: "Parquet の絶対 URL" }),
      json: z.string().openapi({ description: "JSON（配信の元ファイル）の絶対 URL" }),
    })
    .nullable()
    .openapi({
      description:
        "全レコードの一括ダウンロード（GET /datasets/{id}/download?format=）の URL。served 以外は null",
    }),
  attribution: AttributionSchema,
}).openapi("Dataset", { description: "データセットの詳細" });
const RecordSchema = z
  .record(z.string(), z.union([z.string(), z.number(), z.null()]))
  .openapi("Record", {
    description:
      "1 行。キーは columns[].name、値は string / number / null（空欄）。データセットごとの列は components.schemas の `Record_<id>` か GET /datasets/{id} の columns を参照",
  });

// ---- 組み立て ----
const base = (c: { env: Env; req: { url: string } }) =>
  (c.env.PUBLIC_BASE_URL || new URL(c.req.url).origin).replace(/\/$/, "");

function downloadLinks(d: Dataset, b: string) {
  const detail = `<${b}/datasets/${d.id}>; rel="describedby"`;
  return d.license.url ? `${detail}, <${d.license.url}>; rel="license"` : detail;
}

function attribution(d: Dataset) {
  const m = index[d.id];
  const publisher = d.publisher === "松本市" ? d.publisher : `松本市 ${d.publisher}`;
  const text =
    `出典：${publisher}「${d.title}」（${d.sourcePageUrl}）` +
    `、${d.license.name}` +
    (d.license.openData && d.license.url ? `（${d.license.url}）` : "") +
    (m
      ? `、${m.retrievedAt}取得。matsumoto-opendata-api で加工（${m.processing}）`
      : "");
  return {
    text,
    publisher,
    sourceUrl: d.sourcePageUrl,
    license: d.license.id,
    retrievedAt: m?.retrievedAt ?? null,
    changes: m?.processing ?? null,
  };
}

/** SPDX License List にある識別子だけ spdx に入れる（catalog の license.id は SPDX 風の独自値も含む） */
const SPDX = new Set([
  "CC-BY-4.0",
  "CC-BY-2.1-JP",
  "CC0-1.0",
  "CC-BY-SA-4.0",
  "ODbL-1.0",
]);
const license = (d: Dataset) => ({
  ...d.license,
  spdx: SPDX.has(d.license.id) ? d.license.id : null,
});

function summary(d: Dataset, b: string) {
  const status = statusOf(d);
  return {
    id: d.id,
    title: d.title,
    category: d.category,
    publisher: d.publisher,
    status,
    license: license(d),
    latestPeriod: d.latestPeriod,
    updatedAt: d.updatedAt,
    recordCount: index[d.id]?.total ?? null,
    retrievedAt: index[d.id]?.retrievedAt ?? null,
    attribution: attribution(d),
    links: {
      self: `${b}/datasets/${d.id}`,
      records: status === "served" ? `${b}/datasets/${d.id}/records` : null,
    },
  };
}

function detail(d: Dataset, b: string) {
  const m = index[d.id];
  const { converter: _, ...rest } = d;
  return {
    ...rest,
    ...summary(d, b),
    columns: m?.columns ?? null,
    sourceFiles: m?.sourceFiles ?? null,
    downloads: m
      ? Object.fromEntries(
          (["csv", "parquet", "json"] as const).map((f) => [
            f,
            `${b}/datasets/${d.id}/download?format=${f}`,
          ]),
        ) as Record<"csv" | "parquet" | "json", string>
      : null,
    attribution: attribution(d),
  };
}

// OpenAPI の example は実データから作る（ベース URL は wrangler dev の既定）
const EX_BASE = "http://localhost:8787";
const EX_ID = "nenreibetsu-danjobetsu";
const exDataset = byId.get(EX_ID);
const exRecords = [
  { 年齢: "0歳", 総数: 1253, 男: 675, 女: 578, 基準年月: "2026-01" },
  { 年齢: "1歳", 総数: 1425, 男: 710, 女: 715, 基準年月: "2026-01" },
];

/** OpenAPI の例に使う problem（ベース URL は EX_BASE） */
const exProblem = (
  path: string,
  code: ErrorCode,
  detail: string,
  extra?: Parameters<typeof problem>[4],
) => problem(EX_BASE, `${EX_BASE}${path}`, code, detail, extra);

type Ctx = { req: { url: string }; env: Env };
// problem+json は c.json（application/json）を使わず Response を直接返す。ルートの型付き応答に合わせるため never にする（形はテストで OpenAPI と照合）
const fail = (
  c: Ctx,
  code: ErrorCode,
  detail: string,
  extra?: Parameters<typeof problem>[4],
): never =>
  problemResponse(problem(base(c), c.req.url, code, detail, extra)) as never;
const invalid = (c: Ctx, issues: Issue[], example?: string) =>
  fail(
    c,
    "invalid_parameter",
    issues.map((i) => `${i.parameter}: ${i.detail}`).join("; "),
    { errors: issues, example },
  );
const unknownIssues = (unknown: string[], allowed: string[]): Issue[] =>
  unknown.map((k) => ({
    parameter: k,
    detail: `未知のパラメータです（黙って無視はしません）。使えるのは ${allowed.join(", ")}`,
    didYouMean: suggest(k.replace(/\[.*$/, ""), allowed),
    validValues: allowed,
  }));

/** zod の検証エラー（limit の範囲外など）を日本語の Issue にする */
function zodIssues(issues: z.core.$ZodIssue[], url: string): Issue[] {
  const params = new URL(url).searchParams;
  return issues.map((i) => {
    const name = i.path.join(".");
    const got = params.get(name);
    const v = got === null ? "" : `（値: ${got}）`;
    switch (i.code) {
      case "too_big":
        return {
          parameter: name,
          detail: `${i.maximum} 以下にしてください${v}`,
        };
      case "too_small":
        return {
          parameter: name,
          detail: `${i.minimum} 以上にしてください${v}`,
        };
      case "invalid_type":
        return {
          parameter: name,
          detail: `${i.expected === "int" ? "整数" : i.expected === "number" ? "数値" : i.expected} を指定してください${v}`,
        };
      case "invalid_value": {
        const values = i.values.map(String);
        return {
          parameter: name,
          detail: `次のどれかを指定してください: ${values.join(", ")}${v}`,
          didYouMean: got ? suggest(got, values) : [],
          validValues: values,
        };
      }
      default:
        return { parameter: name, detail: `値が正しくありません${v}` };
    }
  });
}

/** 操作ごとに使えるクエリ名（[そのままの名前, 角括弧つきの名前]） */
const ALLOWED: Record<string, [string[], string[]]> = {
  "/datasets": [["q", "status", "category", "format", "source"], []],
  "/datasets/:id/records": [
    ["limit", "offset", "cursor", "fields", "q"],
    ["filter", "min", "max"],
  ],
  "/datasets/:id/download": [["format"], []],
  "/datasets/:id/aggregate": [
    ["groupBy", "metrics", "sort", "limit", "offset", "q"],
    ["filter", "min", "max"],
  ],
};

const app = new OpenAPIHono<{ Bindings: Env }>({
  defaultHook: (r, c) => {
    if (!r.success) {
      // 値の誤りと一緒に、未知のパラメータもまとめて返す
      const a = ALLOWED[c.req.routePath];
      const unknown = a
        ? unknownIssues(unknownParams(c.req.url, a[0], a[1]), [
            ...a[0],
            ...a[1],
          ])
        : [];
      return invalid(c, [...zodIssues(r.error.issues, c.req.url), ...unknown]);
    }
  },
});
// PUBLIC_BASE_URL が https なら、同じホストへの http のリクエストを https へ転送する（GET・HEAD は 301、ほかは 308 でメソッドと本文を保つ）
app.use("*", async (c, next) => {
  const url = new URL(c.req.url);
  const base = c.env.PUBLIC_BASE_URL ? new URL(c.env.PUBLIC_BASE_URL) : null;
  if (
    base?.protocol !== "https:" ||
    url.protocol !== "http:" ||
    url.hostname !== base.hostname
  )
    return next();
  url.protocol = "https:";
  url.port = "";
  return c.redirect(
    url.toString(),
    ["GET", "HEAD"].includes(c.req.method) ? 301 : 308,
  );
});
// application/json に charset=UTF-8 を付ける。JSON の仕様上は要らないが、iOS の Safari などは無いと別の文字コードで読んで文字化けする
app.use("*", async (c, next) => {
  await next();
  if (c.res.headers.get("Content-Type") === "application/json")
    c.header("Content-Type", "application/json; charset=UTF-8");
});
// /mcp は CORS・Origin の確認を MCP ハンドラーに任せ、ETag・キャッシュも付けない（JSON-RPC の POST とストリーム）
const notMcp =
  (mw: MiddlewareHandler): MiddlewareHandler =>
  (c, next) =>
    c.req.path === "/mcp" ? next() : mw(c, next);
app.use(
  "*",
  notMcp(
    cors({
      origin: "*",
      exposeHeaders: ["ETag", "Link", "RateLimit", "RateLimit-Policy", "Retry-After"],
    }),
  ),
);
// 利用回数の制限（/mcp も含む。RATE_LIMITER バインディングが無ければ何もしない）
app.use(
  "*",
  rateLimit<{ Bindings: Env }>((c) =>
    fail(
      c,
      "rate_limited",
      RATE_LIMITED_DETAIL,
    ),
  ),
);
// 成功応答に ETag（If-None-Match なら 304）と Cache-Control。データはデプロイでしか変わらないので短めに共有キャッシュさせる
app.use("*", notMcp(etag()));
app.use(
  "*",
  notMcp(async (c, next) => {
    await next();
    if (c.res.status === 200 || c.res.status === 304)
      c.header("Cache-Control", "public, max-age=300");
    else c.header("Cache-Control", "no-store");
  }),
);
const PATHS = [
  "/",
  "/datasets",
  "/datasets/{id}",
  "/datasets/{id}/records",
  "/datasets/{id}/aggregate",
  "/datasets/{id}/download",
  "/errors",
  "/llms.txt",
  "/mcp",
  "/openapi.json",
];
app.notFound((c) => {
  const path = new URL(c.req.url).pathname;
  return fail(
    c,
    "not_found",
    `${path} はありません。使えるパスは validValues です。まず GET /datasets でデータセットを探してください`,
    {
      didYouMean: suggest(
        path,
        PATHS.filter((p) => !p.includes("{")),
      ),
      validValues: PATHS,
      example: `${base(c)}/datasets`,
    },
  );
});
app.onError((e, c) => {
  console.error(e);
  return fail(
    c,
    "internal_error",
    "サーバー内部のエラーです。時間をおいて再試行してください",
  );
});

async function loadRecords(c: Ctx, id: string) {
  const res = await c.env.ASSETS.fetch(`https://assets.local/${id}.json`);
  if (!res.ok) throw new Error(`asset ${id}: ${res.status}`);
  return ((await res.json()) as RecordsFile).records;
}

/** データセット ID が無いときの 404（近い ID と検索の例を付ける） */
const noDataset = (c: Ctx, id: string) => {
  const near = suggest(
    id,
    catalog.map((d) => d.id),
  );
  const q = id.split(/[-_\s]+/).filter((w) => w.length >= 3)[0] ?? id;
  return fail(
    c,
    "not_found",
    `データセット「${id}」はありません。${near.length ? "didYouMean の ID か、" : ""}GET /datasets?q=キーワード で ID を探してください`,
    {
      didYouMean: near,
      example: near.length
        ? `${base(c)}/datasets/${near[0]}`
        : `${base(c)}/datasets?q=${encodeURIComponent(q)}`,
    },
  );
};

const json = (schema: z.ZodType, description: string, example?: unknown) => ({
  content: {
    "application/json": {
      schema,
      ...(example === undefined ? {} : { example }),
    },
  },
  description,
});
const pjson = (description: string, example: Problem) => ({
  content: { "application/problem+json": { schema: ProblemSchema, example } },
  description,
});
const errors = {
  400: pjson(
    "invalid_parameter: クエリパラメータが付いている（この操作はクエリを取らない）",
    exProblem(
      "/?foo=1",
      "invalid_parameter",
      "foo: この操作はクエリパラメータを取りません",
      {
        errors: [
          {
            parameter: "foo",
            detail: "この操作はクエリパラメータを取りません",
          },
        ],
      },
    ),
  ),
  429: {
    ...pjson(
      `rate_limited: リクエストが多すぎる（送信元 IP ごとに ${RATE_LIMIT.period} 秒あたり ${RATE_LIMIT.limit} 回。本番だけ）`,
      exProblem(
        "/datasets",
        "rate_limited",
        RATE_LIMITED_DETAIL,
      ),
    ),
    headers: {
      "Retry-After": {
        description: "再試行まで待つ秒数",
        schema: { type: "integer" as const, example: RATE_LIMIT.period },
      },
      RateLimit: {
        description: "残り回数と回復までの秒数（IETF draft-ietf-httpapi-ratelimit-headers）",
        schema: { type: "string" as const, example: `"default";r=0;t=${RATE_LIMIT.period}` },
      },
      "RateLimit-Policy": {
        description: "上限（q=回数、w=秒）",
        schema: { type: "string" as const, example: POLICY },
      },
    },
  },
  500: pjson(
    "internal_error: サーバー側の不具合",
    exProblem(
      "/datasets",
      "internal_error",
      "サーバー内部のエラーです。時間をおいて再試行してください",
    ),
  ),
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
        col.type === "integer" || col.type === "year"
          ? z.number().int().nullable()
          : isNumeric(col.type)
            ? z.number().nullable()
            : z.string().nullable();
      const desc = [
        col.title,
        col.titleEn,
        col.description,
        col.unit && `単位: ${col.unit}`,
        col.type !== "string" &&
          col.type !== "number" &&
          col.type !== "integer" &&
          `型: ${col.type}`,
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
/** records と aggregate に共通の絞り込み（q / filter[列名] / min[列名] / max[列名]） */
const FilterQuery = {
  q: z.string().optional().openapi({
    description:
      "キーワード。どれかの列の値に部分一致する行（空白区切りは AND）。全角半角・大文字小文字・ひらがなカタカナの違いは無視する",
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
      description:
        "数値・日付・時刻の列の上限（以下）。`max[列名]=値`（形は min と同じ）。値が null の行は対象外。type が string の列に使うと 400",
      example: { 総数: "2000" },
    }),
};

export const routes = {
  root: createRoute({
    method: "get",
    path: "/",
    operationId: "getRoot",
    tags: ["meta"],
    summary: "API の入口",
    description:
      "API の名前・説明・使い方の手順と、データセット一覧・OpenAPI・エラー一覧・llms.txt・MCP への絶対 URL を返す",
    responses: {
      200: json(
        z.object({
          data: z.object({
            name: z.string().openapi({ description: "API の名前" }),
            description: z.string().openapi({ description: "API の説明" }),
            usage: z
              .array(z.string())
              .openapi({ description: "使い方の手順（上から順に）" }),
            links: z.object({
              datasets: z
                .string()
                .openapi({ description: "GET /datasets の絶対 URL" }),
              openapi: z
                .string()
                .openapi({ description: "GET /openapi.json の絶対 URL" }),
              errors: z
                .string()
                .openapi({
                  description: "GET /errors（エラーの種類）の絶対 URL",
                }),
              llms: z
                .string()
                .openapi({
                  description: "GET /llms.txt（LLM 向けの短い案内）の絶対 URL",
                }),
              mcp: z.string().openapi({
                description:
                  "MCP サーバー（Streamable HTTP）の絶対 URL。MCP クライアントに登録して使う",
              }),
            }),
          }),
        }),
        "入口",
      ),
      400: errors[400],
      429: errors[429],
      500: errors[500],
    },
  }),
  listErrors: createRoute({
    method: "get",
    path: "/errors",
    operationId: "listErrors",
    tags: ["meta"],
    summary: "エラーの種類の一覧",
    description:
      "失敗時の problem+json の type（`<ベースURL>/errors#<code>`）が指す先。code ごとの HTTP ステータス・title・次にすべきことを返す",
    responses: {
      200: json(
        z.object({
          data: z.array(
            z.object({
              code: z.string().openapi({ description: "Problem の code" }),
              type: z
                .string()
                .openapi({ description: "Problem の type（この URI）" }),
              status: z.number().int(),
              title: z.string(),
              action: z.string().openapi({ description: "次にすべきこと" }),
            }),
          ),
        }),
        "エラーの種類",
      ),
      400: errors[400],
      429: errors[429],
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
        status: StatusSchema.optional().openapi({
          description:
            "status で絞り込む（配信中だけなら served）。省略時は全件",
        }),
        category: z
          .string()
          .optional()
          .openapi({
            description:
              "分類の完全一致（data[].category の値。q と同じく正規化して比べる）",
            example: "人口・世帯",
          }),
        format: z
          .string()
          .optional()
          .openapi({
            description: "公開元の提供形式の部分一致（例 CSV、PDF、GTFS）",
            example: "CSV",
          }),
        source: DetailSchema.shape.source
          .optional()
          .openapi({ description: "取得元の種類で絞り込む" }),
      }),
    },
    responses: {
      200: json(
        z.object({
          data: z.array(SummarySchema),
          meta: z.object({
            total: z
              .number()
              .int()
              .openapi({ description: "data の件数（絞り込み後）" }),
            counts: z
              .object({
                served: z.number().int(),
                pending: z.number().int(),
                out_of_scope: z.number().int(),
              })
              .openapi({ description: "絞り込み前の status 別件数" }),
          }),
        }),
        "一覧",
        exDataset && {
          data: [summary(exDataset, EX_BASE)],
          meta: { total: 1, counts: countStatus() },
        },
      ),
      400: pjson(
        "invalid_parameter: status / source の値が不正、または未知のパラメータ",
        exProblem(
          "/datasets?status=serve",
          "invalid_parameter",
          "status: 次のどれかを指定してください: served, pending, out_of_scope（値: serve）",
          {
            errors: [
              {
                parameter: "status",
                detail:
                  "次のどれかを指定してください: served, pending, out_of_scope（値: serve）",
                didYouMean: ["served"],
                validValues: ["served", "pending", "out_of_scope"],
              },
            ],
          },
        ),
      ),
      429: errors[429],
      500: errors[500],
    },
  }),
  getDataset: createRoute({
    method: "get",
    path: "/datasets/{id}",
    operationId: "getDataset",
    tags: ["datasets"],
    summary: "データセットの詳細（列定義・出典・ライセンス）",
    description:
      "説明、元ファイル、列定義（columns）、出典表記（attribution）、ライセンスを返す。レコードの列の意味・型・単位はここの columns が正",
    request: { params: IdParam },
    responses: {
      200: json(
        z.object({ data: DetailSchema }),
        "詳細",
        exDataset && { data: detail(exDataset, EX_BASE) },
      ),
      404: pjson(
        "not_found: その ID のデータセットが無い（近い ID を didYouMean に返す）",
        exProblem(
          "/datasets/nenreibetu-danjobetsu",
          "not_found",
          "データセット「nenreibetu-danjobetsu」はありません。didYouMean の ID か、GET /datasets?q=キーワード で ID を探してください",
          {
            didYouMean: [EX_ID],
            example: `${EX_BASE}/datasets/${EX_ID}`,
          },
        ),
      ),
      400: errors[400],
      429: errors[429],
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
      "status が served のデータセットのレコード。データセット全体を分析するなら、ページ送りせず GET /datasets/{id}/download?format=csv|parquet|json を 1 回だけ取る。data の各要素の形はデータセットごとに異なり、meta.columns（GET /datasets/{id} の columns と同じ）か components.schemas の `Record_<id>` に列ごとの型・説明がある。" +
      "q（全列の部分一致）、filter[列名]=値（完全一致）、min[列名] / max[列名]（数値・日付・時刻の列の以上・以下）で絞り込める。条件はすべて AND で、meta.total は絞り込み後の件数。列名は meta.columns の name。" +
      "fields で返す列を選べる。既定は 50 件で、続きは meta.hasMore が true の間 links.next（cursor 付きの URL）をたどる（offset でも可）。結果が複数ページになる最初のページでは meta.hints に列ごとの値の例と数値の範囲を返す。" +
      "使うときは meta.attribution.text を表示する（CC BY）",
    request: {
      params: IdParam,
      query: z.object({
        limit: z.coerce
          .number()
          .int()
          .min(1)
          .max(1000)
          .default(50)
          .openapi({
            description: "1 ページの件数。1〜1000（既定 50）",
            example: 50,
          }),
        offset: z.coerce.number().int().min(0).optional().openapi({
          description:
            "先頭から何件飛ばすか。0 以上（既定 0）。cursor と同時には使えない。前の応答の meta.nextOffset を入れる（絞り込み条件は同じまま）",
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
        ...FilterQuery,
      }),
    },
    responses: {
      200: json(
        z.object({
          data: z.array(RecordSchema),
          meta: z.object({
            datasetId: z.string().openapi({ description: "データセット ID" }),
            total: z
              .number()
              .int()
              .openapi({ description: "絞り込み後のレコード数" }),
            limit: z.number().int().openapi({ description: "適用した limit" }),
            offset: z
              .number()
              .int()
              .openapi({
                description:
                  "このページの先頭の位置（cursor を使ったときも入る）",
              }),
            hasMore: z.boolean().openapi({ description: "続きがあるか" }),
            nextOffset: z
              .number()
              .int()
              .nullable()
              .openapi({
                description: "次ページの offset。最後のページなら null",
              }),
            nextCursor: z
              .string()
              .nullable()
              .openapi({
                description: "次ページの cursor。最後のページなら null",
              }),
            columns: z
              .array(ColumnSchema)
              .openapi({
                description:
                  "列定義（GET /datasets/{id} の columns と同じ。fields を指定したときは選んだ列だけ）",
              }),
            hints: z
              .array(
                z.object({
                  name: z
                    .string()
                    .openapi({
                      description: "列名（filter[列名] などに使う）",
                    }),
                  type: ColumnTypeSchema,
                  examples: z
                    .array(z.union([z.string(), z.number()]))
                    .openapi({
                      description:
                        "この列の値の例（絞り込み後の先頭 500 件から最大 3 つ）",
                    }),
                  min: z
                    .union([z.number(), z.string()])
                    .optional()
                    .openapi({
                      description:
                        "数値・日付・時刻の列の最小値（絞り込み後、null を除く）",
                    }),
                  max: z
                    .union([z.number(), z.string()])
                    .optional()
                    .openapi({
                      description:
                        "数値・日付・時刻の列の最大値（絞り込み後、null を除く）",
                    }),
                }),
              )
              .optional()
              .openapi({
                description:
                  "絞り込みのヒント。結果が複数ページになる最初のページだけに入る。filter[列名] / min[列名] / max[列名] / q / fields で絞れる",
              }),
            license: LicenseSchema,
            attribution: AttributionSchema,
          }),
          links: z.object({
            self: z.string().openapi({ description: "このページの絶対 URL" }),
            next: z
              .string()
              .nullable()
              .openapi({
                description:
                  "次のページの絶対 URL（同じ条件と cursor 付き）。最後のページなら null",
              }),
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
              license: license(exDataset),
              attribution: attribution(exDataset),
            },
            links: {
              self: `${EX_BASE}/datasets/${EX_ID}/records?limit=2`,
              next: `${EX_BASE}/datasets/${EX_ID}/records?limit=2&cursor=${encodeCursor(2, "")}`,
            },
          },
      ),
      400: pjson(
        "invalid_parameter: limit / offset が範囲外・整数でない、cursor が不正・条件違い、offset と cursor の同時指定、fields や filter に存在しない列名、存在しない列名、数値列に数値でない値、文字列の列に min / max、未知のパラメータ",
        exProblem(
          `/datasets/${EX_ID}/records?filter[年令]=0歳`,
          "invalid_parameter",
          "filter[年令]: 列「年令」はありません。列名は validValues（GET /datasets/{id} の columns[].name）から選んでください",
          {
            errors: [
              {
                parameter: "filter[年令]",
                detail:
                  "列「年令」はありません。列名は validValues（GET /datasets/{id} の columns[].name）から選んでください",
                didYouMean: ["年齢"],
                validValues: ["年齢", "総数", "男", "女", "基準年月"],
              },
            ],
            example: `${EX_BASE}/datasets/${EX_ID}/records?filter[年齢]=0歳`,
          },
        ),
      ),
      404: pjson(
        "not_found: その ID のデータセットが無い / records_not_available: データセットはあるがレコードを配信していない（理由と出典ページは detail）",
        exProblem(
          "/datasets/nihonjin-shukuhaku/records",
          "records_not_available",
          "このデータセットのレコードは配信していません: オープンデータとして公開されていない（ライセンス: 不明）。出典ページ: https://...",
          {
            example: `${EX_BASE}/datasets/nihonjin-shukuhaku`,
          },
        ),
      ),
      429: errors[429],
      500: errors[500],
    },
  }),
  aggregate: createRoute({
    method: "get",
    path: "/datasets/{id}/aggregate",
    operationId: "aggregateRecords",
    tags: ["records"],
    summary: "レコードの集計（グループごとの件数・合計・平均・最小・最大・種類数）",
    description:
      "status が served のデータセットを、groupBy の列ごとに metrics で集計する（全件をサーバーで集計するので、レコードをページ送りで全部取る必要はない）。" +
      "絞り込み（q / filter[列名] / min[列名] / max[列名]）は records と同じで、集計の前にかかる。groupBy を省くと全体で 1 行。" +
      "data の各行は groupBy の列と metrics の名前（count、sum:列名 など）をキーに持つ。null の値は sum / avg / min / max / distinct の対象外（count は行数）。" +
      "groupBy=列名 だけなら、その列にどんな値が何件あるか（filter に使える値）が分かる。使うときは meta.attribution.text を表示する（CC BY）",
    request: {
      params: IdParam,
      query: z.object({
        groupBy: z.string().optional().openapi({
          description:
            "グループにする列（カンマ区切りで 3 つまで）。省略時は全体で 1 行",
          example: "年齢",
        }),
        metrics: z.string().optional().openapi({
          description:
            "集計（カンマ区切りで 10 個まで。既定 count）。count（行数）、sum:列名・avg:列名（数値の列）、min:列名・max:列名（数値・日付・時刻の列）、distinct:列名（値の種類の数）",
          example: "count,sum:総数",
        }),
        sort: z.string().optional().openapi({
          description:
            "並べ替え。groupBy の列名か metrics の名前、降順は先頭に -（例 -sum:総数）。null は最後。省略時はグループが最初に現れた順",
          example: "-sum:総数",
        }),
        limit: z.coerce
          .number()
          .int()
          .min(1)
          .max(1000)
          .default(100)
          .openapi({
            description: "返すグループの数。1〜1000（既定 100）",
            example: 100,
          }),
        offset: z.coerce.number().int().min(0).default(0).openapi({
          description: "先頭から何グループ飛ばすか（既定 0）。続きは meta.nextOffset",
          example: 0,
        }),
        ...FilterQuery,
      }),
    },
    responses: {
      200: json(
        z.object({
          data: z.array(
            z
              .record(
                z.string(),
                z.union([z.string(), z.number(), z.null()]),
              )
              .openapi({
                description:
                  "1 グループ。キーは groupBy の列名と metrics の名前（count、sum:総数 など）",
              }),
          ),
          meta: z.object({
            datasetId: z.string().openapi({ description: "データセット ID" }),
            groupBy: z
              .array(z.string())
              .openapi({ description: "グループにした列（正式な列名）" }),
            metrics: z
              .array(z.string())
              .openapi({ description: "計算した集計の名前（data のキー）" }),
            sort: z
              .string()
              .nullable()
              .openapi({ description: "適用した並べ替え。無ければ null" }),
            totalRecords: z
              .number()
              .int()
              .openapi({ description: "絞り込み後のレコード数（集計の対象）" }),
            totalGroups: z
              .number()
              .int()
              .openapi({ description: "グループの総数" }),
            limit: z.number().int().openapi({ description: "適用した limit" }),
            offset: z.number().int().openapi({ description: "適用した offset" }),
            hasMore: z
              .boolean()
              .openapi({ description: "続きのグループがあるか" }),
            nextOffset: z
              .number()
              .int()
              .nullable()
              .openapi({ description: "次の offset。最後なら null" }),
            license: LicenseSchema,
            attribution: AttributionSchema,
          }),
          links: z.object({
            self: z.string().openapi({ description: "この応答の絶対 URL" }),
            next: z
              .string()
              .nullable()
              .openapi({ description: "続きの絶対 URL。最後なら null" }),
          }),
        }),
        "集計結果",
        exDataset && {
          data: [
            { 年齢: "0歳", count: 8, "sum:総数": 10207 },
            { 年齢: "1歳", count: 8, "sum:総数": 10872 },
          ],
          meta: {
            datasetId: EX_ID,
            groupBy: ["年齢"],
            metrics: ["count", "sum:総数"],
            sort: null,
            totalRecords: 880,
            totalGroups: 110,
            limit: 2,
            offset: 0,
            hasMore: true,
            nextOffset: 2,
            license: license(exDataset),
            attribution: attribution(exDataset),
          },
          links: {
            self: `${EX_BASE}/datasets/${EX_ID}/aggregate?groupBy=年齢&metrics=count,sum:総数&limit=2`,
            next: `${EX_BASE}/datasets/${EX_ID}/aggregate?groupBy=年齢&metrics=count,sum:総数&limit=2&offset=2`,
          },
        },
      ),
      400: pjson(
        "invalid_parameter: groupBy / metrics / sort に存在しない列名・使えない集計（文字列の列に sum など）、絞り込みの誤り（records と同じ）、未知のパラメータ",
        exProblem(
          `/datasets/${EX_ID}/aggregate?metrics=sum:総計`,
          "invalid_parameter",
          "metrics: 「sum:総計」: 列「総計」はありません",
          {
            errors: [
              {
                parameter: "metrics",
                detail: "「sum:総計」: 列「総計」はありません",
                didYouMean: ["sum:総数"],
                validValues: ["年齢", "総数", "男", "女", "基準年月"],
              },
            ],
            example: `${EX_BASE}/datasets/${EX_ID}/aggregate?groupBy=年齢&metrics=count,sum:総数`,
          },
        ),
      ),
      404: pjson(
        "not_found: その ID のデータセットが無い / records_not_available: レコードを配信していない",
        exProblem("/datasets/nope/aggregate", "not_found", "データセット「nope」はありません。GET /datasets?q=キーワード で ID を探してください"),
      ),
      429: errors[429],
      500: errors[500],
    },
  }),
  download: createRoute({
    method: "get",
    path: "/datasets/{id}/download",
    operationId: "downloadRecords",
    tags: ["records"],
    summary: "全レコードの一括ダウンロード（CSV / Parquet / JSON）",
    description:
      "status が served のデータセットの全レコードを 1 ファイルで返す（ページ送り不要）。データセット全体を分析するときは records のページ送りよりこちらを先に使う（1 回で済む）。列の順と型は GET /datasets/{id} の columns と同じ。" +
      "csv: RFC 4180、UTF-8（BOM 付き）・CRLF、1 行目は列名、null は空欄。parquet: integer / year は INT64、number は DOUBLE、それ以外（日付・時刻も ISO の文字列）は UTF-8 文字列。ファイルのメタデータ（key-value）に出典・ライセンス・取得日・加工内容。json: 配信の元ファイル（records と columns・取得日・加工内容）。" +
      "絞り込みはできない（絞るなら records か aggregate）。出典は Link ヘッダーが指す GET /datasets/{id} の data.attribution.text を参照する",
    request: {
      params: IdParam,
      query: z.object({
        format: z
          .enum(["csv", "parquet", "json"])
          .default("csv")
          .openapi({ description: "ファイル形式（既定 csv）", example: "csv" }),
      }),
    },
    responses: {
      200: {
        description:
          "ファイル（Content-Disposition: attachment; filename=<id>.<format>）",
        headers: {
          Link: {
            description: "データセット詳細（describedby）とライセンス（license）の URL",
            schema: { type: "string" as const, example: exDataset && downloadLinks(exDataset, EX_BASE) },
          },
        },
        content: {
          "text/csv": { schema: z.string().openapi({ example: "年齢,総数,男,女,基準年月\r\n0歳,1253,675,578,2026-01\r\n" }) },
          "application/vnd.apache.parquet": {
            schema: z.string().openapi({ format: "binary" }),
          },
          "application/json": {
            schema: z.looseObject({
              datasetId: z.string(),
              retrievedAt: z.string(),
              processing: z.string(),
              columns: z.array(ColumnSchema),
              records: z.array(RecordSchema),
            }),
          },
        },
      },
      400: pjson(
        "invalid_parameter: format が csv / parquet / json 以外、未知のパラメータ",
        exProblem(
          `/datasets/${EX_ID}/download?format=xlsx`,
          "invalid_parameter",
          "format: 次のどれかを指定してください: csv, parquet, json（値: xlsx）",
          {
            errors: [
              {
                parameter: "format",
                detail: "次のどれかを指定してください: csv, parquet, json（値: xlsx）",
                didYouMean: [],
                validValues: ["csv", "parquet", "json"],
              },
            ],
          },
        ),
      ),
      404: pjson(
        "not_found: その ID のデータセットが無い / records_not_available: レコードを配信していない",
        exProblem("/datasets/nope/download", "not_found", "データセット「nope」はありません。GET /datasets?q=キーワード で ID を探してください"),
      ),
      429: errors[429],
      500: errors[500],
    },
  }),
};

// 一覧の q の検索対象（起動時に 1 回だけ作る）
const haystacks = catalog.map((d) =>
  norm(
    [
      d.id,
      d.title,
      d.description ?? "",
      d.category,
      d.publisher,
      d.format,
      ...(index[d.id]?.columns ?? []).flatMap((c) => [
        c.name,
        c.description ?? "",
      ]),
    ].join("\u0000"),
  ),
);

function countStatus() {
  const counts = { served: 0, pending: 0, out_of_scope: 0 };
  for (const d of catalog) counts[statusOf(d)]++;
  return counts;
}

/** クエリを取らない操作で、付いていたら 400（黙って無視しない） */
const noParams = (c: Ctx) => {
  const unknown = unknownParams(c.req.url, []);
  return unknown.length
    ? fail(
        c,
        "invalid_parameter",
        `${unknown.join(", ")}: この操作はクエリパラメータを取りません`,
        {
          errors: unknown.map((k) => ({
            parameter: k,
            detail: "この操作はクエリパラメータを取りません",
          })),
        },
      )
    : null;
};

const usage = (b: string) => [
  `1. GET ${b}/datasets?q=キーワード&status=served でデータセットを探す（id と status を見る）`,
  `2. GET ${b}/datasets/{id} で列定義（columns: 型・説明・単位・コード表）・ライセンス・出典を確かめる`,
  `3. データセット全体を分析するなら、records をページ送りせず GET ${b}/datasets/{id}/download?format=csv|parquet|json を 1 回だけ取る（URL は詳細の downloads）`,
  `4. 一部の行だけなら GET ${b}/datasets/{id}/records?filter[列名]=値&min[列名]=値&fields=列,列 で絞って取る。続きは meta.hasMore が true の間 links.next をたどる`,
  `5. 件数・合計・平均などは GET ${b}/datasets/{id}/aggregate?groupBy=列&metrics=count,sum:列 でサーバーに集計させる（groupBy=列 だけなら値ごとの件数）`,
  "6. 使うときは meta.attribution.text（出典表記）を表示する（CC BY 4.0）",
  `7. 失敗時は application/problem+json。code・errors[].didYouMean・example を見て直す（一覧は ${b}/errors）`,
];

app.openapi(routes.root, (c) => {
  const bad = noParams(c);
  if (bad) return bad;
  const b = base(c);
  return c.json(
    {
      data: {
        name: "松本市オープンデータ API（非公式）",
        description:
          "松本市が公開するオープンデータの一覧と、オープンデータとして公開されたデータのレコードを JSON で返す",
        usage: usage(b),
        links: {
          datasets: `${b}/datasets`,
          openapi: `${b}/openapi.json`,
          errors: `${b}/errors`,
          llms: `${b}/llms.txt`,
          mcp: `${b}/mcp`,
        },
      },
    },
    200,
  );
});

app.openapi(routes.listErrors, (c) => {
  const bad = noParams(c);
  if (bad) return bad;
  const b = base(c);
  return c.json(
    {
      data: Object.entries(ERROR_CODES).map(([code, e]) => ({
        code,
        type: `${b}/errors#${code}`,
        status: e.status,
        title: e.title,
        action: e.action,
      })),
    },
    200,
  );
});

app.openapi(routes.listDatasets, (c) => {
  const [names] = ALLOWED["/datasets"];
  const unknown = unknownParams(c.req.url, names);
  if (unknown.length)
    return invalid(
      c,
      unknownIssues(unknown, names),
      `${base(c)}/datasets?q=人口&status=served`,
    );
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
  return c.json(
    { data, meta: { total: data.length, counts: countStatus() } },
    200,
  );
});

app.openapi(routes.getDataset, (c) => {
  const id = c.req.valid("param").id;
  const d = byId.get(id);
  if (!d) return noDataset(c, id);
  const bad = noParams(c);
  if (bad) return bad;
  return c.json({ data: detail(d, base(c)) }, 200);
});

/** レコードを配信していないデータセット（pending / out_of_scope）の 404 */
const notServed = (c: Ctx, d: Dataset) => {
  const why = d.license.openData
    ? "オープンデータだがまだ整備していない"
    : `オープンデータとして公開されていない（ライセンス: ${d.license.name}）`;
  return fail(
    c,
    "records_not_available",
    `このデータセットのレコードは配信していません: ${why}。出典ページ: ${d.sourcePageUrl}`,
    {
      example: `${base(c)}/datasets/${d.id}`,
    },
  );
};

app.openapi(routes.listRecords, async (c) => {
  const id = c.req.valid("param").id;
  const d = byId.get(id);
  if (!d) return noDataset(c, id);
  const m = index[d.id];
  if (!m) return notServed(c, d);
  const [names, bracketed] = ALLOWED["/datasets/:id/records"];
  const unknown = unknownParams(c.req.url, names, bracketed);
  const recEx = `${base(c)}/datasets/${d.id}/records?limit=10`;
  if (unknown.length) {
    const issues = unknownIssues(unknown, [...names, ...bracketed]);
    // 列名をそのままパラメータにした（?年齢=0歳）ときは filter[列名] を案内する
    for (const i of issues) {
      const col = m.columns.find((x) => norm(x.name) === norm(i.parameter));
      if (col)
        i.detail = `列で絞り込むときは filter[${col.name}]=値 の形にしてください`;
    }
    return invalid(c, issues, recEx);
  }
  const { limit, offset: rawOffset, cursor, q } = c.req.valid("query");
  if (cursor !== undefined && rawOffset !== undefined)
    return invalid(c, [
      {
        parameter: "offset",
        detail:
          "offset と cursor は同時に使えません。続きを取るなら cursor（links.next）だけを使ってください",
      },
    ]);
  const filter = parseRecordFilter(c.req.url, q, m.columns);
  if (isFail(filter)) {
    // 正しい例: 候補の列（無ければ先頭の列）と、その列の実際の値
    const name =
      filter.issues.flatMap((i) => i.didYouMean ?? [])[0] ?? m.columns[0].name;
    const rows = await loadRecords(c, d.id);
    const v = rows.find((r) => r[name] !== null && r[name] !== undefined)?.[
      name
    ];
    return invalid(
      c,
      filter.issues,
      v === undefined
        ? recEx
        : `${base(c)}/datasets/${d.id}/records?${new URLSearchParams({ [`filter[${name}]`]: String(v) })}`,
    );
  }
  const fields = parseFields(c.req.url, m.columns);
  if (isFail(fields))
    return invalid(
      c,
      fields.issues,
      `${base(c)}/datasets/${d.id}/records?fields=${encodeURIComponent(
        m.columns
          .slice(0, 2)
          .map((x) => x.name)
          .join(","),
      )}`,
    );
  const key = conditionKey(c.req.url);
  const offset =
    cursor === undefined ? (rawOffset ?? 0) : decodeCursor(cursor, key);
  if (isFail(offset)) return invalid(c, offset.issues);
  const records = applyRecordFilter(await loadRecords(c, d.id), filter);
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
        ...(next !== null && offset === 0
          ? { hints: refineHints(records, m.columns) }
          : {}),
        license: license(d),
        attribution: attribution(d),
      },
      links: {
        self: `${base(c)}${self.pathname}${self.search}`,
        next: nextCursor ? nextUrl.toString() : null,
      },
    },
    200,
  );
});

app.openapi(routes.aggregate, async (c) => {
  const id = c.req.valid("param").id;
  const d = byId.get(id);
  if (!d) return noDataset(c, id);
  const m = index[d.id];
  if (!m) return notServed(c, d);
  const b = base(c);
  const first = m.columns[0].name;
  const num = m.columns.find((x) => isNumeric(x.type))?.name;
  const aggEx = `${b}/datasets/${d.id}/aggregate?${new URLSearchParams({ groupBy: first, metrics: num ? `count,sum:${num}` : "count" })}`;
  const [names, bracketed] = ALLOWED["/datasets/:id/aggregate"];
  const unknown = unknownParams(c.req.url, names, bracketed);
  if (unknown.length) {
    const issues = unknownIssues(unknown, [...names, ...bracketed]);
    for (const i of issues) {
      const col = m.columns.find((x) => norm(x.name) === norm(i.parameter));
      if (col)
        i.detail = `列で絞り込むときは filter[${col.name}]=値、グループにするときは groupBy=${col.name} の形にしてください`;
    }
    return invalid(c, issues, aggEx);
  }
  const { limit, offset, q } = c.req.valid("query");
  const filter = parseRecordFilter(c.req.url, q, m.columns);
  if (isFail(filter)) return invalid(c, filter.issues, aggEx);
  const spec = parseAggregate(c.req.url, m.columns);
  if (isFail(spec)) return invalid(c, spec.issues, aggEx);
  const records = applyRecordFilter(await loadRecords(c, d.id), filter);
  const rows = aggregate(records, spec);
  const next = offset + limit < rows.length ? offset + limit : null;
  const self = new URL(c.req.url);
  const nextUrl = new URL(`${b}${self.pathname}${self.search}`);
  if (next !== null) nextUrl.searchParams.set("offset", String(next));
  return c.json(
    {
      data: rows.slice(offset, offset + limit),
      meta: {
        datasetId: d.id,
        groupBy: spec.groupBy.map((x) => x.name),
        metrics: spec.metrics.map((x) => x.key),
        sort: spec.sort ? `${spec.sort.desc ? "-" : ""}${spec.sort.key}` : null,
        totalRecords: records.length,
        totalGroups: rows.length,
        limit,
        offset,
        hasMore: next !== null,
        nextOffset: next,
        license: license(d),
        attribution: attribution(d),
      },
      links: {
        self: `${b}${self.pathname}${self.search}`,
        next: next === null ? null : nextUrl.toString(),
      },
    },
    200,
  );
});

const FILE_TYPES = {
  csv: "text/csv; charset=UTF-8; header=present",
  parquet: "application/vnd.apache.parquet",
  json: "application/json; charset=UTF-8",
} as const;
app.openapi(routes.download, async (c) => {
  const id = c.req.valid("param").id;
  const d = byId.get(id);
  if (!d) return noDataset(c, id);
  if (!index[d.id]) return notServed(c, d);
  const [names] = ALLOWED["/datasets/:id/download"];
  const unknown = unknownParams(c.req.url, names);
  if (unknown.length)
    return invalid(
      c,
      unknownIssues(unknown, names),
      `${base(c)}/datasets/${d.id}/download?format=csv`,
    );
  const { format } = c.req.valid("query");
  // CSV / Parquet はビルド時に作った静的アセット（scripts/build-bulk.ts）。JSON は配信の元ファイル
  const path = format === "json" ? `${d.id}.json` : `bulk/${d.id}.${format}`;
  const res = await c.env.ASSETS.fetch(`https://assets.local/${path}`);
  if (!res.ok) throw new Error(`asset ${path}: ${res.status}`);
  const headers = new Headers({
    "Content-Type": FILE_TYPES[format],
    "Content-Disposition": `attachment; filename="${d.id}.${format}"`,
    Link: downloadLinks(d, base(c)),
  });
  const tag = res.headers.get("ETag");
  if (tag) headers.set("ETag", tag); // etag() は既存の ETag を使う（本文のハッシュを計算しない）
  return new Response(res.body, { status: 200, headers }) as never;
});

// LLM 向けの短い案内（https://llmstxt.org/ の形）。詳しい仕様は OpenAPI
app.get("/llms.txt", (c) => {
  const b = base(c);
  const bad = noParams(c);
  if (bad) return bad;
  return c.text(
    `# 松本市オープンデータ API（非公式）

> 松本市が公開するオープンデータ ${catalog.length} 件の一覧と、オープンデータとして公開された ${countStatus().served} 件のレコードを JSON で返す読み取り専用の API。認証不要。松本市の公式サービスではない。

${usage(b).join("\n")}

## 仕様
- [OpenAPI 3.1](${b}/openapi.json): 全操作・パラメータ・応答・エラーの定義。データセットごとのレコードの形は components.schemas の Record_<id>
- [データセット一覧](${b}/datasets): id・status・ライセンス・出典
- [エラーの種類](${b}/errors): problem+json の code の一覧
- [MCP サーバー](${b}/mcp): Streamable HTTP。ツール search_datasets・describe_dataset・query_records・aggregate_records（中身は上の REST と同じ）

## 注意
- レコードは公開元のデータを変換したもの。出典表記（meta.attribution.text）を表示し、加工内容は attribution.changes にある
- 列の説明は出典のあるものだけ（推測で埋めていない）。空なら公開元のページ（sourcePageUrl）を確かめる
- 送信元ごとの回数制限（${RATE_LIMIT.period} 秒あたり ${RATE_LIMIT.limit} 回）を超えると 429 rate_limited。Retry-After の秒数だけ待つ。全件は一括ダウンロード、件数・合計は集計で回数を減らす
`,
    200,
    { "Content-Type": "text/plain; charset=UTF-8" },
  );
});
app.openAPIRegistry.registerPath({
  method: "get",
  path: "/llms.txt",
  operationId: "getLlmsTxt",
  tags: ["meta"],
  summary: "LLM 向けの短い案内（llms.txt）",
  description:
    "API の概要・使い方の手順・主要なリンクを Markdown のテキストで返す。詳しい仕様は /openapi.json",
  responses: {
    200: {
      description: "Markdown のテキスト",
      content: { "text/plain": { schema: z.string() } },
    },
    400: errors[400],
    429: errors[429],
  },
});

// MCP（Streamable HTTP、状態を持たない）。ツールは同じ Worker の REST を内部で呼ぶ（src/mcp.ts）
const VERSION = "0.1.0";
app.all("/mcp", (c) => {
  const ctx = c.executionCtx as unknown as ExecutionContext;
  const origin = new URL(c.req.url).origin;
  // 内部呼び出しは制限しない（/mcp への POST で 1 回数える）
  const inner = { ...c.env, RATE_LIMITER: undefined };
  const call = async (path: string) =>
    app.fetch(new Request(origin + path), inner, ctx);
  const host = c.env.PUBLIC_BASE_URL
    ? new URL(c.env.PUBLIC_BASE_URL).hostname
    : null;
  return createMcpHandler(() => createMcp(call, VERSION), {
    // 本番のカスタムドメインは Host を明示する（localhost と workers.dev は既定で許可）
    ...(host ? { allowedHostnames: [host] } : {}),
  })(c.req.raw, c.env, ctx);
});
app.openAPIRegistry.registerPath({
  method: "post",
  path: "/mcp",
  operationId: "mcp",
  tags: ["meta"],
  summary: "MCP サーバー（Streamable HTTP、状態なし）",
  description:
    "Model Context Protocol の JSON-RPC を受ける。ツール: search_datasets（データセットを探す）・describe_dataset（列定義・ライセンス）・query_records（レコードを条件で取得）・aggregate_records（集計）。中身は REST の各操作と同じ。MCP クライアントにこの URL を登録して使う",
  request: {
    body: {
      content: {
        "application/json": {
          schema: z.looseObject({
            jsonrpc: z.literal("2.0"),
            method: z.string(),
          }),
          example: { jsonrpc: "2.0", id: 1, method: "tools/list" },
        },
      },
    },
  },
  responses: {
    200: {
      description:
        "JSON-RPC の応答（Accept に応じて application/json か text/event-stream）",
      content: {
        "application/json": {
          schema: z.looseObject({ jsonrpc: z.literal("2.0") }),
        },
        "text/event-stream": { schema: z.string() },
      },
    },
    429: errors[429],
  },
});

// /openapi.json 自体も paths に載せる（doc31 は自分を登録しないため）
app.openAPIRegistry.registerPath({
  method: "get",
  path: "/openapi.json",
  operationId: "getOpenApi",
  tags: ["meta"],
  summary: "この API の OpenAPI 3.1 定義",
  description:
    "ルート定義から生成。データセットごとのレコードの形は components.schemas の `Record_<id>`",
  responses: {
    200: json(
      z.looseObject({ openapi: z.string().openapi({ example: "3.1.0" }) }),
      "OpenAPI 3.1 ドキュメント",
    ),
    429: errors[429],
  },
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
3. データセット全体を分析するなら、records をページ送りせず \`GET /datasets/{id}/download?format=csv|parquet|json\` を 1 回だけ取る（下の 6）
4. 一部の行だけなら \`GET /datasets/{id}/records\` でレコードを取得する。\`filter[列名]\`・\`min[列名]\`・\`max[列名]\`・\`q\` で絞り、\`fields\` で列を選ぶ。続きは \`meta.hasMore\` が true の間 \`links.next\` をたどる（既定 50 件、\`limit\` は最大 1000）
5. 件数・合計・平均・最小・最大・種類数は \`GET /datasets/{id}/aggregate?groupBy=列&metrics=count,sum:列\` でサーバーに集計させる（全件をページ送りで取って数えなくてよい）
6. 全件を 1 ファイルで取るなら \`GET /datasets/{id}/download?format=csv|parquet|json\`（CSV は UTF-8 BOM 付き、Parquet は型付きで出典のメタデータ入り。URL は詳細の \`downloads\`）

成功時は必ず \`{ "data": ..., "meta"?: ... }\`。失敗時は必ず RFC 9457 の \`application/problem+json\`（\`type\`・\`title\`・\`status\`・\`detail\`・\`instance\` と、拡張の \`code\`（固定値。Problem スキーマと GET /errors に一覧）・\`errors[]\`（パラメータごとの問題）・\`didYouMean\`（近い候補）・\`validValues\`・\`example\`（正しいリクエストの例））。未知のパラメータは黙って無視せず 400 にする。

## 利用回数の制限
送信元ごとに ${RATE_LIMIT.period} 秒あたり ${RATE_LIMIT.limit} 回まで（Cloudflare の拠点ごとの概算）。超えると 429 \`rate_limited\` と \`Retry-After\`（秒）・\`RateLimit\`・\`RateLimit-Policy\` ヘッダー（IETF draft-ietf-httpapi-ratelimit-headers）。成功応答にも \`RateLimit-Policy\` が付く。多くの行が要るなら一括ダウンロードか集計で回数を減らす。

## MCP
\`POST /mcp\` は MCP（Model Context Protocol）サーバーです（Streamable HTTP、状態なし）。ツール \`search_datasets\`・\`describe_dataset\`・\`query_records\`・\`aggregate_records\` は上の REST と同じ中身を返します。

## ライセンスと出典表記
MIT ライセンスは API の実装コードに適用します。配信データの利用条件はデータセットごとの \`license\`（判定根拠 \`basis\` 付き）を確認してください。
CC BY のデータを共有するときは、詳細の \`data.attribution.text\` またはレコード・集計の \`meta.attribution.text\` を出典として表示し、さらに加工した場合はその旨も記載してください。`;

app.doc31("/openapi.json", (c) => ({
  openapi: "3.1.0",
  info: {
    title: "松本市オープンデータ API（非公式）",
    version: VERSION,
    description: INFO_DESCRIPTION,
    license: {
      name: "MIT（API の実装コードのみ）",
      url: "https://opensource.org/license/mit",
    },
  },
  servers: [
    {
      url: base(c),
      description:
        "この API（環境変数 PUBLIC_BASE_URL、未設定ならリクエストのオリジン）",
    },
  ],
  security: [], // 認証は不要
  tags: [
    { name: "meta", description: "入口と仕様" },
    { name: "datasets", description: "データセットの一覧と詳細" },
    { name: "records", description: "レコードの取得" },
  ],
}));

export default app;
