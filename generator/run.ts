// Writes public/data/{core,leads,touches}.json. Run with: npm run generate
import { mkdirSync, writeFileSync } from "node:fs";
import { brotliCompressSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { simulate } from "./simulate.ts";
import { splitDataset } from "../src/data/pack.ts";

const out = fileURLToPath(new URL("../public/data/", import.meta.url));
mkdirSync(out, { recursive: true });
const { all } = simulate();
const parts = splitDataset(all);
let total = 0;
for (const [name, v] of Object.entries(parts)) {
  const json = JSON.stringify(v);
  writeFileSync(out + name + ".json", json);
  const br = brotliCompressSync(Buffer.from(json)).length;
  total += br;
  console.log(`${name}.json ${(json.length / 1024).toFixed(0)} KB raw, ${(br / 1024).toFixed(0)} KB brotli`);
}
console.log(`leads ${all.leads.length}, touches ${all.touches.length}, campaigns ${all.campaigns.length}, total ${(total / 1024).toFixed(0)} KB brotli`);
