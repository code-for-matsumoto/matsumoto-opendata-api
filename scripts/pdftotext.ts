// pdftotext を Docker で動かす（docker/pdftotext。手元でも CI でも同じ版になる）
import { execFileSync } from "node:child_process";

const IMAGE = "matsumoto-opendata-pdftotext";
let built = false;

export function pdftotext(buf: Buffer, ...args: string[]): string {
  if (!built) {
    try {
      execFileSync("docker", ["build", "-q", "-t", IMAGE, new URL("../docker/pdftotext", import.meta.url).pathname], { stdio: ["ignore", "ignore", "pipe"] });
    } catch (e) {
      throw new Error(`PDF の変換には Docker が要る（docker/pdftotext のイメージを作れなかった）: ${(e as Error).message}`);
    }
    built = true;
  }
  return execFileSync("docker", ["run", "--rm", "-i", "--network=none", IMAGE, ...args, "-", "-"], { input: buf, encoding: "utf8", stdio: ["pipe", "pipe", "ignore"], maxBuffer: 1 << 26 });
}
