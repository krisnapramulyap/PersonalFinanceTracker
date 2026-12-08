// Membuat ios/SmartFinanceTracker/Resources/SmartInput.js dari parser web, agar iOS (JavaScriptCore) membaca
// kalimat, struk, mutasi, periode gajian, dan mode pelacakan dengan aturan yang sama persis. Jalankan setelah mengubah sumbernya (Node 22.13+):
//   node scripts/build-ios-parser.mjs
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";

const root = new URL("../", import.meta.url);
const SOURCES = ["amount", "parse", "receipt", "ai-map"].map((n) => `src/lib/nlp/${n}.ts`).concat("src/lib/category-keys.ts", "src/lib/investment-import.ts",
  "src/lib/import/statement.ts", "src/lib/import/templates.ts", "src/lib/financial-period.ts", "src/lib/tracking.ts");
const read = (path) => readFileSync(new URL(path, root), "utf8");
const hash = createHash("sha256").update(SOURCES.map(read).join("\0")).digest("hex");

const modules = SOURCES.map((path) => {
  const js = stripTypeScriptTypes(read(path));
  const names = [...js.matchAll(/^export (?:async )?(?:function|const|let|class) (\w+)/gm)].map((m) => m[1]);
  const imports = [...js.matchAll(/^import \{([^}]+)\} from [^;]+;/gm)].map((m) => `const {${m[1]}} = SFT;`);
  const body = js.replace(/^import [^;]+;\n?/gm, "").replace(/^export /gm, "");
  return `// ${path}\n(() => {\n${imports.join("\n")}\n${body}\nObject.assign(SFT, { ${names.join(", ")} });\n})();`;
});

writeFileSync(new URL("ios/SmartFinanceTracker/Resources/SmartInput.js", root),
  `// DIBUAT OTOMATIS oleh scripts/build-ios-parser.mjs. Jangan diubah langsung.\n// sources-sha256: ${hash}\nconst SFT = {};\n${modules.join("\n")}\n`);
