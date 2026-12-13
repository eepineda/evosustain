import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { XMLParser } from "npm:fast-xml-parser@4.5.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://evoford.com",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

const ADMIN_EMAILS = new Set(["eepinedacarrasco@gmail.com", "speepineda@gmail.com"]);
const MAX_SOURCES = 50;
const UPSERT_BATCH_SIZE = 100;
const MAX_FEED_BYTES = 2_000_000;
const MAX_ARTICLE_AGE_MS = 5 * 24 * 60 * 60 * 1000;

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

function asArray<T>(value: T | T[] | undefined | null): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function text(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value).trim();
  if (value && typeof value === "object" && "#text" in value) return text((value as Record<string, unknown>)["#text"]);
  return "";
}

function cleanHtml(value: string): string {
  return value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 4000);
}


function detectRssLanguage(title: string, summary: string, declared = "") {
  const tag = String(declared || "").trim().toLowerCase().replace("_", "-");
  if (/^es(?:-|$)/.test(tag)) return { language: "es", confidence: 0.99 };
  if (/^en(?:-|$)/.test(tag)) return { language: "en", confidence: 0.99 };
  const words = (title + " " + summary).toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").match(/[a-z]+/g) || [];
  const es = new Set(["el","la","los","las","de","del","en","por","para","con","que","una","un","sobre","segun","desde","entre","tambien","pero","como","este","esta","fue","son","han","sus","mas","al"]);
  const en = new Set(["the","of","to","in","for","with","on","by","from","that","this","these","a","an","and","or","is","are","was","were","has","have","their","after","before","about","also","but","as","at"]);
  let esScore = 0, enScore = 0;
  for (const word of words) { if (es.has(word)) esScore++; if (en.has(word)) enScore++; }
  const total = esScore + enScore, difference = Math.abs(esScore - enScore);
  if (total < 3 || difference < 2) return { language: null, confidence: 0 };
  const confidence = Math.min(0.94, 0.55 + difference / (total + 2) * 0.4);
  return confidence >= 0.68 ? { language: esScore > enScore ? "es" : "en", confidence } : { language: null, confidence };
}

function normalizeDate(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizeItem(item: Record<string, unknown>, feedLanguage = "") {
  const linkValue = item.link;
  let link = "";
  if (typeof linkValue === "string") link = linkValue;
  else if (Array.isArray(linkValue)) {
    const preferred = linkValue.find((x) => x && typeof x === "object" && ((x as Record<string, unknown>)["@_rel"] === "alternate" || !(x as Record<string, unknown>)["@_rel"]));
    link = text(preferred && typeof preferred === "object" ? (preferred as Record<string, unknown>)["@_href"] : "");
  } else if (linkValue && typeof linkValue === "object") {
    const obj = linkValue as Record<string, unknown>;
    link = text(obj["@_href"] ?? obj["#text"]);
  }

  const title = text(item.title);
  const guid = text(item.guid ?? item.id) || link || title;
  const description = text(item["content:encoded"] ?? item.content ?? item.description ?? item.summary);
  const date = normalizeDate(item.pubDate ?? item.published ?? item.updated ?? item["dc:date"]);
  const declaredLanguage = text(item.language ?? item.lang ?? item["@_xml:lang"] ?? item["@_lang"] ?? feedLanguage);
  const languageResult = detectRssLanguage(title, cleanHtml(description), declaredLanguage);
  return {
    title: title.slice(0, 500),
    article_url: link.slice(0, 2000),
    feed_guid: guid.slice(0, 2000),
    summary: cleanHtml(description),
    source_language: languageResult.language,
    classification_confidence: languageResult.confidence,
    published_at: date,
    raw_payload: item,
  };
}

function extractItems(parsed: Record<string, unknown>): Record<string, unknown>[] {
  const rss = parsed.rss as Record<string, unknown> | undefined;
  const channel = rss?.channel as Record<string, unknown> | undefined;
  if (channel) return asArray(channel.item as Record<string, unknown> | Record<string, unknown>[]);
  const feed = parsed.feed as Record<string, unknown> | undefined;
  if (feed) return asArray(feed.entry as Record<string, unknown> | Record<string, unknown>[]);
  return [];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization") || "";
  const cronSecret = Deno.env.get("RSS_CRON_SECRET") || "";
  const suppliedCronSecret = req.headers.get("x-cron-secret") || "";
  const isScheduled = Boolean(cronSecret && suppliedCronSecret && suppliedCronSecret === cronSecret);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return response({ error: "Server configuration is incomplete." }, 500);
  }

  if (!isScheduled) {
    if (!authHeader.startsWith("Bearer ")) return response({ error: "Authentication required" }, 401);
    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await authClient.auth.getUser();
    if (userError || !ADMIN_EMAILS.has((userData.user?.email || "").trim().toLowerCase())) {
      return response({ error: "Not authorized." }, 403);
    }
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: sources, error: sourceError } = await admin
    .from("rss_sources")
    .select("id,name,feed_url,category,active")
    .eq("active", true)
    .order("created_at", { ascending: true })
    .limit(MAX_SOURCES);

  if (sourceError) return response({ error: sourceError.message }, 500);

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    processEntities: true,
    trimValues: true,
    parseTagValue: false,
  });

  const results: Array<{ source: string; imported: number; skipped: number; error?: string }> = [];
  let totalImported = 0;

  const sourceList = sources || [];
  const concurrency = 5;
  let nextSourceIndex = 0;

  async function processSource(source: (typeof sourceList)[number]) {
    const result = { source: source.name, imported: 0, skipped: 0 } as {
      source: string; imported: number; skipped: number; error?: string;
    };
    try {
      const feedUrl = new URL(source.feed_url);
      if (!["http:", "https:"].includes(feedUrl.protocol)) throw new Error("Feed URL must use HTTP or HTTPS.");

      const feedResponse = await fetch(feedUrl, {
        headers: {
          "User-Agent": "EvofordNewsBot/1.0 (+https://evoford.com/news/)",
          "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
        },
        signal: AbortSignal.timeout(10000),
      });
      if (!feedResponse.ok) throw new Error(`Feed returned HTTP ${feedResponse.status}`);

      const xml = await feedResponse.text();
      if (new TextEncoder().encode(xml).byteLength > MAX_FEED_BYTES) {
        throw new Error("Feed exceeds the 2 MB safety limit.");
      }
      const parsed = parser.parse(xml) as Record<string, unknown>;
      const feedRoot = (parsed.rss as Record<string, unknown> | undefined)?.channel ?? parsed.feed as Record<string, unknown> | undefined;
      const feedLanguage = feedRoot && typeof feedRoot === "object" ? text((feedRoot as Record<string, unknown>).language ?? (feedRoot as Record<string, unknown>)["@_xml:lang"] ?? (feedRoot as Record<string, unknown>)["@_lang"]) : "";
      const items = extractItems(parsed);

      // Keep at most five pending items per source in the editorial queue.
      const cutoffIso = new Date(Date.now() - MAX_ARTICLE_AGE_MS).toISOString();
      const { count: pendingCount, error: pendingCountError } = await admin
        .from("imported_items")
        .select("id", { count: "exact", head: true })
        .eq("source_id", String(source.id))
        .eq("status", "pending")
        .gte("published_at", cutoffIso);
      if (pendingCountError) throw pendingCountError;

      const availableSlots = Math.max(0, 5 - (pendingCount || 0));
      const rows: Array<Record<string, unknown>> = [];
      const candidates: Array<{ item: ReturnType<typeof normalizeItem>; index: number }> = [];

      for (let index = 0; index < items.length; index++) {
        const item = normalizeItem(items[index], feedLanguage);
        if (!item.title || !item.article_url || !item.feed_guid) {
          result.skipped++;
          continue;
        }

        let articleUrl: URL;
        try {
          articleUrl = new URL(item.article_url);
        } catch {
          result.skipped++;
          continue;
        }
        if (!["http:", "https:"].includes(articleUrl.protocol)) {
          result.skipped++;
          continue;
        }

        const publishedTime = item.published_at ? Date.parse(item.published_at) : NaN;
        const ageMs = Date.now() - publishedTime;
        if (!Number.isFinite(publishedTime) || ageMs > MAX_ARTICLE_AGE_MS || ageMs < -24 * 60 * 60 * 1000) {
          result.skipped++;
          continue;
        }

        candidates.push({ item, index });
      }

      // Only dated entries from the last five days are eligible; newest first.
      candidates.sort((a, b) => {
        const aDate = a.item.published_at ? Date.parse(a.item.published_at) : -Infinity;
        const bDate = b.item.published_at ? Date.parse(b.item.published_at) : -Infinity;
        return bDate - aDate || a.index - b.index;
      });

      const selected = candidates.slice(0, availableSlots);
      result.skipped += candidates.length - selected.length;

      for (const { item } of selected) {
        rows.push({
          source_id: String(source.id),
          feed_guid: item.feed_guid,
          title: item.title,
          article_url: item.article_url,
          summary: item.summary,
          source_language: item.source_language,
          classification_confidence: item.classification_confidence,
          published_at: item.published_at,
          raw_payload: item.raw_payload,
          status: "pending",
          imported_at: new Date().toISOString(),
        });
      }

      if (rows.length) {
        // article_url is unique; the per-source pending cap prevents queue growth.
        for (let offset = 0; offset < rows.length; offset += UPSERT_BATCH_SIZE) {
          const batch = rows.slice(offset, offset + UPSERT_BATCH_SIZE);
          const { data: inserted, error: insertError } = await admin
            .from("imported_items")
            .upsert(batch, {
              onConflict: "article_url",
              ignoreDuplicates: true,
            })
            .select("id");

          if (insertError) throw insertError;
          const imported = inserted?.length || 0;
          result.imported += imported;
          result.skipped += batch.length - imported;
        }
      }
    } catch (error) {
      if (error instanceof Error) {
        result.error = error.message;
      } else if (error && typeof error === "object") {
        const e = error as Record<string, unknown>;
        result.error = [e.message, e.details, e.hint, e.code].filter(Boolean).map(String).join(" | ") || JSON.stringify(e);
      } else {
        result.error = String(error);
      }
    }
    return result;
  }

  const workers = Array.from(
    { length: Math.min(concurrency, sourceList.length) },
    async () => {
      const completed: typeof results = [];
      while (true) {
        const index = nextSourceIndex++;
        if (index >= sourceList.length) break;
        completed.push(await processSource(sourceList[index]));
      }
      return completed;
    },
  );
  const batches = await Promise.all(workers);
  results.push(...batches.flat());
  totalImported = results.reduce((sum, result) => sum + result.imported, 0);

  return response({
    success: true,
    checked_sources: results.length,
    imported: totalImported,
    results,
  });
});
