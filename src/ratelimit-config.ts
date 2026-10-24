// 利用回数の制限の値。Worker（src/ratelimit.ts）とテスト前の検査（scripts/test-setup.ts、Node）の両方から読むので、Workers の型に頼らない別ファイルにする
/** 送信元ごと・Cloudflare の拠点ごとの上限（wrangler.jsonc の env.production.ratelimits[].simple と同じ値。period は 10 か 60 だけ） */
export const RATE_LIMIT = { limit: 600, period: 60 } as const;
