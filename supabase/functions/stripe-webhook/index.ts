import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, stripe-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function verifyStripeSignature(rawBody: string, header: string, secret: string): Promise<boolean> {
  const parts = header.split(",").map((v) => v.trim());
  const timestamp = parts.find((v) => v.startsWith("t="))?.slice(2);
  const signatures = parts.filter((v) => v.startsWith("v1=")).map((v) => v.slice(3));
  if (!timestamp || signatures.length === 0 || !/^\\d+$/.test(timestamp)) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${rawBody}`));
  const expected = hex(new Uint8Array(signed));
  return signatures.some((sig) => constantTimeEqual(sig, expected));
}

function isoFromUnix(value: unknown): string | null {
  return typeof value === "number" && Number.isFinite(value) ? new Date(value * 1000).toISOString() : null;
}

function getPriceId(obj: any): string | null {
  return obj?.items?.data?.[0]?.price?.id ?? obj?.lines?.data?.[0]?.price?.id ?? obj?.price?.id ?? null;
}

function getPeriod(obj: any, which: "start" | "end"): string | null {
  const direct = which === "start" ? obj?.current_period_start : obj?.current_period_end;
  if (typeof direct === "number") return isoFromUnix(direct);
  const item = obj?.items?.data?.[0];
  return isoFromUnix(which === "start" ? item?.current_period_start : item?.current_period_end);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!webhookSecret || !supabaseUrl || !serviceRoleKey) return json({ error: "Webhook server configuration is incomplete" }, 500);

  const rawBody = await req.text();
  let valid = false;
  try { valid = await verifyStripeSignature(rawBody, req.headers.get("stripe-signature") ?? "", webhookSecret); } catch { valid = false; }
  if (!valid) return json({ error: "Invalid Stripe signature" }, 400);

  let event: any;
  try { event = JSON.parse(rawBody); } catch { return json({ error: "Invalid JSON payload" }, 400); }
  if (!event?.id || !event?.type || !event?.data?.object) return json({ error: "Malformed Stripe event" }, 400);

  const baseHeaders = { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}`, "Content-Type": "application/json" };
  const rest = (path: string, init: RequestInit = {}) => fetch(`${supabaseUrl}/rest/v1/${path}`, { ...init, headers: { ...baseHeaders, ...(init.headers ?? {}) } });

  try {
    const check = await rest(`stripe_webhook_events?id=eq.${encodeURIComponent(event.id)}&select=id`);
    if (!check.ok) throw new Error("Could not check webhook event ledger");
    if ((await check.json()).length) return json({ received: true, duplicate: true });

    const obj = event.data.object;
    const type = event.type as string;
    const customerId = typeof obj.customer === "string" ? obj.customer : obj.customer?.id ?? null;
    const subscriptionId = type.startsWith("customer.subscription.") ? obj.id : (typeof obj.subscription === "string" ? obj.subscription : obj.subscription?.id ?? null);
    let userId = obj.metadata?.supabase_user_id ?? obj.client_reference_id ?? null;
    let planId = obj.metadata?.plan_id ?? null;

    if (!userId && customerId) {
      const lookup = await rest(`reader_subscriptions?stripe_customer_id=eq.${encodeURIComponent(customerId)}&select=user_id,plan_id&limit=1`);
      if (!lookup.ok) throw new Error("Could not resolve subscriber");
      const rows = await lookup.json();
      if (rows[0]) { userId = rows[0].user_id; planId = planId ?? rows[0].plan_id; }
    }

    if (type === "checkout.session.completed" && obj.mode === "subscription" && subscriptionId && userId && planId) {
      const saved = await rest("reader_subscriptions?on_conflict=stripe_subscription_id", {
        method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ user_id: userId, plan_id: planId, stripe_customer_id: customerId, stripe_subscription_id: subscriptionId, status: "incomplete" }),
      });
      if (!saved.ok) throw new Error("Could not register Checkout subscription");
    }

    if (type.startsWith("customer.subscription.") && userId && planId) {
      const statusMap: Record<string, string> = { trialing: "trialing", active: "active", past_due: "past_due", canceled: "canceled", unpaid: "unpaid", incomplete: "incomplete", incomplete_expired: "incomplete_expired", paused: "paused" };
      const saved = await rest("reader_subscriptions?on_conflict=stripe_subscription_id", {
        method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({
          user_id: userId, plan_id: planId, stripe_customer_id: customerId, stripe_subscription_id: obj.id,
          stripe_price_id: getPriceId(obj), status: statusMap[obj.status] ?? "incomplete",
          current_period_start: getPeriod(obj, "start"), current_period_end: getPeriod(obj, "end"),
          cancel_at_period_end: Boolean(obj.cancel_at_period_end), canceled_at: isoFromUnix(obj.canceled_at),
        }),
      });
      if (!saved.ok) throw new Error("Could not update subscription");
    }

    if (type.startsWith("invoice.payment_") && subscriptionId) {
      const lookup = await rest(`reader_subscriptions?stripe_subscription_id=eq.${encodeURIComponent(subscriptionId)}&select=id&limit=1`);
      if (!lookup.ok) throw new Error("Could not find invoice subscription");
      if ((await lookup.json()).length) {
        const updated = await rest(`reader_subscriptions?stripe_subscription_id=eq.${encodeURIComponent(subscriptionId)}`, {
          method: "PATCH", headers: { Prefer: "return=minimal" },
          body: JSON.stringify({ status: type === "invoice.payment_failed" ? "past_due" : "active", updated_at: new Date().toISOString() }),
        });
        if (!updated.ok) throw new Error("Could not update invoice payment status");
      }
    }

    const ledger = await rest("stripe_webhook_events", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ id: event.id, event_type: type }) });
    if (!ledger.ok) throw new Error("Could not record webhook event");
    return json({ received: true });
  } catch (error) {
    console.error("Stripe webhook processing failed:", error);
    return json({ error: "Webhook processing failed; Stripe may retry this event" }, 500);
  }
});
