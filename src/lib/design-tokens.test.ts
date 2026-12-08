import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import config, { slateLight } from "../../tailwind.config";

const tokens = JSON.parse(readFileSync("docs/design-tokens.json", "utf8"));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const colors = (config.theme as any).extend.colors;
const up = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.toUpperCase()]));

test("token desain iOS identik dengan tailwind.config.ts", () => {
  assert.deepEqual(up(tokens.color.brand), up(colors.brand));
  assert.deepEqual(up(tokens.color.neutral), up(slateLight as unknown as Record<string, string>));
  assert.deepEqual(up(tokens.color.negative), up(colors.red));
  for (const k of ["income", "expense", "transfer", "warning"] as const) {
    const t = tokens.color.semantic[k];
    assert.equal(t.light.toUpperCase(), colors[k].DEFAULT.toUpperCase(), k);
    assert.equal(t.dark.toUpperCase(), colors[k].dark.toUpperCase(), k);
    assert.equal(t.soft.toUpperCase(), colors[k].soft.toUpperCase(), k);
  }
});

test("peran warna konsisten dengan skala", () => {
  const r = tokens.color.role;
  assert.equal(r.background.light, tokens.color.neutral["50"]);
  assert.equal(r.background.dark, tokens.color.neutral["950"]);
  assert.equal(r.accent.light, tokens.color.brand["600"]);
  assert.equal(r.accentSoft.light, tokens.color.brand["100"]);
});
