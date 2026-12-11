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
      heading:"Promoción de esta edición", intro:"Carrusel editorial: portada con todas las noticias y la noticia completa que selecciones, distribuida en las páginas necesarias. No modifica los artículos individuales.",
      drafts:"Borradores anteriores", fresh:"Nueva campaña", load:"Cargar", title:"Título de la campaña",
      caption:"Texto para Facebook e Instagram", preview:"Vista previa: selecciona las páginas que quieres publicar",
      previewNote:"El carrusel incluye la portada y todas las páginas necesarias para mostrar íntegra la noticia destacada.", close:"Cerrar",
      save:"Preparar y guardar borrador", update:"Actualizar borrador", publish:"Aprobar y publicar",
      savingCover:"Maquetando la portada y el artículo completo…", storyRequired:"Selecciona una noticia para la segunda página.", twoPagesOnly:"La noticia requiere más de 10 imágenes para mostrarse completa. Reduce el texto o selecciona otra noticia.", saving:"Guardando la campaña como borrador…",
      saved:"Borrador guardado. Revisa la portada y el texto; todavía no se ha publicado en ninguna red.",
      ready:"Preparado para crear una nueva campaña.", loaded:"Campaña cargada",
      noDrafts:"No se pudieron cargar los borradores.", login:"Inicia sesión con la cuenta editorial autorizada.",
      confirm:"¿Apruebas todas las páginas del carrusel y este texto para publicar la edición en Facebook e Instagram?",
      sending:"Enviando la campaña aprobada a Facebook e Instagram…",
      closed:"Borrador cerrado", failed:"No se pudo guardar el borrador.", publishFailed:"No se pudo completar la publicación."
    },
    en: {
      heading:"Promote this edition", intro:"Editorial carousel: a complete edition cover followed by the full story you select, continued across as many pages as needed. It does not modify individual articles.",
      drafts:"Previous drafts", fresh:"New campaign", load:"Load", title:"Campaign title",
      caption:"Facebook and Instagram caption", preview:"Preview: choose the pages to publish",
      previewNote:"The carousel includes the cover and every page needed to show the complete featured story.", close:"Close",
      save:"Prepare and save draft", update:"Update draft", publish:"Approve and publish",
      savingCover:"Composing the cover and complete article…", storyRequired:"Select a story for the second page.", twoPagesOnly:"The complete story needs more than 10 carousel images. Shorten the article or select another story.", saving:"Saving campaign as a draft…",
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
    const hasStory = Boolean(selectedPublishedEdition) || !!$("featureArticleSelect")?.value;
    const hasText = !!$("campaignTitle")?.value.trim() && !!$("campaignCaption")?.value.trim();
    const editable = !campaignId || currentCampaignStatus === "draft" || instagramAlreadyFailedAfterFacebook;
    const validSelection = !previewPages || (previewPages.pages.length >= 2 && previewPages.pages.length <= 10 && selectedPages.size === previewPages.pages.length);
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
      select.innerHTML = '<option value="">Edición actual</option>';
      publishedEditions.forEach(item => {
        const option = document.createElement("option");
        option.value = item.id;
        const date = item.published_at ? new Date(item.published_at).toLocaleDateString(currentLanguage === "en" ? "en-GB" : "es-ES") : "";
        option.textContent = [item.issue_number, item.title, date].filter(Boolean).join(" · ");
        select.appendChild(option);
      });
      if (selectedPublishedEdition && publishedEditions.some(item => item.id === selectedPublishedEdition.id)) {
        select.value = selectedPublishedEdition.id;
      }
    } catch (error) {
      status((currentLanguage === "en" ? "Could not load published editions: " : "No se pudieron cargar las ediciones publicadas: ") + (error.message || "Error de conexión."));
    }
  }

  async function makeEditionPages() {
    if (!window.pdfjsLib) throw new Error("No está disponible el motor PDF. Actualiza la página.");
    let pdf;
    if (selectedPublishedEdition) {
      const pdfUrl = selectedPublishedEdition.pdf_url;
      if (!pdfUrl || !/^https:\/\//i.test(pdfUrl)) throw new Error("La edición seleccionada no tiene un PDF disponible.");
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
      pdf = await window.pdfjsLib.getDocument({ url: pdfUrl }).promise;
    } else {
      if (!window.EvoPrintController?.createCampaignDocument) throw new Error("No está disponible el generador de la edición actual.");
      if ($("lead").querySelector(".loading") || !$("lead").querySelector(".lead-headline h1")) {
        throw new Error("La edición todavía se está cargando.");
      }
      const storySelect = $("featureArticleSelect");
      if (!storySelect || storySelect.value === "") throw new Error(copy[currentLanguage].storyRequired);
      const doc = await window.EvoPrintController.createCampaignDocument();
      if (!doc) throw new Error("No se pudo preparar el documento de la campaña.");
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
      pdf = await window.pdfjsLib.getDocument({ data: new Uint8Array(doc.output("arraybuffer")) }).promise;
    }
    if (pdf.numPages < 2 || pdf.numPages > 10) {
      if (pdf.destroy) await pdf.destroy();
      throw new Error(copy[currentLanguage].twoPagesOnly);
    }
    const pages = [];
    const instagramPages = [];
    try {
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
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
      : (currentLanguage === "en" ? "Current edition selected." : "Se utilizará la edición actual."));
  });

  function updateSelectionCount(total) {
    const chosen = selectedPages.size;
    $("campaignPageCount").textContent = currentLanguage === "en"
      ? chosen + " of " + total + " pages selected for this campaign"
      : chosen + " de " + total + " páginas seleccionadas para esta campaña";
    $("campaignSelectAllBtn").disabled = total !== 2;
    $("campaignSelectNoneBtn").disabled = total !== 2;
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
      figure.setAttribute("aria-label", index === 0
        ? (currentLanguage === "en" ? "Complete edition cover" : "Portada con todas las noticias")
        : (currentLanguage === "en" ? "Full story page " + (index + 1) : "Página " + (index + 1) + " de la noticia completa"));
      const img = document.createElement("img");
      img.src = url;
      img.alt = index === 0
        ? (currentLanguage === "en" ? "Complete edition cover" : "Portada de la edición completa")
        : (currentLanguage === "en" ? "Complete featured story · page " + (index + 1) : "Noticia destacada completa · página " + (index + 1));
      const caption = document.createElement("figcaption");
      caption.innerHTML = '<span class="campaign-page-check" aria-hidden="true">✓</span><span>' +
        (index === 0
          ? (currentLanguage === "en" ? "Page 1 · Complete edition" : "Página 1 · Edición completa")
          : (currentLanguage === "en" ? "Page " + (index + 1) + " · Full story" : "Página " + (index + 1) + " · Noticia completa")) + '</span>';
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
    status(currentLanguage === "en"
      ? "Featured story changed. Generate the preview again to rebuild page two, or prepare the draft to generate it automatically."
      : "Has cambiado la noticia destacada. Genera de nuevo la vista previa o prepara el borrador para crearla automáticamente.");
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
      if (previewPages.pages.length < 2 || previewPages.pages.length > 10) throw new Error(copy[currentLanguage].twoPagesOnly);
      selectedPages = new Set(previewPages.pages.map((_, index) => index));
      showPagePreviews(previewPages.pages);
      status(currentLanguage === "en" ? "The complete story pages are included automatically." : "Todas las páginas necesarias para leer la noticia completa se incluyen automáticamente.");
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
      const loadedUrls = Array.isArray(item.image_urls) && item.image_urls.length ? item.image_urls : [item.image_url];
      selectedPages = new Set(loadedUrls.map((_, index) => index));
      showPagePreviews(loadedUrls);
      currentCampaignStatus = item.status;
      instagramAlreadyFailedAfterFacebook = item.facebook_status === "published" && item.instagram_status === "failed";
      const editable = item.status === "draft" || instagramAlreadyFailedAfterFacebook;
      $("campaignSaveBtn").disabled = !editable;
      $("campaignSaveBtn").textContent = instagramAlreadyFailedAfterFacebook
        ? (currentLanguage === "en" ? "Prepare Instagram images" : "Preparar imágenes de Instagram")
        : editable ? copy[currentLanguage].update : (currentLanguage === "en" ? "Draft locked" : "Borrador cerrado");
      $("campaignPublishBtn").disabled = item.status === "published" || (item.facebook_status === "published" && item.instagram_status === "published");
      status(copy[currentLanguage].loaded + " · Facebook: " + item.facebook_status + " · Instagram: " + item.instagram_status +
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
      if (previewPages.pages.length < 2 || previewPages.pages.length > 10 || selectedPages.size !== previewPages.pages.length) throw new Error(copy[currentLanguage].twoPagesOnly);
      savedImage = {
        pages: previewPages.pages.filter((_, index) => selectedPages.has(index)),
        instagramPages: previewPages.instagramPages.filter((_, index) => selectedPages.has(index))
      };
      if (savedImage.pages.length > 10) throw new Error(currentLanguage === "en" ? "Instagram supports up to 10 carousel pages. Select 10 or fewer." : "Instagram admite hasta 10 páginas por carrusel. Selecciona 10 o menos.");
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