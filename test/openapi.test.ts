// /openapi.json と実装が食い違っていないかのテスト。
// 実際の応答をルート定義の zod スキーマ（= OpenAPI の元）で検証する。余分な項目も検出する（zod は未定義のキーを落とすので、parse 結果と元が一致するかを見る）
import { exports } from "cloudflare:workers";
import { z } from "@hono/zod-openapi";
import { describe, expect, it } from "vitest";
import app, { ERROR_CODES, routes } from "../src/index.ts";

const get = async (path: string) => {
  const res = await exports.default.fetch(`http://example.com${path}`);
  return { status: res.status, body: (await res.json()) as any, type: res.headers.get("content-type") ?? "" };
};
// 成功は application/json、失敗は application/problem+json
const mediaOf = (status: number) => (status < 400 ? "application/json" : "application/problem+json");
const schemaOf = (route: { responses: Record<number, any> }, status: number) => route.responses[status]?.content?.[mediaOf(status)]?.schema as z.ZodType | undefined;

const check = async (route: keyof typeof routes, path: string, status: number) => {
  const r = await get(path);
  expect(r.status, path).toBe(status);
  expect(r.type.split(";")[0], path).toBe(mediaOf(status));
  const schema = schemaOf(routes[route], status);
  expect(schema, `${route} の ${status} が OpenAPI に無い`).toBeDefined();
  const parsed = schema!.safeParse(r.body);
  expect(parsed.error?.issues, path).toBeUndefined();
  expect(parsed.data, `${path}: OpenAPI に無い項目がある`).toEqual(r.body);
  return r.body;
};

describe("OpenAPI と実装の一致", () => {
  it("正常・エラーの応答が OpenAPI のスキーマどおり", async () => {
    await check("root", "/", 200);
    await check("listDatasets", "/datasets", 200);
    await check("listDatasets", "/datasets?status=pending", 200);
    await check("listDatasets", "/datasets?status=foo", 400);
    const list = await get("/datasets");
    for (const d of list.body.data) await check("getDataset", `/datasets/${d.id}`, 200);
    await check("getDataset", "/datasets/nope", 404);
    await check("listRecords", "/datasets/nenreibetsu-danjobetsu/records?limit=2", 200);
    await check("listRecords", "/datasets/nenreibetsu-danjobetsu/records?limit=0", 400);
    await check("listRecords", "/datasets/nenreibetsu-danjobetsu/records?q=0&filter%5B%E5%B9%B4%E9%BD%A2%5D=0%E6%AD%B3", 200);
    await check("listRecords", "/datasets/nenreibetsu-danjobetsu/records?filter%5Bx%5D=1", 400);
    await check("listRecords", "/datasets/nenreibetsu-danjobetsu/records?fields=%E5%B9%B4%E9%BD%A2&limit=3", 200);
    await check("listRecords", "/datasets/nenreibetsu-danjobetsu/records?cursor=bad", 400);
    await check("listDatasets", "/datasets?q=%E4%BA%BA%E5%8F%A3&category=x", 200);
    await check("listDatasets", "/datasets?foo=1", 400);
    await check("listRecords", "/datasets/nope/records", 404);
    await check("listRecords", "/datasets/nihonjin-shukuhaku/records", 404);
    await check("getDataset", "/nothing", 404); // 未定義パスも同じ Problem 形
    await check("listErrors", "/errors", 200);
    await check("root", "/?foo=1", 400);
    await check("getDataset", "/datasets/nenreibetsu-danjobetsu?fields=x", 400);
    await check("listRecords", "/datasets/nenreibetsu-danjobetsu/records?limit=abc", 400);
    await check("listRecords", "/datasets/nenreibetsu-danjobetsu/records?fields=x", 400);
    await check("aggregate", "/datasets/nenreibetsu-danjobetsu/aggregate?groupBy=%E5%B9%B4%E9%BD%A2&metrics=count,sum:%E7%B7%8F%E6%95%B0&limit=2", 200);
    await check("aggregate", "/datasets/nenreibetsu-danjobetsu/aggregate?groupBy=x", 400);
    await check("aggregate", "/datasets/nope/aggregate", 404);
    await check("download", "/datasets/nenreibetsu-danjobetsu/download?format=json", 200);
    await check("download", "/datasets/nenreibetsu-danjobetsu/download?format=xlsx", 400);
    await check("download", "/datasets/nenreibetsu-danjobetsu/download?foo=1", 400);
    await check("download", "/datasets/nope/download", 404);
    await check("download", "/datasets/nihonjin-shukuhaku/download", 404);
  });

  it("OpenAPI に載っていないルートが無い・全操作に operationId / summary / tags がある", async () => {
    const doc = (await get("/openapi.json")).body;
    // ALL は /mcp だけ（JSON-RPC の POST として載せる）
    const impl = app.routes
      .filter((r) => r.method !== "ALL" || r.path === "/mcp")
      .map((r) => (r.method === "ALL" ? { ...r, method: "POST" } : r))
      .map((r) => `${r.method.toLowerCase()} ${r.path.replace(/:(\w+)/g, "{$1}")}`);
    const documented = Object.entries(doc.paths).flatMap(([p, ops]: [string, any]) => Object.keys(ops).map((m) => `${m} ${p}`));
    expect(documented.sort()).toEqual([...new Set(impl)].sort());
    const ids = new Set();
    for (const ops of Object.values<any>(doc.paths))
      for (const op of Object.values<any>(ops)) {
        expect(op.operationId && op.summary && op.description && op.tags?.length, JSON.stringify(op).slice(0, 80)).toBeTruthy();
        ids.add(op.operationId);
      }
    expect(ids.size).toBe(documented.length);
    expect(doc.components.schemas.Problem.properties.code.enum).toEqual(Object.keys(ERROR_CODES));
  });

  it("served の各データの 1 ページ目が Record_<id> スキーマ（列定義から生成）どおり", async () => {
    const doc = (await get("/openapi.json")).body;
    const served = (await get("/datasets?status=served")).body.data;
    for (const d of served) {
      const s = doc.components.schemas[`Record_${d.id}`];
      expect(s, d.id).toBeDefined();
      const { body } = await get(`/datasets/${d.id}/records?limit=1000`);
      expect(Object.keys(s.properties), d.id).toEqual(body.meta.columns.map((c: any) => c.name));
      for (const rec of body.data)
        for (const [k, v] of Object.entries(rec)) {
          const t = s.properties[k]?.type;
          expect(t, `${d.id}: 列 ${k} が列定義に無い`).toBeDefined();
          const want = v === null ? "null" : typeof v === "number" && t.includes("integer") ? "integer" : typeof v;
          expect(t, `${d.id}.${k}=${v}`).toContain(want);
          if (want === "integer") expect(Number.isInteger(v), `${d.id}.${k}=${v}`).toBe(true);
        }
    }
  }, 60_000);
});
