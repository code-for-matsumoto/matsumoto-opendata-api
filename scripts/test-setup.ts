// vitest の globalSetup。テストの前に一括ダウンロードのファイルを作る（Node で動く。Workers のテストからは静的アセットとして読む）
import { buildBulk } from "./build-bulk.ts";

export default function setup() {
  console.log(buildBulk());
}
