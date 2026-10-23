// 検索・絞り込みの振る舞い
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const get = async (path: string) => {
  const res = await exports.default.fetch(`http://example.com${encodeURI(path)}`);
  return { status: res.status, body: (await res.json()) as any };
};

describe("GET /datasets の検索", () => {
  it("q は列名・タイトルの部分一致、全角半角・カタカナひらがなを無視、空白は AND", async () => {
    const a = await get("/datasets?q=人口");
    expect(a.status).toBe(200);
    expect(a.body.data.map((d: any) => d.id)).toContain("nenreibetsu-danjobetsu");
    expect(a.body.meta.total).toBe(a.body.data.length);
    const aed = await get("/datasets?q=ＡＥＤ");
    const aed2 = await get("/datasets?q=aed");
    expect(aed.body.data.length).toBeGreaterThan(0);
    expect(aed2.body.data).toEqual(aed.body.data);
    const kata = await get("/datasets?q=ばす"); // バス
    expect(kata.body.data.some((d: any) => d.id.startsWith("gtfs-"))).toBe(true);
    const and = await get("/datasets?q=人口 年齢");
    expect(and.body.data.length).toBeGreaterThan(0);
    expect(and.body.data.length).toBeLessThanOrEqual(a.body.data.length);
    const col = await get("/datasets?q=延利用者数"); // 列名
    expect(col.body.data.map((d: any) => d.id)).toContain("kanko-riyosha-getsubetsu");
  });

  it("category / format / source / status の絞り込み（AND）", async () => {
    const r = await get("/datasets?category=交通&status=served");
    expect(r.body.data.length).toBeGreaterThan(0);
    expect(r.body.data.every((d: any) => d.category === "交通" && d.status === "served")).toBe(true);
    const f = await get("/datasets?format=gtfs");
    expect(f.body.data.length).toBeGreaterThan(0);
    const s = await get("/datasets?source=wagmap");
    expect(s.body.data.every((d: any) => d.id.startsWith("wagmap-"))).toBe(true);
    expect((await get("/datasets?source=nope")).status).toBe(400);
  });

  it("未知のパラメータは 400（黙って無視しない）", async () => {
    const r = await get("/datasets?keyword=人口");
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe("invalid_parameter");
    expect(r.body.error.message).toContain("keyword");
  });
});

describe("GET /datasets/:id/records の絞り込み", () => {
  const P = "/datasets/nenreibetsu-danjobetsu/records";

  it("filter[列名] は完全一致、total は絞り込み後、繰り返すと OR", async () => {
    const r = await get(`${P}?filter[基準年月]=2026-01&limit=1000`);
    expect(r.status).toBe(200);
    expect(r.body.data.every((x: any) => x["基準年月"] === "2026-01")).toBe(true);
    expect(r.body.meta.total).toBe(r.body.data.length);
    const two = await get(`${P}?filter[基準年月]=2026-01&filter[基準年月]=2026-02&limit=1000`);
    expect(two.body.meta.total).toBe(r.body.meta.total * 2);
    const one = await get(`${P}?filter[基準年月]=2026-01&filter[年齢]=0歳`);
    expect(one.body.data).toEqual([expect.objectContaining({ 年齢: "0歳", 基準年月: "2026-01" })]);
  });

  it("数値列の min / max（以上・以下）、数値の一致", async () => {
    const r = await get(`${P}?min[総数]=1000&max[総数]=1100&limit=1000`);
    expect(r.body.data.length).toBeGreaterThan(0);
    expect(r.body.data.every((x: any) => x["総数"] >= 1000 && x["総数"] <= 1100)).toBe(true);
    const eq = await get(`${P}?filter[総数]=1253`);
    expect(eq.body.data.every((x: any) => x["総数"] === 1253)).toBe(true);
    expect(eq.body.meta.total).toBeGreaterThan(0);
  });

  it("範囲検索で null は対象外", async () => {
    // 数値列に null を含むデータを探して確かめる
    const { body } = await get("/datasets?status=served");
    for (const d of body.data) {
      const all = await get(`/datasets/${d.id}/records?limit=1000`);
      const col = all.body.meta.columns.find((c: any) => ["number", "integer", "year"].includes(c.type) && all.body.data.some((x: any) => x[c.name] === null));
      if (!col) continue;
      const r = await get(`/datasets/${d.id}/records?min[${col.name}]=-1e15&limit=1000`);
      expect(r.status).toBe(200);
      expect(
        r.body.data.every((x: any) => typeof x[col.name] === "number"),
        d.id,
      ).toBe(true);
      return;
    }
    throw new Error("null を含む数値列が見つからない");
  });

  it("日付・年月の列（ISO 形式の文字列）は min / max で範囲検索でき、形が違うと 400", async () => {
    const dd = await get("/datasets/nenreibetsu-danjobetsu");
    const col = dd.body.data.columns.find((c: any) => c.name === "基準年月");
    expect(col.type).toBe("yearmonth");
    const all = await get("/datasets/nenreibetsu-danjobetsu/records?fields=基準年月&limit=1000");
    const months = [...new Set(all.body.data.map((r: any) => r.基準年月))].sort() as string[];
    const from = months[months.length - 1];
    const r = await get(`/datasets/nenreibetsu-danjobetsu/records?min[基準年月]=${from}&limit=1000`);
    expect(r.status).toBe(200);
    expect(r.body.meta.total).toBe(all.body.data.filter((x: any) => x.基準年月 >= from).length);
    expect((await get("/datasets/nenreibetsu-danjobetsu/records?min[基準年月]=2026年4月")).status).toBe(400);
  });

  it("q は全列の部分一致・正規化、ページングと両立", async () => {
    const r = await get(`${P}?q=１００歳&limit=1000`); // 全角数字
    expect(r.body.data.length).toBeGreaterThan(0);
    expect(r.body.data.every((x: any) => String(x["年齢"]).includes("100歳"))).toBe(true);
    const p1 = await get(`${P}?filter[基準年月]=2026-01&limit=50`);
    expect(p1.body.meta.nextOffset).toBe(50);
    const p2 = await get(`${P}?filter[基準年月]=2026-01&limit=50&offset=50`);
    expect(p2.body.data[0]).not.toEqual(p1.body.data[0]);
    expect(p2.body.meta.total).toBe(p1.body.meta.total);
  });

  it("存在しない列・型違い・未知のパラメータは 400（使える列名を返す）", async () => {
    const r = await get(`${P}?filter[地区]=第一`);
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe("invalid_parameter");
    expect(r.body.error.message).toContain("基準年月");
    expect((await get(`${P}?min[年齢]=1`)).status).toBe(400);
    expect((await get(`${P}?filter[総数]=abc`)).status).toBe(400);
    const u = await get(`${P}?年齢=0歳`);
    expect(u.status).toBe(400);
    expect(u.body.error.message).toContain("filter[列名]");
  });
});

describe("GET /datasets/:id/records のページ送り・列の選択・ヒント", () => {
  const P = "/datasets/nenreibetsu-danjobetsu/records";

  it("既定 50 件、hasMore / nextCursor / links.next をたどると全件を重複なく取れる（絞り込みと両立）", async () => {
    const first = await get(`${P}?filter[基準年月]=2026-01`);
    expect(first.body.data).toHaveLength(50);
    expect(first.body.meta.hasMore).toBe(true);
    const total = first.body.meta.total;
    const all = [...first.body.data];
    let next = first.body.links.next as string | null;
    while (next) {
      expect(next).toContain("cursor=");
      const res = await exports.default.fetch(next);
      const body = (await res.json()) as any;
      expect(res.status).toBe(200);
      all.push(...body.data);
      expect(body.meta.hasMore).toBe(body.links.next !== null);
      next = body.links.next;
    }
    expect(all).toHaveLength(total);
    expect(new Set(all.map((r) => r["年齢"])).size).toBe(total);
    expect(all.every((r) => r["基準年月"] === "2026-01")).toBe(true);
  });

  it("cursor は条件が違うと 400、offset と同時は 400、壊れた値は 400", async () => {
    const first = await get(`${P}?filter[基準年月]=2026-01&limit=10`);
    const cur = first.body.meta.nextCursor;
    expect((await get(`${P}?filter[基準年月]=2026-02&limit=10&cursor=${cur}`)).status).toBe(400);
    expect((await get(`${P}?filter[基準年月]=2026-01&limit=10&cursor=${cur}&offset=0`)).status).toBe(400);
    expect((await get(`${P}?cursor=xxx`)).status).toBe(400);
    const ok = await get(`${P}?filter[基準年月]=2026-01&limit=10&cursor=${cur}`);
    expect(ok.body.meta.offset).toBe(10);
  });

  it("fields で列を選べる（meta.columns も選んだ列だけ）、存在しない列は 400 で使える列を返す", async () => {
    const r = await get(`${P}?fields=年齢,総数&limit=3`);
    expect(r.status).toBe(200);
    expect(r.body.data.every((x: any) => Object.keys(x).join() === "年齢,総数")).toBe(true);
    expect(r.body.meta.columns.map((c: any) => c.name)).toEqual(["年齢", "総数"]);
    const bad = await get(`${P}?fields=年齢,地区`);
    expect(bad.status).toBe(400);
    expect(bad.body.error.message).toContain("基準年月");
  });

  it("複数ページの最初のページだけに hints（値の例・数値の範囲）", async () => {
    const r = await get(`${P}?limit=5`);
    const h = r.body.meta.hints.find((x: any) => x.name === "総数");
    expect(h.examples.length).toBeGreaterThan(0);
    expect(h.min).toBeLessThanOrEqual(h.max);
    expect((await get(`${P}?limit=5&offset=5`)).body.meta.hints).toBeUndefined();
    expect((await get(`${P}?limit=1000&filter[年齢]=0歳`)).body.meta.hints).toBeUndefined();
  });
});
