import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("parser iOS dibuat ulang setelah sumbernya berubah (node scripts/build-ios-parser.mjs)", () => {
  const sources = ["src/lib/nlp/amount.ts", "src/lib/nlp/parse.ts", "src/lib/nlp/receipt.ts", "src/lib/nlp/ai-map.ts", "src/lib/category-keys.ts", "src/lib/investment-import.ts", "src/lib/import/statement.ts", "src/lib/import/templates.ts", "src/lib/financial-period.ts", "src/lib/tracking.ts"];
  const hash = createHash("sha256").update(sources.map((p) => readFileSync(p, "utf8")).join("\0")).digest("hex");
  const bundle = readFileSync("ios/SmartFinanceTracker/Resources/SmartInput.js", "utf8");
  assert.match(bundle, new RegExp(`sources-sha256: ${hash}`));
});
