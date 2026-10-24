// 文字コードの指定と、http から https への転送
import { env } from "cloudflare:workers";
import { createExecutionContext } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import app from "../src/index.ts";

const BASE = "https://api.code4matsumoto.org";
const fetchAt = (
  url: string,
  init: RequestInit = {},
  vars = { PUBLIC_BASE_URL: BASE },
) =>
  app.fetch(
    new Request(url, { redirect: "manual", ...init }),
    { ...env, ...vars },
    createExecutionContext(),
  );

describe("Content-Type の charset", () => {
  it.each([
    "/",
    "/datasets",
    "/datasets/barber",
    "/datasets/barber/records?limit=1",
    "/openapi.json",
  ])("%s は application/json; charset=UTF-8", async (p) => {
    const res = await fetchAt(`${BASE}${p}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe(
      "application/json; charset=UTF-8",
    );
  });
  it.each([
    ["/datasets/nope", "application/problem+json; charset=UTF-8"],
    ["/llms.txt", "text/plain; charset=UTF-8"],
    [
      "/datasets/barber/download?format=csv",
      "text/csv; charset=UTF-8; header=present",
    ],
  ])("%s は %s のまま", async (p, type) => {
    expect((await fetchAt(`${BASE}${p}`)).headers.get("Content-Type")).toBe(
      type,
    );
  });
});

describe("http から https への転送", () => {
  it("GET は 301 でパスとクエリを保つ", async () => {
    const res = await fetchAt("http://api.code4matsumoto.org/datasets?q=ごみ");
    expect(res.status).toBe(301);
    expect(res.headers.get("Location")).toBe(
      `${BASE}/datasets?q=%E3%81%94%E3%81%BF`,
    );
  });
  it("POST は 308", async () => {
    const res = await fetchAt("http://api.code4matsumoto.org/mcp", {
      method: "POST",
      body: "{}",
    });
    expect(res.status).toBe(308);
    expect(res.headers.get("Location")).toBe(`${BASE}/mcp`);
  });
  it("https は転送しない", async () => {
    expect((await fetchAt(`${BASE}/`)).status).toBe(200);
  });
  it("PUBLIC_BASE_URL が無い（ローカル・テスト）なら転送しない", async () => {
    expect(
      (await fetchAt("http://example.com/", {}, { PUBLIC_BASE_URL: "" }))
        .status,
    ).toBe(200);
  });
  it("別のホストは転送しない", async () => {
    expect((await fetchAt("http://example.com/")).status).toBe(200);
  });
});
