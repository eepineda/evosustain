import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("./generate-static-articles.mjs", import.meta.url), "utf8");
test("generator uses published-only Supabase query", () => {
  assert.match(source, /searchParams\.set\("status", "eq\.published"\)/);
});
test("generator writes static article routes without replacing interactive routes", () => {
  assert.match(source, /news", "articulos/);
  assert.match(source, /const interactive = canonical;/);
});
test("generator emits metadata and NewsArticle structured data", () => {
  assert.match(source, /application\/ld\+json/);
  assert.match(source, /og:title/);
  assert.match(source, /rel="canonical"/);
});
test("generator filters dangerous article elements and unsafe links", () => {
  assert.match(source, /script\|style\|iframe\|object\|embed/);
  assert.match(source, /https:/);
});
test("published title for each language is reused verbatim in H1, HTML title, Open Graph and NewsArticle", () => {
  assert.match(source, /const title = localizedValue\(article, "title", language\)/);
  assert.match(source, /<title>\$\{escapeHtml\(title\)\} \| Evoford News<\/title>/);
  assert.match(source, /<h1>\$\{escapeHtml\(title\)\}<\/h1>/);
  assert.match(source, /og:title" content="\$\{escapeHtml\(title\)\}\">/);
  assert.match(source, /"headline":title/);
});
test("generator selects translated fields for the requested language", () => {
  assert.match(source, /localizedValue\(article, "title", language\)/);
  assert.match(source, /localizedValue\(article, "summary", language\)/);
  assert.match(source, /localizedValue\(article, "content", language\)/);
});
test("generator creates static SEO pages only when Spanish and English headlines and full bodies exist", () => {
  assert.match(source, /hasTranslation\(article, "es"\) \|\| !hasTranslation\(article, "en"\)/);
  assert.match(source, /\["es", "en"\]\.every/);
  assert.match(source, /const languages = \["es", "en"\]/);
  assert.ok(source.includes('path.join(language === "en" ? OUT_EN : OUT_ES, languageSlug)'));
});
test("each language page and sitemap include reciprocal hreflang references", () => {
  assert.match(source, /hreflang/);
  assert.match(source, /xmlns:xhtml/);
  assert.match(source, /xhtml:link rel="alternate"/);
});
test("interactive article links preserve the selected language", () => {
  assert.match(source, /const interactive = canonical;/);
});

test("generator prefers explicit locale fields and only falls back for the original language", () => {
  assert.ok(source.includes('const localized = article[field + "_" + language];'));
  assert.ok(source.includes('if (String(localized || "").trim()) return localized;'));
  assert.ok(source.includes('return language === originalLanguage(article) ? article[field] || "" : "";'));
});

test("legacy HTML articles receive a stable /articulos/ redirect when absent from Supabase", () => {
  assert.ok(source.includes('const legacyDir = path.join(ROOT, "news", "articles")'));
  assert.ok(source.includes("generatedSlugs.has(legacySlug)"));
  assert.ok(source.includes('entry.name.replace(/\\.html$/i, "")'));
  assert.match(source, /location\.replace/);
  assert.ok(source.includes('"/news/articles/" + encodeURIComponent(entry.name)'));
});

test("published article routes bypass the global maintenance screen", async () => {
  const maintenance = await readFile(new URL("../../maintenance.js", import.meta.url), "utf8");
  assert.match(maintenance, /pathname\.startsWith\("\/news\/articles\/"\)/);
  assert.match(maintenance, /pathname\.startsWith\("\/news\/articulos\/"\)/);
});

test("generator emits language-specific editorial keywords in NewsArticle structured data", () => {
  assert.match(source, /article\.seo_keyword_en/);
  assert.match(source, /article\.seo_keywords_en/);
  assert.match(source, /article\.seo_keyword \|\|/);
  assert.match(source, /"keywords":\[primaryKeyword,\.\.\.secondaryKeywords\]\.filter\(Boolean\)/);
});

test("editorial form stores separate Spanish and English SEO keyword fields", async () => {
  const form = await readFile(new URL("../admin/index.html", import.meta.url), "utf8");
  const editor = await readFile(new URL("../admin/admin-auth.js", import.meta.url), "utf8");
  for (const id of ["seoKeyword", "seoKeywords", "seoKeywordEn", "seoKeywordsEn"]) {
    assert.ok(form.includes('id="' + id + '"'), "missing SEO form field: " + id);
  }
  assert.match(editor, /seo_keyword:\$\("seoKeyword"\)\.value\.trim\(\)\|\|null/);
  assert.match(editor, /seo_keyword_en:\$\("seoKeywordEn"\)\.value\.trim\(\)\|\|null/);
});


test("explicit locale fields take precedence over the unsuffixed original title", () => {
  assert.ok(source.includes('const localized = article[field + "_" + language];'));
  assert.ok(source.includes('if (String(localized || "").trim()) return localized;'));
  assert.ok(source.includes('return language === originalLanguage(article) ? article[field] || "" : "";'));
});


test("English static pages localize category and country labels", () => {
  assert.ok(source.includes("function localizedLabel(value, language)"));
  assert.ok(source.includes('"Internacional": "International"'));
  assert.ok(source.includes('"Reino Unido": "United Kingdom"'));
  assert.ok(source.includes("localizedLabel(article.category"));
  assert.ok(source.includes("localizedLabel(article.country, language)"));
});

test("English SEO URLs use translated title slugs and Spanish URLs remain stable", () => {
  assert.ok(source.includes("function slugFromTitle"));
  assert.ok(source.includes("/news/articles/"));
  assert.ok(source.includes("/news/articulos/"));
  assert.ok(source.includes('const alternates = { es: articleUrl(slug, "es"), en: articleUrl(englishSlug, "en") }'));
});

test("English slug normalization preserves ASCII letters and removes only combining accents", () => {
  assert.ok(source.includes("replace(/[\\u0300-\\u036f]/g, \"\")"));
  assert.ok(!source.includes("replace(/[\\\\u0300-\\\\u036f]/g, \"\")"));
  assert.ok(source.includes('const englishSlugBase = slugFromTitle(englishTitle)'));
});

test("generator preserves hand-authored HTML articles while refreshing generated directories", () => {
  assert.match(source, /async function cleanGeneratedDirectories\(directory\)/);
  assert.match(source, /if \(entry\.isDirectory\(\)\)/);
  assert.ok(source.includes("await cleanGeneratedDirectories(OUT_ES)"));
  assert.ok(source.includes("await cleanGeneratedDirectories(OUT_EN)"));
  assert.ok(!source.includes('await fs.rm(OUT_EN, {recursive:true,force:true})'));
});

test("generator preserves existing Spanish slugs with a trailing hyphen", () => {
  assert.match(source, /\^\[a-z0-9\]\+\(\?:-\[a-z0-9\]\+\)\*-\?\$/);
});


test("generated article metadata always uses the official HTTPS origin", () => {
  assert.ok(source.includes('const SITE = "https://evoford.com";'));
  assert.ok(!source.includes("process.env.SITE_URL"));
  assert.ok(source.includes('const canonical = articleUrl(slug, language);'));
});

test("article renderer normalizes escaped HTML, Markdown links, emphasis and numeric entities", () => {
  assert.match(source, /Unwrap Markdown links whose label already contains an HTML anchor/);
  assert.match(source, /Convert ordinary Markdown links and emphasis into safe HTML/);
  assert.ok(source.includes(".replace(/&#x([0-9a-f]+);/gi"));
  assert.ok(source.includes("<strong>$1</strong>"));
  assert.match(source, /target="_blank" rel="noopener noreferrer"/);
});
