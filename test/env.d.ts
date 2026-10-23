// テストから main Worker を呼ぶための型
declare namespace Cloudflare {
  interface Exports {
    default: Fetcher;
  }
}
