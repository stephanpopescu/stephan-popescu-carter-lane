// Scans source, tests, public text files, package.json, README.md and the built out folder for original brand terms.
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const TERMS = [/heaps/i, /estrin(?!g)/i, /cailey/i, /beyond/i, /the lobby/i, /royal lepage/i, /trreb/i, /real estate magazine/i, /heapsestrin/i, /495\.2/, /72\.8/, /5\.5b/i, /2360 bloor/i, /1120 yonge/i, /jobs@/i, /Director, Growth Marketing/i];
const TEXT = /\.(tsx?|mjs|js|json|css|html|txt|md|svg|xml|webmanifest|map)$/i;
const walk = (p) => { if (!existsSync(p)) return []; const s = statSync(p); if (!s.isDirectory()) return [p]; return readdirSync(p).flatMap((f) => walk(join(p, f))); };

export function scan(root = ".", targets = ["src", "generator", "tests", "public", "package.json", "README.md", "out"]) {
  const hits = [];
  for (const t of targets) for (const f of walk(join(root, t))) {
    if (!TEXT.test(f)) continue;
    const lines = readFileSync(f, "utf8").split("\n");
    lines.forEach((l, i) => { for (const re of TERMS) if (re.test(l)) hits.push(`${f}:${i + 1} ${re}`); });
  }
  return hits;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const hits = scan();
  if (hits.length) { console.error(`leakcheck FAILED, ${hits.length} hits`); hits.slice(0, 40).forEach((h) => console.error(h)); process.exit(1); }
  console.log("leakcheck passed: no original brand terms found");
}
