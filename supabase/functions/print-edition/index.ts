import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Vary": "Origin",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) {
    console.error("Missing Supabase function environment configuration.");
    return json({ error: "Servicio temporalmente no disponible." }, 503);
  }
  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  let payload: Record<string, unknown> = {};
  let uploadedPdf: File | null = null;
  try {
    if ((req.headers.get("content-type") || "").toLowerCase().includes("multipart/form-data")) {
      const form = await req.formData();
      for (const [key, value] of form.entries()) if (key !== "pdf" && typeof value === "string") payload[key] = value;
      const candidate = form.get("pdf");
      if (candidate instanceof File) uploadedPdf = candidate;
    } else payload = await req.json();
  } catch { return json({ error: "Solicitud no válida." }, 400); }
  const action = String(payload.action || "load");

  if (action === "public_list") {
    const { data: editions, error } = await db.from("published_editions")
      .select("id,issue_number,slug,title,edition_type,description,published_at,pdf_path,pdf_path_en,ad_campaign_id")
      .eq("status", "published").order("published_at", { ascending: false }).limit(1000);
    if (error) {
      console.error("Public edition list failed:", error.message);
      return json({ error: "No se pudieron cargar las ediciones publicadas." }, 500);
    }
    const items = [];
    for (const edition of editions || []) {
      let pdfUrlEs: string | null = null;
      let pdfUrlEn: string | null = null;
      if (edition.pdf_path) {
        const { data: signedEs, error: signedEsError } = await db.storage.from("weekly-editions")
          .createSignedUrl(edition.pdf_path, 604800, { download: false });
        if (!signedEsError && signedEs?.signedUrl) pdfUrlEs = signedEs.signedUrl;
        else console.error("Could not sign Spanish edition PDF:", edition.id);
      }
      if (edition.pdf_path_en) {
        const { data: signedEn, error: signedEnError } = await db.storage.from("weekly-editions")
          .createSignedUrl(edition.pdf_path_en, 604800, { download: false });
        if (!signedEnError && signedEn?.signedUrl) pdfUrlEn = signedEn.signedUrl;
        else console.error("Could not sign English edition PDF:", edition.id);
      }
      if (!pdfUrlEs && !pdfUrlEn) continue;
      const { pdf_path: _privatePathEs, pdf_path_en: _privatePathEn, ...publicEdition } = edition;
      const { data: directoryRows, error: directoryError } = await db.from("print_edition_advertiser_slots")
        .select("slot_key,listing:directory_listings(name,category,city)")
        .eq("edition_id", edition.id);
      if (directoryError) console.error("Could not load edition directory:", edition.id);
      const directory = (directoryRows || []).map((row: { slot_key: string; listing?: { name?: string; category?: string; city?: string } | null }) => ({
        slot: row.slot_key, name: row.listing?.name || "", category: row.listing?.category || "", city: row.listing?.city || "",
      })).filter((row: { name: string }) => row.name);
      let advertisement = null;
      if (edition.ad_campaign_id) {
        const { data: ad } = await db.from("published_ad_campaigns")
          .select("campaign_title,creative_url,target_url").eq("id", edition.ad_campaign_id).maybeSingle();
        if (ad && /^https:\/\//i.test(ad.creative_url || "")) {
          advertisement = { title: ad.campaign_title || "", creative_url: ad.creative_url, target_url: ad.target_url || "" };
        }
      }
      const { ad_campaign_id: _adCampaignId, ...editionDetails } = publicEdition;
      items.push({ ...editionDetails, pdf_url: pdfUrlEs, pdf_url_es: pdfUrlEs, pdf_url_en: pdfUrlEn, directory, advertisement });
    }
    return json({ editions: items, signed_url_validity_seconds: 604800 });
  }

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return json({ error: "Inicia sesión para continuar." }, 401);
  const authClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userData, error: authError } = await authClient.auth.getUser(token);
  const user = userData?.user;
  if (authError || !user?.email) return json({ error: "La sesión no es válida. Vuelve a iniciar sesión." }, 401);
  const email = user.email.trim().toLowerCase();
  const adminEmails = ["eepinedacarrasco@gmail.com", "speepineda@gmail.com"];
  const isAdmin = adminEmails.includes(email);

  if (action === "cleanup_old_edition_pdfs") {
    if (!isAdmin) return json({ error: "No tienes permiso para limpiar archivos." }, 403);

    // Keep the exact files referenced by the latest published edition.
    // Never hard-code issue dates or storage filenames here.
    const { data: latest, error: editionError } = await db.from("published_editions")
      .select("id,title,published_at,pdf_path,pdf_path_en")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (editionError || !latest) {
      console.error("Storage cleanup could not identify the latest published edition:", editionError?.message);
      return json({ error: "No se pudo identificar la última edición publicada. No se ha borrado nada." }, 500);
    }
    const paths = [latest.pdf_path, latest.pdf_path_en];
    if (paths.some((path) => typeof path !== "string" || !path.startsWith("published/") || !path.toLowerCase().endsWith(".pdf"))) {
      return json({ error: "La última edición no tiene vinculados correctamente los dos PDF (español e inglés). No se ha borrado nada." }, 409);
    }
    const keep = new Set(paths.map((path) => path.split("/").pop() as string));
    if (keep.size !== 2) return json({ error: "Los dos PDF de la edición vigente no son archivos distintos. No se ha borrado nada." }, 409);

    const bucket = db.storage.from("weekly-editions");
    const listAllPdfs = async () => {
      const all: Array<{ name: string; id: string | null }> = [];
      const pageSize = 1000;
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await bucket.list("published", {
          limit: pageSize, offset, sortBy: { column: "name", order: "asc" },
        });
        if (error) throw error;
        const page = (data || []).filter((item: { name?: string; id?: string | null }) =>
          item.name && item.id && item.name.toLowerCase().endsWith(".pdf")
        ).map((item: { name: string; id: string | null }) => ({ name: item.name, id: item.id }));
        all.push(...page);
        if (!data || data.length < pageSize) break;
      }
      return all;
    };

    let files: Array<{ name: string; id: string | null }>;
    try { files = await listAllPdfs(); }
    catch (error) {
      console.error("Storage cleanup listing failed:", error);
      return json({ error: "No se pudieron enumerar los PDF del almacenamiento. No se ha borrado nada." }, 500);
    }

    const missing = [...keep].filter((name) => !files.some((item) => item.name === name));
    if (missing.length) {
      return json({ error: "No se encuentran los dos PDF vinculados a la edición vigente. No se ha borrado nada.", missing }, 409);
    }

    const pathsToRemove = files
      .filter((item) => !keep.has(item.name))
      .map((item) => `published/${item.name}`);
    let removed = 0;
    for (let i = 0; i < pathsToRemove.length; i += 100) {
      const batch = pathsToRemove.slice(i, i + 100);
      const { data: result, error: removeError } = await bucket.remove(batch);
      if (removeError) {
        console.error("Storage cleanup removal failed:", removeError.message);
        return json({ error: "La limpieza quedó incompleta. Revisa el almacenamiento antes de repetirla.", removed, remaining_candidates: pathsToRemove.length - removed }, 502);
      }
      removed += (result || []).length;
    }

    let remainingPdfs: string[];
    try { remainingPdfs = (await listAllPdfs()).map((item) => item.name); }
    catch (error) {
      console.error("Storage cleanup verification failed:", error);
      return json({ error: "Se procesó la limpieza, pero no se pudo verificar el resultado.", removed }, 502);
    }
    const verified = remainingPdfs.length === 2 && [...keep].every((name) => remainingPdfs.includes(name));
    return json({
      ok: verified, verified, removed, remaining_pdf_count: remainingPdfs.length,
      preserved: remainingPdfs, edition_id: latest.id, edition_title: latest.title,
      published_at: latest.published_at,
    });
  }

  if (action === "replace_published_pdf") {
    if (!isAdmin) return json({ error: "No tienes permiso para reemplazar el PDF publicado." }, 403);
    if (!uploadedPdf || uploadedPdf.size < 8 || uploadedPdf.size > 30 * 1024 * 1024) {
      return json({ error: "Adjunta un PDF válido de hasta 30 MB." }, 400);
    }
    const bytes = new Uint8Array(await uploadedPdf.arrayBuffer());
    if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") return json({ error: "El archivo adjunto no tiene una cabecera PDF válida." }, 400);
    const language = payload.language === "en" ? "en" : "es";
    const pathColumn = language === "en" ? "pdf_path_en" : "pdf_path";
    const { data: edition, error: editionError } = await db.from("published_editions")
      .select("id,title,pdf_path,pdf_path_en,published_at").eq("status", "published")
      .order("published_at", { ascending: false }).limit(1).maybeSingle();
    if (editionError || !edition) return json({ error: "No se encontró una edición publicada para actualizar." }, 404);
    const previousPath = language === "en" ? edition.pdf_path_en : edition.pdf_path;
    const nextPath = `published/revised-${language}-${edition.id}-${Date.now()}.pdf`;
    const { error: uploadError } = await db.storage.from("weekly-editions").upload(nextPath, bytes, { contentType: "application/pdf", upsert: false, cacheControl: "3600" });
    if (uploadError) {
      console.error("Replacement PDF upload failed:", uploadError.message);
      return json({ error: "No se pudo guardar el nuevo PDF en almacenamiento." }, 500);
    }
    const { data: updated, error: updateError } = await db.from("published_editions").update({ [pathColumn]: nextPath }).eq("id", edition.id).select("id,title,pdf_path,pdf_path_en").single();
    if (updateError || !updated) {
      await db.storage.from("weekly-editions").remove([nextPath]);
      console.error("Published edition PDF path update failed:", updateError?.message);
      return json({ error: "El PDF se guardó, pero no se pudo vincular a la edición publicada." }, 500);
    }
    const { data: signed, error: signedError } = await db.storage.from("weekly-editions").createSignedUrl(nextPath, 600, { download: false });
    return json({ ok: true, language, edition: updated, previous_pdf_path: previousPath, pdf_url: signedError ? null : signed?.signedUrl || null });
  }

  if (action === "list_subscriber_languages") {
    if (!isAdmin) return json({ error: "No tienes permiso para consultar las preferencias de lectores." }, 403);
    const [newsletterResult, paidResult, latestEditionResult] = await Promise.all([
      db.from("newsletter_subscribers").select("id,email,language,status").order("created_at", { ascending: false }).limit(1000),
      db.from("reader_subscriptions").select("id,user_id,preferred_language,status,plan_id").order("created_at", { ascending: false }).limit(500),
      db.from("published_editions").select("id,issue_number,title,pdf_path,pdf_path_en").eq("status", "published").order("published_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (newsletterResult.error || paidResult.error || latestEditionResult.error) {
      console.error("Subscriber language list failed:", newsletterResult.error || paidResult.error || latestEditionResult.error);
      return json({ error: "No se pudieron consultar las preferencias de idioma." }, 500);
    }
    const subscribers: Array<Record<string, unknown>> = (newsletterResult.data || []).map((row: { id: string; email: string; language: string; status: string }) => ({
      id: row.id, email: row.email, language: row.language === "en" ? "en" : "es",
      source: "newsletter", source_label: "Boletín", status_label: row.status,
    }));
    for (const row of paidResult.data || []) {
      const { data: account, error: accountError } = await db.auth.admin.getUserById(row.user_id);
      const email = account?.user?.email?.trim().toLowerCase();
      if (accountError || !email) continue;
      subscribers.push({
        id: row.id, user_id: row.user_id, email, language: row.preferred_language === "en" ? "en" : "es",
        source: "reader", source_label: "Suscripción digital", status_label: row.status,
      });
    }
    const latestEdition = latestEditionResult.data || null;
    const editionLanguageStatus = {
      issue_number: latestEdition?.issue_number || null,
      title: latestEdition?.title || null,
      spanish_pdf_available: Boolean(latestEdition?.pdf_path),
      english_pdf_available: Boolean(latestEdition?.pdf_path_en),
    };
    return json({ subscribers, latest_edition: editionLanguageStatus });
  }

  if (action === "update_subscriber_language") {
    if (!isAdmin) return json({ error: "No tienes permiso para cambiar preferencias de lectores." }, 403);
    const source = String(payload.source || "");
    const subscriberId = String(payload.subscriber_id || "");
    const language = payload.language === "en" ? "en" : payload.language === "es" ? "es" : "";
    if (!subscriberId || !language || !["newsletter", "reader"].includes(source)) {
      return json({ error: "Datos de preferencia no válidos." }, 400);
    }
    const table = source === "newsletter" ? "newsletter_subscribers" : "reader_subscriptions";
    const column = source === "newsletter" ? "language" : "preferred_language";
    const { data: updated, error: updateError } = await db.from(table)
      .update({ [column]: language, updated_at: new Date().toISOString() })
      .eq("id", subscriberId).select("id,user_id").maybeSingle();
    if (updateError || !updated) {
      console.error("Subscriber language update failed:", updateError?.message || "row not found");
      return json({ error: "No se pudo guardar el idioma del lector." }, 500);
    }
    let pendingDeliveriesUpdated = 0;
    if (source === "reader" && updated.user_id) {
      const { data: queueRows, error: queueError } = await db.from("edition_delivery_queue")
        .update({ language }).eq("user_id", updated.user_id).eq("status", "pending")
        .select("id");
      if (queueError) {
        console.error("Pending delivery language sync failed:", queueError.message);
        return json({ error: "El idioma se guardó, pero no se pudieron actualizar los envíos pendientes." }, 502);
      }
      pendingDeliveriesUpdated = queueRows?.length || 0;
    }
    return json({ ok: true, language, pending_deliveries_updated: pendingDeliveriesUpdated });
  }


  if (action === "list_review_editions") {
    if (!isAdmin) return json({ error: "No tienes permiso para consultar las ediciones en revisión." }, 403);
    const { data, error } = await db.from("published_editions")
      .select("id,issue_number,title,edition_type,description,created_at,distribution_status,pdf_path,pdf_path_en")
      .eq("status", "draft").eq("distribution_status", "in_review")
      .order("created_at", { ascending: false }).limit(50);
    if (error) return json({ error: "No se pudieron cargar las ediciones en revisión." }, 500);
    const editions = [];
    for (const row of data || []) {
      const es = await db.storage.from("weekly-editions").createSignedUrl(row.pdf_path, 3600, { download: false });
      const en = row.pdf_path_en ? await db.storage.from("weekly-editions").createSignedUrl(row.pdf_path_en, 3600, { download: false }) : null;
      editions.push({ id: row.id, issue_number: row.issue_number, title: row.title, edition_type: row.edition_type,
        description: row.description, created_at: row.created_at,
        preview_pdf_url_es: es.error ? null : es.data?.signedUrl || null,
        preview_pdf_url_en: en?.error ? null : en?.data?.signedUrl || null,
        spanish_pdf_available: !es.error, english_pdf_available: !row.pdf_path_en || !en?.error });
    }
    return json({ editions });
  }

  if (action === "delete_review_edition") {
    if (!isAdmin) return json({ error: "No tienes permiso para eliminar ediciones." }, 403);
    const editionId = String(payload.edition_id || "").trim();
    if (!editionId) return json({ error: "Falta el identificador de la edición." }, 400);
    const { data: edition, error: editionError } = await db.from("published_editions")
      .select("id,pdf_path,pdf_path_en,status,distribution_status")
      .eq("id", editionId).eq("status", "draft").eq("distribution_status", "in_review").maybeSingle();
    if (editionError || !edition) return json({ error: "La edición ya no está pendiente de aprobación o no existe." }, 409);
    const { error: deleteError } = await db.from("published_editions").delete()
      .eq("id", editionId).eq("status", "draft").eq("distribution_status", "in_review");
    if (deleteError) return json({ error: "No se pudo eliminar la edición pendiente." }, 500);
    const paths = [edition.pdf_path, edition.pdf_path_en].filter((path): path is string => !!path);
    if (paths.length) {
      const { error: storageError } = await db.storage.from("weekly-editions").remove(paths);
      if (storageError) console.error("Review edition PDF cleanup failed:", storageError.message);
    }
    return json({ ok: true, deleted: editionId });
  }

  if (action === "approve_review_edition") {
    if (!isAdmin) return json({ error: "No tienes permiso para aprobar ediciones." }, 403);
    const editionId = String(payload.edition_id || "").trim();
    if (!editionId) return json({ error: "Falta el identificador de la edición." }, 400);
    const { data: edition, error: editionError } = await db.from("published_editions")
      .select("id,issue_number,title,pdf_path,pdf_path_en,status,distribution_status,distribution_approved_at")
      .eq("id", editionId).eq("status", "draft").eq("distribution_status", "in_review").maybeSingle();
    if (editionError || !edition) return json({ error: "La edición ya no está pendiente de aprobación o no existe." }, 409);
    const checkFile = async (path: string | null) => {
      if (!path) return false;
      const result = await db.storage.from("weekly-editions").list("published", { search: path.split("/").pop(), limit: 10 });
      return !result.error && (result.data || []).some((item: { name?: string }) => item.name === path.split("/").pop());
    };
    if (!(await checkFile(edition.pdf_path)) || (edition.pdf_path_en && !(await checkFile(edition.pdf_path_en)))) {
      return json({ error: "No se encuentran los PDF originales de esta edición. No se ha publicado ni distribuido." }, 409);
    }
    const { count: englishSubscribers, error: languageError } = await db.from("reader_subscriptions")
      .select("id", { count: "exact", head: true }).in("status", ["active", "trialing"]).eq("preferred_language", "en");
    if (languageError) return json({ error: "No se pudo comprobar el idioma de los suscriptores." }, 500);
    if ((englishSubscribers || 0) > 0 && !edition.pdf_path_en) {
      return json({ error: "Hay lectores en inglés. La edición necesita su PDF inglés antes de aprobarse." }, 409);
    }
    const now = new Date().toISOString();
    const { data: approved, error: approveError } = await db.from("published_editions").update({
      status: "published", published_at: now, distribution_status: "distributing",
      distribution_approved_at: now, distribution_approved_by: user.id,
    }).eq("id", edition.id).eq("status", "draft").eq("distribution_status", "in_review")
      .select("id,issue_number,title,pdf_path,pdf_path_en,published_at,distribution_status").maybeSingle();
    if (approveError || !approved) return json({ error: "No se pudo aprobar la edición. No se ha iniciado la distribución." }, 500);
    const { data: subscribers, error: subscribersError } = await db.from("reader_subscriptions")
      .select("user_id,preferred_language").in("status", ["active", "trialing"]);
    if (subscribersError) return json({ ok: true, edition: approved, distribution: { status: "needs_attention", warning: "Edición aprobada, pero no se pudo preparar la cola de distribución." } });
    const recipients = [];
    for (const subscription of subscribers || []) {
      const language = subscription.preferred_language === "en" ? "en" : "es";
      if (language === "en" && !approved.pdf_path_en) continue;
      const { data: account, error: accountError } = await db.auth.admin.getUserById(subscription.user_id);
      const recipientEmail = account?.user?.email?.trim().toLowerCase();
      if (!accountError && recipientEmail) recipients.push({ edition_id: approved.id, user_id: subscription.user_id,
        recipient_email: recipientEmail, language, status: "pending", auto_send: true });
    }
    if (recipients.length) {
      const { error: queueError } = await db.from("edition_delivery_queue")
        .upsert(recipients, { onConflict: "edition_id,user_id", ignoreDuplicates: true });
      if (queueError) return json({ ok: true, edition: approved, distribution: { status: "needs_attention", warning: "Edición aprobada, pero falló la creación de la cola de envíos." } });
    }
    const { count } = await db.from("edition_delivery_queue").select("id", { count: "exact", head: true }).eq("edition_id", approved.id);
    return json({ ok: true, edition: approved, distribution: { status: "distributing", queued: count || 0, automatic_sending_enabled: true } });
  }

  if (action === "publish_edition") {
    if (!isAdmin) return json({ error: "No tienes permiso para publicar ediciones." }, 403);
    const title = String(payload.title || "").trim().slice(0, 180);
    const issueNumber = String(payload.issue_number || "").trim().slice(0, 40);
    const slug = String(payload.slug || "").trim().toLowerCase().slice(0, 120);
    const description = String(payload.description || "").trim().slice(0, 1000);
    const editionType = payload.edition_type === "special" ? "special" : "weekly";
    const pdfPath = String(payload.pdf_path || "");
    const pdfPathEn = String(payload.pdf_path_en || "");
    if (!title || !issueNumber || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return json({ error: "Completa el título, número y dirección de la edición." }, 400);
    }
    if (!/^published\/[a-z0-9-]+\.pdf$/.test(pdfPath) || (pdfPathEn && !/^published\/[a-z0-9-]+\.pdf$/.test(pdfPathEn))) {
      return json({ error: "La ruta del PDF no es válida." }, 400);
    }
    const rawDirectoryIds = Array.isArray(payload.directory_listing_ids)
      ? payload.directory_listing_ids.map((value) => String(value || ""))
      : [];
    const directoryIds = rawDirectoryIds.filter(Boolean);
    if (rawDirectoryIds.length > 3 || new Set(directoryIds).size !== directoryIds.length) {
      return json({ error: "Selecciona un máximo de tres entidades diferentes para el directorio." }, 400);
    }
    if (directoryIds.length) {
      const { data: validListings, error: listingError } = await db.from("directory_listings")
        .select("id").in("id", directoryIds).eq("status", "published");
      if (listingError || (validListings || []).length !== directoryIds.length) {
        return json({ error: "Una de las entidades seleccionadas ya no está publicada. Actualiza el directorio." }, 400);
      }
    }
    const adCampaignId = String(payload.ad_campaign_id || "").trim() || null;
    if (adCampaignId) {
      const { data: selectedAd, error: adError } = await db.from("published_ad_campaigns")
        .select("id,creative_url,placement").eq("id", adCampaignId).maybeSingle();
      // The editor can place an already-published campaign in the newspaper even
      // when its original site placement is banner/sidebar. Validate the campaign
      // and HTTPS creative, not its unrelated website placement label.
      if (adError || !selectedAd || !/^https:\/\//i.test(selectedAd.creative_url || "")) {
        console.error("Selected print advertisement validation failed:", adError?.message || "campaign unavailable");
        return json({ error: "El anuncio seleccionado no está disponible o no tiene una creatividad HTTPS válida. Actualiza el directorio publicitario." }, 400);
      }
    }
    const { data: file, error: fileError } = await db.storage.from("weekly-editions").list("published", {
      search: pdfPath.split("/").pop(),
      limit: 10,
    });
    if (fileError || !(file || []).some((item: { name?: string }) => item.name === pdfPath.split("/").pop())) {
      return json({ error: "No se ha encontrado el PDF español cargado. Vuelve a intentarlo." }, 400);
    }
    if (pdfPathEn) {
      const { data: englishFiles, error: englishFileError } = await db.storage.from("weekly-editions").list("published", {
        search: pdfPathEn.split("/").pop(), limit: 10,
      });
      if (englishFileError || !(englishFiles || []).some((item: { name?: string }) => item.name === pdfPathEn.split("/").pop())) {
        return json({ error: "No se ha encontrado el PDF inglés cargado. Vuelve a generarlo antes de publicar." }, 400);
      }
    }
    const { count: englishSubscribers, error: englishSubscribersError } = await db.from("reader_subscriptions")
      .select("id", { count: "exact", head: true }).in("status", ["active", "trialing"]).eq("preferred_language", "en");
    if (englishSubscribersError) return json({ error: "No se pudo verificar el idioma de los suscriptores." }, 500);
    if ((englishSubscribers || 0) > 0 && !pdfPathEn) {
      return json({ error: "Hay suscriptores que han elegido English. Genera y carga el PDF inglés antes de publicar; no se enviará una versión en español como sustituto." }, 409);
    }
    const distributionMode = payload.distribution_mode === "deploy" ? "deploy" : "review";
    const now = new Date().toISOString();
    const { data, error } = await db.from("published_editions").insert({
      issue_number: issueNumber, slug, title, edition_type: editionType,
      description: description || null, pdf_path: pdfPath, pdf_path_en: pdfPathEn || null, ad_campaign_id: adCampaignId,
      status: distributionMode === "deploy" ? "published" : "draft",
      published_at: distributionMode === "deploy" ? now : null,
      distribution_status: distributionMode === "deploy" ? "distributing" : "in_review",
      distribution_approved_at: distributionMode === "deploy" ? now : null,
      distribution_approved_by: distributionMode === "deploy" ? user.id : null,
      created_by: user.id,
    }).select("id,issue_number,slug,title,edition_type,published_at,distribution_status").single();
    if (error) {
      console.error("Weekly edition publication failed.", error);
      if (error.code === "23505") return json({ error: "Ya existe una edición con ese número o dirección." }, 409);
      return json({ error: "No se pudo registrar la publicación." }, 500);
    }
    // Store the exact directory selection against this newly published edition.
    let directoryWarning: string | null = null;
    if (directoryIds.length) {
      const slotKeys = ["advertising", "businesses", "institutions"];
      const rows = rawDirectoryIds.map((listingId, index) => ({ listingId, index }))
        .filter((entry) => entry.listingId)
        .map((entry) => ({
          edition_id: data.id, slot_key: slotKeys[entry.index], listing_id: entry.listingId,
          selected_by: user.id, updated_at: new Date().toISOString(),
        }));
      const { error: directoryError } = await db.from("print_edition_advertiser_slots").insert(rows);
      if (directoryError) {
        console.error("Could not save edition directory selection:", directoryError.message);
        directoryWarning = "La edición se publicó, pero no se pudo guardar el historial de entidades seleccionadas.";
      }
    }

    // Review drafts stay private and never enter the delivery queue.
    // Keep response fields in the enclosing scope so review mode can return safely.
    let queuedRecipients = 0;
    let queueWarning: string | null = directoryWarning;
    if (distributionMode === "deploy") {
    const { data: subscribers, error: subscribersError } = await db
      .from("reader_subscriptions")
      .select("user_id,preferred_language")
      .in("status", ["active", "trialing"]);
    if (subscribersError) {
      console.error("Could not load active subscribers:", subscribersError.message);
      queueWarning = "La edición se publicó, pero no se pudo preparar la lista de suscriptores.";
    } else {
      const recipients: Array<Record<string, unknown>> = [];
      for (const subscription of subscribers || []) {
        const { data: account, error: accountError } = await db.auth.admin.getUserById(subscription.user_id);
        const recipientEmail = account?.user?.email?.trim().toLowerCase();
        if (accountError || !recipientEmail) {
          console.error("Skipping subscriber without account email:", subscription.user_id);
          continue;
        }
        recipients.push({
          edition_id: data.id,
          user_id: subscription.user_id,
          recipient_email: recipientEmail,
          language: subscription.preferred_language === "en" ? "en" : "es",
          status: "pending",
        });
      }
      if (recipients.length) {
        const { data: queued, error: queueError } = await db
          .from("edition_delivery_queue")
          .upsert(recipients, { onConflict: "edition_id,user_id", ignoreDuplicates: true })
          .select("id");
        if (queueError) {
          console.error("Could not create subscriber delivery queue:", queueError.message);
          queueWarning = "La edición se publicó, pero no se pudo crear la cola de distribución.";
        } else {
          const { count: actualQueuedCount, error: countError } = await db
            .from("edition_delivery_queue")
            .select("id", { count: "exact", head: true })
            .eq("edition_id", data.id);
          if (countError) {
            console.error("Could not verify subscriber delivery queue count:", countError.message);
            queueWarning = "La edición se publicó, pero no se pudo verificar el número de envíos preparados.";
          } else {
            queuedRecipients = actualQueuedCount ?? 0;
          }
        }
      }
    }
    }
    const previewEs = await db.storage.from("weekly-editions").createSignedUrl(pdfPath, 3600, { download: false });
    const previewEn = pdfPathEn ? await db.storage.from("weekly-editions").createSignedUrl(pdfPathEn, 3600, { download: false }) : null;
    return json({
      ok: true,
      edition: data,
      distribution: {
        mode: distributionMode,
        queued: queuedRecipients,
        status: distributionMode === "review" ? "in_review" : (queueWarning ? "needs_attention" : "distributing"),
        automatic_sending_enabled: distributionMode === "deploy",
        preview_pdf_url_es: previewEs.error ? null : previewEs.data?.signedUrl || null,
        preview_pdf_url_en: previewEn?.error ? null : previewEn?.data?.signedUrl || null,
        warning: queueWarning,
      },
    });
  }

  if (action === "load") {
    if (!isAdmin) return json({ error: "La edición impresa está reservada al administrador." }, 403);

    const [articlesResult, adsResult] = await Promise.all([
      db.from("articles")
        .select("title,title_en,title_es,slug,category,author,summary,summary_en,summary_es,image_url,created_at,updated_at,country,content,content_es,content_en")
        .eq("status", "published").order("updated_at", { ascending: false }).limit(40),
      db.from("published_ad_campaigns")
        .select("id,campaign_title,placement,creative_url,target_url").eq("placement", "print"),
    ]);
    if (articlesResult.error || adsResult.error) {
      console.error("Print edition data query failed.", articlesResult.error || adsResult.error);
      return json({ error: "No se pudo preparar la edición." }, 500);
    }
    return json({
      articles: articlesResult.data || [],
      printAd: (adsResult.data || []).find((item: { creative_url?: string }) => /^https:\/\//i.test(item.creative_url || "")) || null,
    });
  }

  if (!isAdmin) return json({ error: "No tienes permiso para administrar accesos." }, 403);

  if (action === "list_access") {
    const { data, error } = await db.from("print_edition_access").select("email,approved,created_at,updated_at").order("email");
    if (error) return json({ error: "No se pudo cargar la lista de accesos." }, 500);
    return json({ access: data || [] });
  }

  if (action === "add_access") {
    const target = String(payload.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target) || target.length > 254) {
      return json({ error: "Introduce un correo electrónico válido." }, 400);
    }
    const { error } = await db.from("print_edition_access").upsert({ email: target, approved: true, updated_at: new Date().toISOString() }, { onConflict: "email" });
    if (error) return json({ error: "No se pudo aprobar el correo." }, 500);
    return json({ ok: true });
  }

  if (action === "delete_access") {
    const target = String(payload.email || "").trim().toLowerCase();
    if (!target || adminEmails.includes(target)) return json({ error: "No se puede eliminar el correo de un administrador." }, 400);
    const { error } = await db.from("print_edition_access").delete().eq("email", target);
    if (error) return json({ error: "No se pudo eliminar el correo autorizado." }, 500);
    return json({ ok: true });
  }

  return json({ error: "Acción desconocida." }, 400);
});
