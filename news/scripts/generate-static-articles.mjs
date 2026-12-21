#!/usr/bin/env node
/**
 * Build crawlable, static article pages from published Supabase articles.
 * Existing /news/a.html routes remain the interactive canonical experience.
 * Generated pages are progressive SEO/AI-reader entry points and link to it.
 */
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "news", "articulos");
const SITE = (process.env.SITE_URL || "https://evoford.com").replace(/\/+$/, "");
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
  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;
  return slug;
}
function safeArticleHtml(raw = "") {
  let html = String(raw || "").replace(/\\(?=<\/?[a-z])/gi, "");
  html = html.replace(/<(script|style|iframe|object|embed|form|input|button)[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
  html = html.replace(/<(script|style|iframe|object|embed|form|input|button)\b[^>]*\/?>/gi, "");
  html = html.replace(/<!--[\s\S]*?-->/g, "");
  html = html.replace(/<\/?([a-z0-9-]+)(?:\s[^>]*)?>/gi, (whole, tag) => {
    const t = tag.toLowerCase();
    const allowed = new Set(["p","h2","h3","ul","ol","li","strong","b","em","i","blockquote","br","hr","a"]);
    if (!allowed.has(t)) return "";
    if (t === "a" && !whole.startsWith("</")) {
      const href = whole.match(/\bhref\s*=\s*["'](https:\/\/[^"']+)["']/i)?.[1];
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
function render(article) {
  const slug = safeSlug(article.slug);
  if (!slug) return null;
  const title = article.title_es || article.title || article.title_en || "Evoford News";
  const summary = article.summary_es || article.summary || article.summary_en || "";
  const body = article.content_es || article.content || article.content_en || "";
  const canonical = SITE + "/news/articulos/" + encodeURIComponent(slug) + "/";
  const interactive = SITE + "/news/a.html?slug=" + encodeURIComponent(slug);
  const image = /^https:\/\//i.test(article.image_url || "") ? article.image_url : "";
  const lang = (article.language || "es").toLowerCase().startsWith("en") ? "en" : "es";
  const date = article.published_at ? new Date(article.published_at) : null;
  const dateText = date && !Number.isNaN(date.valueOf()) ? date.toISOString().slice(0,10) : "";
  const articleBody = paragraphHtml(body);
  return \`<!doctype html>
<html lang="\${lang}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>\${escapeHtml(title)} | Evoford News</title>
<meta name="description" content="\${escapeHtml(plainText(summary).slice(0, 300))}">
<link rel="canonical" href="\${escapeHtml(canonical)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<meta property="og:type" content="article"><meta property="og:site_name" content="Evoford News">
<meta property="og:title" content="\${escapeHtml(title)}"><meta property="og:description" content="\${escapeHtml(plainText(summary).slice(0, 300))}">
<meta property="og:url" content="\${escapeHtml(canonical)}">\${image ? '<meta property="og:image" content="' + escapeHtml(image) + '">' : ""}
<meta name="twitter:card" content="\${image ? "summary_large_image" : "summary"}">
<meta name="twitter:title" content="\${escapeHtml(title)}"><meta name="twitter:description" content="\${escapeHtml(plainText(summary).slice(0, 200))}">
<script type="application/ld+json">\${JSON.stringify({
    "@context":"https://schema.org","@type":"NewsArticle","headline":title,
    "description":plainText(summary),"datePublished":article.published_at || undefined,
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
<header><a href="/news/">EVOFORD NEWS</a> · NOTICIAS · OPINIÓN · ANÁLISIS</header>
<main>
<div class="kicker">\${escapeHtml(article.category || (lang === "en" ? "NEWS" : "NOTICIAS"))}</div>
<h1>\${escapeHtml(title)}</h1>
\${summary ? '<p class="dek">' + escapeHtml(summary) + '</p>' : ""}
<div class="meta">\${escapeHtml(article.author || "EVOFORD NEWS")}\${dateText ? " · " + escapeHtml(dateText) : ""}\${article.country ? " · " + escapeHtml(article.country) : ""}</div>
\${image ? '<img class="hero" src="' + escapeHtml(image) + '" alt="' + escapeHtml(title) + '" loading="eager">' : ""}
<article class="article-body">\${articleBody}</article>
<div class="actions">
<a href="\${escapeHtml(interactive)}">\${lang === "en" ? "Open full article and join the discussion" : "Abrir artículo completo y participar"}</a>
<a class="secondary" href="/news/">Evoford News</a>
</div>
</main>
<footer><a href="/news/legal.html">\${lang === "en" ? "Legal information" : "Información legal"}</a> · © Evoford News</footer>
</body></html>\`;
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
  await fs.rm(OUT, {recursive:true,force:true});
  await fs.mkdir(OUT, {recursive:true});
  const urls = [];
  let count = 0;
  for (const article of articles) {
    const html = render(article);
    if (!html) continue;
    const slug = safeSlug(article.slug);
    const dir = path.join(OUT, slug);
    await fs.mkdir(dir, {recursive:true});
    await fs.writeFile(path.join(dir,"index.html"), html, "utf8");
    urls.push(SITE + "/news/articulos/" + encodeURIComponent(slug) + "/");
    count++;
  }
  const sitemapPath = path.join(ROOT, "news", "sitemap.xml");
  const old = await fs.readFile(sitemapPath,"utf8").catch(()=> '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>');
  const retained = [...old.matchAll(/<url>[\s\S]*?<\/url>/g)].map(m=>m[0])
    .filter(block=>!block.includes("/news/articulos/"));
  const generated = urls.map(loc=>"<url><loc>"+escapeHtml(loc)+"</loc></url>");
  const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+[...retained,...generated].join("\n")+"\n</urlset>\n";
  await fs.writeFile(sitemapPath,sitemap,"utf8");
  console.log("Generated "+count+" static article pages and updated news/sitemap.xml.");
}
main().catch(error=>{console.error(error);process.exitCode=1;});
