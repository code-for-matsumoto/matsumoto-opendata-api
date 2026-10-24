// 利用回数の制限（RATE_LIMITER バインディングをモックに差し替えて app.fetch を直接呼ぶ）
import { env } from "cloudflare:workers";
import { createExecutionContext } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import app, { routes } from "../src/index.ts";
import { POLICY, RATE_LIMIT } from "../src/ratelimit.ts";

/** 上限 n 回のモック。呼ばれたキーを記録する */
const limiter = (n: number) => {
  const keys: string[] = [];
  return {
    keys,
    binding: {
      limit: async ({ key }: RateLimitOptions) => ({
        success: keys.push(key) <= n,
      }),
    } as RateLimit,
  };
};
const fetchWith = (
  rl: RateLimit | undefined,
  path: string,
  init: RequestInit = {},
) =>
  app.fetch(
    new Request(`http://example.com${path}`, init),
    { ...env, RATE_LIMITER: rl },
    createExecutionContext(),
  );
const ip = (a: string) => ({ headers: { "CF-Connecting-IP": a } });

describe("利用回数の制限", () => {
  it("バインディングが無ければ制限しない（ヘッダーも付けない）", async () => {
    const res = await fetchWith(undefined, "/datasets");
    expect(res.status).toBe(200);
    expect(res.headers.get("RateLimit-Policy")).toBeNull();
  });

  it("上限までは通して RateLimit-Policy を付け、超えたら 429 problem+json と Retry-After", async () => {
    const { binding, keys } = limiter(2);
    for (let i = 0; i < 2; i++) {
      const ok = await fetchWith(binding, "/datasets", ip("203.0.113.1"));
      expect(ok.status).toBe(200);
      expect(ok.headers.get("RateLimit-Policy")).toBe(POLICY);
    }
    const res = await fetchWith(binding, "/datasets", ip("203.0.113.1"));
    expect(res.status).toBe(429);
    expect(res.headers.get("content-type")).toMatch(
      /^application\/problem\+json/,
    );
    expect(res.headers.get("Retry-After")).toBe(String(RATE_LIMIT.period));
    expect(res.headers.get("RateLimit")).toBe(
      `"default";r=0;t=${RATE_LIMIT.period}`,
    );
    expect(res.headers.get("RateLimit-Policy")).toBe(POLICY);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*"); // ブラウザからも 429 を読める
    expect(res.headers.get("Access-Control-Expose-Headers")).toContain(
      "Retry-After",
    );
    const body = (await res.json()) as any;
    expect(body).toMatchObject({
      status: 429,
      code: "rate_limited",
      instance: "/datasets",
    });
    expect(body.detail).toContain(
      `${RATE_LIMIT.period} 秒あたり ${RATE_LIMIT.limit} 回まで`,
    );
    expect(body.detail).toContain("/datasets/{id}/download"); // 一括ダウンロードを勧める
    expect(keys).toEqual(["203.0.113.1", "203.0.113.1", "203.0.113.1"]);
    // OpenAPI の 429 のスキーマどおり（全操作に 429 がある）
    const schema =
      routes.listDatasets.responses[429].content["application/problem+json"]
        .schema;
    expect(schema.parse(body)).toEqual(body);
    for (const r of Object.values(routes))
      expect((r.responses as Record<number, unknown>)[429]).toBeDefined();
  });

  it("CORS の preflight（OPTIONS）は数えない", async () => {
    const { binding, keys } = limiter(0);
    const res = await fetchWith(binding, "/datasets", {
      method: "OPTIONS",
      headers: {
        Origin: "https://example.org",
        "Access-Control-Request-Method": "GET",
      },
    });
    expect(res.status).toBe(204);
    expect(keys).toEqual([]);
  });

  it("MCP はツールの内部呼び出しを数えず、/mcp への POST で 1 回", async () => {
    const { binding, keys } = limiter(10);
    const res = await fetchWith(binding, "/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        host: "localhost",
        "CF-Connecting-IP": "203.0.113.2",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "search_datasets", arguments: { query: "人口" } },
      }),
    });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("nenreibetsu");
    expect(keys).toEqual(["203.0.113.2"]);
  });
});
