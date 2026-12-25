#!/usr/bin/env node
/**
 * Build crawlable static article pages from published Supabase articles.
 * The original-language URL remains unchanged; an available translation gets
 * a language-specific child URL and reciprocal hreflang metadata.
 */
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const OUT_ES = path.join(ROOT, "news", "articulos");
const OUT_EN = path.join(ROOT, "news", "articles");
const SITE = "https://evoford.com";
const API_URL = process.env.SUPABASE_URL;
const API_KEY = process.env.SUPABASE_PUBLISHABLE_KEY;

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}
function plainText(value = "") {
  return String(value).replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"').replace(/&#39;/gi, "'")
    .replace(/\\n/g, "\n").replace(/\s+/g, " ").trim();
}
function safeSlug(value) {
  const slug = String(value || "").trim().toLowerCase();
  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*-?$/.test(slug)) return null;
  return slug;
}
function slugFromTitle(value) {
  const slug = String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return safeSlug(slug);
}
function safeArticleHtml(raw = "") {
  let html = String(raw || "").trim();
  // Normalize content copied from editors that escaped HTML tags or added
  // backslashes around them. Decode only markup-related entities here.
  html = html
    .replace(/&#x([0-9a-f]+);/gi, (_m, code) => {
      const point = parseInt(code, 16);
      return point <= 0x10ffff ? String.fromCodePoint(point) : "";
    })
    .replace(/&#([0-9]+);/g, (_m, code) => {
      const point = parseInt(code, 10);
      return point <= 0x10ffff ? String.fromCodePoint(point) : "";
    })
    .replace(/&lt;(\\/?(?:a|p|h2|h3|ul|ol|li|strong|b|em|i|blockquote|br|hr)\\b)/gi, "<$1")
    .replace(/&gt;/g, ">")
    .replace(/\\\\(?=<\\/?[a-z])/gi, "");
  // Unwrap Markdown links whose label already contains an HTML anchor.
  html = html.replace(/\\[(<a\\b[^>]*>[\\s\\S]*?<\\/a>)\\]\\(https?:\\/\\/[^)]+\\)/gi, "$1");
  // Convert ordinary Markdown links and emphasis into safe HTML before filtering.
  html = html.replace(/\\[([^\\]\\n]+)\\]\\((https?:\\/\\/[^\\s)]+)(?:\\s+[^)]*)?\\)/g,
    (_m, label, href) => '<a href="' + escapeHtml(href) + '">' + label + "</a>");
  html = html.replace(/\\*\\*([^*\\n]+)\\*\\*/g, "<strong>$1</strong>");
  html = html.replace(/__([^_\\n]+)__/g, "<strong>$1</strong>");
  html = html.replace(/(?<!\\*)\\*([^*\\n]+)\\*(?!\\*)/g, "<em>$1</em>");
  html = html.replace(/&nbsp;/gi, " ");
  html = html.replace(/<(script|style|iframe|object|embed|form|input|button)[^>]*>[\\s\\S]*?<\\/\\1\\s*>/gi, "");
  html = html.replace(/<(script|style|iframe|object|embed|form|input|button)\\b[^>]*\\/?>/gi, "");
  html = html.replace(/<!--[\\s\\S]*?-->/g, "");
  const allowed = new Set(["p","h2","h3","ul","ol","li","strong","b","em","i","blockquote","br","hr","a"]);
  html = html.replace(/<\\/?([a-z0-9-]+)(?:\\s[^>]*)?>/gi, (whole, tag) => {
    const t = tag.toLowerCase();
    if (!allowed.has(t)) return "";
    if (t === "a" && !whole.startsWith("</")) {
      const href = whole.match(/\\bhref\\s*=\\s*["'](https?:\\/\\/[^"']+)["']/i)?.[1];
      return href ? '<a href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">' : "";
    }
    if (t === "br" || t === "hr") return "<" + t + ">";
    return whole.startsWith("</") ? "</" + t + ">" : "<" + t + ">";
  });
  return html.trim();
}
function paragraphHtml(raw) {
  const safe = safeArticleHtml(raw);
  if (/<(p|h2|h3|ul|ol|blockquote|hr)\b/i.test(safe)) return safe;
  return plainText(raw).split(/\n\s*\n/).filter(Boolean)
    .map(p => "<p>" + escapeHtml(p) + "</p>").join("\n");
}
function originalLanguage(article) {
  return String(article.language || "es").toLowerCase().startsWith("en") ? "en" : "es";
}
function localizedValue(article, field, language) {
  // Prefer the explicitly published locale field for BOTH languages.
  // The unsuffixed field is only a fallback for the article's original language.
  const localized = article[field + "_" + language];
  if (String(localized || "").trim()) return localized;
  return language === originalLanguage(article) ? article[field] || "" : "";
}
function localizedLabel(value, language) {
  const raw = String(value || "").trim();
  if (language !== "en") return raw;
  const translations = {
    "Internacional": "International",
    "Nacional": "National",
    "Política": "Politics",
    "Economía": "Economy",
    "Sociedad": "Society",
    "Cultura": "Culture",
    "Deportes": "Sports",
    "Tecnología": "Technology",
    "Opinión": "Opinion",
    "Reino Unido": "United Kingdom",
    "Estados Unidos": "United States",
    "España": "Spain",
    "República Dominicana": "Dominican Republic"
  };
  return translations[raw] || raw;
}
function hasTranslation(article, language) {
  // Only create SEO pages when both Spanish and English have a headline
  // and full article body. Keep incomplete records out of this static feed.
  return ["title", "content"].every(field =>
    ["es", "en"].every(lang => {
      const value = lang === originalLanguage(article)
        ? article[field]
        : article[field + "_" + lang];
      return String(value || "").trim().length > 0;
    })
  );
}
function articleUrl(slug, language) {
  const base = language === "en" ? "/news/articles/" : "/news/articulos/";
  return SITE + base + encodeURIComponent(slug) + "/";
}

async function cleanGeneratedDirectories(directory) {
  await fs.mkdir(directory, {recursive:true});
  const entries = await fs.readdir(directory, {withFileTypes:true});
  for (const entry of entries) {
    if (entry.isDirectory()) {
      await fs.rm(path.join(directory, entry.name), {recursive:true,force:true});
    }
  }
}
function render(article, language, alternates) {
  const slug = language === "en" ? (slugFromTitle(localizedValue(article, "title", "en")) || (safeSlug(article.slug) + "-en")) : safeSlug(article.slug);
  if (!slug) return null;
  const original = originalLanguage(article);
  const title = localizedValue(article, "title", language) || "Evoford News";
  const summary = localizedValue(article, "summary", language);
  const body = localizedValue(article, "content", language);
  const primaryKeyword = String(language === "en" ? article.seo_keyword_en || "" : article.seo_keyword || "").trim();
  const secondaryKeywords = String(language === "en" ? article.seo_keywords_en || "" : article.seo_keywords || "").split(",").map(value => value.trim()).filter(Boolean);
  const canonical = articleUrl(slug, language);
  const interactive = canonical;
  const image = /^https:\/\//i.test(article.image_url || "") ? article.image_url : "";
  const date = article.published_at ? new Date(article.published_at) : null;
  const dateText = date && !Number.isNaN(date.valueOf()) ? date.toISOString().slice(0,10) : "";
  const articleBody = paragraphHtml(body);
  const hreflang = Object.entries(alternates).map(([lang, url]) =>
    '<link rel="alternate" hreflang="' + lang + '" href="' + escapeHtml(url) + '">'
  ).join("\n");
  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)} | Evoford News</title>
<meta name="description" content="${escapeHtml(plainText(summary).slice(0, 300))}">
<link rel="canonical" href="${escapeHtml(canonical)}">
${hreflang}
<meta name="robots" content="index,follow,max-image-preview:large">
<meta property="og:type" content="article"><meta property="og:site_name" content="Evoford News">
<meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(plainText(summary).slice(0, 300))}">
<meta property="og:url" content="${escapeHtml(canonical)}">${image ? '<meta property="og:image" content="' + escapeHtml(image) + '">' : ""}
<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">
<meta name="twitter:title" content="${escapeHtml(title)}"><meta name="twitter:description" content="${escapeHtml(plainText(summary).slice(0, 200))}">
<script type="application/ld+json">${JSON.stringify({
    "@context":"https://schema.org","@type":"NewsArticle","headline":title,
    "description":plainText(summary),"inLanguage":language,
    "keywords":[primaryKeyword,...secondaryKeywords].filter(Boolean),
    "datePublished":article.published_at || undefined,
    "dateModified":article.updated_at || article.published_at || undefined,
    "author":{"@type":"Organization","name":article.author || "Evoford News"},
    "publisher":{"@type":"Organization","name":"Evoford News"},
    "image":image || undefined,"mainEntityOfPage":canonical
  }).replace(/</g,"\\\\u003c")}</script>
<style>
:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;background:#f5f7f9;color:#263443;font:17px/1.8 Georgia,"Times New Roman",serif}
header,main,footer{width:min(900px,calc(100% - 36px));margin:auto}header{padding:25px 0 18px;border-bottom:1px solid #dce2e8;font:700 13px Arial,sans-serif;letter-spacing:.12em;color:#102b4e}
header a,footer a{color:inherit;text-decoration:none}main{margin:42px auto 60px;background:#fff;padding:clamp(22px,5vw,58px);box-shadow:0 8px 32px #102b4e0b}
.kicker{color:#a9232d;font:800 11px Arial,sans-serif;letter-spacing:.15em;text-transform:uppercase}
h1{color:#102b4e;font:800 clamp(34px,6vw,58px)/1.08 Georgia,serif;letter-spacing:-.04em;margin:16px 0}
.dek{font-size:20px;color:#526171;border-left:3px solid #a9232d;padding-left:18px}
.meta{font:700 11px Arial,sans-serif;color:#788391;letter-spacing:.08em;text-transform:uppercase;margin:24px 0}
.hero{display:block;width:100%;height:auto;max-height:500px;object-fit:cover;margin:28px 0}
.article-body{max-width:710px;margin:28px auto}.article-body p{margin:0 0 1.4em}.article-body h2,.article-body h3{color:#102b4e;line-height:1.3;margin:2em 0 .8em}
.article-body a{color:#102b4e}.actions{display:flex;flex-wrap:wrap;gap:12px;margin-top:38px;padding-top:24px;border-top:1px solid #e1e6eb}
.actions a{display:inline-block;padding:12px 16px;background:#102b4e;color:white;text-decoration:none;border-radius:5px;font:700 12px Arial,sans-serif}
.actions a.secondary{background:#edf1f5;color:#102b4e}footer{padding:0 0 32px;color:#657282;font:12px Arial,sans-serif}
</style>
</head>
<body>
<header><a href="/news/">EVOFORD NEWS</a> · ${language === "en" ? "NEWS · OPINION · ANALYSIS" : "NOTICIAS · OPINIÓN · ANÁLISIS"}</header>
<main>
<div class="kicker">${escapeHtml(localizedLabel(article.category || (language === "en" ? "NEWS" : "NOTICIAS"), language))}</div>
<h1>${escapeHtml(title)}</h1>
${summary ? '<p class="dek">' + escapeHtml(summary) + '</p>' : ""}
<div class="meta">${escapeHtml(article.author || "EVOFORD NEWS")}${dateText ? " · " + escapeHtml(dateText) : ""}${article.country ? " · " + escapeHtml(localizedLabel(article.country, language)) : ""}</div>
${image ? '<img class="hero" src="' + escapeHtml(image) + '" alt="' + escapeHtml(title) + '" loading="eager">' : ""}
<article class="article-body">${articleBody}</article>
<div class="actions">
<a href="${escapeHtml(interactive)}">${language === "en" ? "Open full article and join the discussion" : "Abrir artículo completo y participar"}</a>
<a class="secondary" href="/news/">Evoford News</a>
</div>
</main>
<footer><a href="/news/legal.html">${language === "en" ? "Legal information" : "Información legal"}</a> · © Evoford News</footer>
</body></html>`;
}
async function main() {
  let url = API_URL, key = API_KEY;
  if (!url || !key) {
    const source = await fs.readFile(path.join(ROOT, "news", "a.html"), "utf8");
    url ||= source.match(/const SUPABASE_URL\s*=\s*"([^"]+)"/)?.[1];
    key ||= source.match(/const SUPABASE_PUBLISHABLE_KEY\s*=\s*"([^"]+)"/)?.[1];
  }
  if (!url || !key) throw new Error("Missing Supabase URL or publishable key.");
  const endpoint = new URL("/rest/v1/articles", url);
  endpoint.searchParams.set("select", "*");
  endpoint.searchParams.set("status", "eq.published");
  endpoint.searchParams.set("order", "published_at.desc");
  const response = await fetch(endpoint, {headers:{apikey:key,Authorization:"Bearer "+key,Accept:"application/json"}});
  if (!response.ok) throw new Error("Supabase returned HTTP " + response.status + ": " + (await response.text()).slice(0,500));
  const articles = await response.json();
  if (!Array.isArray(articles)) throw new Error("Supabase response was not an article array.");
  // Clear only generated article directories. Keep hand-authored .html
  // files in /news/articles/ so legacy pages and redirects remain available.
  await cleanGeneratedDirectories(OUT_ES);
  await cleanGeneratedDirectories(OUT_EN);
  const sitemapEntries = [];
  let count = 0;
  const generatedSlugs = new Set();
  const generatedEnglishSlugs = new Set();
  for (const article of articles) {
    const slug = safeSlug(article.slug);
    if (!slug) continue;
    if (!hasTranslation(article, "es") || !hasTranslation(article, "en")) continue;
    const englishTitle = localizedValue(article, "title", "en");
    const englishSlugBase = slugFromTitle(englishTitle) || (slug + "-en");
    let englishSlug = englishSlugBase;
    if (generatedEnglishSlugs.has(englishSlug)) {
      englishSlug = englishSlugBase + "-" + slug;
    }
    if (generatedEnglishSlugs.has(englishSlug)) {
      throw new Error("Duplicate English article slug after fallback: " + slug);
    }
    const languages = ["es", "en"];
    const alternates = { es: articleUrl(slug, "es"), en: articleUrl(englishSlug, "en") };
    alternates["x-default"] = alternates.es;
    generatedSlugs.add(slug);
    generatedEnglishSlugs.add(englishSlug);
    for (const language of languages) {
      const html = render(article, language, alternates);
      const languageSlug = language === "en" ? englishSlug : slug;
      const dir = path.join(language === "en" ? OUT_EN : OUT_ES, languageSlug);
      await fs.mkdir(dir, {recursive:true});
      await fs.writeFile(path.join(dir,"index.html"), html, "utf8");
      // Keep the former Spanish-slug /en/ URL working while Google and readers
      // transition to the dedicated English article URL.
      if (language === "en") {
        const legacyEnglishDir = path.join(OUT_ES, slug, "en");
        await fs.mkdir(legacyEnglishDir, {recursive:true});
        const target = alternates.en;
        await fs.writeFile(path.join(legacyEnglishDir, "index.html"), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,follow">
<link rel="canonical" href="${escapeHtml(target)}"><meta http-equiv="refresh" content="0;url=${escapeHtml(target)}">
<title>Article moved | Evoford News</title><script>location.replace(${JSON.stringify(target)});</script></head>
<body><p>This article has moved to <a href="${escapeHtml(target)}">its English edition</a>.</p></body></html>`, "utf8");
      }
      sitemapEntries.push({url:alternates[language], alternates});
      count++;
    }
  }
  // Preserve stable URLs for legacy, hand-authored HTML articles that are not
  // present in the published Supabase feed. These aliases redirect to the
  // original page, preserving its existing assets and interactive behaviour.
  const legacyDir = path.join(ROOT, "news", "articles");
  const legacyFiles = await fs.readdir(legacyDir, {withFileTypes:true}).catch(() => []);
  for (const entry of legacyFiles) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".html")) continue;
    const legacySlug = safeSlug(entry.name.replace(/\.html$/i, ""));
    if (!legacySlug || generatedSlugs.has(legacySlug)) continue;
    const target = "/news/articles/" + encodeURIComponent(entry.name);
    const aliasDir = path.join(OUT_ES, legacySlug);
    await fs.mkdir(aliasDir, {recursive:true});
    await fs.writeFile(path.join(aliasDir, "index.html"), `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,follow"><link rel="canonical" href="${SITE}${target}">
<meta http-equiv="refresh" content="0;url=${target}"><title>Evoford News</title>
<script>location.replace(${JSON.stringify(target)});</script></head>
<body><p>El artículo continúa en <a href="${target}">Evoford News</a>.</p></body></html>`, "utf8");
  }
  const sitemapPath = path.join(ROOT, "news", "sitemap.xml");
  const old = await fs.readFile(sitemapPath,"utf8").catch(()=> '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>');
  const retained = [...old.matchAll(/<url>[\s\S]*?<\/url>/g)].map(m=>m[0])
    .filter(block=>!block.includes("/news/articulos/") && !block.includes("/news/articles/"));
  const generated = sitemapEntries.map(entry =>
    "<url><loc>" + escapeHtml(entry.url) + "</loc>" +
    Object.entries(entry.alternates).filter(([lang]) => lang !== "x-default")
      .map(([lang, href]) => '<xhtml:link rel="alternate" hreflang="' + lang + '" href="' + escapeHtml(href) + '"/>').join("") +
    "</url>"
  );
  const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'+[...retained,...generated].join("\n")+"\n</urlset>\n";
  await fs.writeFile(sitemapPath,sitemap,"utf8");
  console.log("Generated "+count+" static article pages (including available translations) and updated news/sitemap.xml.");
}
main().catch(error=>{console.error(error);process.exitCode=1;});
