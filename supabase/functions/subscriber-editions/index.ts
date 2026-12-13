import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const STRIPE_KEY = Deno.env.get("STRIPE_SECRET_KEY")!;
async function getUser(req: Request) {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: ANON_KEY, Authorization: auth }
  });
  if (!r.ok) return null;
  return await r.json();
}
async function db(path: string, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
}
async function stripePost(path: string, values: Record<string,string>) {
  const body = new URLSearchParams(values);
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${STRIPE_KEY}`, "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data?.error?.message || "Stripe request failed");
  return data;
}

Deno.serve(async (req: Request) => {
  const requestOrigin = req.headers.get("origin") || "";
  const allowedOrigins = new Set(["https://evoford.com", "https://www.evoford.com"]);
  const cors = {
    "Access-Control-Allow-Origin": allowedOrigins.has(requestOrigin) ? requestOrigin : "https://evoford.com",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  const reply = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate", "Pragma": "no-cache", "Expires": "0" } });
  if (req.method === "OPTIONS") return new Response("ok",{headers:cors});
  if (req.method !== "POST") return reply({error:"Method not allowed"},405);
  if (!SERVICE_KEY || !ANON_KEY) return reply({error:"Subscriber service is not configured"},503);
  try {
    const user = await getUser(req);
    if (!user?.id) return reply({error:"Sign in to access subscriber editions"},401);
    const payload = await req.json().catch(() => ({}));
    if (payload?.action === "set_language") {
      const language = payload.language === "en" ? "en" : payload.language === "es" ? "es" : "";
      if (!language) return reply({ error: "Choose Spanish or English." }, 400);
      const updateRes = await db(`reader_subscriptions?user_id=eq.${user.id}&status=in.(active,trialing)`, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ preferred_language: language, updated_at: new Date().toISOString() }),
      });
      if (!updateRes.ok) {
        console.error("Reader language update failed:", await updateRes.text());
        return reply({ error: "Could not save your language preference." }, 500);
      }
      const updatedRows = await updateRes.json();
      if (!updatedRows?.length) return reply({ error: "No active subscription was found." }, 404);
      return reply({ ok: true, language });
    }
    const subRes = await db(`reader_subscriptions?user_id=eq.${user.id}&status=in.(active,trialing)&select=id,status,current_period_end,preferred_language,plan_id&order=created_at.desc&limit=1`);
    if (!subRes.ok) throw new Error("Could not verify subscription");
    const subscription = (await subRes.json())[0];
    if (!subscription) return reply({error:"An active subscription is required"},403);
    const editionsRes = await db("published_editions?status=eq.published&select=id,issue_number,slug,title,edition_type,description,published_at,pdf_path,pdf_path_en&order=published_at.desc");
    if (!editionsRes.ok) throw new Error("Could not load published editions");
    const editions = await editionsRes.json();
    // Always sign the currently stored PDF path and force a fresh browser/CDN URL.
    const pdfVersion = Date.now();
    const result = [];
    for (const edition of editions) {
      const requestedLanguage = subscription.preferred_language === "en" ? "en" : "es";
      const selectedPdfPath = requestedLanguage === "en" ? (edition.pdf_path_en || "") : edition.pdf_path;
      if (!selectedPdfPath) {
        // Keep the published edition visible, but never substitute Spanish for an English request.
        result.push({...edition,pdf_path:undefined,pdf_path_en:undefined,pdf_version:pdfVersion,language:requestedLanguage,english_available:false,download_url:null});
        continue;
      }
      const signedRes = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/weekly-editions/${selectedPdfPath.split("/").map(encodeURIComponent).join("/")}`,{
        method:"POST",
        headers:{apikey:SERVICE_KEY,Authorization:`Bearer ${SERVICE_KEY}`,"Content-Type":"application/json"},
        body:JSON.stringify({expiresIn:300}),
      });
      if (!signedRes.ok) {
        console.error("Could not sign edition",edition.id,await signedRes.text());
        continue;
      }
      const signed = await signedRes.json();
      const signedUrl = signed.signedURL?.startsWith("http") ? signed.signedURL : `${SUPABASE_URL}/storage/v1${signed.signedURL}`;
      const freshUrl = signedUrl ? `${signedUrl}${signedUrl.includes("?") ? "&" : "?"}v=${pdfVersion}` : null;
      result.push({...edition,pdf_path:undefined,pdf_path_en:undefined,pdf_version:pdfVersion,language:requestedLanguage,download_url:freshUrl});
    }
    return reply({subscription:{status:subscription.status,current_period_end:subscription.current_period_end,preferred_language:subscription.preferred_language,plan_id:subscription.plan_id},editions:result});
  } catch(e) {
    console.error("subscriber-editions:",e);
    return reply({error:e instanceof Error ? e.message : "Could not load editions"},500);
  }
});
