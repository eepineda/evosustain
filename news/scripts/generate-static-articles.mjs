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
    .replace(/&lt;(\/?(?:a|p|h2|h3|ul|ol|li|strong|b|em|i|blockquote|br|hr)\b)/gi, "<$1")
    .replace(/&gt;/g, ">")
    .replace(/\\(?=<\/?[a-z])/gi, "");
  // Unwrap Markdown links whose label already contains an HTML anchor.
  html = html.replace(/\[(<a\b[^>]*>[\s\S]*?<\/a>)\]\(https?:\/\/[^)]+\)/gi, "$1");
  // Convert ordinary Markdown links and emphasis into safe HTML before filtering.
  html = html.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)(?:\s+[^)]*)?\)/g,
    (_m, label, href) => '<a href="' + escapeHtml(href) + '">' + label + "</a>");
  html = html.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/__([^_\n]+)__/g, "<strong>$1</strong>");
  html = html.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "<em>$1</em>");
  html = html.replace(/&nbsp;/gi, " ");
  html = html.replace(/<(script|style|iframe|object|embed|form|input|button)[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
  html = html.replace(/<(script|style|iframe|object|embed|form|input|button)\b[^>]*\/?>/gi, "");
  html = html.replace(/<!--[\s\S]*?-->/g, "");
  const allowed = new Set(["p","h2","h3","ul","ol","li","strong","b","em","i","blockquote","br","hr","a"]);
  html = html.replace(/<\/?([a-z0-9-]+)(?:\s[^>]*)?>/gi, (whole, tag) => {
    const t = tag.toLowerCase();
    if (!allowed.has(t)) return "";
    if (t === "a" && !whole.startsWith("</")) {
      const href = whole.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
      const safeHref = href && (/^https?:\/\//i.test(href) || /^(?:\/|\.\/|\.\.\/|#)/.test(href)) ? href : "";
      return safeHref ? '<a href="' + escapeHtml(safeHref) + '"' + (/^https?:\/\//i.test(safeHref) ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' : "";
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
  // The language-specific static URL is also the public interactive article destination.
  const interactive = canonical;
  const commentsUrl = "/news/articles/plantilla-articulo.html?slug=" + encodeURIComponent(article.slug) + "&lang=" + language + "#commentsPanel";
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
<link rel="icon" type="image/svg+xml" href="/news/favicon.svg?v=3">
<link rel="apple-touch-icon" href="/news/icons/icon-192.svg">
<meta name="theme-color" content="#102b4e">
<link rel="stylesheet" href="/news/assets/style.css?v=20261226-justified1">
<link rel="stylesheet" href="/news/assets/news-core.css?v=20261226-article-brand">
<link rel="stylesheet" href="/news/assets/editorial-premium.css?v=20261226-justification2">
<title>${escapeHtml(title)} | Evoford News</title>
<meta name="description" content="${escapeHtml(plainText(summary).slice(0, 300))}">
<link rel="canonical" href="${escapeHtml(canonical)}">
${hreflang}
<meta name="robots" content="index,follow,max-image-preview:large">
<meta property="og:type" content="article"><meta property="og:site_name" content="Evoford News">
<meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(plainText(summary).slice(0, 300))}">
<meta property="og:url" content="${escapeHtml(canonical)}">${image ? '<meta property="og:image" content="' + escapeHtml(image) + '"><meta property="og:image:alt" content="' + escapeHtml(title) + '">' : ""}
<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">
<meta name="twitter:title" content="${escapeHtml(title)}"><meta name="twitter:description" content="${escapeHtml(plainText(summary).slice(0, 200))}">${image ? '<meta name="twitter:image" content="' + escapeHtml(image) + '"><meta name="twitter:image:alt" content="' + escapeHtml(title) + '">' : ""}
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
:root{color-scheme:light;--ink:#102b4e;--red:#a9232d;--muted:#627184;--line:#e1e6eb}
*{box-sizing:border-box}
body{margin:0;background:#f4f3ef;color:#263443;font:17px/1.82 Georgia,"Times New Roman",serif}
header,main,footer{width:min(1100px,calc(100% - 40px));margin-left:auto;margin-right:auto}
header.masthead{padding:0 0 16px;border-bottom:1px solid #d7d6d1;color:var(--ink);font:inherit}
.masthead .topline{display:flex;justify-content:space-between;gap:12px;padding:14px 0;color:#788391;font:700 10px/1.4 Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase}
.masthead .brand{display:block;padding:16px 0 20px;color:#102b4e;font:700 clamp(38px,5vw,62px)/1 Georgia,"Times New Roman",serif;letter-spacing:-.055em;text-align:center;text-decoration:none}
.masthead .brand em{color:#a9232d;font-style:normal}
.masthead .nav{display:flex;flex-wrap:wrap;justify-content:center;gap:10px 24px;padding:13px 0 12px;border-top:1px solid #d7d6d1;border-bottom:2px solid #102b4e}
.masthead .nav a{color:#344456;font:700 11px/1.4 Arial,sans-serif;text-decoration:none}
.masthead .nav a:hover{color:#a9232d}
header a,footer a{color:inherit;text-decoration:none}
main{margin:34px auto 42px;background:#f8f7f3;padding:clamp(28px,4.5vw,58px);border:1px solid #e7e5df;border-radius:14px;box-shadow:0 8px 28px rgba(16,43,78,.045)}
.kicker{color:var(--red);font:800 11px/1.4 Arial,sans-serif;letter-spacing:.17em;text-transform:uppercase}
h1{max-width:900px;color:var(--ink);font:800 clamp(38px,5.6vw,64px)/1.06 Arial,Helvetica,sans-serif;letter-spacing:-.045em;margin:22px 0 20px;text-wrap:balance}
.dek{max-width:900px;margin:0 0 25px;padding:2px 0 2px 20px;border-left:3px solid var(--ink);color:#526171;font:400 clamp(18px,1.8vw,21px)/1.62 Arial,Helvetica,sans-serif;text-align:justify;-webkit-hyphens:none;hyphens:none;word-break:normal;overflow-wrap:normal}
.meta{font:700 10px/1.6 Arial,sans-serif;color:#788391;letter-spacing:.1em;text-transform:uppercase;margin:24px 0}
.hero{display:block;width:100%;height:auto;max-height:none;object-fit:contain;object-position:center;background:#eeece6;margin:28px 0}
.article-body{max-width:710px;margin:30px auto 0}
.article-body p{margin:0 0 1.35em;color:#293b4d;font:400 clamp(17px,1.25vw,19px)/1.85 Georgia,"Times New Roman",serif;text-align:justify;text-justify:inter-word;-webkit-hyphens:none;hyphens:none;word-break:normal;overflow-wrap:normal}
.article-body h2,.article-body h3{color:var(--ink);line-height:1.3;margin:2em 0 .8em}
.article-body a,.article-body a:visited{color:#155b91;font-weight:700;text-decoration:underline;text-decoration-color:#a9232d;text-decoration-thickness:1.5px;text-underline-offset:3px;overflow-wrap:anywhere}
.article-body a:hover,.article-body a:focus-visible{color:#a9232d;text-decoration-thickness:2px}
.article-body a:focus-visible{outline:2px solid #a9232d;outline-offset:3px;border-radius:2px}
.comments-panel{max-width:710px;margin:42px auto 0;padding:30px 0 8px;border-top:1px solid var(--line)}
.comments-panel .section-label{color:var(--red);font:800 10px/1.4 Arial,sans-serif;letter-spacing:.16em;text-transform:uppercase}
.comments-panel h2{margin:10px 0 8px;color:var(--ink);font:700 clamp(26px,3vw,32px)/1.2 Georgia,"Times New Roman",serif}
.comments-panel p{margin:0 0 18px;color:#627184;font:14px/1.65 Arial,Helvetica,sans-serif}
.comments-panel .comments-link{display:inline-block;padding:13px 18px;background:var(--ink);color:#fff;border-radius:4px;text-decoration:none;font:700 12px/1.4 Arial,sans-serif}
.comments-panel .comments-link:hover{background:#a9232d}
.comments-panel .comments-backup{margin-top:12px;font-size:12px}
footer{padding:0 0 34px;color:#657282;font:12px/1.6 Arial,sans-serif}
@media(max-width:700px){
 body{font-size:17px;line-height:1.75}
 header,main,footer{width:calc(100% - 20px)}
 header{padding:12px 0 14px}
 .masthead .topline{font-size:9px}
 .masthead .brand{font-size:clamp(34px,10vw,46px);padding:13px 0 16px}
 .masthead .nav{gap:9px 15px}
 main{margin:18px auto 30px;padding:25px 19px;border-radius:10px}
 h1{font-size:clamp(34px,9vw,46px);line-height:1.08;margin:17px 0 19px}
 .dek{font-size:17px;padding-left:15px}
 .meta{margin:19px 0}
 .article-body{margin-top:24px}
 .article-body p{font-size:17px;line-height:1.78}
 .actions{margin-top:30px}
}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important}}
</style>
</head>
<body>
<header class="masthead"><div class="topline"><span>${language === "en" ? "LONDON · UNITED KINGDOM" : "LONDRES · REINO UNIDO"}</span><span>${language === "en" ? "INFORMATION · OPINION · ANALYSIS" : "INFORMACIÓN · OPINIÓN · ANÁLISIS"}</span></div><a class="brand" href="/news/">EVOFORD <em>NEWS</em></a><nav class="nav"><a href="/news/">${language === "en" ? "Home" : "Inicio"}</a><a href="/news/#section-internacional">${language === "en" ? "International" : "Internacional"}</a><a href="/news/#section-politica">${language === "en" ? "Politics" : "Política"}</a><a href="/news/#section-economia">${language === "en" ? "Economy" : "Economía"}</a><a href="/news/#section-opinion-analisis">${language === "en" ? "Opinion" : "Opinión"}</a></nav></header>
<main>
<div class="kicker">${escapeHtml(localizedLabel(article.category || (language === "en" ? "NEWS" : "NOTICIAS"), language))}</div>
<h1>${escapeHtml(title)}</h1>
${summary ? '<p class="dek">' + escapeHtml(summary) + '</p>' : ""}
<div class="meta">${escapeHtml(article.author || "EVOFORD NEWS")}${dateText ? " · " + escapeHtml(dateText) : ""}${article.country ? " · " + escapeHtml(localizedLabel(article.country, language)) : ""}</div>
${image ? '<img class="hero" src="' + escapeHtml(image) + '" alt="' + escapeHtml(title) + '" loading="eager">' : ""}
<article class="article-body">${articleBody}</article>
<section class="comments-panel" aria-labelledby="comments-title">
<div class="section-label">${language === "en" ? "PARTICIPATION" : "PARTICIPACIÓN"}</div>
<h2 id="comments-title">${language === "en" ? "Comments" : "Comentarios"}</h2>
<p>${language === "en" ? "Share your view respectfully and join the conversation about this article." : "Publica tu opinión con respeto y participa en la conversación sobre este artículo."}</p>
<a class="comments-link" href="${escapeHtml(commentsUrl)}">${language === "en" ? "Sign in and leave a comment" : "Iniciar sesión y dejar un comentario"}</a>
</section>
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
