// data/records/ から data/records-index.json を作り直す（npm run index）。取得はしない。列の説明（catalog/columns.json など）を変えたときに使う
import { readFileSync } from "node:fs";
import { writeJson } from "./lib.ts";
import { buildIndex } from "./columns.ts";
import type { Dataset } from "../src/types.ts";

const catalog = JSON.parse(readFileSync(new URL("../data/catalog.json", import.meta.url), "utf8")) as Dataset[];
const index = buildIndex(catalog);
writeJson(new URL("../data/records-index.json", import.meta.url).pathname, index);
console.log(`records-index: ${Object.keys(index).length}件`);
