// 松本市オープンデータ API（Hono + @hono/zod-openapi on Cloudflare Workers）
// 形の約束（API 利用者向け）は docs/API_DESIGN.md を参照
import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";
import { cors } from "hono/cors";
import catalogJson from "../data/catalog.json";
import indexJson from "../data/records-index.json";
import type { Dataset, RecordsFile, Status } from "./types.ts";

type Env = { ASSETS: Fetcher; PUBLIC_BASE_URL?: string };
type Meta = Omit<RecordsFile, "records"> & { total: number };

const catalog = catalogJson as Dataset[];
const index = indexJson as Record<string, Meta>;
const byId = new Map(catalog.map((d) => [d.id, d]));

const statusOf = (d: Dataset): Status => (index[d.id] ? "served" : d.license.openData ? "pending" : "out_of_scope");

// ---- スキーマ ----
const ErrorSchema = z
  .object({ error: z.object({ code: z.string().openapi({ example: "not_found" }), message: z.string() }) })
  .openapi("Error");
const LicenseSchema = z
  .object({
    id: z.string().openapi({ example: "CC-BY-4.0" }),
    name: z.string(),
    url: z.string().nullable(),
    openData: z.boolean().openapi({ description: "true のデータだけレコードを配信する" }),
    basis: z.string().openapi({ description: "ライセンス判定の根拠" }),
  })
  .openapi("License");
const StatusSchema = z.enum(["served", "pending", "out_of_scope"]).openapi({
  description: "served=レコード配信中 / pending=オープンデータだが未整備 / out_of_scope=オープンデータでない（一覧のみ）",
});
const AttributionSchema = z
  .object({
    text: z.string().openapi({ description: "そのまま表示に使える出典表記" }),
    publisher: z.string(),
    sourceUrl: z.string(),
    license: z.string(),
    retrievedAt: z.string().nullable().openapi({ description: "このAPIが元データを取得した日（JST）" }),
    changes: z.string().nullable().openapi({ description: "このAPIでの加工内容" }),
  })
  .openapi("Attribution");
const ColumnSchema = z
  .object({ name: z.string(), type: z.enum(["string", "number"]), description: z.string().optional(), unit: z.string().optional() })
  .openapi("Column");
const SummarySchema = z
  .object({
    id: z.string().openapi({ example: "nenreibetsu-danjobetsu" }),
    title: z.string(),
    category: z.string(),
    publisher: z.string(),
    status: StatusSchema,
    license: LicenseSchema,
    latestPeriod: z.string().nullable(),
    updatedAt: z.string().nullable(),
    recordCount: z.number().nullable(),
    links: z.object({ self: z.string(), records: z.string().nullable() }),
  })
  .openapi("DatasetSummary");
const DetailSchema = SummarySchema.extend({
  description: z.string().nullable(),
  source: z.string(),
  sourcePageUrl: z.string(),
  files: z.array(z.object({ url: z.string(), format: z.string(), label: z.string().optional() })),
  format: z.string(),
  notes: z.array(z.string()),
  columns: z.array(ColumnSchema).nullable(),
  sourceFiles: z.array(z.object({ url: z.string(), lastModified: z.string().nullable() })).nullable(),
  attribution: AttributionSchema,
}).openapi("Dataset");
const RecordSchema = z.record(z.string(), z.union([z.string(), z.number(), z.null()])).openapi("Record");

// ---- 組み立て ----
const base = (c: { env: Env; req: { url: string } }) => (c.env.PUBLIC_BASE_URL || new URL(c.req.url).origin).replace(/\/$/, "");

function attribution(d: Dataset) {
  const m = index[d.id];
  const text =
    `出典：${d.publisher === "松本市" ? "" : "松本市 "}${d.publisher}「${d.title}」（${d.sourcePageUrl}）` +
    `、${d.license.name}` +
    (m ? `、${m.retrievedAt}取得。matsumoto-opendata-api で加工（${m.processing}）` : "");
  return { text, publisher: `松本市 ${d.publisher}`, sourceUrl: d.sourcePageUrl, license: d.license.id, retrievedAt: m?.retrievedAt ?? null, changes: m?.processing ?? null };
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

const err = (code: string, message: string) => ({ error: { code, message } });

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

const json = (schema: z.ZodType, description: string) => ({ content: { "application/json": { schema } }, description });
const IdParam = z.object({ id: z.string().openapi({ param: { name: "id", in: "path" }, example: "nenreibetsu-danjobetsu" }) });

app.get("/", (c) => {
  const b = base(c);
  return c.json({
    data: {
      name: "松本市オープンデータ API（非公式）",
      description: "松本市が公開するオープンデータの一覧と、オープンデータとして公開されたデータのレコードを JSON で返す",
      links: { datasets: `${b}/datasets`, openapi: `${b}/openapi.json` },
    },
  });
});

app.openapi(
  createRoute({
    method: "get",
    path: "/datasets",
    summary: "データセット一覧",
    request: { query: z.object({ status: StatusSchema.optional() }) },
    responses: {
      200: json(z.object({ data: z.array(SummarySchema), meta: z.object({ total: z.number(), counts: z.record(z.string(), z.number()) }) }), "一覧"),
      400: json(ErrorSchema, "パラメータ不正"),
    },
  }),
  (c) => {
    const { status } = c.req.valid("query");
    const b = base(c);
    const all = catalog.map((d) => summary(d, b));
    const counts = { served: 0, pending: 0, out_of_scope: 0 };
    for (const s of all) counts[s.status]++;
    const data = status ? all.filter((s) => s.status === status) : all;
    return c.json({ data, meta: { total: data.length, counts } }, 200);
  },
);

app.openapi(
  createRoute({
    method: "get",
    path: "/datasets/{id}",
    summary: "データセットの詳細（列定義・出典・ライセンス）",
    request: { params: IdParam },
    responses: { 200: json(z.object({ data: DetailSchema }), "詳細"), 404: json(ErrorSchema, "該当なし") },
  }),
  (c) => {
    const d = byId.get(c.req.valid("param").id);
    if (!d) return c.json(err("not_found", "そのIDのデータセットはありません"), 404);
    const m = index[d.id];
    const { converter: _, ...rest } = d;
    return c.json({ data: { ...rest, ...summary(d, base(c)), columns: m?.columns ?? null, sourceFiles: m?.sourceFiles ?? null, attribution: attribution(d) } }, 200);
  },
);

app.openapi(
  createRoute({
    method: "get",
    path: "/datasets/{id}/records",
    summary: "レコード（ページング）",
    request: {
      params: IdParam,
      query: z.object({
        limit: z.coerce.number().int().min(1).max(1000).default(100).openapi({ description: "1〜1000（既定100）" }),
        offset: z.coerce.number().int().min(0).default(0),
      }),
    },
    responses: {
      200: json(
        z.object({
          data: z.array(RecordSchema),
          meta: z.object({
            datasetId: z.string(),
            total: z.number(),
            limit: z.number(),
            offset: z.number(),
            nextOffset: z.number().nullable().openapi({ description: "次ページの offset。最後なら null" }),
            columns: z.array(ColumnSchema),
            license: LicenseSchema,
            attribution: AttributionSchema,
          }),
        }),
        "レコード",
      ),
      400: json(ErrorSchema, "パラメータ不正"),
      404: json(ErrorSchema, "該当なし、またはレコード未配信（records_not_available）"),
    },
  }),
  async (c) => {
    const d = byId.get(c.req.valid("param").id);
    if (!d) return c.json(err("not_found", "そのIDのデータセットはありません"), 404);
    const m = index[d.id];
    if (!m) {
      const why = d.license.openData ? "オープンデータだがまだ整備していない" : `オープンデータとして公開されていない（ライセンス: ${d.license.name}）`;
      return c.json(err("records_not_available", `このデータセットのレコードは配信していません: ${why}。出典ページ: ${d.sourcePageUrl}`), 404);
    }
    const res = await c.env.ASSETS.fetch(`https://assets.local/${d.id}.json`);
    if (!res.ok) throw new Error(`asset ${d.id}: ${res.status}`);
    const { records } = (await res.json()) as RecordsFile;
    const { limit, offset } = c.req.valid("query");
    const next = offset + limit < records.length ? offset + limit : null;
    return c.json(
      {
        data: records.slice(offset, offset + limit),
        meta: { datasetId: d.id, total: records.length, limit, offset, nextOffset: next, columns: m.columns, license: d.license, attribution: attribution(d) },
      },
      200,
    );
  },
);

app.doc31("/openapi.json", (c) => ({
  openapi: "3.1.0",
  info: { title: "松本市オープンデータ API（非公式）", version: "0.1.0", description: "docs/API_DESIGN.md も参照" },
  servers: [{ url: base(c) }],
}));

export default app;
