// vitest の globalSetup。テストの前に一括ダウンロードのファイルを作る（Node で動く。Workers のテストからは静的アセットとして読む）
import { unstable_readConfig } from "wrangler";
import { RATE_LIMIT } from "../src/ratelimit-config.ts";
import { buildBulk } from "./build-bulk.ts";

/** 利用回数の制限の値が wrangler.jsonc（本番）と src/ratelimit.ts（ヘッダー・エラー文・OpenAPI）で同じか。トップレベルでは無効か */
export function checkRateLimitConfig() {
  const top = unstable_readConfig({ config: "wrangler.jsonc" });
  const prod = unstable_readConfig({ config: "wrangler.jsonc", env: "production" });
  const want = JSON.stringify([{ name: "RATE_LIMITER", simple: RATE_LIMIT }]);
  const got = JSON.stringify(prod.ratelimits.map((r: { name: string; simple: { limit: number; period: number } }) => ({ name: r.name, simple: { limit: r.simple.limit, period: r.simple.period } })));
  if (got !== want)
    throw new Error(`wrangler.jsonc の env.production.ratelimits（${got}）が src/ratelimit-config.ts の RATE_LIMIT（${want}）と違う`);
  if (top.ratelimits.length)
    throw new Error("wrangler.jsonc のトップレベル（ローカル・テスト）に ratelimits がある。テストが上限に当たるので env.production にだけ書く");
}

export default function setup() {
  checkRateLimitConfig();
  console.log(buildBulk());
}
