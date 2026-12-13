import nodemailer from "npm:nodemailer@6.9.16";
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
  if (!timestamp || signatures.length === 0 || !/^\d+$/.test(timestamp)) return false;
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
    const alreadyProcessed = (await check.json()).length > 0;

    if (alreadyProcessed) return json({ received: true, duplicate: true, replayed: true });
    const obj = event.data.object;
    const type = event.type as string;
    const customerId = typeof obj.customer === "string" ? obj.customer : obj.customer?.id ?? null;
    const invoiceSubscription = obj.subscription ?? obj.parent?.subscription_details?.subscription ?? null;
    const subscriptionId = type.startsWith("customer.subscription.") ? obj.id : (typeof invoiceSubscription === "string" ? invoiceSubscription : invoiceSubscription?.id ?? null);
    let userId = obj.metadata?.supabase_user_id ?? obj.client_reference_id ?? null;
    let planId = obj.metadata?.plan_id ?? null;

    if (!userId && customerId) {
      const lookup = await rest(`reader_subscriptions?stripe_customer_id=eq.${encodeURIComponent(customerId)}&select=user_id,plan_id&limit=1`);
      if (!lookup.ok) throw new Error("Could not resolve subscriber");
      const rows = await lookup.json();
      if (rows[0]) { userId = rows[0].user_id; planId = planId ?? rows[0].plan_id; }
    }

    // checkout.session.completed can arrive after customer.subscription.created.
    // Do not overwrite an active subscription with an incomplete status.
    // Subscription lifecycle events remain the source of truth for access.

    if (type.startsWith("customer.subscription.") && userId && planId) {
      const statusMap: Record<string, string> = { trialing: "trialing", active: "active", past_due: "past_due", canceled: "canceled", unpaid: "unpaid", incomplete: "incomplete", incomplete_expired: "incomplete_expired", paused: "paused" };
      const saved = await rest("reader_subscriptions?on_conflict=stripe_subscription_id", {
        method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({
          user_id: userId, plan_id: planId, stripe_customer_id: customerId, stripe_subscription_id: obj.id,
          stripe_price_id: getPriceId(obj), status: statusMap[obj.status] ?? "incomplete",
          current_period_start: getPeriod(obj, "start"), current_period_end: getPeriod(obj, "end"),
          preferred_language: obj.metadata?.preferred_language === "en" ? "en" : "es",
          cancel_at_period_end: Boolean(obj.cancel_at_period_end), canceled_at: isoFromUnix(obj.canceled_at),
        }),
      });
      if (!saved.ok) throw new Error("Could not update subscription");
    }

    if ((type === "invoice.payment_succeeded" || type === "invoice.payment_failed") && subscriptionId) {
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

    const billingEventTypes = new Set([
      "invoice.created", "invoice.finalized", "invoice.payment_succeeded",
      "invoice.payment_failed", "invoice.voided", "invoice.marked_uncollectible",
      "payment_intent.succeeded", "payment_intent.payment_failed", "charge.refunded",
    ]);
    if (billingEventTypes.has(type)) {
      const isInvoice = String(obj.object || "").toLowerCase() === "invoice";
      const isPaymentIntent = String(obj.object || "").toLowerCase() === "payment_intent";
      const isCharge = String(obj.object || "").toLowerCase() === "charge";
      const billingRecord = {
        event_id: event.id,
        event_type: type,
        object_type: obj.object ?? null,
        object_id: obj.id ?? null,
        stripe_customer_id: customerId,
        stripe_subscription_id: subscriptionId,
        stripe_invoice_id: isInvoice ? obj.id : (typeof obj.invoice === "string" ? obj.invoice : obj.invoice?.id ?? null),
        stripe_payment_intent_id: isPaymentIntent ? obj.id : (typeof obj.payment_intent === "string" ? obj.payment_intent : obj.payment_intent?.id ?? null),
        amount: typeof obj.amount === "number" ? obj.amount : (typeof obj.total === "number" ? obj.total : null),
        amount_due: typeof obj.amount_due === "number" ? obj.amount_due : null,
        amount_paid: typeof obj.amount_paid === "number" ? obj.amount_paid : null,
        currency: obj.currency ?? null,
        payment_status: obj.status ?? (isCharge ? (obj.refunded ? "refunded" : obj.paid ? "succeeded" : null) : null),
        invoice_status: isInvoice ? (obj.status ?? null) : null,
        billing_reason: obj.billing_reason ?? null,
        hosted_invoice_url: obj.hosted_invoice_url ?? null,
        invoice_pdf: obj.invoice_pdf ?? null,
        occurred_at: isoFromUnix(event.created),
      };
      const billingSaved = await rest("stripe_billing_events?on_conflict=event_id", {
        method: "POST",
        headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
        body: JSON.stringify(billingRecord),
      });
      if (!billingSaved.ok) throw new Error("Could not record Stripe invoice/payment history");
    }


    if (type === "checkout.session.completed" && obj.mode === "subscription" &&
        obj.payment_status === "paid" && obj.subscription) {
      const subscriptionId = typeof obj.subscription === "string" ? obj.subscription : obj.subscription.id;
      const recipient = obj.customer_details?.email ?? obj.customer_email ?? null;
      if (recipient && subscriptionId) {
        const subscriptionRecordResponse = await rest(`reader_subscriptions?stripe_subscription_id=eq.${encodeURIComponent(subscriptionId)}&select=preferred_language,current_period_end,plan_id&limit=1`);
        if (!subscriptionRecordResponse.ok) throw new Error("Could not load subscriber language and renewal date");
        const subscriptionRecords = await subscriptionRecordResponse.json();
        const subscriptionRecord = subscriptionRecords[0] ?? null;
        const preferredLanguage = subscriptionRecord?.preferred_language === "en" || obj.metadata?.preferred_language === "en" ? "en" : "es";
        const existingNotice = await rest(`subscription_email_notifications?stripe_subscription_id=eq.${encodeURIComponent(subscriptionId)}&select=id,status&limit=1`);
        if (!existingNotice.ok) throw new Error("Could not check subscription confirmation email");
        const notices = await existingNotice.json();
        if (!notices.length || notices[0].status !== "sent") {
          const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
          const host = Deno.env.get("SMTP_HOST");
          const port = Number(Deno.env.get("SMTP_PORT") || "587");
          const smtpUser = Deno.env.get("SMTP_USER");
          const smtpPassword = Deno.env.get("SMTP_PASSWORD");
          const fromEmail = Deno.env.get("SMTP_FROM_EMAIL");
          const fromName = Deno.env.get("SMTP_FROM_NAME") || "Evoford News";
          if (!stripeKey || !host || !smtpUser || !smtpPassword || !fromEmail) throw new Error("Subscription confirmation email SMTP is not configured");
          const subResponse = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}`, { headers: { Authorization: `Bearer ${stripeKey}` } });
          const sub = await subResponse.json();
          if (!subResponse.ok || sub.status !== "active") throw new Error("Stripe subscription is not active; welcome email was not sent");
          const item = sub.items?.data?.[0];
          const currency = String(item?.price?.currency || "gbp").toUpperCase();
          const amount = typeof item?.price?.unit_amount === "number" ? (item.price.unit_amount / 100).toFixed(2) : null;
          const stripePeriodEnd = typeof sub.current_period_end === "number" ? new Date(sub.current_period_end * 1000) : null;
          const storedPeriodEnd = subscriptionRecord?.current_period_end ? new Date(subscriptionRecord.current_period_end) : null;
          const renewalDate = stripePeriodEnd && !Number.isNaN(stripePeriodEnd.getTime()) ? stripePeriodEnd : storedPeriodEnd;
          const periodEnd = renewalDate ? renewalDate.toLocaleDateString(preferredLanguage === "en" ? "en-GB" : "es-ES", {day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}) : "";
          const monthlyOffer = (subscriptionRecord?.plan_id ?? obj.metadata?.plan_id) === "monthly";
          const subject = preferredLanguage === "en" ? "Your Evoford News subscription is active" : "Tu suscripción a Evoford News está activa";
          const text = preferredLanguage === "en"
            ? `Hello,\n\nYour Evoford News subscription has been confirmed and is now active.\n\nPlan: ${monthlyOffer ? "Monthly" : "Annual"}\n${monthlyOffer ? "Introductory price: £2.99/month for the first 3 months; then £4.99/month." : (amount ? `Price: ${currency} ${amount}` : "")}\nNext renewal: ${periodEnd}\n\nManage your subscription and access your reader account: https://evoford.com/news/premium.html#reader-account\n\nThank you for supporting Evoford News.`
            : `Hola,\n\nTu suscripción a Evoford News ha sido confirmada y ya está activa.\n\nPlan: ${monthlyOffer ? "Mensual" : "Anual"}\n${monthlyOffer ? "Precio promocional: £2,99 al mes durante los primeros 3 meses; después £4,99 al mes." : (amount ? `Precio: ${currency} ${amount}` : "")}\nPróxima renovación: ${periodEnd}\n\nGestiona tu suscripción y accede a tu cuenta de lector: https://evoford.com/news/premium.html#reader-account\n\nGracias por apoyar a Evoford News.`;
          const transport = nodemailer.createTransport({host, port, secure: port === 465, auth: {user:smtpUser,pass:smtpPassword}, tls:{servername:host}, connectionTimeout:20000, greetingTimeout:20000, socketTimeout:45000});
          try { await transport.sendMail({from:{name:fromName,address:fromEmail},to:recipient,subject,text}); }
          finally { try { transport.close(); } catch { /* ignore */ } }
          const notice = await rest("subscription_email_notifications?on_conflict=stripe_subscription_id", {
            method:"POST", headers:{Prefer:"resolution=merge-duplicates,return=minimal"},
            body:JSON.stringify({stripe_subscription_id:subscriptionId,recipient_email:recipient,language:preferredLanguage,status:"sent",sent_at:new Date().toISOString(),last_error:null})
          });
          if (!notice.ok) throw new Error("Email sent but confirmation status could not be recorded");
        }
      }
    }

    const ledger = await rest("stripe_webhook_events?on_conflict=id", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify({ id: event.id, event_type: type }),
    });
    if (!ledger.ok) throw new Error("Could not record webhook event");
    return json({ received: true, duplicate: alreadyProcessed, replayed: alreadyProcessed });
  } catch (error) {
    console.error("Stripe webhook processing failed:", error);
    return json({ error: "Webhook processing failed; Stripe may retry this event" }, 500);
  }
});
