import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("./generate-static-articles.mjs", import.meta.url), "utf8");
test("generator uses published-only Supabase query", () => {
  assert.match(source, /searchParams\.set\("status", "eq\.published"\)/);
});
test("generator writes static article routes without replacing interactive routes", () => {
  assert.match(source, /news", "articulos/);
  assert.match(source, /news\/a\.html\?slug=/);
});
test("generator emits metadata and NewsArticle structured data", () => {
  assert.match(source, /application\/ld\+json/);
  assert.match(source, /og:title/);
  assert.match(source, /rel="canonical"/);
});
test("generator filters dangerous article elements and unsafe links", () => {
  assert.match(source, /script\|style\|iframe\|object\|embed/);
  assert.match(source, /https:\\/\\//);
});
