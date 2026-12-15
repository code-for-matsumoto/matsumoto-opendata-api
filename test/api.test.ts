// 実際のルートを Workers ランタイム（Miniflare）上で叩くテスト
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const get = async (path: string) => {
  const res = await exports.default.fetch(`http://example.com${path}`);
  return {
    status: res.status,
    body: (await res.json()) as any,
    headers: res.headers,
  };
};

describe("GET /datasets", () => {
  it("全件を status 付きで返す", async () => {
    const { status, body } = await get("/datasets");
    expect(status).toBe(200);
    expect(body.meta.total).toBe(body.data.length);
    expect(body.meta.counts.served).toBeGreaterThan(0);
    expect(body.meta.counts.out_of_scope).toBeGreaterThan(0);
    for (const d of body.data) {
      expect(d.license.id).toBeTruthy();
      if (d.status === "served") expect(d.license.openData).toBe(true);
    }
  });

  it("status で絞り込める / 不正な値は 400", async () => {
    const { body } = await get("/datasets?status=out_of_scope");
    expect(
      body.data.every(
        (d: any) => d.status === "out_of_scope" && !d.license.openData,
      ),
    ).toBe(true);
    const bad = await get("/datasets?status=foo");
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe("invalid_parameter");
  });
});

describe("GET /datasets/:id", () => {
  it("列定義・出典・ライセンスを返す", async () => {
    const { status, body } = await get("/datasets/nenreibetsu-danjobetsu");
    expect(status).toBe(200);
    expect(body.data.status).toBe("served");
    expect(body.data.columns.map((c: any) => c.name)).toContain("基準年月");
    expect(body.data.attribution.text).toContain("出典：");
    expect(body.data.license.id).toBe("CC-BY-4.0");
    expect(body.data.links.records).toBe(
      "http://example.com/datasets/nenreibetsu-danjobetsu/records",
    );
  });

  it("存在しない id は 404 not_found", async () => {
    const { status, body } = await get("/datasets/nope");
    expect(status).toBe(404);
    expect(body.code).toBe("not_found");
  });
});

describe("GET /datasets/:id/records", () => {
  it("ページングできる", async () => {
    const p1 = await get("/datasets/nenreibetsu-danjobetsu/records?limit=2");
    expect(p1.status).toBe(200);
    expect(p1.body.data).toHaveLength(2);
    expect(p1.body.meta).toMatchObject({ limit: 2, offset: 0, nextOffset: 2 });
    expect(p1.body.meta.attribution.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const last = await get(
      `/datasets/nenreibetsu-danjobetsu/records?limit=1000&offset=${p1.body.meta.total - 1}`,
    );
    expect(last.body.data).toHaveLength(1);
    expect(last.body.meta.nextOffset).toBeNull();
  });

  it("列定義どおりの型で返す", async () => {
    const { body } = await get(
      "/datasets/kanko-riyosha-getsubetsu/records?limit=1000",
    );
    const r = body.data[0];
    expect(typeof r["延利用者数"]).toBe("number");
    expect(r["年"]).toBe(2025);
  });

  it("許可番号は指数表記でなく桁どおりの文字列", async () => {
    const { body } = await get(
      "/datasets/haikibutsu-shobun/records?limit=1000",
    );
    for (const r of body.data) expect(r["許可番号"]).toMatch(/^\d{10,11}$/);
  });

  it("和暦だけの年度に西暦の数値列がある", async () => {
    const { body } = await get("/datasets/kenchiku-kensuu/records?limit=1000");
    const r = body.data.find((x: any) => x["年度"] === "令和元年度");
    expect(r["年度_西暦"]).toBe(2019);
  });

  it("数値の列の記号は null にして注記列に残す", async () => {
    const { body } = await get(
      "/datasets/jinkou-nenreibetsu/records?limit=1000",
    );
    expect(body.meta.columns.find((c: any) => c.name === "年齢").type).toBe(
      "integer",
    );
    const all = [];
    for (let o = 0; o !== null;) {
      const p = await get(
        `/datasets/jinkou-nenreibetsu/records?limit=1000&offset=${o}`,
      );
      all.push(...p.body.data);
      o = p.body.meta.nextOffset;
    }
    const f = all.filter((r: any) => r["年齢_注記"] === "不詳");
    expect(f.length).toBe(7);
    for (const r of f) expect(r["年齢"]).toBeNull();
    for (const r of all)
      if (r["年齢_注記"] === null) expect(typeof r["年齢"]).toBe("number");
  });

  it("確実な誤字は直し、元の表記を説明に残す", async () => {
    const { body } = await get("/datasets/river-suishitsu/records?limit=1");
    const c = body.meta.columns.find(
      (x: any) => x.name === "メチレンブルー活性物質[MBAS](mg/L)",
    );
    expect(c.description).toContain("メチレンブル一");
    expect(Object.keys(body.data[0])).toContain(
      "メチレンブルー活性物質[MBAS](mg/L)_注記",
    );
  });

  it("ごみの収集日: 2日入りのマスは小さい日付の右の品目をその日にし、奈川・安曇も配信する", async () => {
    const day = async (k: string, d: string) =>
      (
        await get(
          `/datasets/gomi-shushu-bi/records?${new URLSearchParams({ "filter[日程表の区分]": k, "filter[日付]": d })}`,
        )
      ).body.data.map((r: any) => r.品目);
    expect(await day("城北", "2026-08-24")).toEqual(["プラ資・埋"]);
    expect(await day("城北", "2026-08-31")).toEqual(["プラ資"]);
    expect(await day("島内B", "2026-09-13")).toEqual(["※", "資源"]);
    expect(await day("奈川", "2026-04-02")).toEqual([]);
    expect(await day("奈川", "2026-04-01")).toEqual(["プラ資"]);
    expect(await day("奈川", "2026-05-28")).toEqual(["◎"]);
    expect(await day("安曇", "2026-06-04")).toEqual(["古布・生きびん・雑びん"]);
    expect(await day("安曇", "2026-07-18")).toEqual(["大プラ"]);
    const { body } = await get(
      "/datasets/gomi-shushu-nittei/records?limit=100",
    );
    const keys = new Set(body.data.map((r: any) => r.日程表の区分));
    expect(keys.has("城北") && keys.has("島内B")).toBe(true);
  });

  it("緯度・経度が2組ずれる行は、正しいとみられる組と根拠が付く（元の2組は残す）", async () => {
    const { body } = await get("/datasets/wagmap-123/records?limit=100");
    const r = body.data.find(
      (x: any) => x.施設名 === "デイサービスセンター　ツクイ松本",
    );
    expect(r.緯度経度_採用).toBe(2);
    expect(r.緯度経度_採用_根拠).toContain("井川城三丁目4番43号");
    expect(r.緯度).toBe(36.238038);
    const ok = body.data.find(
      (x: any) => x.施設名 === "特別養護老人ホーム　岡田の里",
    );
    expect(ok.緯度経度_採用).toBeNull();
    expect(ok.緯度経度_採用_根拠).toBeNull();
    const all = (await get("/datasets/wagmap-67/records?limit=100")).body.data;
    const open = all.filter(
      (x: any) => x.緯度経度_採用 === null && x.緯度経度_採用_根拠 !== null,
    );
    expect(open.length).toBe(13);
    expect(
      all.find((x: any) => x.施設名 === "沢渡駐車場(第1駐車場)").緯度経度_採用,
    ).toBe(2);
  });

  it("単位付きの値・切れた列名・町会名の字の違いを直す（元の表記は残す）", async () => {
    const kaigo = (await get("/datasets/wagmap-34/records?limit=1000")).body
      .data;
    const nine = kaigo.find((x: any) => x.定員_注記 === "1ユニット9名");
    expect(nine.定員).toBe(9);
    expect(kaigo.find((x: any) => x.定員_注記 === "18名").定員).toBe(18);
    const multi = kaigo.find(
      (x: any) => x.定員_注記 === "登録29、通い15、宿泊9",
    );
    expect(multi.定員).toBeNull();
    expect(kaigo.some((x: any) => typeof x.定員 === "string")).toBe(false);
    const nouchi = (await get("/datasets/nouchi-tenyo/records?limit=1")).body
      .data[0];
    expect(nouchi.その他の敷設用地件数).toBe(8);
    expect(nouchi["その他の敷設用地面積(㎡)"]).toBe(1787);
    expect("道路敷地面積(㎡)_2" in nouchi).toBe(false);
    const toku = (await get("/datasets/tokubetsu-haikibutsu-unpan/records"))
      .body.data[0];
    expect("積替え保管なし　許可品目の限定あり" in toku).toBe(true);
    expect(
      (await get("/datasets/wagmap-67/records?limit=1")).body.data[0]
        .想定収容人数,
    ).toBe("1,820");
    const hinan = (await get("/datasets/wagmap-66/records?limit=1000")).body;
    expect(
      hinan.data.filter((x: any) => x["洪水（100年に1度）"] === "○"),
    ).toHaveLength(122);
    expect(
      hinan.meta.columns.find((c: any) => c.name === "洪水（100年に1度）")
        .description,
    ).toContain("想定収容人");
    const basho = (await get("/datasets/wagmap-67/records?limit=1000")).body;
    expect("崖崩れ_土" in basho.data[0]).toBe(false);
    expect(
      basho.meta.columns.find((c: any) => c.name === "崖崩れ・土石流・地滑り")
        .description,
    ).toContain("崖崩れ、土石流及び地滑り");
    const nittei = (
      await get("/datasets/gomi-shushu-nittei/records?limit=100")
    ).body.data
      .map((x: any) => x.町会名)
      .join("・");
    expect(nittei).toContain("東源池");
    expect(nittei).toContain("寺家");
    expect(nittei).not.toContain("竹淵");
  });

  it("料金_基本を円の数値にする（無料は0、未定は null、元の表記は注記）", async () => {
    const pf = (await get("/datasets/public-facility/records?limit=1000")).body
      .data;
    expect(pf.find((x: any) => x.料金_基本_注記 === "310円").料金_基本).toBe(
      310,
    );
    expect(pf.find((x: any) => x.料金_基本_注記 === "無料").料金_基本).toBe(0);
    const w24 = (await get("/datasets/wagmap-24/records?limit=1000")).body.data;
    expect(
      w24.find((x: any) => x.料金_基本_注記 === "未定").料金_基本,
    ).toBeNull();
    expect(w24.some((x: any) => typeof x.料金_基本 === "string")).toBe(false);
    const meta = (await get("/datasets/wagmap-33/records")).body.meta;
    expect(meta.columns.find((c: any) => c.name === "料金_基本").unit).toBe(
      "円",
    );
  });

  it("許可番号の先頭の0が落ちた10桁の値は0を補って11桁にする", async () => {
    for (const id of ["haikibutsu-unpan", "haikibutsu-shobun"]) {
      const nums = (
        await get(`/datasets/${id}/records?limit=1000`)
      ).body.data.map((x: any) => x.許可番号);
      expect(nums.every((n: string) => /^\d{11}$/.test(n))).toBe(true);
    }
    const shobun = (await get("/datasets/haikibutsu-shobun/records?limit=1000"))
      .body.data;
    expect(
      shobun.filter((x: any) => x.許可番号 === "02024143821"),
    ).toHaveLength(6);
  });

  it("配信していないデータは理由付きの 404", async () => {
    const { status, body } = await get("/datasets/nihonjin-shukuhaku/records");
    expect(status).toBe(404);
    expect(body.code).toBe("records_not_available");
    expect(body.detail).toContain("出典ページ");
  });

  it("limit の範囲外は 400", async () => {
    expect((await get("/datasets/kogyo/records?limit=0")).status).toBe(400);
    expect((await get("/datasets/kogyo/records?limit=1001")).status).toBe(400);
  });

  it("served の全データセットのレコードが読め、出典文に利用条件と加工履歴がある", async () => {
    const { body } = await get("/datasets?status=served");
    for (const d of body.data) {
      const r = await get(`/datasets/${d.id}/records?limit=1`);
      expect(r.status, d.id).toBe(200);
      expect(r.body.meta.total, d.id).toBe(d.recordCount);
      const { attribution, license } = r.body.meta;
      expect(license.url, d.id).toMatch(/^https?:\/\//);
      expect(license.basis, d.id).toBeTruthy();
      expect(attribution, d.id).toEqual(d.attribution);
      for (const value of [
        d.title, attribution.publisher, attribution.sourceUrl, license.name,
        license.url, d.retrievedAt, attribution.changes,
      ]) {
        expect(value, d.id).toBeTruthy();
        expect(attribution.text, d.id).toContain(value);
      }
    }
  });
});

describe("その他", () => {
  it("OpenAPI を返す", async () => {
    const { status, body } = await get("/openapi.json");
    expect(status).toBe(200);
    expect(body.info.license.name).toContain("MIT");
    expect(body.paths["/datasets/{id}/download"].get.responses[200].headers.Link.schema.example)
      .toContain('rel="license"');
    expect(Object.keys(body.paths).sort()).toEqual([
      "/",
      "/datasets",
      "/datasets/{id}",
      "/datasets/{id}/aggregate",
      "/datasets/{id}/download",
      "/datasets/{id}/records",
      "/errors",
      "/llms.txt",
      "/mcp",
      "/openapi.json",
    ]);
  });

  it("CORS ヘッダが付く / 未定義パスは JSON の 404", async () => {
    const { status, body, headers } = await get("/nothing");
    expect(status).toBe(404);
    expect(body.code).toBe("not_found");
    expect(headers.get("access-control-allow-origin")).toBe("*");
  });

  it("列定義は Table Schema の型と、出典のある説明（自治体標準オープンデータセットの英語名・GTFS のコード表）を持つ", async () => {
    const types = new Set([
      "string",
      "number",
      "integer",
      "year",
      "date",
      "yearmonth",
      "time",
      "datetime",
    ]);
    const { body } = await get("/datasets?status=served");
    for (const d of body.data) {
      const { body: detail } = await get(`/datasets/${d.id}`);
      for (const c of detail.data.columns)
        expect(types.has(c.type), `${d.id}.${c.name}`).toBe(true);
    }
    const stops = (await get("/datasets/gtfs-guruttomatsumotobus1-stops")).body
      .data.columns;
    const lt = stops.find((c: any) => c.name === "location_type");
    expect(lt.standard).toBe("GTFS");
    expect(lt.codes["0"]).toBeTruthy();
    expect(lt.constraints.enum).toContain(0);
    expect(
      stops.find((c: any) => c.name === "stop_lat").description,
    ).toBeTruthy();
    const all = await Promise.all(
      body.data.map((d: any) => get(`/datasets/${d.id}`)),
    );
    const lat = all
      .flatMap((r: any) => r.body.data.columns ?? [])
      .find((c: any) => c.name === "緯度");
    expect(lat.titleEn).toBe("latitude");
    expect(lat.standard).toBe("自治体標準オープンデータセット");
  });

  it("エラーは RFC 9457 problem+json（日本語、近い候補・使える値・正しい例つき）", async () => {
    const raw = await exports.default.fetch(
      "http://example.com/datasets/nenreibetu-danjobetsu",
    );
    expect(raw.headers.get("content-type")).toContain(
      "application/problem+json",
    );
    const nf = (await raw.json()) as any;
    expect(nf).toMatchObject({
      type: "http://example.com/errors#not_found",
      status: 404,
      code: "not_found",
      instance: "/datasets/nenreibetu-danjobetsu",
    });
    expect(nf.title).toMatch(/[ぁ-ん]/);
    expect(nf.didYouMean[0]).toBe("nenreibetsu-danjobetsu");
    expect(nf.example).toBe(
      "http://example.com/datasets/nenreibetsu-danjobetsu",
    );

    const lim = (await get("/datasets/kogyo/records?limit=5000")).body;
    expect(lim.errors[0]).toMatchObject({ parameter: "limit" });
    expect(lim.errors[0].detail).toContain("1000 以下");
    expect(
      (await get("/datasets/kogyo/records?limit=abc")).body.errors[0].detail,
    ).toMatch(/数値|整数/);

    const st = (await get("/datasets?status=serve")).body;
    expect(st.errors[0].didYouMean).toEqual(["served"]);
    expect(st.errors[0].validValues).toEqual([
      "served",
      "pending",
      "out_of_scope",
    ]);

    const un = (await get("/datasets?stauts=served")).body;
    expect(un.errors[0].didYouMean).toContain("status");

    const col = (
      await get(
        `/datasets/nenreibetsu-danjobetsu/records?${new URLSearchParams({ "filter[年令]": "0歳" })}`,
      )
    ).body;
    expect(col.errors[0].didYouMean).toContain("年齢");
    expect(decodeURIComponent(col.example)).toContain("filter[年齢]=");
    expect((await exports.default.fetch(col.example)).status).toBe(200);

    expect((await get("/datasets/nenreibetu")).body.didYouMean).toContain(
      "nenreibetsu-danjobetsu",
    );
    const both = (await get("/datasets/kogyo/records?limit=0&offst=3")).body;
    expect(both.errors.map((e: any) => e.parameter)).toEqual([
      "limit",
      "offst",
    ]);
    expect(both.errors[1].didYouMean).toContain("offset");
    const path = (await get("/dataset")).body;
    expect(path.didYouMean).toContain("/datasets");

    const errs = (await get("/errors")).body.data;
    expect(errs.map((e: any) => e.code)).toEqual([
      "invalid_parameter",
      "not_found",
      "records_not_available",
      "rate_limited",
      "internal_error",
    ]);
  });

  it("一覧の各項目に出典表記・取得日・SPDX、入口に使い方、llms.txt", async () => {
    const { body } = await get("/datasets");
    const served = body.data.find((d: any) => d.status === "served");
    expect(served.attribution.text).toContain("出典：");
    expect(served.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(served.license.spdx).toBe("CC-BY-4.0");
    expect(
      body.data.find((d: any) => d.license.id === "unknown").license.spdx,
    ).toBeNull();
    expect(
      body.data.find((d: any) => d.status !== "served").retrievedAt,
    ).toBeNull();
    const root = (await get("/")).body.data;
    expect(root.usage.length).toBeGreaterThan(2);
    expect(root.links.llms).toBe("http://example.com/llms.txt");
    const llms = await exports.default.fetch("http://example.com/llms.txt");
    expect(llms.headers.get("content-type")).toContain("text/plain");
    const text = await llms.text();
    expect(text.startsWith("# ")).toBe(true);
    expect(text).toContain("http://example.com/openapi.json");
    // データセット全体なら一括ダウンロードを先に、の案内（入口・llms.txt・OpenAPI）
    const bulk =
      "records をページ送りせず GET http://example.com/datasets/{id}/download?format=csv|parquet|json";
    expect(root.usage.join("\n")).toContain(bulk);
    expect(text).toContain(bulk);
    const spec = (await get("/openapi.json")).body;
    expect(spec.paths["/datasets/{id}/records"].get.description).toContain(
      "ページ送りせず GET /datasets/{id}/download",
    );
    expect(spec.paths["/datasets/{id}/download"].get.description).toContain(
      "records のページ送りよりこちらを先に",
    );
  });

  it("成功応答に ETag と Cache-Control、If-None-Match で 304、エラーは no-store", async () => {
    const r = await exports.default.fetch(
      "http://example.com/datasets/nenreibetsu-danjobetsu/records?limit=3",
    );
    const tag = r.headers.get("etag");
    expect(tag).toBeTruthy();
    expect(r.headers.get("cache-control")).toBe("public, max-age=300");
    const again = await exports.default.fetch(
      "http://example.com/datasets/nenreibetsu-danjobetsu/records?limit=3",
      { headers: { "If-None-Match": tag! } },
    );
    expect(again.status).toBe(304);
    expect(again.headers.get("cache-control")).toBe("public, max-age=300");
    const e = await exports.default.fetch("http://example.com/datasets/nope");
    expect(e.headers.get("cache-control")).toBe("no-store");
  });
});

describe("GET /datasets/:id/download", () => {
  const ID = "nenreibetsu-danjobetsu";
  const raw = (path: string, init?: RequestInit) =>
    exports.default.fetch(`http://example.com${path}`, init);

  it("詳細に downloads の URL がある（served 以外は null）", async () => {
    const r = await get(`/datasets/${ID}`);
    expect(r.body.data.downloads).toEqual({
      csv: `http://example.com/datasets/${ID}/download?format=csv`,
      parquet: `http://example.com/datasets/${ID}/download?format=parquet`,
      json: `http://example.com/datasets/${ID}/download?format=json`,
    });
    expect(
      (await get("/datasets/nihonjin-shukuhaku")).body.data.downloads,
    ).toBeNull();
  });

  it.each(["csv", "parquet", "json"])("%s から出典とライセンスをたどれる", async (format) => {
    const d = (await get(`/datasets/${ID}`)).body.data;
    const res = await raw(`/datasets/${ID}/download?format=${format}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("Link")).toContain(`<${d.links.self}>; rel="describedby"`);
    expect(res.headers.get("Link")).toContain(`<${d.license.url}>; rel="license"`);
    expect(res.headers.get("Access-Control-Expose-Headers")).toContain("Link");
    await res.arrayBuffer();
  });

  it("CSV（既定）: BOM・CRLF・列名の行・全件。ETag で 304", async () => {
    const detail = (await get(`/datasets/${ID}`)).body.data;
    const res = await raw(`/datasets/${ID}/download`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^text\/csv/);
    expect(res.headers.get("content-disposition")).toBe(
      `attachment; filename="${ID}.csv"`,
    );
    const text = new TextDecoder("utf-8", {
      ignoreBOM: true,
      fatal: false,
    }).decode(await res.arrayBuffer());
    expect(text.startsWith("\ufeff")).toBe(true);
    const lines = text.slice(1).split("\r\n");
    expect(lines.at(-1)).toBe("");
    expect(lines[0]).toBe(detail.columns.map((c: any) => c.name).join(","));
    expect(lines.length - 2).toBe(detail.recordCount);
    const tag = res.headers.get("etag");
    expect(tag).toBeTruthy();
    expect(
      (
        await raw(`/datasets/${ID}/download`, {
          headers: { "If-None-Match": tag! },
        })
      ).status,
    ).toBe(304);
  });

  it("Parquet: 読み戻すと records と同じ値・型、メタデータに出典とライセンス", async () => {
    const { parquetMetadata, parquetReadObjects } = await import("hyparquet");
    const res = await raw(`/datasets/${ID}/download?format=parquet`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(
      "application/vnd.apache.parquet",
    );
    const buf = await res.arrayBuffer();
    const rows = await parquetReadObjects({ file: buf });
    const first = (await get(`/datasets/${ID}/records?limit=3`)).body.data;
    expect(
      rows
        .slice(0, 3)
        .map((r) =>
          Object.fromEntries(
            Object.entries(r).map(([k, v]) => [
              k,
              typeof v === "bigint" ? Number(v) : v,
            ]),
          ),
        ),
    ).toEqual(first);
    const kv = Object.fromEntries(
      (parquetMetadata(buf).key_value_metadata ?? []).map((e) => [
        e.key,
        e.value,
      ]),
    );
    expect(kv.datasetId).toBe(ID);
    expect(kv.license).toContain("CC");
    expect(kv.licenseUrl).toBe((await get(`/datasets/${ID}`)).body.data.license.url);
  });

  it("format の誤りは validValues 付きの 400", async () => {
    const r = await get(`/datasets/${ID}/download?format=xlsx`);
    expect(r.status).toBe(400);
    expect(r.body.errors[0]).toMatchObject({
      parameter: "format",
      validValues: ["csv", "parquet", "json"],
    });
  });
});

describe("MCP（/mcp）", () => {
  const rpc = async (method: string, params?: unknown) => {
    const res = await exports.default.fetch("http://localhost/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        host: "localhost", // 実際のクライアントは必ず付ける
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    const raw = await res.text();
    // SSE なら data: 行の JSON、JSON ならそのまま
    const line = raw.split("\n").find((l) => l.startsWith("data: "));
    return {
      status: res.status,
      headers: res.headers,
      msg: JSON.parse(line ? line.slice(6) : raw),
    };
  };
  const call = async (name: string, args: unknown) => {
    const { msg } = await rpc("tools/call", { name, arguments: args });
    const r = msg.result;
    return { isError: !!r.isError, body: JSON.parse(r.content[0].text) };
  };

  it("initialize と tools/list（読み取り専用のツール）", async () => {
    const init = await rpc("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "0" },
    });
    expect(init.status).toBe(200);
    expect(init.msg.result.serverInfo.name).toBe("matsumoto-opendata");
    expect(init.msg.result.instructions).toContain(
      "query_records でページ送りせず",
    );
    expect(init.headers.get("etag")).toBeNull();
    const { msg } = await rpc("tools/list");
    const tools = msg.result.tools;
    expect(tools.map((t: any) => t.name).sort()).toEqual([
      "aggregate_records",
      "describe_dataset",
      "query_records",
      "search_datasets",
    ]);
    for (const t of tools) {
      expect(t.description).toBeTruthy();
      expect(t.annotations.readOnlyHint).toBe(true);
    }
  });

  it("探す → 列を見る → 絞って取る", async () => {
    const s = await call("search_datasets", { query: "年齢 男女" });
    expect(
      s.body.datasets.some((d: any) => d.id === "nenreibetsu-danjobetsu"),
    ).toBe(true);
    expect(s.body.datasets.every((d: any) => d.status === "served")).toBe(true);
    const d = await call("describe_dataset", { id: "nenreibetsu-danjobetsu" });
    expect(d.body.columns.map((c: any) => c.name)).toContain("年齢");
    expect(d.body.attribution).toContain("出典");
    expect(d.body.attribution).toContain("https://creativecommons.org/licenses/by/4.0/");
    const r = await call("query_records", {
      id: "nenreibetsu-danjobetsu",
      filter: { 年齢: ["0歳", "1歳"] },
      fields: ["年齢", "総数"],
    });
    expect(r.isError).toBe(false);
    expect(r.body.total).toBeGreaterThan(0);
    expect(new Set(r.body.records.map((x: any) => x.年齢))).toEqual(
      new Set(["0歳", "1歳"]),
    );
    expect(Object.keys(r.body.records[0])).toEqual(["年齢", "総数"]);
    expect(r.body.attribution).toBe(d.body.attribution);
    const p1 = await call("query_records", {
      id: "nenreibetsu-danjobetsu",
      limit: 2,
    });
    expect(p1.body.nextCursor).toBeTruthy();
    const p2 = await call("query_records", {
      id: "nenreibetsu-danjobetsu",
      limit: 2,
      cursor: p1.body.nextCursor,
    });
    expect(p2.body.records[0]).not.toEqual(p1.body.records[0]);
    const g = await call("aggregate_records", {
      id: "nenreibetsu-danjobetsu",
      groupBy: ["基準年月"],
      metrics: ["sum:総数"],
      sort: "-基準年月",
      limit: 1,
    });
    expect(g.isError).toBe(false);
    expect(g.body.attribution).toBe(d.body.attribution);
    expect(Object.keys(g.body.groups[0])).toEqual(["基準年月", "sum:総数"]);
    expect(g.body.nextOffset).toBe(1);
  });

  it("誤りはツールのエラーで、直し方（didYouMean）を返す", async () => {
    const a = await call("describe_dataset", { id: "nenreibetsu-danjo" });
    expect(a.isError).toBe(true);
    expect(a.body.error.code).toBe("not_found");
    expect(a.body.error.didYouMean).toContain("nenreibetsu-danjobetsu");
    const b = await call("query_records", {
      id: "nenreibetsu-danjobetsu",
      filter: { 年令: "0歳" },
    });
    expect(b.isError).toBe(true);
    expect(b.body.error.errors[0].didYouMean).toContain("年齢");
  });
});
