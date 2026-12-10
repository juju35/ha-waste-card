// ha-* charter: no filled button. The only button is the zoom button (frosted on the banner, kept); every tile has a
// 10 px radius.
import assert from "node:assert/strict";
import { test } from "node:test";
import { source } from "./source.mjs";

const rule = (sel) => source.match(new RegExp(`(?:^|[}\\s])${sel.replace(/[.()]/g, "\\$&")} \\{([^}]*)\\}`))?.[1] ?? "";

test("charter: no filled button, tiles with a 10 px radius", () => {
  assert.deepEqual([...new Set([...source.matchAll(/<button class="([\w-]+)/g)].map((m) => m[1]))], ["zoom"]);
  for (const sel of [".btn", ".primary", "button"]) assert.equal(rule(sel), "", `no ${sel} rule`);
  assert.match(rule(".tile"), /border-radius: 10px/);
});
