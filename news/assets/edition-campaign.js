(() => {
  "use strict";
  const URL = "https://poywsdigujbarvnzbfnz.supabase.co";
  const KEY = "sb_publishable_1t7gv1Y9-6HHwMqW5E343A_51GH_L7f";
  const client = window.supabase.createClient(URL, KEY);
  const $ = (id) => document.getElementById(id);
  const panel = $("editionCampaignPanel");
  const open = $("campaignBtn");
  if (!panel || !open) return;
  let campaignId = null;
  let savedImage = null;
  let previewPages = null;
  let selectedPages = new Set();
  let currentCampaignStatus = null;
  let instagramAlreadyFailedAfterFacebook = false;
  let publishedEditions = [];
  let selectedPublishedEdition = null;

  let currentLanguage = document.documentElement.lang === "en" ? "en" : "es";
  const defaultTitle = { es: "Nueva edición de EVOFORD NEWS", en: "New EVOFORD NEWS edition" };
  const defaultCaption = {
    es: "📰 Ya está disponible la nueva edición de EVOFORD NEWS. Información, opinión y análisis para entender la actualidad. Lee, comenta y comparte.\n\n#EvofordNews #RepublicaDominicana #DominicanosEnElExterior #NoticiasRD #Actualidad #ComunidadDominicana #ReinoUnido #Espana",
    en: "📰 The new edition of EVOFORD NEWS is now available. News, opinion and analysis to understand current affairs. Read, comment and share.\n\n#EvofordNews #DominicanRepublic #DominicansAbroad #DominicanNews #CurrentAffairs #DominicanCommunity #UnitedKingdom #Spain"
  };
  const copy = {
    es: {
      heading:"Promoción de esta edición", intro:"Comparte únicamente la primera página de la edición. La publicación promocional no incluye las páginas interiores ni artículos adicionales.",
      drafts:"Borradores anteriores", fresh:"Nueva campaña", load:"Cargar", title:"Título de la campaña",
      caption:"Texto para Facebook e Instagram", preview:"Vista previa de la primera página que se compartirá",
      previewNote:"Solo se enviará la página 1 de la edición. Las páginas interiores no se compartirán.", close:"Cerrar",
      save:"Preparar y guardar borrador", update:"Actualizar borrador", publish:"Aprobar y publicar",
      savingCover:"Preparando la primera página de la edición…", storyRequired:"", twoPagesOnly:"No se pudo preparar la primera página de la edición.", saving:"Guardando la campaña como borrador…",
      saved:"Borrador guardado. Revisa la portada y el texto; todavía no se ha publicado en ninguna red.",
      ready:"Preparado para crear una nueva campaña.", loaded:"Campaña cargada",
      noDrafts:"No se pudieron cargar los borradores.", login:"Inicia sesión con la cuenta editorial autorizada.",
      confirm:"¿Apruebas todas las páginas del carrusel y este texto para publicar la edición en Facebook e Instagram?",
      sending:"Enviando la campaña aprobada a Facebook e Instagram…",
      closed:"Borrador cerrado", failed:"No se pudo guardar el borrador.", publishFailed:"No se pudo completar la publicación."
    },
    en: {
      heading:"Promote this edition", intro:"Share only the first page of the edition. The promotional post will not include inside pages or additional articles.",
      drafts:"Previous drafts", fresh:"New campaign", load:"Load", title:"Campaign title",
      caption:"Facebook and Instagram caption", preview:"Preview of the first page to share",
      previewNote:"Only page 1 of the edition will be sent. Inside pages will not be shared.", close:"Close",
      save:"Prepare and save draft", update:"Update draft", publish:"Approve and publish",
      savingCover:"Preparing the first page of the edition…", storyRequired:"", twoPagesOnly:"Could not prepare the first page of the edition.", saving:"Saving campaign as a draft…",
      saved:"Draft saved. Review the cover and caption; nothing has been published to social media yet.",
      ready:"Ready to create a new campaign.", loaded:"Campaign loaded",
      noDrafts:"Could not load drafts.", login:"Sign in with the authorised editorial account.",
      confirm:"Do you approve every carousel page and this caption for publishing the edition on Facebook and Instagram?",
      sending:"Sending the approved campaign to Facebook and Instagram…",
      closed:"Draft locked", failed:"Could not save the draft.", publishFailed:"Could not complete publishing."
    }
  };
  const status = (message) => { $("campaignStatus").textContent = message; };
  function setLanguage(language) {
    const previousLanguage = currentLanguage;
    const nextLanguage = language === "en" ? "en" : "es";
    const caption = $("campaignCaption").value.trim();
    const title = $("campaignTitle").value.trim();
    const wasDefaultCaption = !caption || caption === defaultCaption[previousLanguage].trim();
    const wasDefaultTitle = !title || title === defaultTitle[previousLanguage];
    currentLanguage = nextLanguage;
    const t = copy[currentLanguage];
    if (wasDefaultCaption) $("campaignCaption").value = defaultCaption[currentLanguage];
    if (wasDefaultTitle) $("campaignTitle").value = defaultTitle[currentLanguage];
    const panel = $("editionCampaignPanel");
    panel.setAttribute("aria-label", t.heading);
    panel.querySelector("h2").textContent = t.heading;
    $("campaignIntro").textContent = t.intro;
    panel.querySelector('label[for="campaignDrafts"]').textContent = t.drafts;
    panel.querySelector('label[for="campaignTitle"]').textContent = t.title;
    panel.querySelector('label[for="campaignCaption"]').textContent = t.caption;
    panel.querySelector("#campaignPreview").setAttribute("aria-label", t.preview);
    $("campaignPreviewTitle").textContent = t.preview;
    $("campaignPreviewNote").textContent = t.previewNote;
    $("campaignCloseBtn").textContent = t.close;
    $("campaignLoadBtn").textContent = t.load;
    $("campaignSaveBtn").textContent = campaignId ? t.update : t.save;
    $("campaignPublishBtn").textContent = t.publish;
    const select = $("campaignDrafts");
    if (select.options.length) select.options[0].textContent = t.fresh;
  }
  document.addEventListener("edition:languagechange", event => {
    setLanguage(event.detail?.language);
    // Las imágenes de campaña pertenecen al idioma con el que se generaron.
    // Se invalidan para impedir que el carrusel mezcle versiones lingüísticas.
    previewPages = null;
    savedImage = null;
    selectedPages.clear();
    showPagePreviews([]);
    status(currentLanguage === "en"
      ? "Language changed. Generate the preview again to rebuild every page in the selected language."
      : "Idioma cambiado. Genera de nuevo la vista previa para reconstruir todas las páginas en el idioma seleccionado.");
  });
  setLanguage(currentLanguage);
  loadPublishedEditions();
  async function readableFunctionError(error) {
    const context = error?.context;
    if (context) {
      try {
        const body = typeof context.clone === "function" ? await context.clone().json() : null;
        if (body?.error) return body.error + (body.code ? " (" + body.code + ")" : "");
      } catch {}
      try {
        const body = typeof context.clone === "function" ? await context.clone().text() : "";
        if (body) return body.slice(0, 500);
      } catch {}
    }
    return error?.message || "Error de comunicación con el servidor.";
  }

  function campaignCanBePrepared() {
    const hasStory = Boolean(selectedPublishedEdition?.pdf_url);
    const hasText = !!$("campaignTitle")?.value.trim() && !!$("campaignCaption")?.value.trim();
    const editable = !campaignId || currentCampaignStatus === "draft" || instagramAlreadyFailedAfterFacebook;
    const validSelection = !previewPages || (previewPages.pages.length === 1 && selectedPages.size === 1 && selectedPages.has(0));
    return hasStory && hasText && editable && validSelection;
  }
  const busy = (value) => {
    $("campaignSaveBtn").disabled = value || !campaignCanBePrepared();
    $("campaignPublishBtn").disabled = value || !campaignId || currentCampaignStatus === "published";
  };

  async function loadPublishedEditions() {
    const select = $("campaignEditionSelect");
    if (!select) return;
    try {
      const { data, error } = await client.functions.invoke("print-edition", { body: { action: "public_list" } });
      if (error) throw new Error(await readableFunctionError(error));
      publishedEditions = Array.isArray(data?.editions) ? data.editions : [];
      select.innerHTML = '<option value="">Selecciona un PDF impreso publicado</option>';
      publishedEditions.forEach(item => {
        const option = document.createElement("option");
        option.value = item.id;
        const date = item.published_at ? new Date(item.published_at).toLocaleDateString(currentLanguage === "en" ? "en-GB" : "es-ES") : "";
        option.textContent = [item.issue_number, item.title, date].filter(Boolean).join(" · ");
        select.appendChild(option);
      });
      if (selectedPublishedEdition && publishedEditions.some(item => item.id === selectedPublishedEdition.id)) {
        select.value = selectedPublishedEdition.id;
      } else if (publishedEditions.length) {
        selectedPublishedEdition = publishedEditions[0];
        select.value = selectedPublishedEdition.id;
        const feature = $("featureArticleSelect");
        if (feature) {
          feature.disabled = true;
          feature.closest("label")?.classList.add("is-disabled");
        }
        status(currentLanguage === "en"
          ? "Using the latest published print PDF as the campaign source."
          : "Se utilizará el PDF impreso de la última edición publicada.");
      } else {
        selectedPublishedEdition = null;
        status(currentLanguage === "en"
          ? "Publish a print edition before creating its social promotion."
          : "Publica primero la edición impresa para poder promocionar su portada.");
      }
    } catch (error) {
      status((currentLanguage === "en" ? "Could not load published editions: " : "No se pudieron cargar las ediciones publicadas: ") + (error.message || "Error de conexión."));
    }
  }

  async function makeEditionPages() {
    if (!window.pdfjsLib) throw new Error("No está disponible el motor PDF. Actualiza la página.");
    let pdf;
    if (!selectedPublishedEdition?.pdf_url || !/^https:\/\//i.test(selectedPublishedEdition.pdf_url)) {
      throw new Error(currentLanguage === "en"
        ? "Select a published print PDF before preparing the promotion."
        : "Selecciona un PDF de una edición impresa publicada antes de preparar la promoción.");
    }
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
    const pdf = await window.pdfjsLib.getDocument({ url: selectedPublishedEdition.pdf_url }).promise;
    if (pdf.numPages < 1) {
      if (pdf.destroy) await pdf.destroy();
      throw new Error(copy[currentLanguage].twoPagesOnly);
    }
    const pages = [];
    const instagramPages = [];
    try {
      for (let pageNumber = 1; pageNumber <= 1; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        status((currentLanguage === "en" ? "Rendering page " : "Generando página ") + pageNumber + " / " + pdf.numPages + "…");
        const viewport = page.getViewport({ scale: 2 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext("2d", { alpha: false });
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, background: "#fff" }).promise;
        pages.push(canvas.toDataURL("image/jpeg", 0.86));
        const instagramCanvas = document.createElement("canvas");
        instagramCanvas.width = 1440;
        instagramCanvas.height = 1800;
        const instagramContext = instagramCanvas.getContext("2d", { alpha: false });
        instagramContext.fillStyle = "#fff";
        instagramContext.fillRect(0, 0, 1440, 1800);
        const scale = Math.min(1440 / canvas.width, 1800 / canvas.height);
        const fittedWidth = Math.round(canvas.width * scale);
        const fittedHeight = Math.round(canvas.height * scale);
        instagramContext.drawImage(canvas, Math.round((1440 - fittedWidth) / 2), Math.round((1800 - fittedHeight) / 2), fittedWidth, fittedHeight);
        instagramPages.push(instagramCanvas.toDataURL("image/jpeg", 0.86));
        canvas.width = canvas.height = 1;
        instagramCanvas.width = instagramCanvas.height = 1;
      }
    } finally {
      if (pdf.destroy) await pdf.destroy();
    }
    return { pages, instagramPages };
  }

  $("campaignEditionSelect")?.addEventListener("change", () => {
    const id = $("campaignEditionSelect").value;
    selectedPublishedEdition = publishedEditions.find(item => item.id === id) || null;
    const feature = $("featureArticleSelect");
    if (feature) {
      feature.disabled = Boolean(selectedPublishedEdition);
      feature.closest("label")?.classList.toggle("is-disabled", Boolean(selectedPublishedEdition));
    }
    previewPages = null;
    savedImage = null;
    selectedPages.clear();
    showPagePreviews([]);
    $("campaignSaveBtn").disabled = !campaignCanBePrepared();
    status(selectedPublishedEdition
      ? (currentLanguage === "en" ? "Historical edition selected. The published PDF will be used as the campaign source." : "Edición anterior seleccionada. Se utilizará su PDF publicado como origen de la campaña.")
      : (currentLanguage === "en" ? "Select a published print PDF to continue." : "Selecciona un PDF impreso publicado para continuar."));
  });

  function updateSelectionCount(total) {
    const chosen = selectedPages.size;
    $("campaignPageCount").textContent = currentLanguage === "en"
      ? "Page 1 only · " + (chosen ? "selected" : "not selected")
      : "Solo página 1 · " + (chosen ? "seleccionada" : "sin seleccionar");
    $("campaignSelectAllBtn").disabled = true;
    $("campaignSelectNoneBtn").disabled = true;
    // A new campaign can be prepared before the preview is generated:
    // the save handler creates both pages itself. Once a preview exists,
    // exactly two valid pages must remain selected.
    $("campaignSaveBtn").disabled = !campaignCanBePrepared();
  }

  function showPagePreviews(urls) {
    const holder = $("campaignPreview");
    holder.innerHTML = "";
    selectedPages = new Set((urls || []).map((_, index) => index));
    (urls || []).forEach((url, index) => {
      const figure = document.createElement("figure");
      figure.className = "campaign-page-choice is-selected";
      figure.setAttribute("role", "img");
      figure.setAttribute("aria-label", currentLanguage === "en" ? "Edition first page" : "Primera página de la edición");
      const img = document.createElement("img");
      img.src = url;
      img.alt = currentLanguage === "en" ? "Edition first page" : "Primera página de la edición";
      const caption = document.createElement("figcaption");
      caption.innerHTML = '<span class="campaign-page-check" aria-hidden="true">✓</span><span>' +
        (currentLanguage === "en" ? "Page 1 · Edition cover" : "Página 1 · Portada de la edición") + '</span>';
      figure.append(img, caption);
      holder.appendChild(figure);
    });
    updateSelectionCount((urls || []).length);
  }

  $("featureArticleSelect").addEventListener("change", () => {
    previewPages = null;
    savedImage = null;
    selectedPages.clear();
    showPagePreviews([]);
    $("campaignSaveBtn").disabled = !campaignCanBePrepared();
    status(currentLanguage === "en" ? "The campaign always shares only page 1 of the edition." : "La campaña comparte únicamente la primera página de la edición.");
  });

  $("campaignSelectAllBtn").addEventListener("click", () => {
    const urls = previewPages?.pages || [];
    selectedPages = new Set(urls.map((_, index) => index));
    showPagePreviews(urls);
  });
  $("campaignSelectNoneBtn").addEventListener("click", () => {
    selectedPages.clear();
    showPagePreviews(previewPages?.pages || []);
  });
  $("campaignPreviewBtn").addEventListener("click", async () => {
    try {
      $("campaignPreviewBtn").disabled = true;
      status(currentLanguage === "en" ? "Preparing page previews…" : "Preparando las páginas para seleccionar…");
      previewPages = await makeEditionPages();
      if (previewPages.pages.length !== 1) throw new Error(copy[currentLanguage].twoPagesOnly);
      selectedPages = new Set(previewPages.pages.map((_, index) => index));
      showPagePreviews(previewPages.pages);
      status(currentLanguage === "en" ? "Only page 1 of the edition is included." : "Solo se incluye la primera página de la edición.");
    } catch (error) {
      status(error.message || (currentLanguage === "en" ? "Could not prepare the preview." : "No se pudo preparar la vista previa."));
    } finally {
      $("campaignPreviewBtn").disabled = false;
    }
  });

  const campaignStatusLabel = value => ({published:"Publicada",partial:"Publicación parcial",publishing:"Publicando / confirmación pendiente",failed:"Fallida",draft:"Borrador · no publicada",pending:"Pendiente"})[value] || value || "Sin estado";
  function renderCampaignHistory(campaigns) {
    const holder=$("campaignHistoryList"); holder.innerHTML="";
    if(!campaigns.length){const p=document.createElement("p");p.className="muted";p.textContent="Todavía no hay campañas registradas.";holder.appendChild(p);return;}
    const list=document.createElement("div");list.className="campaign-history__items";
    campaigns.forEach(item=>{
      const card=document.createElement("article");card.className="campaign-history__item";
      const head=document.createElement("div");head.className="campaign-history__title";
      const title=document.createElement("strong");title.textContent=item.title||"Campaña sin título";
      const date=document.createElement("time");date.dateTime=item.created_at||"";date.textContent=item.created_at?new Date(item.created_at).toLocaleString("es-ES"):"";head.append(title,date);
      const overall=document.createElement("span");overall.className="campaign-history__badge campaign-history__badge--"+String(item.status||"unknown").replace(/[^a-z]/g,"");overall.textContent=campaignStatusLabel(item.status);
      const platforms=document.createElement("div");platforms.className="campaign-history__platforms";
      [["Facebook",item.facebook_status,item.facebook_post_url],["Instagram",item.instagram_status,null]].forEach(([name,state,url])=>{const p=document.createElement("p");const strong=document.createElement("strong");strong.textContent=name+": ";const span=document.createElement("span");span.textContent=campaignStatusLabel(state);p.append(strong,span);if(state==="published"&&url){const a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.textContent="Ver publicación";p.append(" · ",a);}platforms.appendChild(p);});
      card.append(head,overall,platforms);list.appendChild(card);
    });holder.appendChild(list);
  }
  async function refreshCampaignHistory(){
    const panel=$("campaignHistoryPanel"),holder=$("campaignHistoryList");panel.hidden=false;holder.textContent="Cargando historial de campañas…";
    try{const {data:{session}}=await client.auth.getSession();if(!session)throw new Error(copy[currentLanguage].login);const {data,error}=await client.functions.invoke("print-edition-campaign",{body:{action:"list"},headers:{Authorization:"Bearer "+session.access_token}});if(error)throw new Error(await readableFunctionError(error));if(data?.error)throw new Error(data.error);renderCampaignHistory(Array.isArray(data?.campaigns)?data.campaigns:[]);}
    catch(error){holder.textContent="No se pudo cargar el historial: "+(error.message||"Error de conexión.");}
  }
  $("campaignHistoryBtn").addEventListener("click",refreshCampaignHistory);
  $("campaignHistoryRefreshBtn").addEventListener("click",refreshCampaignHistory);

  async function loadCampaignList() {
    const select = $("campaignDrafts");
    status(currentLanguage === "en" ? "Loading saved campaigns…" : "Cargando las campañas guardadas…");
    try {
      const { data: { session } } = await client.auth.getSession();
      if (!session) {
        status(currentLanguage === "en"
          ? "Your editorial session has expired. Sign in again to load saved campaigns."
          : "La sesión editorial ha caducado. Inicia sesión de nuevo para cargar las campañas guardadas.");
        return;
      }
      const { data, error } = await client.functions.invoke("print-edition-campaign", {
        body: { action: "list" }, headers: { Authorization: "Bearer " + session.access_token }
      });
      if (error) throw new Error(await readableFunctionError(error));
      if (data?.error) throw new Error(data.error);
      const campaigns = Array.isArray(data?.campaigns) ? data.campaigns : [];
      select.innerHTML = '<option value="">' + copy[currentLanguage].fresh + '</option>';
      campaigns.forEach(item => {
        const option = document.createElement("option");
        option.value = item.id;
        option.textContent = new Date(item.created_at).toLocaleDateString(currentLanguage === "en" ? "en-GB" : "es-ES") + " · " + item.title + " (" + item.status + ")";
        select.appendChild(option);
      });
      status(campaigns.length
        ? (currentLanguage === "en" ? "Saved campaigns loaded: " : "Campañas guardadas: ") + campaigns.length
        : (currentLanguage === "en" ? "No saved campaigns yet. You can create a new draft below." : "Todavía no hay campañas guardadas. Puedes crear un borrador nuevo abajo."));
    } catch (error) {
      status((currentLanguage === "en" ? "Could not load saved campaigns: " : "No se pudieron cargar las campañas guardadas: ") + (error?.message || "Error de conexión."));
    }
  }

  $("campaignLoadBtn").addEventListener("click", async () => {
    const id = $("campaignDrafts").value;
    if (!id) {
      campaignId = null; savedImage = null; previewPages = null; selectedPages = new Set(); currentCampaignStatus = null; instagramAlreadyFailedAfterFacebook = false;
      $("campaignTitle").value = "Nueva edición de EVOFORD NEWS";
      showPagePreviews([]);
      $("campaignPublishBtn").disabled = true;
      $("campaignSaveBtn").textContent = copy[currentLanguage].save;
      status(copy[currentLanguage].ready);
      return;
    }
    try {
      const { data: { session } } = await client.auth.getSession();
      const { data, error } = await client.functions.invoke("print-edition-campaign", {
        body: { action: "get", campaign_id: id }, headers: { Authorization: "Bearer " + session.access_token }
      });
      if (error || data?.error || !data?.campaign) throw new Error(data?.error || "No se pudo cargar la campaña.");
      const item = data.campaign;
      campaignId = item.id;
      $("campaignTitle").value = item.title;
      $("campaignCaption").value = item.caption;
      previewPages = null;
      savedImage = null;
      // Existing drafts may contain the old HTML preview. Never reuse it:
      // require a fresh render from the published print PDF before approval.
      showPagePreviews([]);
      currentCampaignStatus = item.status;
      instagramAlreadyFailedAfterFacebook = item.facebook_status === "published" && item.instagram_status === "failed";
      const editable = item.status === "draft" || instagramAlreadyFailedAfterFacebook;
      $("campaignSaveBtn").disabled = !editable;
      $("campaignSaveBtn").textContent = instagramAlreadyFailedAfterFacebook
        ? (currentLanguage === "en" ? "Prepare Instagram images" : "Preparar imágenes de Instagram")
        : editable ? copy[currentLanguage].update : (currentLanguage === "en" ? "Draft locked" : "Borrador cerrado");
      $("campaignPublishBtn").disabled = item.status === "published" || item.status === "draft" || (item.facebook_status === "published" && item.instagram_status === "published");
      status(copy[currentLanguage].loaded + (editable && item.status === "draft" ? (currentLanguage === "en" ? " · Regenerate page 1 from the published print PDF and save before publishing." : " · Regenera la página 1 desde el PDF impreso publicado y guarda el borrador antes de publicar.") : "") + " · Facebook: " + item.facebook_status + " · Instagram: " + item.instagram_status +
        (instagramAlreadyFailedAfterFacebook && !(Array.isArray(item.instagram_image_urls) && item.instagram_image_urls.length === (item.image_urls || []).length)
          ? (currentLanguage === "en" ? " · First click “Prepare Instagram images”; then approve to retry Instagram only." : " · Primero pulsa «Preparar imágenes de Instagram»; después aprueba para reintentar solo Instagram.")
          : ""));
    } catch (error) { status(error.message || "No se pudo cargar la campaña."); }
  });

  document.addEventListener("socialhub:edition-selected", () => {
    status(copy[currentLanguage].ready);
    loadCampaignList();
  });

  $("campaignSaveBtn").addEventListener("click", async () => {
    if (!$("campaignTitle").value.trim() || !$("campaignCaption").value.trim()) {
      status(currentLanguage === "en" ? "Enter a campaign title and caption before saving." : "Escribe el título y el texto de la campaña antes de guardarla.");
      return;
    }
    busy(true);
    try {
      const { data: { session } } = await client.auth.getSession();
      if (!session) throw new Error(copy[currentLanguage].login);
      if (!previewPages) {
        status(copy[currentLanguage].savingCover);
        previewPages = await makeEditionPages();
        if (previewPages.pages.length < 2 || previewPages.pages.length > 10) throw new Error(copy[currentLanguage].twoPagesOnly);
        selectedPages = new Set(previewPages.pages.map((_, index) => index));
        showPagePreviews(previewPages.pages);
      }
      if (previewPages.pages.length !== 1 || selectedPages.size !== 1 || !selectedPages.has(0)) throw new Error(copy[currentLanguage].twoPagesOnly);
      savedImage = {
        pages: previewPages.pages.filter((_, index) => selectedPages.has(index)),
        instagramPages: previewPages.instagramPages.filter((_, index) => selectedPages.has(index))
      };
      if (savedImage.pages.length !== 1) throw new Error(copy[currentLanguage].twoPagesOnly);
      selectedPages = new Set(savedImage.pages.map((_, index) => index));
      showPagePreviews(savedImage.pages);
      updateSelectionCount(savedImage.pages.length);
      status(copy[currentLanguage].saving);
      const { data, error } = await client.functions.invoke("print-edition-campaign", {
        body: {
          action: instagramAlreadyFailedAfterFacebook ? "repair_instagram_images" : (campaignId ? "update" : "save"),
          campaign_id: campaignId,
          title: ( $("campaignTitle").value.trim() + (selectedPublishedEdition ? " · " + String(selectedPublishedEdition.issue_number || selectedPublishedEdition.title || "").trim() : "") ).slice(0, 180),
          caption: $("campaignCaption").value.trim(),
          images_base64: savedImage.pages,
          instagram_images_base64: savedImage.instagramPages
        },
        headers: { Authorization: "Bearer " + session.access_token }
      });
      if (error) throw new Error(await readableFunctionError(error));
      if (instagramAlreadyFailedAfterFacebook) {
        if (!data?.ok) throw new Error(data?.error || copy[currentLanguage].failed);
        instagramAlreadyFailedAfterFacebook = false;
        currentCampaignStatus = "partial";
        $("campaignSaveBtn").disabled = true;
        $("campaignSaveBtn").textContent = currentLanguage === "en" ? "Instagram images prepared" : "Imágenes de Instagram preparadas";
        status(currentLanguage === "en"
          ? "Instagram images have been resized to 4:5 and saved. Facebook remains published; now retry the campaign to publish Instagram only."
          : "Las imágenes de Instagram se han adaptado a 4:5 y guardado. Facebook sigue publicado; ahora puedes reintentar la campaña para publicar solo en Instagram.");
        $("campaignPublishBtn").disabled = false;
        return;
      }
      if (!data?.ok || !data?.campaign?.id) throw new Error(data?.error || copy[currentLanguage].failed);
      campaignId = data.campaign.id;
      currentCampaignStatus = "draft";
      $("campaignPublishBtn").disabled = false;
      $("campaignSaveBtn").textContent = copy[currentLanguage].update;
      status(copy[currentLanguage].saved);
    } catch (error) {
      console.error("Print edition campaign save:", error);
      status(error.message || copy[currentLanguage].failed);
    } finally {
      busy(false);
    }
  });

  $("campaignPublishBtn").addEventListener("click", async () => {
    if (!campaignId) return;
    if (!window.confirm(copy[currentLanguage].confirm)) return;
    busy(true);
    try {
      const { data: { session } } = await client.auth.getSession();
      if (!session) throw new Error("La sesión editorial ha caducado. Vuelve a iniciar sesión.");
      status(copy[currentLanguage].sending);
      const { data, error } = await client.functions.invoke("print-edition-campaign", {
        body: { action: "publish", campaign_id: campaignId },
        headers: { Authorization: "Bearer " + session.access_token }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const lines = (data.results || []).map(item =>
        item.platform + ": " + item.status + (item.error ? " — " + item.error : "")
      );
      status((data.message || "Proceso finalizado.") + (lines.length ? " " + lines.join(" | ") : ""));
      if (data.ok) $("campaignPublishBtn").disabled = true;
    } catch (error) {
      console.error("Print edition campaign publish:", error);
      status(error.message || copy[currentLanguage].publishFailed);
    } finally {
      busy(false);
    }
  });
})();