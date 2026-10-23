// 集計（GET /datasets/{id}/aggregate）
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import recordsFile from "../data/records/nenreibetsu-danjobetsu.json";

const recs = (recordsFile as { records: Record<string, any>[] }).records;
const get = async (path: string) => {
  const res = await exports.default.fetch(
    `http://example.com${encodeURI(path)}`,
  );
  return {
    status: res.status,
    body: (await res.json()) as any,
    type: res.headers.get("content-type"),
  };
};
const A = "/datasets/nenreibetsu-danjobetsu/aggregate";

describe("GET /datasets/{id}/aggregate", () => {
  it("groupBy と count・sum・avg・min・max・distinct が元のレコードと一致する", async () => {
    const r = await get(
      `${A}?groupBy=年齢&metrics=count,sum:総数,avg:総数,min:基準年月,max:総数,distinct:基準年月&limit=1000`,
    );
    expect(r.status).toBe(200);
    const zero = recs.filter((x) => x.年齢 === "0歳");
    const sum = zero.reduce((a, x) => a + x.総数, 0);
    const row = r.body.data.find((x: any) => x.年齢 === "0歳");
    expect(row).toEqual({
      年齢: "0歳",
      count: zero.length,
      "sum:総数": sum,
      "avg:総数": Math.round((sum / zero.length) * 1e9) / 1e9,
      "min:基準年月": zero.map((x) => x.基準年月).sort()[0],
      "max:総数": Math.max(...zero.map((x) => x.総数)),
      "distinct:基準年月": new Set(zero.map((x) => x.基準年月)).size,
    });
    expect(r.body.meta.totalRecords).toBe(recs.length);
    expect(r.body.meta.totalGroups).toBe(new Set(recs.map((x) => x.年齢)).size);
    expect(r.body.data[0].年齢).toBe(recs[0].年齢); // sort なしは最初に現れた順
  });

  it("groupBy なしは全体 1 行、既定は count。絞り込みは集計の前にかかる", async () => {
    const all = await get(A);
    expect(all.body.data).toEqual([{ count: recs.length }]);
    const f = await get(
      `${A}?filter[基準年月]=2026-01&min[総数]=2000&metrics=count,sum:男`,
    );
    const want = recs.filter((x) => x.基準年月 === "2026-01" && x.総数 >= 2000);
    expect(f.body.data).toEqual([
      { count: want.length, "sum:男": want.reduce((a, x) => a + x.男, 0) },
    ]);
  });

  it("sort（-で降順）と limit / offset / links.next", async () => {
    const r = await get(
      `${A}?groupBy=年齢&metrics=sum:総数&sort=-sum:総数&limit=3`,
    );
    const v = r.body.data.map((x: any) => x["sum:総数"]);
    expect(v).toEqual([...v].sort((a, b) => b - a));
    expect(r.body.meta.sort).toBe("-sum:総数");
    expect(r.body.meta.hasMore).toBe(true);
    expect(r.body.meta.nextOffset).toBe(3);
    const next = await exports.default.fetch(r.body.links.next);
    const n = (await next.json()) as any;
    expect(n.meta.offset).toBe(3);
    expect(n.data[0]["sum:総数"]).toBeLessThanOrEqual(v[2]);
  });

  it("誤りは problem+json で候補を返す", async () => {
    const a = await get(`${A}?groupBy=年令`);
    expect(a.status).toBe(400);
    expect(a.type).toContain("application/problem+json");
    expect(a.body.errors[0].didYouMean).toContain("年齢");
    const b = await get(`${A}?metrics=sum:年齢`); // 文字列に sum
    expect(b.body.errors[0].validValues).toContain("sum:総数");
    const c = await get(`${A}?metrics=total`);
    expect(c.body.errors[0].parameter).toBe("metrics");
    const d = await get(`${A}?groupBy=年齢&sort=-cont`);
    expect(d.body.errors[0].didYouMean).toContain("-count");
    const e = await get(`${A}?年齢=0歳`);
    expect(e.body.errors[0].detail).toContain("groupBy=年齢");
    expect(
      (await get("/datasets/nihonjin-shukuhaku/aggregate")).body.code,
    ).toBe("records_not_available");
    expect((await get("/datasets/nope/aggregate")).status).toBe(404);
  });
});
