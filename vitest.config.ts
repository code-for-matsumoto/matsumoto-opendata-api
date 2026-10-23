import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [cloudflareTest({ wrangler: { configPath: "./wrangler.jsonc" } })],
  // 一括ダウンロードのファイル（data/records/bulk/、コミットしない）を作ってからテストする
  test: { globalSetup: ["./scripts/test-setup.ts"] },
});
