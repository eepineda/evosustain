import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";

const allowedOrigins = new Set(["https://evoford.com", "https://www.evoford.com"]);
const adminEmails = new Set(["eepinedacarrasco@gmail.com", "speepineda@gmail.com"]);
const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "https://evoford.com",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-edition-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const reply = (body: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405, origin);

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const host = Deno.env.get("SMTP_HOST");
  const port = Number(Deno.env.get("SMTP_PORT") || "587");
  const smtpUser = Deno.env.get("SMTP_USER");
  const smtpPassword = Deno.env.get("SMTP_PASSWORD");
  const fromEmail = Deno.env.get("SMTP_FROM_EMAIL");
  const fromName = Deno.env.get("SMTP_FROM_NAME") || "Evoford News";

  const missing = [
    ["SUPABASE_URL", supabaseUrl], ["SUPABASE_ANON_KEY", anonKey],
    ["SUPABASE_SERVICE_ROLE_KEY", serviceKey], ["SMTP_HOST", host],
    ["SMTP_USER", smtpUser], ["SMTP_PASSWORD", smtpPassword],
    ["SMTP_FROM_EMAIL", fromEmail],
  ].filter(([, value]) => !value).map(([key]) => key);
  if (missing.length) return reply({ error: "Faltan secretos de configuración.", missing }, 503, origin);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return reply({ error: "SMTP_PORT no es válido." }, 503, origin);

  const db = createClient(supabaseUrl!, serviceKey!, { auth: { persistSession: false, autoRefreshToken: false } });
  let cronAuthorized = false;
  const cronHeader = req.headers.get("x-edition-cron-secret") || "";
  if (cronHeader) {
    const { data: storedCronSecret, error: cronSecretError } = await db.rpc("get_edition_delivery_cron_secret");
    cronAuthorized = !cronSecretError && typeof storedCronSecret === "string" && storedCronSecret.length >= 32 && cronHeader === storedCronSecret;
  }
  if (!cronAuthorized) {
    if (!token) return reply({ error: "Inicia sesión para continuar." }, 401, origin);
    const authClient = createClient(supabaseUrl!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    const user = authData?.user;
    if (authError || !user?.email) return reply({ error: "La sesión no es válida." }, 401, origin);
    if (!adminEmails.has(user.email.trim().toLowerCase())) return reply({ error: "No tienes permiso para enviar ediciones." }, 403, origin);
  }

  let payload: Record<string, unknown> = {};
  let uploadedPdfBytes: Uint8Array | null = null;
  try {
    const contentType = req.headers.get("content-type") || "";
    if (contentType.toLowerCase().includes("multipart/form-data")) {
      const form = await req.formData();
      payload.action = String(form.get("action") || "");
      payload.filename = String(form.get("filename") || "");
      payload.edition_title = String(form.get("edition_title") || "");
      const pdfFile = form.get("pdf");
      if (pdfFile instanceof File) uploadedPdfBytes = new Uint8Array(await pdfFile.arrayBuffer());
    } else {
      payload = await req.json();
    }
  } catch {
    return reply({ error: "Solicitud no válida o archivo PDF ilegible." }, 400, origin);
  }

  if (cronAuthorized && payload.action !== "process_one") return reply({ error: "La tarea automática solo puede procesar la cola de distribución." }, 403, origin);

  // Send a freshly generated review PDF from the editorial workspace; never reads editions or touches subscriber queues.
  if (payload.action === "send_test_generated") {
    const encoded = String(payload.pdf_base64 || "");
    const filename = String(payload.filename || "Evoford-News-Revision.pdf").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 140);
    const editionTitle = String(payload.edition_title || "Evoford News").slice(0, 180);
    let bytes: Uint8Array;
    if (uploadedPdfBytes) {
      bytes = uploadedPdfBytes;
    } else {
      if (!encoded || encoded.length > 24_000_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return reply({ error: "El archivo PDF está vacío o supera el tamaño permitido para el correo de prueba." }, 400, origin);
      try { bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0)); } catch { return reply({ error: "No se pudo interpretar el PDF generado." }, 400, origin); }
    }
    if (bytes.length > 18_000_000) return reply({ error: "El PDF supera el límite de 18 MB para el correo de prueba." }, 413, origin);
    if (bytes.length < 8 || new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") return reply({ error: "El archivo generado no tiene un encabezado PDF válido." }, 400, origin);
    const TEST_RECIPIENT = "eepinedacarrasco@gmail.com";
    const englishTest = payload.language === "en" || /-EN-/i.test(filename);
    const mail = {
      from: { name: fromName, address: fromEmail }, to: TEST_RECIPIENT,
      subject: englishTest ? "REVIEW TEST · EVOFORD NEWS · " + filename : "PRUEBA DE REVISIÓN · EVOFORD NEWS · " + filename,
      text: englishTest
        ? "Attached is the English review PDF generated in Publication and Export.\\n\\nEdition: " + editionTitle + "\\nFile: " + filename + "\\n\\nThis English PDF is saved in the reader account for review. No mass distribution has been started."
        : "Adjuntamos el PDF de revisión en español generado desde Publicación y exportación.\\n\\nEdición: " + editionTitle + "\\nArchivo: " + filename + "\\n\\nEste PDF está guardado en la cuenta de lectores para su revisión. No se ha iniciado una distribución general.",
      attachments: [{ filename, content: bytes, contentType: "application/pdf" }],
    };
    let info: unknown = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      const transport = nodemailer.createTransport({
        host, port, secure: port === 465, auth: { user: smtpUser, pass: smtpPassword },
        tls: { servername: host }, connectionTimeout: 20000, greetingTimeout: 30000, socketTimeout: 60000,
      });
      try {
        info = await transport.sendMail(mail);
        break;
      } catch (error) {
        const smtpError = error as { responseCode?: number; code?: string; message?: string };
        const transient421 = smtpError.responseCode === 421 || /421.*(try again|temporar|service)|temporarily unavailable/i.test(smtpError.message || "");
        console.error("Test SMTP attempt failed:", { attempt, code: smtpError.code || null, responseCode: smtpError.responseCode || null, message: (smtpError.message || "").slice(0, 240) });
        if (!transient421 || attempt === 3) {
          if (transient421) return reply({ error: "Gmail rechazó temporalmente la conexión SMTP (421). No se confirmó el envío; inténtalo de nuevo más tarde." }, 502, origin);
          throw error;
        }
        await new Promise(resolve => setTimeout(resolve, attempt * 1800));
      } finally {
        try { transport.close(); } catch { /* ignore close errors */ }
      }
    }
    return reply({ ok: true, test: true, sent: true, recipient: TEST_RECIPIENT, edition_title: editionTitle, filename, attachment_bytes: bytes.byteLength, subscription_required: false, queue_modified: false }, 200, origin);
  }
  // Download the exact published PDF for editorial review; never sends email or touches the queue.
  if (payload.action === "download_test_pdf") {
    const editionId = String(payload.edition_id || "").trim();
    let editionQuery = db.from("published_editions")
      .select("id,issue_number,title,pdf_path,status")
      .eq("status", "published");
    if (editionId) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(editionId)) {
        return reply({ error: "La edición seleccionada no es válida." }, 400, origin);
      }
      editionQuery = editionQuery.eq("id", editionId);
    } else {
      editionQuery = editionQuery.order("published_at", { ascending: false }).limit(1);
    }
    const { data: edition, error: editionError } = await editionQuery.maybeSingle();
    if (editionError || !edition) return reply({ error: "No se encontró la edición publicada." }, 404, origin);
    const { data: pdf, error: downloadError } = await db.storage.from("weekly-editions").download(edition.pdf_path);
    if (downloadError || !pdf) {
      console.error("Editorial PDF download failed:", downloadError?.message);
      return reply({ error: "No se pudo descargar el PDF de la edición." }, 502, origin);
    }
    const safeIssue = String(edition.issue_number || "edicion").replace(/[^a-zA-Z0-9_-]/g, "_");
    const bytes = new Uint8Array(await pdf.arrayBuffer());
    return new Response(bytes, {
      status: 200,
      headers: {
        ...cors(origin),
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="Evoford-News-PRUEBA-${safeIssue}.pdf"`,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "no-store",
        "X-Edition-Issue": String(edition.issue_number || ""),
        "X-Edition-Title": encodeURIComponent(String(edition.title || "")),
      },
    });
  }

  // One-off editorial test: fixed recipient, no subscription lookup and no queue claim.
  if (payload.action === "send_test") {
    const TEST_RECIPIENT = "eepinedacarrasco@gmail.com";
    const editionId = String(payload.edition_id || "").trim();
    let editionQuery = db.from("published_editions")
      .select("id,issue_number,title,pdf_path,status")
      .eq("status", "published");
    if (editionId) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(editionId)) {
        return reply({ error: "La edición seleccionada no es válida." }, 400, origin);
      }
      editionQuery = editionQuery.eq("id", editionId);
    } else {
      editionQuery = editionQuery.order("published_at", { ascending: false }).limit(1);
    }
    const { data: edition, error: editionError } = await editionQuery.maybeSingle();
    if (editionError || !edition) return reply({ error: "No se encontró la edición publicada." }, 404, origin);
    const { data: pdf, error: downloadError } = await db.storage.from("weekly-editions").download(edition.pdf_path);
    if (downloadError || !pdf) {
      console.error("Test edition PDF download failed:", downloadError?.message);
      return reply({ error: "No se pudo descargar el PDF privado de la edición." }, 502, origin);
    }
    const bytes = new Uint8Array(await pdf.arrayBuffer());
    const safeIssue = String(edition.issue_number || "edicion").replace(/[^a-zA-Z0-9_-]/g, "_");
    const transport = nodemailer.createTransport({
      host, port, secure: port === 465,
      auth: { user: smtpUser, pass: smtpPassword },
      tls: { servername: host },
      connectionTimeout: 20000, greetingTimeout: 20000, socketTimeout: 45000,
    });
    await transport.sendMail({
      from: { name: fromName, address: fromEmail },
      to: TEST_RECIPIENT,
      subject: `PRUEBA · EVOFORD NEWS · Edición ${edition.issue_number}`,
      text: `Esta es una prueba de distribución editorial de EVOFORD NEWS.\\n\\nAdjuntamos la edición: ${edition.title} (número ${edition.issue_number}).\\n\\nEste envío se ha realizado únicamente a la dirección de prueba autorizada.`,
      attachments: [{
        filename: `Evoford-News-PRUEBA-${safeIssue}.pdf`,
        content: bytes,
        contentType: "application/pdf",
      }],
    });
    return reply({
      ok: true,
      test: true,
      sent: true,
      recipient: TEST_RECIPIENT,
      issue_number: edition.issue_number,
      edition_title: edition.title,
      attachment_bytes: bytes.byteLength,
      subscription_required: false,
      queue_modified: false,
    }, 200, origin);
  }


  // Admin-only, one-reader delivery of the latest published edition.
  if (payload.action === "send_latest_to_subscriber") {
    const userId = String(payload.user_id || "").trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
      return reply({ error: "El suscriptor seleccionado no es válido." }, 400, origin);
    }
    const { data: subscription, error: subscriptionError } = await db.from("reader_subscriptions")
      .select("id,user_id,preferred_language,status")
      .eq("user_id", userId).eq("status", "active")
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (subscriptionError || !subscription) return reply({ error: "No se encontró una suscripción activa para este lector." }, 404, origin);
    const { data: account, error: accountError } = await db.auth.admin.getUserById(userId);
    const recipient = account?.user?.email?.trim().toLowerCase();
    if (accountError || !recipient) return reply({ error: "La cuenta no tiene un correo válido." }, 404, origin);
    const language = subscription.preferred_language === "en" ? "en" : "es";
    const { data: edition, error: editionError } = await db.from("published_editions")
      .select("id,issue_number,title,pdf_path,pdf_path_en,published_at")
      .eq("status", "published").order("published_at", { ascending: false }).limit(1).maybeSingle();
    if (editionError || !edition) return reply({ error: "No hay una edición publicada para entregar." }, 404, origin);
    const pdfPath = language === "en" ? edition.pdf_path_en : edition.pdf_path;
    if (!pdfPath) return reply({ error: language === "en" ? "La edición más reciente todavía no tiene PDF en inglés. No se ha enviado otro idioma." : "La edición más reciente no tiene PDF en español." }, 409, origin);
    const { data: previous, error: previousError } = await db.from("edition_delivery_queue")
      .select("id,status,attempts")
      .eq("edition_id", edition.id).eq("user_id", userId).maybeSingle();
    if (previousError) return reply({ error: "No se pudo comprobar el historial de entregas." }, 500, origin);
    if (previous?.status === "sent") return reply({ error: "Esta edición ya fue enviada a este suscriptor.", already_sent: true }, 409, origin);
    if (previous?.status === "sending") return reply({ error: "Este envío ya está en curso. Espera antes de volver a intentarlo." }, 409, origin);
    let queueId = previous?.id;
    if (previous) {
      const { data: claimed, error: claimError } = await db.from("edition_delivery_queue")
        .update({ status: "sending", attempts: (previous.attempts || 0) + 1, last_error: null })
        .eq("id", previous.id).in("status", ["pending", "failed"]).select("id").maybeSingle();
      if (claimError || !claimed) return reply({ error: "No se pudo reservar el envío individual. Actualiza el estado e inténtalo de nuevo." }, 409, origin);
    } else {
      const { data: inserted, error: insertError } = await db.from("edition_delivery_queue")
        .insert({ edition_id: edition.id, user_id: userId, recipient_email: recipient, language, status: "sending", attempts: 1 })
        .select("id").single();
      if (insertError || !inserted) return reply({ error: "No se pudo registrar el envío individual. Puede que ya exista una entrega para esta edición." }, 409, origin);
      queueId = inserted.id;
    }
    try {
      const { data: pdf, error: downloadError } = await db.storage.from("weekly-editions").download(pdfPath);
      if (downloadError || !pdf) throw new Error("No se pudo descargar el PDF privado de la edición.");
      const bytes = new Uint8Array(await pdf.arrayBuffer());
      if (bytes.length < 8 || new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") throw new Error("El archivo de la edición no es un PDF válido.");
      const safeIssue = String(edition.issue_number || "edicion").replace(/[^a-zA-Z0-9_-]/g, "_");
      const english = language === "en";
      const subject = english ? `Your Weekly Edition – Issue ${edition.issue_number}` : `Tu Edición Semanal – Número ${edition.issue_number}`;
      const text = english
        ? `Hello,\n\nAttached is ${edition.title}, issue ${edition.issue_number}, from Evoford News.\n\nYou can also access your editions from your subscriber account at https://evoford.com/news/premium.html#reader-account\n\nThank you for supporting independent journalism.\nEvoford News`
        : `Hola,\n\nAdjuntamos ${edition.title}, número ${edition.issue_number}, de Evoford News.\n\nTambién puedes acceder a tus ediciones desde tu cuenta de suscriptor en https://evoford.com/news/premium.html#reader-account\n\nGracias por apoyar el periodismo independiente.\nEvoford News`;
      const transport = nodemailer.createTransport({
        host, port, secure: port === 465, auth: { user: smtpUser, pass: smtpPassword },
        tls: { servername: host }, connectionTimeout: 20000, greetingTimeout: 20000, socketTimeout: 45000,
      });
      try {
        await transport.sendMail({
          from: { name: fromName, address: fromEmail }, to: recipient, subject, text,
          attachments: [{ filename: `Evoford-News-${safeIssue}.pdf`, content: bytes, contentType: "application/pdf" }],
        });
      } finally { try { transport.close(); } catch { /* ignore close errors */ } }
      const { error: sentUpdateError } = await db.from("edition_delivery_queue")
        .update({ status: "sent", sent_at: new Date().toISOString(), last_error: null })
        .eq("id", queueId).eq("status", "sending");
      if (sentUpdateError) return reply({ ok: false, sent: true, warning: "El correo fue aceptado por SMTP, pero no se pudo actualizar el historial. No repitas el envío." }, 500, origin);
      return reply({ ok: true, sent: true, recipient, language, issue_number: edition.issue_number, edition_title: edition.title }, 200, origin);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Error de envío desconocido.";
      await db.from("edition_delivery_queue").update({ status: "failed", last_error: message.slice(0, 500) }).eq("id", queueId).eq("status", "sending");
      console.error("Individual subscriber edition delivery failed:", message);
      return reply({ error: "No se pudo enviar la edición: " + message.slice(0, 240) }, 502, origin);
    }
  }

  if (payload.action !== "process_one") return reply({ error: "Acción desconocida." }, 400, origin);

  const { data: jobs, error: claimError } = await db.rpc("claim_next_edition_delivery");
  if (claimError) {
    console.error("Could not claim delivery job:", claimError.message);
    return reply({ error: "No se pudo tomar un envío de la cola." }, 500, origin);
  }
  const job = Array.isArray(jobs) ? jobs[0] : null;
  if (!job) return reply({ ok: true, processed: false, message: "No hay envíos pendientes." }, 200, origin);

  try {
    const { data: edition, error: editionError } = await db.from("published_editions")
      .select("pdf_path,pdf_path_en")
      .eq("id", job.edition_id)
      .maybeSingle();
    if (editionError || !edition) throw new Error("No se encontró la edición para preparar el PDF del idioma solicitado.");
    const requestedLanguage = job.language === "en" ? "en" : "es";
    const selectedPdfPath = requestedLanguage === "en" ? edition.pdf_path_en : edition.pdf_path;
    if (!selectedPdfPath) {
      throw new Error(requestedLanguage === "en"
        ? "English PDF is not available for this edition. Delivery was stopped; Spanish was not substituted."
        : "Spanish PDF is not available for this edition.");
    }
    const { data: pdf, error: downloadError } = await db.storage.from("weekly-editions").download(selectedPdfPath);
    if (downloadError || !pdf) throw new Error("No se pudo descargar el PDF privado de la edición.");
    const bytes = new Uint8Array(await pdf.arrayBuffer());
    const safeIssue = String(job.issue_number || "edicion").replace(/[^a-zA-Z0-9_-]/g, "_");
    const transport = nodemailer.createTransport({
      host, port, secure: port === 465,
      auth: { user: smtpUser, pass: smtpPassword },
      tls: { servername: host },
      connectionTimeout: 20000, greetingTimeout: 20000, socketTimeout: 45000,
    });
    const english = job.language === "en";
    const subject = english ? `Your Weekly Edition – Issue ${job.issue_number}` : `Tu Edición Semanal – Número ${job.issue_number}`;
    const text = english
      ? `Hello,\n\nAttached is ${job.edition_title}, issue ${job.issue_number}, from Evoford News.\n\nYou can also access your editions from your subscriber account at https://evoford.com/news/premium.html#reader-account\n\nThank you for supporting independent journalism.\nEvoford News`
      : `Hola,\n\nAdjuntamos ${job.edition_title}, número ${job.issue_number}, de Evoford News.\n\nTambién puedes acceder a tus ediciones desde tu cuenta de suscriptor en https://evoford.com/news/premium.html#reader-account\n\nGracias por apoyar el periodismo independiente.\nEvoford News`;
    await transport.sendMail({
      from: { name: fromName, address: fromEmail },
      to: job.recipient_email,
      subject,
      text,
      attachments: [{ filename: `Evoford-News-${safeIssue}.pdf`, content: bytes, contentType: "application/pdf" }],
    });
    const { error: updateError } = await db.from("edition_delivery_queue")
      .update({ status: "sent", sent_at: new Date().toISOString(), last_error: null })
      .eq("id", job.queue_id).eq("status", "sending");
    if (updateError) {
      console.error("Email sent but queue status update failed:", updateError.message);
      return reply({ ok: false, sent: true, warning: "El correo se envió, pero no se pudo actualizar el estado de la cola. No repitas este envío manualmente." }, 500, origin);
    }
    return reply({ ok: true, processed: true, status: "sent", recipient: job.recipient_email, issue_number: job.issue_number, attempt: job.attempt_number }, 200, origin);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error de envío desconocido.";
    const safeMessage = message.slice(0, 500);
    const { error: updateError } = await db.from("edition_delivery_queue")
      .update({ status: "failed", last_error: safeMessage })
      .eq("id", job.queue_id).eq("status", "sending");
    if (updateError) console.error("Failed to record delivery error:", updateError.message);
    console.error("Edition delivery failed:", safeMessage);
    return reply({ ok: false, processed: true, status: "failed", attempt: job.attempt_number, error: "No se pudo enviar el correo. El envío quedó registrado para reintento." }, 502, origin);
  }
});
