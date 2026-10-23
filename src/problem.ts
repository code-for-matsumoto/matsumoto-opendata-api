// エラー応答（RFC 9457 problem+json）と、言い間違いの候補（did you mean）
import { norm } from "./search.ts";

/** code の一覧。title と次にすべきことは OpenAPI と GET /errors に載る */
export const ERROR_CODES = {
  invalid_parameter: {
    status: 400,
    title: "リクエストのパラメータが正しくありません",
    action:
      "errors[] の parameter・detail・didYouMean・validValues を見て値を直し、example の形で再リクエストする（未知のパラメータも黙って無視せずこのエラーにする）",
  },
  not_found: {
    status: 404,
    title: "見つかりません",
    action: "didYouMean（近い ID・パス）を試すか、GET /datasets?q=キーワード で ID を探す",
  },
  records_not_available: {
    status: 404,
    title: "このデータセットのレコードは配信していません",
    action: "データセットはあるが status が pending か out_of_scope。detail の理由と出典ページを見て、必要なら公開元から直接取得する",
  },
  rate_limited: {
    status: 429,
    title: "リクエストが多すぎます",
    action: "Retry-After ヘッダーの秒数だけ待ってから再試行する。全件が要るならページ送りより GET /datasets/{id}/download（一括）や aggregate（集計）で回数を減らす",
  },
  internal_error: { status: 500, title: "サーバー内部のエラーです", action: "時間をおいて再試行し、続くなら報告する" },
} as const;
export type ErrorCode = keyof typeof ERROR_CODES;

/** パラメータごとの問題 */
export type Issue = { parameter: string; detail: string; didYouMean?: string[]; validValues?: (string | number)[] };
export type Fail = { issues: Issue[] };
export const isFail = (x: unknown): x is Fail => typeof x === "object" && x !== null && "issues" in x;

export type Problem = {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  code: ErrorCode;
  errors?: Issue[];
  didYouMean?: string[];
  validValues?: (string | number)[];
  example?: string;
};

export function problem(
  base: string,
  url: string,
  code: ErrorCode,
  detail: string,
  extra: Pick<Problem, "errors" | "didYouMean" | "validValues" | "example"> = {},
): Problem {
  const u = new URL(url);
  const e = ERROR_CODES[code];
  return { type: `${base}/errors#${code}`, title: e.title, status: e.status, detail, instance: `${u.pathname}${u.search}`, code, ...clean(extra) };
}
const clean = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length))) as T;

export const problemResponse = (p: Problem) =>
  new Response(JSON.stringify(p), { status: p.status, headers: { "content-type": "application/problem+json; charset=UTF-8" } });

function distance(a: string, b: string) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

const tokens = (s: string) => s.split(/[-_\s/]+/).filter(Boolean);

/** input に近い候補（編集距離が短いもの、部分一致するもの）を近い順に最大 n 個 */
export function suggest(input: string, candidates: string[], n = 5): string[] {
  const x = norm(input);
  if (!x) return [];
  const scored: [string, number][] = [];
  for (const c of candidates) {
    const y = norm(c);
    const d = distance(x, y);
    const near = d <= Math.max(1, Math.floor(Math.min(x.length, y.length) / 3));
    const part = x.length >= 2 && (y.includes(x) || x.includes(y));
    // ハイフン区切りの語のどれかが近い（nenreibetu → nenreibetsu-danjobetsu）
    const token = !near && !part && tokens(x).some((a) => a.length >= 4 && tokens(y).some((b) => distance(a, b) <= Math.max(1, Math.floor(a.length / 4))));
    if (near || part || token) scored.push([c, near ? d : part ? d + 100 : d + 200]);
  }
  return scored
    .sort((a, b) => a[1] - b[1])
    .slice(0, n)
    .map(([c]) => c);
}
