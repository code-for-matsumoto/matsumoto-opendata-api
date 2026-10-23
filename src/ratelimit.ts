// 利用回数の制限（Workers Rate Limiting バインディング RATE_LIMITER）。バインディングが無ければ何もしない（wrangler dev・テストの既定）。
// 本番で有効にするときは wrangler.jsonc の ratelimits を RATE_LIMIT と同じ値で書く（docs/API_DESIGN.md「利用回数の制限」）
import type { MiddlewareHandler } from "hono";

/** 送信元ごと・Cloudflare の拠点ごとの上限（wrangler.jsonc の ratelimits[].simple と合わせる。period は 10 か 60 だけ） */
export const RATE_LIMIT = { limit: 120, period: 60 } as const;

/** RateLimit-Policy / RateLimit ヘッダー（IETF draft-ietf-httpapi-ratelimit-headers の形）。q=上限、w=窓の秒数、r=残り、t=回復までの秒数 */
export const POLICY = `"default";q=${RATE_LIMIT.limit};w=${RATE_LIMIT.period}`;

/**
 * 制限のキー。認証が無い API なので送信元 IP（CF-Connecting-IP）を使う。
 * 公式ドキュメントは IP を勧めていない（共有 IP の巻き添え）が、ほかに安定した識別子が無い。上限を緩めにしてある
 */
export const clientKey = (req: Request) =>
  req.headers.get("CF-Connecting-IP") ?? "unknown";

/**
 * limited(c) は制限を超えたときの応答（problem+json）を作る。
 * 成功応答には RateLimit-Policy だけを付ける（バインディングは残り回数を返さないので RateLimit は 429 のときだけ）
 */
export const rateLimit =
  <E extends { Bindings: { RATE_LIMITER?: RateLimit } }>(
    limited: Parameters<MiddlewareHandler<E>>[0] extends infer C
      ? (c: C) => Response
      : never,
  ): MiddlewareHandler<E> =>
  async (c, next) => {
    const rl = c.env.RATE_LIMITER;
    if (!rl || c.req.method === "OPTIONS") return next();
    const { success } = await rl.limit({ key: clientKey(c.req.raw) });
    if (!success) {
      const res = limited(c);
      res.headers.set("Retry-After", String(RATE_LIMIT.period));
      res.headers.set("RateLimit", `"default";r=0;t=${RATE_LIMIT.period}`);
      res.headers.set("RateLimit-Policy", POLICY);
      res.headers.set("Cache-Control", "no-store");
      return res;
    }
    await next();
    c.res.headers.set("RateLimit-Policy", POLICY);
  };
