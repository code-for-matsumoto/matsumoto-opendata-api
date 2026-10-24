// MCP（Model Context Protocol）のツール。/mcp で Streamable HTTP（状態を持たない）で提供する。
// ツールは REST の操作を内部で呼ぶだけにして、絞り込み・検証・エラー（problem+json）を二重に実装しない。
// 形の約束は docs/API_DESIGN.md の「MCP」。
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

/** REST のパス（/datasets?... など）を内部で呼ぶ関数 */
export type Call = (pathAndQuery: string) => Promise<Response>;

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const text = (v: unknown, isError = false) => ({
  content: [{ type: "text" as const, text: JSON.stringify(v) }],
  ...(isError ? { isError: true } : {}),
});

/** REST を呼んで JSON を返す。失敗（problem+json）はツールのエラーにして、直し方（code・errors・didYouMean・validValues）だけを残す */
async function get(call: Call, path: string) {
  const res = await call(path);
  const body = (await res.json()) as Record<string, unknown>;
  if (res.ok) return { ok: true as const, body };
  const { type: _t, instance: _i, example: _e, ...p } = body;
  return { ok: false as const, error: text({ error: p }, true) };
}

const value = z.union([z.string(), z.number()]);

export function createServer(call: Call, version: string) {
  const server = new McpServer(
    {
      name: "matsumoto-opendata",
      title: "松本市オープンデータ（非公式）",
      version,
    },
    {
      instructions:
        "松本市のオープンデータ（非公式）。search_datasets で id を探し、describe_dataset で列・ライセンス・出典を見る。データセット全体を分析するなら、query_records でページ送りせず、describe_dataset の downloads の URL（GET /datasets/{id}/download?format=csv|parquet|json）を 1 回だけ取る。件数・合計などは aggregate_records。結果を使うときは attribution（出典表記）を表示する",
    },
  );

  server.registerTool(
    "search_datasets",
    {
      title: "データセットを探す",
      description:
        "松本市のオープンデータの一覧から、キーワード（データ名・説明・列名にすべて含むもの）や分類で探す。返る id を describe_dataset / query_records に渡す。status が served のものだけレコードを取得できる。データセット全体が要るなら describe_dataset の downloads（一括ダウンロード）を使う",
      inputSchema: z.object({
        query: z
          .string()
          .optional()
          .describe("キーワード。空白区切りで AND。例: 人口 年齢"),
        category: z
          .string()
          .optional()
          .describe("分類（完全一致）。例: 人口・世帯"),
        status: z
          .enum(["served", "pending", "out_of_scope", "all"])
          .default("served")
          .describe(
            "served=レコードを取得できる（既定）、pending=未整備、out_of_scope=オープンデータでない、all=すべて",
          ),
      }),
      annotations: READ_ONLY,
    },
    async ({ query, category, status }) => {
      const qs = new URLSearchParams();
      if (query) qs.set("q", query);
      if (category) qs.set("category", category);
      if (status !== "all") qs.set("status", status);
      const r = await get(call, `/datasets?${qs}`);
      if (!r.ok) return r.error;
      const data = r.body.data as Record<string, unknown>[];
      return text({
        total: data.length,
        datasets: data.map((d) => ({
          id: d.id,
          title: d.title,
          category: d.category,
          status: d.status,
          recordCount: d.recordCount,
          latestPeriod: d.latestPeriod,
        })),
        ...(data.length
          ? {}
          : {
              hint: "見つかりません。キーワードを減らすか、status を all にしてください",
            }),
      });
    },
  );

  server.registerTool(
    "describe_dataset",
    {
      title: "データセットの列定義・ライセンスを見る",
      description:
        "データセットの説明、列（name・type・説明・単位・コード表）、ライセンス、出典表記、全件の一括ダウンロード URL（downloads: CSV / Parquet / JSON）を返す。データセット全体を分析するなら query_records でページ送りせず、downloads の URL を 1 回だけ取る。query_records の filter / min / max / fields には columns[].name を使う",
      inputSchema: z.object({
        id: z.string().describe("データセット ID（search_datasets の id）"),
      }),
      annotations: READ_ONLY,
    },
    async ({ id }) => {
      const r = await get(call, `/datasets/${encodeURIComponent(id)}`);
      if (!r.ok) return r.error;
      const d = r.body.data as Record<string, any>;
      return text({
        id: d.id,
        title: d.title,
        description: d.description,
        category: d.category,
        publisher: d.publisher,
        status: d.status,
        latestPeriod: d.latestPeriod,
        recordCount: d.recordCount,
        retrievedAt: d.retrievedAt,
        sourcePageUrl: d.sourcePageUrl,
        license: {
          id: d.license.id,
          name: d.license.name,
          spdx: d.license.spdx,
          openData: d.license.openData,
        },
        attribution: d.attribution.text,
        columns: d.columns,
        downloads: d.downloads,
      });
    },
  );

  server.registerTool(
    "query_records",
    {
      title: "レコードを取得する",
      description:
        "データセットのレコードを条件で絞って取得する（status が served のものだけ）。一部の行を見る用。データセット全体が要るなら、ページ送りせず describe_dataset の downloads（一括ダウンロード）を使う。結果を使うときは attribution（出典表記）を表示する。続きは nextCursor を cursor に渡す",
      inputSchema: z.object({
        id: z.string().describe("データセット ID"),
        filter: z
          .record(z.string(), z.union([value, z.array(value)]))
          .optional()
          .describe(
            '列名 → 値（完全一致。配列なら OR）。例: {"年齢": ["0歳", "1歳"]}',
          ),
        min: z
          .record(z.string(), value)
          .optional()
          .describe(
            '列名 → 下限（以上。数値・日付・時刻の列）。例: {"総数": 1000}',
          ),
        max: z
          .record(z.string(), value)
          .optional()
          .describe("列名 → 上限（以下）"),
        query: z
          .string()
          .optional()
          .describe("全列のどこかに含む文字列（空白区切りで AND）"),
        fields: z.array(z.string()).optional().describe("返す列（省略で全列）"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(200)
          .default(20)
          .describe("件数（既定 20、最大 200）"),
        cursor: z
          .string()
          .optional()
          .describe("前の結果の nextCursor（同じ条件で続きを取る）"),
      }),
      annotations: READ_ONLY,
    },
    async ({ id, filter, min, max, query, fields, limit, cursor }) => {
      const qs = filterQuery({ filter, min, max, query });
      qs.set("limit", String(limit));
      if (fields?.length) qs.set("fields", fields.join(","));
      if (cursor) qs.set("cursor", cursor);
      const r = await get(
        call,
        `/datasets/${encodeURIComponent(id)}/records?${qs}`,
      );
      if (!r.ok) return r.error;
      const meta = r.body.meta as Record<string, any>;
      return text({
        total: meta.total,
        returned: (r.body.data as unknown[]).length,
        nextCursor: meta.nextCursor,
        records: r.body.data,
        ...(meta.hints ? { hints: meta.hints } : {}),
        attribution: meta.attribution.text,
      });
    },
  );

  server.registerTool(
    "aggregate_records",
    {
      title: "レコードを集計する",
      description:
        "データセットを列ごとにグループにして、件数・合計・平均・最小・最大・種類数をサーバーで計算する（全件を取って数える必要はない）。groupBy だけ指定すると、その列の値ごとの件数（filter に使える値の一覧）になる。結果を使うときは attribution を表示する",
      inputSchema: z.object({
        id: z.string().describe("データセット ID"),
        groupBy: z
          .array(z.string())
          .max(3)
          .optional()
          .describe("グループにする列（3 つまで）。省略で全体 1 行"),
        metrics: z
          .array(z.string())
          .max(10)
          .optional()
          .describe(
            '集計（既定 ["count"]）。count、sum:列名、avg:列名、min:列名、max:列名、distinct:列名',
          ),
        sort: z
          .string()
          .optional()
          .describe(
            "並べ替え。groupBy の列名か metrics の名前、降順は先頭に -（例 -sum:総数）",
          ),
        filter: z
          .record(z.string(), z.union([value, z.array(value)]))
          .optional()
          .describe("集計前の絞り込み（query_records と同じ）"),
        min: z
          .record(z.string(), value)
          .optional()
          .describe("集計前の下限（query_records と同じ）"),
        max: z
          .record(z.string(), value)
          .optional()
          .describe("集計前の上限（query_records と同じ）"),
        query: z
          .string()
          .optional()
          .describe("集計前のキーワード（query_records と同じ）"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(200)
          .default(50)
          .describe("返すグループの数（既定 50、最大 200）"),
        offset: z
          .number()
          .int()
          .min(0)
          .default(0)
          .describe("飛ばすグループの数（前の結果の nextOffset）"),
      }),
      annotations: READ_ONLY,
    },
    async ({
      id,
      groupBy,
      metrics,
      sort,
      filter,
      min,
      max,
      query,
      limit,
      offset,
    }) => {
      const qs = filterQuery({ filter, min, max, query });
      qs.set("limit", String(limit));
      qs.set("offset", String(offset));
      if (groupBy?.length) qs.set("groupBy", groupBy.join(","));
      if (metrics?.length) qs.set("metrics", metrics.join(","));
      if (sort) qs.set("sort", sort);
      const r = await get(
        call,
        `/datasets/${encodeURIComponent(id)}/aggregate?${qs}`,
      );
      if (!r.ok) return r.error;
      const meta = r.body.meta as Record<string, any>;
      return text({
        totalRecords: meta.totalRecords,
        totalGroups: meta.totalGroups,
        nextOffset: meta.nextOffset,
        groups: r.body.data,
        attribution: meta.attribution.text,
      });
    },
  );

  return server;
}

type Filters = {
  filter?: Record<string, string | number | (string | number)[]>;
  min?: Record<string, string | number>;
  max?: Record<string, string | number>;
  query?: string;
};
/** filter / min / max / query を REST の filter[列名] などにする */
function filterQuery({ filter, min, max, query }: Filters) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(filter ?? {}))
    for (const x of Array.isArray(v) ? v : [v])
      qs.append(`filter[${k}]`, String(x));
  for (const [k, v] of Object.entries(min ?? {}))
    qs.set(`min[${k}]`, String(v));
  for (const [k, v] of Object.entries(max ?? {}))
    qs.set(`max[${k}]`, String(v));
  if (query) qs.set("q", query);
  return qs;
}
