/*
  Evoford News admin panel.
  Configure the two public Supabase values below before deployment.
  Never put a service_role or GitHub token in this file.
*/
const SUPABASE_URL = "https://poywsdigujbarvnzbfnz.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_1t7gv1Y9-6HHwMqW5E343A_51GH_L7f";
const ADMIN_EMAIL = "eepinedacarrasco@gmail.com";

let client = null;
let currentUser = null;
const $ = (id) => document.getElementById(id);
const slugify = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,90);

function say(id, message){ $(id).textContent = message || ""; }
function safe(value=""){ return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }

function translationStatus(article){
  const baseLanguage=String(article.language||"es").toLowerCase().startsWith("en")?"en":"es";
  const hasSpanish=baseLanguage==="es"
    ?Boolean(article.title&&article.content)
    :Boolean(article.title_es&&article.content_es);
  const hasEnglish=baseLanguage==="en"
    ?Boolean(article.title&&article.content)
    :Boolean(article.title_en&&article.content_en);
  if(hasSpanish&&hasEnglish)return {label:"ES + EN completos",kind:"complete"};
  if(!hasSpanish&&!hasEnglish)return {label:"Faltan ES y EN",kind:"missing"};
  return {label:hasSpanish?"Falta inglés":"Falta español",kind:"partial"};
}

function editorialGate(payload){
  const author=String(payload.author||"").trim();
  const body=String(payload.content||"").replace(/\\n/g," ").replace(/<[^>]*>/g," ").trim();
  if(!author) return "Falta identificar al autor. No atribuyas una noticia importada a una persona que no la haya redactado.";
  if(body.length<500) return "El artículo necesita al menos 500 caracteres de texto propio para poder aprobarse.";
  if(/borrador editorial|redacta aquí|no copies literalmente|fuente consultada:|fuente original:/i.test(body)) return "El texto todavía contiene instrucciones o una referencia de fuente. Sustitúyelas por una redacción propia.";
  if(payload.source_url&&!payload.source_title) return "Indica el nombre del medio original para mostrar correctamente su enlace.";
  const baseLanguage=String(payload.language||"es").toLowerCase().startsWith("en")?"en":"es";
  const hasEnglish=baseLanguage==="en"?Boolean(payload.title&&payload.content):Boolean(payload.title_en&&payload.content_en);
  const hasSpanish=baseLanguage==="es"?Boolean(payload.title&&payload.content):Boolean(payload.title_es&&payload.content_es);
  if(!hasSpanish||!hasEnglish) return "Para aprobar o publicar, completa las dos versiones: titular y texto íntegro en español y en inglés. Revisa también los resúmenes.";
  return "";
}


let maintenanceEnabled=false;
async function loadMaintenanceControl(){
  const button=$("maintenanceToggleBtn");
  const {data,error}=await client.from("site_settings").select("value").eq("key","maintenance").maybeSingle();
  if(error){$("maintenanceStatus").textContent="No se pudo leer el estado. Ejecuta la migración de mantenimiento en Supabase.";button.textContent="No disponible";button.disabled=true;return;}
  maintenanceEnabled=data?.value?.enabled===true;
  $("maintenanceStatus").textContent=maintenanceEnabled?"La web pública está en mantenimiento. El panel editorial sigue disponible.":"La web pública está visible.";
  button.textContent=maintenanceEnabled?"Desactivar mantenimiento":"Activar mantenimiento";
  button.classList.toggle("maintenance-active",maintenanceEnabled);
  button.disabled=false;
}
async function toggleMaintenance(){
  const next=!maintenanceEnabled;
  const prompt=next
    ?"La web completa dejará de estar visible para el público. ¿Quieres activar el mantenimiento?"
    :"La web volverá a estar visible para todos. ¿Quieres desactivar el mantenimiento?";
  if(!window.confirm(prompt))return;
  const button=$("maintenanceToggleBtn");button.disabled=true;
  const {error}=await client.from("site_settings").update({value:{enabled:next},updated_at:new Date().toISOString()}).eq("key","maintenance");
  if(error){say("globalMessage","No se pudo cambiar el mantenimiento: "+error.message);button.disabled=false;return;}
  await loadMaintenanceControl();
  say("globalMessage",next?"Mantenimiento activado. La web pública mostrará el aviso.":"Mantenimiento desactivado. La web vuelve a estar visible.");
}

async function init(){
  try{
    say("loginMessage","Conectando con el servicio de acceso…");
    if(!window.supabase){
      say("loginMessage","No se ha cargado la biblioteca de acceso de Supabase. Recarga la página.");
      return;
    }
    // Keep Supabase's default implicit magic-link flow, which was used before the auth change.
    client = window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
    // Register before reading the session; defer app queries outside the auth callback.
    client.auth.onAuthStateChange((event,session)=>{
      if(session) queueMicrotask(()=>showApp(session.user));
      else if(event==="SIGNED_OUT") showLogin();
    });
    const {data,error}=await client.auth.getSession();
    if(error) throw error;
    if(data?.session) await showApp(data.session.user);
    else say("loginMessage","");
  }catch(error){
    console.error("Evoford News init:",error);
    say("loginMessage","Error al iniciar el panel: "+(error?.message||"comprueba la conexión y recarga."));
  }
}
function showLogin(){ $("loginView").hidden=false; $("appView").hidden=true; }
async function showApp(user){
  if((user.email||"").toLowerCase() !== ADMIN_EMAIL){
    await client.auth.signOut();
    say("loginMessage","Este correo no está autorizado para administrar Evoford News.");
    return;
  }
  currentUser=user; $("loginView").hidden=true; $("appView").hidden=false;
  $("signedInAs").textContent=user.email;
  await Promise.all([loadArticles(),loadArticleComments(),loadInbox(),loadSources(),loadSubmissions(),loadCourses(),loadAcademyProjects(),loadMaintenanceControl(),loadAds(),loadBriefings()]);
}
async function login(e){
  e.preventDefault();
  const button=$("loginForm").querySelector("button[type=submit]");
  const email=$("email").value.trim().toLowerCase();
  say("loginMessage","");
  if(!client){say("loginMessage","El servicio de acceso todavía está iniciándose. Recarga la página e inténtalo de nuevo.");return;}
  if(email!==ADMIN_EMAIL){say("loginMessage","Correo no autorizado.");return;}
  if(button)button.disabled=true;
  say("loginMessage","Enviando enlace seguro…");
  try{
    const {error}=await client.auth.signInWithOtp({email,options:{emailRedirectTo:"https://evoford.com/news/admin/"}});
    if(error)throw error;
    say("loginMessage","Solicitud enviada. Revisa la bandeja de entrada y el correo no deseado.");
  }catch(error){
    console.error("Evoford News login:",error);
    say("loginMessage","No se pudo enviar el enlace: "+(error?.message||"error de conexión"));
  }finally{
    if(button)button.disabled=false;
  }
}
function filterArticles(){
  const query=($("articleSearch")?.value||"").trim().toLocaleLowerCase("es");
  const status=$("articleStatusFilter")?.value||"";
  const items=[...$("articleList").querySelectorAll("[data-article-item]")];
  let visible=0;
  items.forEach(item=>{
    const matchesText=!query||(item.dataset.search||"").includes(query);
    const matchesStatus=!status||item.dataset.status===status;
    const show=matchesText&&matchesStatus;
    item.hidden=!show;
    if(show)visible++;
  });
  const count=$("articleFilterCount");
  if(count)count.textContent=visible+" de "+items.length+" artículos";
}

async function loadArticleComments(){
  const list=$("articleCommentsList");
  if(!list)return;
  list.innerHTML='<p class="muted">Cargando comentarios…</p>';
  const [{data:comments,error},{data:articles}] = await Promise.all([
    client.from("article_comments").select("id,article_id,author_name,body,status,created_at").order("created_at",{ascending:false}).limit(300),
    client.from("articles").select("id,title")
  ]);
  if(error){list.innerHTML='<p class="muted">No se pudieron cargar los comentarios: '+safe(error.message)+'</p>';return;}
  const titles=new Map((articles||[]).map(article=>[article.id,article.title]));
  if(!comments?.length){list.innerHTML='<p class="muted">Todavía no hay comentarios publicados.</p>';return;}
  list.innerHTML=comments.map(comment=>`<article class="item article-comment-admin" data-comment-id="${safe(comment.id)}">
    <div class="article-comment-admin__content">
      <h3>${safe(comment.author_name||"Lector")}</h3>
      <p class="muted">${safe(titles.get(comment.article_id)||"Noticia")} · ${safe(new Date(comment.created_at).toLocaleString("es-GB"))} · ${safe(comment.status)}</p>
      <p class="article-comment-admin__body">${safe(comment.body)}</p>
      <p class="muted">ID: ${safe(comment.id)}</p>
    </div>
    <div class="item-actions"><button type="button" class="danger" data-delete-article-comment="${safe(comment.id)}">Eliminar comentario</button></div>
  </article>`).join("");
}
async function deleteArticleComment(id,button){
  if(!currentUser||String(currentUser.email||"").toLowerCase()!==ADMIN_EMAIL){say("articleCommentsMessage","No tienes permisos para eliminar comentarios.");return;}
  if(!confirm("¿Eliminar permanentemente este comentario? Esta acción no se puede deshacer."))return;
  button.disabled=true;
  const {error}=await client.from("article_comments").delete().eq("id",id);
  if(error){button.disabled=false;say("articleCommentsMessage","No se pudo eliminar el comentario: "+error.message);return;}
  say("articleCommentsMessage","Comentario eliminado.");
  await loadArticleComments();
}
async function loadArticles(){
  const {data,error}=await client.from("articles").select("*").order("created_at",{ascending:false});
  if(error){$("articleList").innerHTML=`<p class="muted">${safe(error.message)}</p>`;return;}
  $("articleList").innerHTML=data.length?data.map(a=>`<article class="item" data-article-item data-status="${safe(a.status)}" data-search="${safe([a.title,a.category,a.author].filter(Boolean).join(" ").toLocaleLowerCase("es"))}"><div><h3>${safe(a.title)}</h3><p>${safe(a.category)} · ${safe(a.author)} · <span class="pill">${safe(({draft:"Borrador",pending:"En revisión",approved:"Aprobado",published:"Publicado",rejected:"Descartado"})[a.status]||a.status)}</span> · <span class="translation-pill ${translationStatus(a).kind}">${translationStatus(a).label}</span></p></div><div class="item-actions"><button class="secondary" data-edit="${a.id}">Editar</button>${a.status!=="published"?`<button class="secondary" data-discard="${a.id}">Descartar</button>`:""}<button class="secondary" data-delete="${a.id}">Eliminar</button></div></article>`).join(""):'<p class="muted">Todavía no hay artículos.</p>';
  $("articleList").querySelectorAll("[data-edit]").forEach(b=>b.addEventListener("click",()=>editArticle(data.find(a=>a.id===b.dataset.edit))));
  $("articleList").querySelectorAll("[data-discard]").forEach(b=>b.addEventListener("click",async()=>{
    const article=data.find(a=>a.id===b.dataset.discard);
    if(!article||!window.confirm(`¿Descartar «${article.title}»? Seguirá guardado, pero dejará de estar en el flujo editorial.`))return;
    const {error}=await client.from("articles").update({status:"rejected",updated_at:new Date().toISOString()}).eq("id",article.id);
    if(error){say("globalMessage","No se pudo descartar: "+error.message);return;}
    say("globalMessage","Artículo descartado. Puedes recuperarlo cambiando su estado desde edición.");
    await loadArticles();
  }));
  $("articleList").querySelectorAll("[data-delete]").forEach(b=>b.addEventListener("click",async()=>{
    const article=data.find(a=>a.id===b.dataset.delete);
    if(!article||!window.confirm(`¿Eliminar definitivamente «${article.title}»? Esta acción no se puede deshacer.${article.status==="published"?" También desaparecerá de la web pública.":""}`))return;
    const {error}=await client.from("articles").delete().eq("id",article.id);
    if(error){say("globalMessage","No se pudo eliminar: "+error.message);return;}
    say("globalMessage","Artículo eliminado definitivamente.");
    await loadArticles();
  }));
  filterArticles();
}
async function uploadArticleImage(){
  const file=$("imageFile").files?.[0];
  if(!file)return;
  const allowed=["image/jpeg","image/png","image/webp"];
  if(!allowed.includes(file.type)){say("imageMessage","Formato no admitido. Usa JPG, PNG o WebP.");return;}
  if(file.size>8*1024*1024){say("imageMessage","La imagen supera el límite de 8 MB.");return;}
  const button=$("uploadImageBtn");button.disabled=true;say("imageMessage","Subiendo imagen…");
  try{
    const extension=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp"})[file.type];
    const folder=$("articleId").value||"drafts";
    const path=folder+"/"+Date.now()+"-"+crypto.randomUUID()+"."+extension;
    const result=await client.storage.from("news-images").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
    if(result.error)throw result.error;
    const publicData=client.storage.from("news-images").getPublicUrl(path).data;
    $("imageUrl").value=publicData.publicUrl;$("imagePreview").src=publicData.publicUrl;$("imagePreview").hidden=false;
    say("imageMessage","Imagen subida y asociada al artículo. Guarda los cambios para conservarla.");
  }catch(error){say("imageMessage","No se pudo subir: "+(error.message||"error desconocido")+". Comprueba la configuración de almacenamiento.");}
  finally{button.disabled=false;}
}
function editArticle(a){
  $("articleForm").hidden=false;$("formHeading").textContent=a?"Editar artículo":"Nuevo artículo";
  $("articleId").value=a?.id||"";$("publishArticleBtn").hidden=!(a?.status==="approved");$("saveChangesBtn").hidden=!a;$("title").value=a?.title||"";$("titleEn").value=a?.title_en||"";$("titleEs").value=a?.title_es||"";$("category").value=a?.category||"Internacional";
  $("author").value=a?.author||"Evoford News";$("summary").value=a?.summary||"";
  $("content").value=a?.content||"";$("imageUrl").value=a?.image_url||"";$("imageFile").value="";$("imagePreview").src=a?.image_url||"";$("imagePreview").hidden=!a?.image_url;say("imageMessage","");$("country").value=a?.country||"";$("region").value=a?.region||"";$("language").value=a?.language||"es";$("summaryEn").value=a?.summary_en||"";$("contentEn").value=a?.content_en||"";$("summaryEs").value=a?.summary_es||"";$("contentEs").value=a?.content_es||"";const translation=translationStatus(a||{language:"es"});say("translationStatus",translation.label+". Completa los campos de titular y texto en ambos idiomas antes de considerar la versión bilingüe terminada.");$("sourceTitle").value=a?.source_title||"";$("sourceUrl").value=a?.source_url||"";
  $("articleForm").scrollIntoView({behavior:"smooth",block:"start"});
}
async function saveArticle(status,preserveStatus=false){
  const title=$("title").value.trim(),content=$("content").value.trim();
  if(!title||!content){say("editorMessage","El titular y el texto son obligatorios.");return;}
  const id=$("articleId").value;
  const sourceUrl=$("sourceUrl").value.trim();if(sourceUrl&&!/^https:\/\//i.test(sourceUrl)){say("editorMessage","El enlace de la fuente debe comenzar por https://.");return;}const titleEn=$("titleEn").value.trim();const payload={title,title_en:titleEn||null,title_es:$("titleEs").value.trim()||null,slug:slugify(title),category:$("category").value,author:$("author").value.trim()||null,summary:$("summary").value.trim(),content,image_url:$("imageUrl").value.trim()||null,country:$("country").value.trim()||null,region:$("region").value.trim()||null,language:$("language").value,summary_en:$("summaryEn").value.trim(),content_en:$("contentEn").value.trim(),summary_es:$("summaryEs").value.trim(),content_es:$("contentEs").value.trim(),source_title:$("sourceTitle").value.trim()||null,source_url:sourceUrl?sourceUrl.replace(/[?&]utm_[^&]+/g,"").replace(/[?&]$/,""):null,status,updated_at:new Date().toISOString()};if(preserveStatus){if(!id){say("editorMessage","No hay un artículo existente que actualizar.");return;}const {data:current,error:statusError}=await client.from("articles").select("status,slug").eq("id",id).single();if(statusError){say("editorMessage","No se pudo conservar el estado: "+statusError.message);return;}payload.status=current.status;payload.slug=current.slug;if(["approved","published"].includes(current.status)){const gateMessage=editorialGate(payload);if(gateMessage){say("editorMessage",gateMessage);return;}}}
  if((status==="approved"||status==="published")&&!preserveStatus){const gateMessage=editorialGate(payload);if(gateMessage){say("editorMessage",gateMessage);return;}}
  if(status==="published"&&!preserveStatus){
    if(!id){say("editorMessage","Guarda y aprueba el artículo antes de publicarlo.");return;}
    const {data:current,error:statusError}=await client.from("articles").select("status").eq("id",id).single();
    if(statusError){say("editorMessage","No se pudo comprobar el estado del artículo: "+statusError.message);return;}
    if(current.status!=="approved"){say("editorMessage","Solo se pueden publicar artículos previamente aprobados.");return;}
    if(!window.confirm("Vas a publicar este artículo en la web pública. ¿Confirmas la publicación?"))return;
  }
  let query;
  if(id){
    query=client.from("articles").update(payload).eq("id",id);
  }else{
    const {data:existing,error:lookupError}=await client.from("articles").select("id").eq("slug",payload.slug).maybeSingle();
    if(lookupError){say("editorMessage",lookupError.message);return;}
    query=existing
      ?client.from("articles").update(payload).eq("id",existing.id)
      :client.from("articles").insert(payload);
  }
  const {error}=await query;
  if(error){
    say("editorMessage",error.message);
    return;
  }

  let successMessage=preserveStatus
    ?"Cambios guardados sin modificar el estado de publicación."
    :({draft:"Borrador guardado.",pending:"Artículo enviado a revisión.",approved:"Artículo aprobado. Sigue sin publicarse.",published:"Artículo publicado y visible en la web."}[status]||"Artículo actualizado.");

  if(status==="published"&&!preserveStatus){
    say("editorMessage","Artículo publicado en la web. Enviando a Facebook e Instagram…");
    const {data:socialData,error:socialError}=await client.functions.invoke("publish-article-social",{body:{article_id:id}});
    if(socialError){
      say("globalMessage","El artículo ya está publicado en la web, pero no se pudo completar el envío automático a redes. No vuelvas a publicarlo; revisa el estado de redes antes de reintentar.");
    }else{
      const results=Array.isArray(socialData?.results)?socialData.results:[];
      const published=results.filter(item=>item.status==="published").map(item=>item.platform);
      const failed=results.filter(item=>["failed","error","publishing"].includes(item.status));
      const skipped=results.filter(item=>item.duplicate_prevented);
      const summary=[
        published.length?"Publicado en: "+published.join(", "):"",
        skipped.length?"Ya existía una publicación y se evitó duplicarla.":"",
        failed.length?"Hay una red pendiente de revisión; consulta el registro de publicaciones.":""
      ].filter(Boolean).join(" ");
      say("globalMessage",summary||"Artículo publicado. Se ha comprobado el envío a redes.");
    }
  }else{
    say("editorMessage",successMessage);
  }

  $("articleForm").hidden=true;
  await loadArticles();
}


async function loadBriefings(){
  const box=$("briefingList");if(!box)return;
  const {data,error}=await client.from("articles").select("id,title,summary,status,author,created_at,updated_at").eq("category","Evoford Briefing").order("updated_at",{ascending:false});
  if(error){box.innerHTML='<p class="muted">No se pudieron cargar las ediciones: '+safe(error.message)+'</p>';return;}
  const labels={draft:"Borrador",pending:"En revisión",approved:"Aprobado",published:"Publicado",rejected:"Descartado"};
  box.innerHTML=data?.length?data.map(item=>'<article class="item"><div><h3>'+safe(item.title)+'</h3><p>'+safe(item.author||"Evoford News")+' · '+new Date(item.updated_at||item.created_at).toLocaleDateString("es-GB")+' · <span class="pill">'+safe(labels[item.status]||item.status)+'</span></p>'+(item.summary?'<p>'+safe(item.summary)+'</p>':'')+'</div><div class="item-actions"><button type="button" class="secondary" data-briefing-edit="'+item.id+'">Editar edición</button></div></article>').join(""):'<p class="muted">Todavía no hay ediciones. Crea la primera cuando tengas el guion y los temas verificados.</p>';
  box.querySelectorAll("[data-briefing-edit]").forEach(button=>button.addEventListener("click",async()=>{
    const {data:article,error}=await client.from("articles").select("*").eq("id",button.dataset.briefingEdit).single();
    if(error){say("globalMessage","No se pudo abrir la edición: "+error.message);return;}
    document.querySelectorAll(".tab").forEach(tab=>tab.classList.toggle("active",tab.dataset.tab==="articles"));
    ["overview","articles","comments","briefing","inbox","sources","submissions","directory","courses","ads"].forEach(key=>{const panel=$(key+"Tab");if(panel)panel.hidden=key!=="articles";});
    editArticle(article);say("formHeading","Editar Evoford Briefing");
  }));
}
function openNewBriefing(){
  document.querySelectorAll(".tab").forEach(tab=>tab.classList.toggle("active",tab.dataset.tab==="articles"));
  ["overview","articles","comments","opinionAuthors","briefing","inbox","sources","submissions","directory","courses","ads","printEdition"].forEach(key=>{const panel=$(key+"Tab");if(panel)panel.hidden=key!=="articles";});
  editArticle(null);$("category").value="Evoford Briefing";$("formHeading").textContent="Nueva edición · Evoford Briefing";$("author").value="Evoford News";
  $("summary").placeholder="Resumen breve de la edición semanal…";
  $("content").placeholder="Escribe aquí el guion y la transcripción de la edición. Incluye apertura, noticias seleccionadas, contexto, cierre y fuentes verificadas…";
  $("title").placeholder="Evoford Briefing · Semana del…";
}

async function runRssImport(){
  const button=$("runRssBtn");
  button.disabled=true;
  say("rssRunMessage","Consultando fuentes RSS activas…");
  try{
    const {data,error}=await client.functions.invoke("rss-ingest",{body:{}});
    if(error) throw error;
    const imported=Number(data?.imported||0);
    const checked=Number(data?.checked_sources||0);
    const results=Array.isArray(data?.results)?data.results:[];
    const failed=results.filter(x=>x.error);
    const invalid=results.reduce((n,x)=>n+Number(x.invalid||0),0);
    const duplicates=results.reduce((n,x)=>n+Number(x.duplicates||0),0);
    const duration=Math.max(0,...results.map(x=>Number(x.duration_ms||0)));
    const details=results.map(x=>{
      const time=(Number(x.duration_ms||0)/1000).toFixed(1)+" s";
      return "• "+x.source+": "+(x.error?"ERROR · "+x.error:Number(x.imported||0)+" nuevas · "+Number(x.duplicates||0)+" repetidas · "+Number(x.invalid||0)+" inválidas")+" · "+time;
    }).join("\n");
    const summary="Proceso terminado: "+imported+" noticias nuevas de "+checked+" fuentes. Repetidas: "+duplicates+". Inválidas: "+invalid+".";
    say("rssRunMessage",summary+"\n"+(failed.length?"Fuentes con errores:":"Detalle por fuente:")+"\n"+details);
    await loadInbox();
  }catch(error){
    say("rssRunMessage","No se pudo importar: "+(error.message||"Error desconocido")+". Comprueba el despliegue de rss-ingest.");
  }finally{
    button.disabled=false;
  }
}
function editorialSuggestion(item){
  const text=(item.title+" "+(item.summary||"")).toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"");
  const rules=[
    ["Economía",["economia","mercado","bolsa","acciones","empresa","empresas","inflacion","banco","inversion","opv","empleo","comercio","pib","financiero"]],
    ["Política",["gobierno","presidente","senado","senador","parlamento","elecciones","partido","ministro","congreso","vox","pp ","psoe","democrata","republicano"]],
    ["Seguridad",["policia","policial","detenido","detenidos","ataque","explosion","bomba","terrorismo","heridos","muertos","emergencia","rescate","fugitivo"]],
    ["Tecnología",["tecnologia","inteligencia artificial","software","chip","nvidia","anthropic","internet","ciberseguridad","digital"]],
    ["Clima",["clima","climatico","temperatura","olas de calor","viento","inundacion","sequía","sequía","emisiones","energia renovable"]],
    ["Sociedad",["sociedad","colegios","escuelas","vivienda","sanidad","educacion","huelga","cultura","festival","restaurante","concurso","actor","actriz","fallece","muere"]],
    ["Opinión",["opinion","columna","editorial","debate |"]]
  ];
  let category="Internacional";
  for(const [name,words] of rules){if(words.some(word=>text.includes(word))){category=name;break;}}
  const countries=[
    ["España",["espana","madrid","barcelona","oviedo","el hierro","valladolid","andalucia","cataluna"]],
    ["Estados Unidos",["estados unidos","ee uu","misisipi","mississippi","brooklyn","nueva york","washington","nasdaq"]],
    ["Ucrania",["ucrania","kiev","kyiv"]],
    ["Rusia",["rusia","moscu","kremlin"]],
    ["Italia",["italia","italiano","italiana","roma"]],
    ["Reino Unido",["reino unido","britan","londres","irlanda del norte"]],
    ["Francia",["francia","paris"]],
    ["Alemania",["alemania","berlin"]],
    ["México",["mexico","mexicano","mexicana"]],
    ["Brasil",["brasil","brasileno","brasilena"]],
    ["Argentina",["argentina","argentino","argentina"]],
    ["Chile",["chile","chileno","chilena"]],
    ["Colombia",["colombia","colombiano","colombiana"]]
  ];
  const country=countries.find(([name,terms])=>terms.some(term=>text.includes(term)))?.[0]||"";
  let region="";
  if(["España","Italia","Reino Unido","Francia","Alemania","Ucrania","Rusia"].includes(country)) region="Europa";
  else if(country==="Estados Unidos"||country==="México") region="América del Norte";
  else if(["Brasil","Argentina","Chile","Colombia"].includes(country)) region="América Latina";
  else if(/africa|africano|africana|sahel/.test(text)) region="África";
  else if(/asia|china|japon|india|corea/.test(text)) region="Asia";
  return {category,country,region};
}

async function loadInbox(){
  const [{data,error},{data:sources},{data:articles,error:articlesError}] = await Promise.all([
    client.from("imported_items").select("*").order("created_at",{ascending:false}),
    client.from("rss_sources").select("id,name,category"),
    client.from("articles").select("id,title,source_url,status")
  ]);
  if(error){$("inboxList").innerHTML=`<p class="muted">${safe(error.message)}</p>`;return;}
  if(articlesError){$("inboxList").innerHTML=`<p class="muted">No se pudo comprobar la relación con los borradores: ${safe(articlesError.message)}</p>`;return;}
  const sourceMap=new Map((sources||[]).map(source=>[String(source.id),source]));
  const articleBySource=new Map((articles||[]).filter(a=>a.source_url).map(a=>[a.source_url,a]));
  $("inboxList").innerHTML=data.length?data.map(n=>{
    const source=sourceMap.get(String(n.source_id));
    const linkedArticle=articleBySource.get(n.article_url);
    const guess=editorialSuggestion(n);
    const suggested=n.suggested_category||guess.category;
    const country=n.country||guess.country;
    const region=n.region||guess.region;
    const workflowLabel=linkedArticle?"Borrador vinculado · "+({draft:"Borrador",pending:"En revisión",approved:"Aprobado",published:"Publicado",rejected:"Descartado"}[linkedArticle.status]||linkedArticle.status):"Pendiente de borrador";
    const action=linkedArticle
      ?`<button type="button" class="secondary" data-open-article="${linkedArticle.id}">Abrir borrador</button>`
      :`<button type="button" class="secondary" data-draft="${n.id}">Preparar artículo propio</button>`;
    return `<article class="item"><div><h3>${safe(n.title)}</h3><p>${safe(source?.name||"Fuente RSS")} · Sección sugerida: ${safe(suggested)} · <a href="${safe(n.article_url)}" target="_blank" rel="noopener noreferrer">Consultar fuente original</a> · <span class="pill">${safe(n.status)}</span> · <span class="rss-workflow-pill ${linkedArticle?"linked":"waiting"}">${safe(workflowLabel)}</span></p>${n.summary?`<p class="rss-extract"><strong>Extracto disponible del RSS (${n.summary.length} caracteres):</strong> ${safe(n.summary)}</p><p class="muted">Este texto es material de consulta de la fuente; no cuenta como redacción propia para aprobar.</p>`:"<p class='muted'>El RSS no proporciona un extracto de texto.</p>"}<p>Clasificación orientativa: ${safe(country||"País por verificar")} · ${safe(region||"Región por verificar")}</p></div><div class="item-actions">${action}<button class="secondary" data-reject="${n.id}">Descartar</button></div></article>`;
  }).join(""):'<p class="muted">No hay noticias importadas. Añade fuentes RSS activas e inicia una importación.</p>';
}

async function loadSubmissions(){const {data,error}=await client.from("article_submissions").select("*").order("created_at",{ascending:false});if(error){$("submissionsList").innerHTML='<p class="muted">No se pudieron cargar: '+safe(error.message)+'</p>';return;}$("submissionsList").innerHTML=data.length?data.map(s=>'<article class="item"><div><h3>'+safe(s.title)+'</h3><p>'+safe(s.sender_name)+' · '+safe(s.sender_email)+' · '+safe(s.submission_type)+' · '+new Date(s.created_at).toLocaleString("es-ES")+' · <span class="pill">'+safe(s.status)+'</span></p><p>'+safe(s.body.slice(0,240))+(s.body.length>240?"…":"")+'</p><p class="muted">'+(s.attachment_paths||[]).length+' adjunto(s)</p></div><div class="item-actions">'+(s.status==="received"?'<button class="secondary" data-convert-sub="'+s.id+'">Convertir en borrador</button><button class="secondary" data-reject-sub="'+s.id+'">Descartar</button>':'')+((s.attachment_paths||[]).length?'<button class="secondary" data-files-sub="'+s.id+'">Ver adjuntos</button>':'')+'<button class="secondary danger" data-delete-sub="'+s.id+'">Eliminar</button></div></article>').join(""):'<p class="muted">No hay envíos recibidos.</p>';}
async function handleSubmissionAction(e){const c=e.target.closest("[data-convert-sub]"),r=e.target.closest("[data-reject-sub]"),f=e.target.closest("[data-files-sub]"),d=e.target.closest("[data-delete-sub]");if(d){if(!window.confirm("¿Eliminar definitivamente este envío y sus archivos adjuntos? Esta acción no se puede deshacer."))return;d.disabled=true;const {data:record,error:readError}=await client.from("article_submissions").select("attachment_paths").eq("id",d.dataset.deleteSub).single();if(readError){say("globalMessage","No se pudo leer el envío: "+readError.message);d.disabled=false;return;}const paths=record.attachment_paths||[];if(paths.length){const {error:storageError}=await client.storage.from("news-submissions").remove(paths);if(storageError){say("globalMessage","No se pudieron eliminar los adjuntos: "+storageError.message);d.disabled=false;return;}}const {error:deleteError}=await client.from("article_submissions").delete().eq("id",d.dataset.deleteSub);if(deleteError){say("globalMessage","No se pudo eliminar el envío: "+deleteError.message);d.disabled=false;return;}say("globalMessage","Envío y adjuntos eliminados definitivamente.");await loadSubmissions();return;}if(c){const {data:s,error}=await client.from("article_submissions").select("*").eq("id",c.dataset.convertSub).single();if(error){say("globalMessage",error.message);return;}const {data:a,error:ie}=await client.from("articles").insert({title:s.title,slug:slugify(s.title)+"-"+s.id.slice(0,8),category:s.submission_type==="opinion"?"Opinión":"Internacional",author:s.sender_name,summary:"Envío recibido de "+s.sender_name+" ("+s.sender_email+"). Pendiente de edición y verificación.",content:s.body,language:"es",source_title:"Envío externo",status:"draft",updated_at:new Date().toISOString()}).select("id").single();if(ie){say("globalMessage","No se pudo crear el borrador: "+ie.message);return;}const {error:ue}=await client.from("article_submissions").update({status:"converted",article_id:a.id}).eq("id",s.id);if(ue){say("globalMessage","Borrador creado, pero no se pudo vincular: "+ue.message);return;}await Promise.all([loadSubmissions(),loadArticles()]);document.querySelector('[data-tab="articles"]').click();const {data:created}=await client.from("articles").select("*").eq("id",a.id).single();if(created)editArticle(created);say("globalMessage","Envío convertido en borrador. Revísalo antes de aprobarlo.");return;}if(r){if(!confirm("¿Descartar este envío?"))return;const {error}=await client.from("article_submissions").update({status:"rejected"}).eq("id",r.dataset.rejectSub);if(error)say("globalMessage",error.message);await loadSubmissions();return;}if(f){const {data:s}=await client.from("article_submissions").select("attachment_paths").eq("id",f.dataset.filesSub).single();let count=0;for(const path of s.attachment_paths||[]){const {data,error}=await client.storage.from("news-submissions").createSignedUrl(path,300);if(!error){window.open(data.signedUrl,"_blank","noopener");count++;}}if(!count)say("globalMessage","No se pudieron abrir los adjuntos.");}}

function closeRssEdit(){ $("rssEditModal").hidden=true; $("rssEditForm").reset(); $("rssEditMessage").textContent=""; }
$("closeRssEdit")?.addEventListener("click",closeRssEdit);
$("cancelRssEdit")?.addEventListener("click",closeRssEdit);
$("rssEditModal")?.addEventListener("click",event=>{if(event.target===$("rssEditModal"))closeRssEdit();});
$("rssEditForm")?.addEventListener("submit",async event=>{
  event.preventDefault();
  const id=$("rssEditId").value;
  const name=$("rssEditName").value.trim();
  const feedUrl=$("rssEditUrl").value.trim();
  const category=$("rssEditCategory").value.trim()||"General";
  if(!id||!name||!feedUrl){$("rssEditMessage").textContent="Completa todos los campos.";return;}
  let parsedUrl;
  try{parsedUrl=new URL(feedUrl);}catch{$("rssEditMessage").textContent="La URL del feed no es válida.";return;}
  if(!["https:","http:"].includes(parsedUrl.protocol)){$("rssEditMessage").textContent="El feed debe usar http:// o https://.";return;}
  const save=$("saveRssEdit");save.disabled=true;$("rssEditMessage").textContent="Guardando cambios…";
  const {error}=await client.from("rss_sources").update({name,feed_url:feedUrl,category}).eq("id",id);
  save.disabled=false;
  if(error){$("rssEditMessage").textContent="No se pudo actualizar la fuente: "+error.message;return;}
  $("sourceMessage").textContent="Fuente actualizada. La nueva dirección se utilizará en próximas importaciones.";
  closeRssEdit();await loadSources();
});
function formatRssDate(value){
  if(!value)return "Nunca";
  const date=new Date(value);
  return Number.isNaN(date.getTime())?"Fecha no disponible":date.toLocaleString("es-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/London"});
}
async function loadSources(){
  const [sourcesResult,itemsResult]=await Promise.all([
    client.from("rss_sources").select("*").order("created_at",{ascending:false}),
    client.from("imported_items").select("source_id,imported_at,status").order("imported_at",{ascending:false})
  ]);
  const {data,error}=sourcesResult;
  if(error){$("sourceList").innerHTML=`<p class="muted">${safe(error.message)}</p>`;return;}
  if(itemsResult.error){
    $("sourceList").innerHTML='<p class="muted">No se pudieron consultar las métricas de noticias: '+safe(itemsResult.error.message)+'</p>';
    return;
  }
  const now=Date.now(),stats=new Map();
  (itemsResult.data||[]).forEach(item=>{
    if(!item.source_id)return;
    const entry=stats.get(item.source_id)||{total:0,last24h:0,pending:0,lastImported:null};
    entry.total++;
    const importedAt=item.imported_at?new Date(item.imported_at):null;
    if(importedAt&&!Number.isNaN(importedAt.getTime())){
      if(!entry.lastImported||importedAt>new Date(entry.lastImported))entry.lastImported=item.imported_at;
      if(now-importedAt.getTime()<=24*60*60*1000)entry.last24h++;
    }
    if(item.status==="pending")entry.pending++;
    stats.set(item.source_id,entry);
  });
  const activeCount=data.filter(s=>s.active).length;
  const totalItems=(itemsResult.data||[]).length;
  const sourcesWithItems=data.filter(s=>(stats.get(s.id)?.total||0)>0).length;
  $("rssSourceSummary").innerHTML=[
    ["Fuentes configuradas",data.length],
    ["Activas",activeCount],
    ["Con noticias guardadas",sourcesWithItems],
    ["Noticias almacenadas",totalItems]
  ].map(([label,value])=>'<div class="rss-source-stat"><strong>'+value+'</strong><span>'+label+'</span></div>').join("");
  $("sourceList").innerHTML=data.length?data.map(s=>{
    const m=stats.get(s.id)||{total:0,last24h:0,pending:0,lastImported:null};
    const health=m.total===0?'<span class="rss-health no-data">Sin registros</span>':m.last24h>0?'<span class="rss-health recent">Actividad en 24 h</span>':'<span class="rss-health quiet">Sin novedades en 24 h</span>';
    return '<article class="item rss-source-item"><div class="rss-source-main"><h3>'+safe(s.name)+'</h3><p class="rss-source-url">'+safe(s.feed_url)+'</p><p class="rss-source-meta">'+safe(s.category||"General")+' · '+(s.active?'<span class="pill">Activa</span>':'<span class="pill">Pausada</span>')+' · '+health+'</p><div class="rss-source-metrics"><span><strong>'+m.total+'</strong> total</span><span><strong>'+m.last24h+'</strong> últimas 24 h</span><span><strong>'+m.pending+'</strong> pendientes</span><span><strong>'+safe(formatRssDate(m.lastImported))+'</strong> última noticia</span></div></div><div class="item-actions"><button type="button" class="secondary" data-edit-source="'+safe(s.id)+'">Editar</button><button type="button" class="secondary" data-toggle-source="'+safe(s.id)+'">'+(s.active?"Pausar":"Activar")+'</button><button type="button" class="secondary" data-delete-source="'+safe(s.id)+'">Eliminar fuente</button></div></article>';
  }).join(""):'<p class="muted">Aún no hay fuentes RSS configuradas.</p>';
  $("sourceList").querySelectorAll("[data-toggle-source]").forEach(button=>button.addEventListener("click",async()=>{
    const source=data.find(s=>String(s.id)===button.dataset.toggleSource);
    if(!source)return;
    button.disabled=true;
    const {error}=await client.from("rss_sources").update({active:!source.active}).eq("id",source.id);
    if(error){say("sourceMessage","No se pudo cambiar el estado: "+error.message);button.disabled=false;return;}
    say("sourceMessage",source.active?"Fuente pausada. No se consultará en próximas importaciones.":"Fuente activada. Volverá a consultarse en próximas importaciones.");
    await loadSources();
  }));
  $("sourceList").querySelectorAll("[data-edit-source]").forEach(button=>button.addEventListener("click",()=>{
    const source=data.find(s=>String(s.id)===button.dataset.editSource);
    if(!source)return;
    $("rssEditId").value=source.id;
    $("rssEditName").value=source.name||"";
    $("rssEditUrl").value=source.feed_url||"";
    $("rssEditCategory").value=source.category||"General";
    $("rssEditMessage").textContent="";
    $("rssEditModal").hidden=false;
    $("rssEditModal").scrollIntoView({behavior:"smooth",block:"center"});
    $("rssEditName").focus();
  }));
  $("sourceList").querySelectorAll("[data-delete-source]").forEach(button=>button.addEventListener("click",async()=>{
    const source=data.find(s=>String(s.id)===button.dataset.deleteSource);
    if(!source||!window.confirm(`¿Eliminar la fuente RSS «${source.name}»? Dejará de importarse en futuras consultas. Las noticias que ya se importaron se conservarán en la bandeja.`))return;
    button.disabled=true;
    const {error}=await client.from("rss_sources").delete().eq("id",source.id);
    if(error){say("sourceMessage","No se pudo eliminar la fuente: "+error.message);button.disabled=false;return;}
    say("sourceMessage","Fuente eliminada. Las noticias importadas anteriormente se han conservado.");
    await Promise.all([loadSources(),loadInbox()]);
  }));
}
async function addSource(e){
  e.preventDefault();const payload={name:$("sourceName").value.trim(),feed_url:$("feedUrl").value.trim(),category:$("sourceCategory").value};
  const {error}=await client.from("rss_sources").insert(payload);
  say("sourceMessage",error?error.message:"Fuente añadida. La importación automática se conectará en la siguiente fase.");
  if(!error){$("sourceForm").reset();await loadSources();}
}

function openDirectoryEdit(item){
  $("directoryEditId").value=item.id;
  $("directoryEditName").value=item.name||"";
  $("directoryEditSlug").value=item.slug||"";
  $("directoryEditCategory").value=(item.category==="Instituciones dominicanas"?"Instituciones":item.category==="Negocios dominicanos"?"Negocios":item.category)||"Instituciones";
  $("directoryEditType").value=item.listing_type||"community";
  $("directoryEditCity").value=item.city||"";
  $("directoryEditCountry").value=item.country||"";
  $("directoryEditPostcode").value=item.postcode||"";
  $("directoryEditAddress").value=item.address||"";
  $("directoryEditPhone").value=item.phone||"";
  $("directoryEditEmail").value=item.email||"";
  $("directoryEditWebsite").value=item.website||"";
  $("directoryEditDescription").value=item.description||"";
  $("directoryEditServices").value=Array.isArray(item.services)?item.services.join("\n"):"";
  $("directoryEditHours").value=item.opening_hours||"";
  $("directoryEditImage").value=item.image_url||"";
  $("directoryEditStatus").value=item.status||"draft";
  $("directoryEditSponsored").checked=Boolean(item.sponsored);
  $("directoryEditMessage").textContent="";
  $("directoryEditPanel").hidden=false;
  $("directoryEditPanel").scrollIntoView({behavior:"smooth",block:"start"});
  $("directoryEditName").focus();
}
function closeDirectoryEdit(){ $("directoryEditPanel").hidden=true; $("directoryEditForm").reset(); $("directoryEditMessage").textContent=""; }
$("closeDirectoryEdit")?.addEventListener("click",closeDirectoryEdit);
$("cancelDirectoryEdit")?.addEventListener("click",closeDirectoryEdit);
$("directoryEditForm")?.addEventListener("submit",async event=>{
  event.preventDefault();
  const id=$("directoryEditId").value;
  const name=$("directoryEditName").value.trim();
  const slug=$("directoryEditSlug").value.trim();
  if(!id||!name||!slug){$("directoryEditMessage").textContent="El nombre y el identificador URL son obligatorios.";return;}
  const website=$("directoryEditWebsite").value.trim();
  const imageUrl=$("directoryEditImage").value.trim();
  for(const [label,value] of [["Sitio web",website],["Imagen",imageUrl]]){
    if(value){try{const u=new URL(value);if(!["http:","https:"].includes(u.protocol))throw new Error();}catch{$("directoryEditMessage").textContent=label+" debe ser una URL válida.";return;}}
  }
  const status=$("directoryEditStatus").value;
  const payload={
    name,slug,category:$("directoryEditCategory").value,listing_type:$("directoryEditType").value,
    city:$("directoryEditCity").value.trim()||null,country:$("directoryEditCountry").value||null,postcode:$("directoryEditPostcode").value.trim()||null,
    address:$("directoryEditAddress").value.trim()||null,phone:$("directoryEditPhone").value.trim()||null,
    email:$("directoryEditEmail").value.trim()||null,website:website||null,
    description:$("directoryEditDescription").value.trim(),services:$("directoryEditServices").value.split("\n").map(x=>x.trim()).filter(Boolean),
    opening_hours:$("directoryEditHours").value.trim()||null,image_url:imageUrl||null,
    status,sponsored:$("directoryEditSponsored").checked,
    verified_at:status==="published"?new Date().toISOString():null,updated_at:new Date().toISOString()
  };
  const save=$("saveDirectoryEdit");save.disabled=true;$("directoryEditMessage").textContent="Guardando cambios…";
  const {error}=await client.from("directory_listings").update(payload).eq("id",id);
  save.disabled=false;
  if(error){$("directoryEditMessage").textContent="No se pudo guardar la ficha: "+error.message;return;}
  say("globalMessage","Ficha actualizada correctamente.");closeDirectoryEdit();await loadDirectoryAdmin();
});

let courseEnquiries=[];
function courseStatusLabel(status){return ({received:"Recibida",contacted:"Contactada",enrolled:"Matriculada",closed:"Cerrada",discarded:"Descartada"})[status]||status;}
function filterCourses(){
 const q=($("courseSearch")?.value||"").trim().toLocaleLowerCase("es");
 const status=$("courseStatusFilter")?.value||"";
 const filtered=courseEnquiries.filter(x=>(!status||x.status===status)&&[x.full_name,x.email,x.course_interest,x.message,x.internal_notes].some(v=>String(v||"").toLocaleLowerCase("es").includes(q)));
 $("courseCount").textContent=filtered.length+" de "+courseEnquiries.length+" solicitudes";
 const counts={received:0,contacted:0,enrolled:0,closed:0,discarded:0};courseEnquiries.forEach(x=>{if(counts[x.status]!==undefined)counts[x.status]++;});
 $("courseStats").innerHTML=[["Recibidas",counts.received],["Contactadas",counts.contacted],["Matriculadas",counts.enrolled],["Cerradas",counts.closed],["Descartadas",counts.discarded]].map(([label,n])=>'<div class="course-stat"><strong>'+n+'</strong><span>'+label+'</span></div>').join("");
 $("courseEnquiryList").innerHTML=filtered.length?filtered.map(x=>{
  const date=x.created_at?new Date(x.created_at).toLocaleString("es-GB",{dateStyle:"medium",timeStyle:"short"}):"Fecha no disponible";
  return '<article class="item course-enquiry-card"><div class="course-enquiry-main"><p class="eyebrow">'+safe(date)+' · '+safe(courseStatusLabel(x.status))+'</p><h3>'+safe(x.full_name)+'</h3><p><a href="mailto:'+safe(x.email)+'">'+safe(x.email)+'</a></p><p><strong>Curso:</strong> '+safe(x.course_interest)+'</p><p>'+safe(x.message).replace(/\n/g,"<br>")+'</p></div><div class="course-enquiry-manage"><label>Estado<select class="course-card-status" data-course-id="'+safe(x.id)+'"><option value="received" '+(x.status==="received"?"selected":"")+'>Recibida</option><option value="contacted" '+(x.status==="contacted"?"selected":"")+'>Contactada</option><option value="enrolled" '+(x.status==="enrolled"?"selected":"")+'>Matriculada</option><option value="closed" '+(x.status==="closed"?"selected":"")+'>Cerrada</option><option value="discarded" '+(x.status==="discarded"?"selected":"")+'>Descartada</option></select></label><label>Notas internas<textarea class="course-card-notes" data-course-notes="'+safe(x.id)+'" rows="3" maxlength="3000" placeholder="Ej.: enviar precio, llamar el viernes, pendiente de financiación…">'+safe(x.internal_notes||"")+'</textarea></label><button type="button" class="secondary" data-save-course-notes="'+safe(x.id)+'">Guardar notas</button><div class="course-danger-actions"><button type="button" class="secondary" data-discard-course="'+safe(x.id)+'">Descartar solicitud</button><button type="button" class="danger" data-delete-course="'+safe(x.id)+'">Eliminar definitivamente</button></div></div></article>';
 }).join(""):'<p class="muted">No hay solicitudes que coincidan con estos filtros.</p>';
}

function exportCoursesCsv(){
 const rows=[["Fecha","Nombre","Correo","Curso","Consulta","Estado","Notas internas"],...courseEnquiries.map(x=>[x.created_at?new Date(x.created_at).toISOString():"",x.full_name,x.email,x.course_interest,x.message,courseStatusLabel(x.status),x.internal_notes||""])];
 const csv="\uFEFF"+rows.map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");
 const blob=new Blob([csv],{type:"text/csv;charset=utf-8"});
 const url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download="evoford-solicitudes-formacion.csv";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
}

let academyProjectSubmissions=[];
const academyRubricLabels=[
 "Problema y usuario claramente definidos",
 "Prototipo funcional o proceso reproducible",
 "Prueba y resultados registrados",
 "Precisión, seguridad, privacidad y supervisión",
 "Métrica antes/después y próximos pasos"
];
function filterAcademyProjects(){
 const q=($("academyProjectSearch")?.value||"").trim().toLocaleLowerCase("es"),status=$("academyProjectStatus")?.value||"";
 const rows=academyProjectSubmissions.filter(x=>(!status||x.status===status)&&[x.student_name,x.student_email,x.project_name,x.problem,x.solution].some(v=>String(v||"").toLocaleLowerCase("es").includes(q)));
 const counts={pending_review:0,approved:0,revision_requested:0};academyProjectSubmissions.forEach(x=>{if(counts[x.status]!==undefined)counts[x.status]++;});
 $("academyProjectStats").innerHTML=[["Pendientes",counts.pending_review],["Aprobados",counts.approved],["Con mejoras",counts.revision_requested]].map(([label,n])=>'<div class="course-stat"><strong>'+n+'</strong><span>'+label+'</span></div>').join("");
 $("academyProjectCount").textContent=rows.length+" de "+academyProjectSubmissions.length+" proyectos";
 $("academyProjectList").innerHTML=rows.length?rows.map(x=>{
  const date=x.created_at?new Date(x.created_at).toLocaleString("es-GB",{dateStyle:"medium",timeStyle:"short"}):"Fecha no disponible";
  const rubric=x.rubric||{};
  const options=(value)=>[0,1,2].map(n=>'<option value="'+n+'" '+(Number(value??0)===n?'selected':'')+'>'+n+' · '+(n===0?'No demostrado':n===1?'Parcial':'Con evidencia')+'</option>').join("");
  return '<article class="item academy-project-card"><div class="academy-project-submission"><p class="eyebrow">'+safe(date)+' · '+safe(x.status==="approved"?"Aprobado":x.status==="revision_requested"?"Necesita mejoras":"Pendiente de revisión")+'</p><h3>'+safe(x.project_name)+'</h3><p><strong>'+safe(x.student_name)+'</strong> · <a href="mailto:'+safe(x.student_email)+'">'+safe(x.student_email)+'</a></p><p class="muted">Curso: '+safe(x.course_slug)+' · Test: '+(x.quiz_score===null||x.quiz_score===undefined?'Sin nota':safe(x.quiz_score)+'/5')+'</p><details><summary>Ver proyecto y evidencia</summary><h4>Problema</h4><p>'+safe(x.problem).replace(/\n/g,"<br>")+'</p><h4>Solución propuesta</h4><p>'+safe(x.solution).replace(/\n/g,"<br>")+'</p><h4>Cómo medirá el resultado</h4><p>'+safe(x.measurement).replace(/\n/g,"<br>")+'</p><h4>Resultado / evidencia aportada</h4><p>'+safe(x.evidence||"No aportada").replace(/\n/g,"<br>")+'</p></details></div><div class="academy-project-review"><label>Resultado de la revisión<select data-project-status="'+safe(x.id)+'"><option value="pending_review" '+(x.status==="pending_review"?"selected":"")+'>Pendiente</option><option value="approved" '+(x.status==="approved"?"selected":"")+'>Aprobar proyecto</option><option value="revision_requested" '+(x.status==="revision_requested"?"selected":"")+'>Solicitar mejoras</option></select></label><div class="academy-rubric"><strong>Rúbrica · 0 a 2 por criterio</strong>'+academyRubricLabels.map((label,i)=>'<label>'+safe(label)+'<select data-project-rubric="'+safe(x.id)+'" data-criterion="'+i+'">'+options(rubric[String(i)])+'</select></label>').join("")+'</div><p class="academy-project-total">Puntuación: <strong data-project-total="'+safe(x.id)+'">'+(x.final_score??Object.values(rubric).reduce((a,b)=>a+Number(b||0),0))+'/10</strong></p><label>Comentarios para el alumno<textarea data-project-notes="'+safe(x.id)+'" rows="4" maxlength="4000" placeholder="Resumen de la evaluación y recomendaciones…">'+safe(x.reviewer_notes||"")+'</textarea></label><button type="button" data-save-project-review="'+safe(x.id)+'">Guardar y publicar resultado</button></div></article>';
 }).join(""):'<p class="muted">No hay proyectos con estos filtros.</p>';
 $("academyProjectList").querySelectorAll("[data-project-rubric]").forEach(sel=>sel.addEventListener("change",()=>updateProjectTotal(sel.dataset.projectRubric)));
}
function updateProjectTotal(id){
 const total=Array.from($("academyProjectList").querySelectorAll('[data-project-rubric="'+id+'"]')).reduce((n,s)=>n+Number(s.value||0),0);
 const node=$("academyProjectList").querySelector('[data-project-total="'+id+'"]');if(node)node.textContent=total+"/10";
}
async function loadAcademyProjects(){
 const root=$("academyProjectList");if(!root)return;root.innerHTML='<p class="muted">Cargando proyectos…</p>';
 const {data,error}=await client.from("academy_project_submissions").select("*").order("created_at",{ascending:false});
 if(error){root.innerHTML='<p class="muted">No se pudieron cargar los proyectos: '+safe(error.message)+'</p>';return;}
 academyProjectSubmissions=data||[];filterAcademyProjects();
}
async function saveAcademyProjectReview(id){
 const item=academyProjectSubmissions.find(x=>x.id===id);if(!item)return;
 const rubric={};$("academyProjectList").querySelectorAll('[data-project-rubric="'+id+'"]').forEach(s=>rubric[s.dataset.criterion]=Number(s.value));
 const final_score=Object.values(rubric).reduce((a,b)=>a+b,0);
 const status=$("academyProjectList").querySelector('[data-project-status="'+id+'"]').value;
 const reviewer_notes=$("academyProjectList").querySelector('[data-project-notes="'+id+'"]').value.trim();
 if(status==="approved"&&final_score<8){if(!confirm("La puntuación es "+final_score+"/10. El objetivo recomendado es 8/10. ¿Quieres aprobarlo igualmente?"))return;}
 if(status==="revision_requested"&&!reviewer_notes){say("globalMessage","Añade comentarios para indicar al alumno qué debe mejorar.");return;}
 const button=$("academyProjectList").querySelector('[data-save-project-review="'+id+'"]');button.disabled=true;
 const {error}=await client.from("academy_project_submissions").update({rubric,final_score,status,reviewer_notes,reviewed_by:currentUser.email,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",id);
 button.disabled=false;
 if(error){say("globalMessage","No se pudo guardar la evaluación: "+error.message);return;}
 say("globalMessage",status==="approved"?"Proyecto aprobado. El resultado ya está disponible para el alumno.":status==="revision_requested"?"Se han enviado las indicaciones de mejora al espacio del alumno.":"Revisión guardada.");
 await loadAcademyProjects();
}
async function loadCourses(){
 const root=$("courseEnquiryList");if(!root)return;
 root.innerHTML='<p class="muted">Cargando solicitudes…</p>';
 const {data,error}=await client.from("course_enquiries").select("*").order("created_at",{ascending:false});
 if(error){root.innerHTML='<p class="muted">No se pudieron cargar las solicitudes: '+safe(error.message)+'</p>';return;}
 courseEnquiries=data||[];filterCourses();
}
async function updateCourseStatus(id,status){
 const {error}=await client.from("course_enquiries").update({status}).eq("id",id);
 if(error){say("globalMessage","No se pudo actualizar el estado: "+error.message);return;}
 const item=courseEnquiries.find(x=>x.id===id);if(item)item.status=status;
 filterCourses();
}
async function discardCourse(id){
 const item=courseEnquiries.find(x=>x.id===id);if(!item)return;
 if(!confirm("¿Descartar la solicitud de "+item.full_name+"? Se conservará en el sistema con estado «Descartada» y podrás consultarla filtrando por ese estado."))return;
 const {error}=await client.from("course_enquiries").update({status:"discarded"}).eq("id",id);
 if(error){say("globalMessage","No se pudo descartar la solicitud: "+error.message);return;}
 item.status="discarded";filterCourses();say("globalMessage","Solicitud descartada. Se ha conservado en el registro.");
}
async function deleteCourse(id){
 const item=courseEnquiries.find(x=>x.id===id);if(!item)return;
 if(!confirm("¿Eliminar definitivamente la solicitud de "+item.full_name+"? Esta acción no se puede deshacer."))return;
 const {error}=await client.from("course_enquiries").delete().eq("id",id);
 if(error){say("globalMessage","No se pudo eliminar la solicitud: "+error.message);return;}
 courseEnquiries=courseEnquiries.filter(x=>x.id!==id);filterCourses();say("globalMessage","Solicitud eliminada definitivamente.");
}
\nasync function saveCourseNotes(id){
 const field=document.querySelector('[data-course-notes="'+id+'"]');if(!field)return;
 const {error}=await client.from("course_enquiries").update({internal_notes:field.value}).eq("id",id);
 if(error){say("globalMessage","No se pudieron guardar las notas: "+error.message);return;}
 const item=courseEnquiries.find(x=>x.id===id);if(item)item.internal_notes=field.value;
 say("globalMessage","Notas internas guardadas.");
}

let directoryRequestsData=[];
let directoryListingsData=[];
let directoryPage=1;
const DIRECTORY_PAGE_SIZE=20;
const directoryStatusLabel=status=>({draft:"Borrador",pending:"Pendiente",published:"Publicado",rejected:"Rechazado",received:"Recibida",converted:"Convertida"})[status]||status||"Sin estado";
function renderDirectoryAdmin(){
  const requestQuery=($("directoryRequestSearch")?.value||"").trim().toLocaleLowerCase("es");
  const requestStatus=$("directoryRequestStatus")?.value||"";
  const requests=directoryRequestsData.filter(x=>(!requestStatus||x.status===requestStatus)&&[x.listing_name,x.category,x.listing_type,x.contact_name,x.contact_email,x.city,x.country,x.description].some(v=>String(v||"").toLocaleLowerCase("es").includes(requestQuery)));
  const listingQuery=($("directoryListingSearch")?.value||"").trim().toLocaleLowerCase("es");
  const listingStatus=$("directoryListingStatus")?.value||"";
  const listingType=$("directoryListingType")?.value||"";
  const sponsored=$("directoryListingSponsored")?.value||"";
  const listings=directoryListingsData.filter(x=>(!listingStatus||x.status===listingStatus)&&(!listingType||x.listing_type===listingType)&&(!sponsored||(sponsored==="yes"?Boolean(x.sponsored):!x.sponsored))&&[x.name,x.category,x.city,x.country,x.address,x.email,x.description].some(v=>String(v||"").toLocaleLowerCase("es").includes(listingQuery)));
  const counts={draft:0,pending:0,published:0,rejected:0};directoryListingsData.forEach(x=>{if(counts[x.status]!==undefined)counts[x.status]++;});
  const received=directoryRequestsData.filter(x=>x.status==="received").length;
  $("directoryStats").innerHTML=[
    ["Fichas totales",directoryListingsData.length],
    ["Borradores",counts.draft],
    ["Pendientes",counts.pending],
    ["Publicadas",counts.published],
    ["Solicitudes por revisar",received]
  ].map(([label,n])=>'<div class="directory-stat"><strong>'+n+'</strong><span>'+label+'</span></div>').join("");
  $("directoryRequestCount").textContent=requests.length+" de "+directoryRequestsData.length+" solicitudes";
  $("directorySubmissionList").innerHTML=requests.length?requests.map(x=>{
    const place=[x.city,x.country].filter(Boolean).join(", ");
    const date=x.created_at?new Date(x.created_at).toLocaleDateString("es-GB"):"Fecha no disponible";
    return '<article class="item directory-record"><div class="directory-record-main"><div class="directory-record-top"><span class="directory-status directory-status--'+safe(x.status)+'">'+safe(directoryStatusLabel(x.status))+'</span><time>'+safe(date)+'</time></div><h3>'+safe(x.listing_name)+'</h3><p>'+safe(x.category)+' · '+safe(x.listing_type)+' · '+safe(place||"Ubicación por confirmar")+'</p><p>'+safe(x.contact_name)+' · '+safe(x.contact_email)+'</p><p class="directory-record-description">'+safe(x.description)+'</p></div><div class="item-actions">'+(x.status==="received"?'<button type="button" class="secondary" data-directory-convert="'+safe(x.id)+'">Crear borrador</button><button type="button" class="secondary" data-directory-reject="'+safe(x.id)+'">Descartar</button>':x.status==="converted"&&x.listing_id?'<button type="button" class="secondary" data-directory-edit="'+safe(x.listing_id)+'">Abrir ficha creada</button>':'')+'</div></article>';
  }).join(""):'<p class="muted">No hay solicitudes que coincidan con estos filtros.</p>';
  $("directoryListingCount").textContent=listings.length+" de "+directoryListingsData.length+" fichas";
  const pages=Math.max(1,Math.ceil(listings.length/DIRECTORY_PAGE_SIZE));
  directoryPage=Math.min(Math.max(1,directoryPage),pages);
  const pageItems=listings.slice((directoryPage-1)*DIRECTORY_PAGE_SIZE,directoryPage*DIRECTORY_PAGE_SIZE);
  $("directoryAdminList").innerHTML=pageItems.length?pageItems.map(x=>{
    const place=[x.city,x.country].filter(Boolean).join(", ");
    return '<article class="item directory-record"><div class="directory-record-main"><div class="directory-record-top"><span class="directory-status directory-status--'+safe(x.status)+'">'+safe(directoryStatusLabel(x.status))+'</span>'+(x.sponsored?'<span class="directory-sponsored">Patrocinado</span>':'<span class="directory-ordinary">No patrocinado</span>')+'</div><h3>'+safe(x.name)+'</h3><p>'+safe(x.category)+' · '+safe(x.listing_type==="business"?"Empresa / negocio":"Comunidad / institución")+' · '+safe(place||"Ubicación por confirmar")+'</p><p class="directory-record-contact">'+safe(x.email||"Sin correo registrado")+(x.phone?" · "+safe(x.phone):"")+'</p></div><div class="item-actions"><button type="button" class="secondary" data-directory-edit="'+safe(x.id)+'">Editar</button><button type="button" class="secondary" data-directory-toggle="'+safe(x.id)+'" data-status="'+safe(x.status)+'">'+(x.status==="published"?"Retirar":"Publicar")+'</button><button type="button" class="secondary" data-directory-delete="'+safe(x.id)+'">Eliminar</button></div></article>';
  }).join(""):'<p class="muted">No hay fichas que coincidan con estos filtros.</p>';
  $("directoryPageInfo").textContent="Página "+directoryPage+" / "+pages+" · "+listings.length+" resultados";
  $("directoryPrevPage").disabled=directoryPage<=1;
  $("directoryNextPage").disabled=directoryPage>=pages;
}
async function loadDirectoryAdmin(){
  const [sub,items]=await Promise.all([
    client.from("directory_submissions").select("*").order("created_at",{ascending:false}),
    client.from("directory_listings").select("*").order("created_at",{ascending:false})
  ]);
  if(sub.error){$("directorySubmissionList").innerHTML='<p class="muted">'+safe(sub.error.message)+'</p>';return;}
  if(items.error){$("directoryAdminList").innerHTML='<p class="muted">'+safe(items.error.message)+'</p>';return;}
  directoryRequestsData=sub.data||[];
  directoryListingsData=items.data||[];
  directoryPage=1;
  renderDirectoryAdmin();
}
async function handleDirectoryAction(e){
 const b=e.target.closest("button");if(!b)return;
 if(b.dataset.directoryEdit){
  const {data:item,error}=await client.from("directory_listings").select("*").eq("id",b.dataset.directoryEdit).single();
  if(error){say("globalMessage","No se pudo abrir la ficha: "+error.message);return;}
  openDirectoryEdit(item);return;
 }
 if(b.dataset.directoryConvert){
  const {data:s,error}=await client.from("directory_submissions").select("*").eq("id",b.dataset.directoryConvert).single();
  if(error){say("globalMessage",error.message);return;}
  const slug=slugify(s.listing_name)+"-"+Math.random().toString(36).slice(2,7);
  const payload={name:s.listing_name,slug,category:s.category,listing_type:s.listing_type,description:s.description,address:s.address,postcode:s.postcode,phone:s.phone,email:s.contact_email,website:s.website,status:"draft",city:null,country:null};
  const {data:item,error:insertError}=await client.from("directory_listings").insert(payload).select("id").single();
  if(insertError){say("globalMessage","No se pudo crear la ficha: "+insertError.message);return;}
  const {error:updateError}=await client.from("directory_submissions").update({status:"converted",listing_id:item.id}).eq("id",s.id);
  say("globalMessage",updateError?"Ficha creada, pero no se pudo actualizar la solicitud: "+updateError.message:"Ficha creada como borrador. Verifica sus datos y publícala cuando esté lista.");
  await loadDirectoryAdmin();return;
 }
 if(b.dataset.directoryReject){
  const {error}=await client.from("directory_submissions").update({status:"rejected"}).eq("id",b.dataset.directoryReject);
  say("globalMessage",error?error.message:"Solicitud descartada.");await loadDirectoryAdmin();return;
 }
 if(b.dataset.directoryToggle){
  const next=b.dataset.status==="published"?"draft":"published";
  const {error}=await client.from("directory_listings").update({status:next,verified_at:next==="published"?new Date().toISOString():null,updated_at:new Date().toISOString()}).eq("id",b.dataset.directoryToggle);
  say("globalMessage",error?error.message:(next==="published"?"Ficha publicada.":"Ficha retirada de la web."));await loadDirectoryAdmin();return;
 }
 if(b.dataset.directoryDelete&&window.confirm("¿Eliminar definitivamente esta ficha?")){
  const {error}=await client.from("directory_listings").delete().eq("id",b.dataset.directoryDelete);
  say("globalMessage",error?error.message:"Ficha eliminada.");await loadDirectoryAdmin();
 }
}


let adCampaigns=[];
const adPreviewExamples={
 banner:{title:"Banner web / Web banner",className:"preview-banner",brand:"EcoEnergy",headline:"Energía limpia para un futuro sostenible",english:"Clean energy for a sustainable future",cta:"Conoce más / Learn more",note:"Franja horizontal situada en la parte superior del sitio."},
 homepage:{title:"Portada / Homepage featured",className:"preview-homepage",brand:"GreenBuild",headline:"Ciudades más verdes e inteligentes",english:"Greener and smarter cities",cta:"Descubre más / Discover more",note:"Anuncio destacado integrado en la portada junto al contenido editorial."},
 sidebar:{title:"Columna lateral / Sidebar",className:"preview-sidebar",brand:"CloudNet",headline:"Tecnología en la nube para impulsar tu negocio",english:"Cloud technology to grow your business",cta:"Solicita una demo / Request a demo",note:"Pieza vertical para la barra lateral de artículos y secciones."},
 article:{title:"Artículo / In-article",className:"preview-article",brand:"AI Solutions",headline:"Inteligencia artificial para empresas",english:"Artificial intelligence for business",cta:"Conoce más / Learn more",note:"Creatividad insertada entre párrafos dentro de una noticia."},
 print:{title:"Edición impresa / Print edition",className:"preview-print",brand:"EcoMobility",headline:"Movilidad limpia para ciudades más humanas",english:"Clean mobility for more liveable cities",cta:"Más información / More information",note:"Anuncio de página completa para edición impresa o PDF."},
sponsored:{title:"Artículo patrocinado / Sponsored article",className:"preview-sponsored",brand:"EcoIndustry",headline:"Cómo la innovación sostenible transforma la industria",english:"How sustainable innovation is transforming industry",cta:"Leer más / Read more",note:"Contenido comercial con identificación visible de patrocinio."},\n popup:{title:"Ventana emergente / Entry popup",className:"preview-popup",brand:"Evoford News",headline:"Publicidad destacada al entrar",english:"Featured advertising on entry",cta:"Visitar anunciante / Visit advertiser",note:"Aparece 3 segundos después de entrar en la portada. Se puede cerrar y no vuelve a mostrarse durante 24 horas."}
};
function renderAdPlacementPreview(){
 const placement=$("adPlacement")?.value||"banner";
 const sample=adPreviewExamples[placement]||adPreviewExamples.banner;
 const root=$("adPlacementPreview");
 if(!root)return;
 $("adPreviewTitle").textContent=sample.title;
 root.className="ad-preview-card "+sample.className;
 root.innerHTML='<div class="ad-preview-art" aria-hidden="true"><span class="ad-preview-orbit"></span><span class="ad-preview-leaf">✦</span><span class="ad-preview-city">E</span></div><div class="ad-preview-copy"><span class="ad-preview-brand">'+safe(sample.brand)+'</span><strong>'+safe(sample.headline)+'</strong><span class="ad-preview-en">'+safe(sample.english)+'</span><span class="ad-preview-cta">'+safe(sample.cta)+' →</span><small>'+safe(sample.note)+'</small></div>';
}
function adStatusText(s){return ({draft:"Borrador",pending:"Pendiente",active:"Activa",paused:"Pausada",completed:"Finalizada",cancelled:"Cancelada",unpaid:"Sin pagar",paid:"Pagado",overdue:"Vencido",waived:"Exento"})[s]||s;}
function editAd(a){
 $("adForm").hidden=false;$("adId").value=a?.id||"";$("adEnquiryId").value=a?.source_enquiry_id||"";$("adAdvertiser").value=a?.advertiser_name||"";$("adContact").value=a?.contact_name||"";$("adEmail").value=a?.contact_email||"";$("adPhone").value=a?.contact_phone||"";$("adTitle").value=a?.campaign_title||"";$("adPlacement").value=a?.placement||"banner";renderAdPlacementPreview();$("adStatus").value=a?.status||"draft";$("adPublicationMode").value=a?.publication_mode||"manual";$("adCreative").value=a?.creative_url||"";updateAdCreativePreview();$("adCreativeMobile").value=a?.creative_mobile_url||"";updateAdMobilePreview();$("adTarget").value=a?.target_url||"";$("adStart").value=a?.start_date||"";$("adEnd").value=a?.end_date||"";$("adAmount").value=a?.amount??0;$("adCurrency").value=a?.currency||"GBP";$("adPayment").value=a?.payment_status||"unpaid";$("adInvoice").value=a?.invoice_reference||"";$("adNotes").value=a?.internal_notes||"";$("adForm").scrollIntoView({behavior:"smooth",block:"start"});
}
async function loadAudience(){
 const kpis=$("audienceKpis"),newsletterRoot=$("newsletterAudienceList"),paidRoot=$("paidAudienceList");
 if(!kpis||!newsletterRoot||!paidRoot)return;
 kpis.innerHTML='<p class="muted">Consultando audiencia…</p>';
 newsletterRoot.innerHTML='<p class="muted">Cargando lectores…</p>';
 paidRoot.innerHTML='<p class="muted">Cargando suscripciones…</p>';
 const [newsletterResult,paidResult]=await Promise.all([
  client.from("newsletter_subscribers").select("id,email,language,consent,status,frequency,created_at,consent_at").order("created_at",{ascending:false}).limit(1000),
  client.from("reader_subscriptions").select("id,user_id,plan_id,status,current_period_start,current_period_end,cancel_at_period_end,canceled_at,preferred_language,created_at").order("created_at",{ascending:false}).limit(500)
 ]);
 if(newsletterResult.error||paidResult.error){
  const error=newsletterResult.error||paidResult.error;
  kpis.innerHTML='<p class="muted">No se pudo consultar la audiencia: '+safe(error.message)+'</p>';
  newsletterRoot.innerHTML='<p class="muted">Comprueba los permisos de lectura del panel.</p>';
  paidRoot.innerHTML='<p class="muted">No se pudieron cargar las suscripciones.</p>';
  return;
 }
 const newsletter=newsletterResult.data||[],paid=paidResult.data||[];
 const activeReaders=newsletter.filter(x=>x.status==="active"&&x.consent===true).length;
 const paidActive=paid.filter(x=>x.status==="active").length;
 const pending=paid.filter(x=>x.status==="past_due"||x.status==="incomplete"||x.status==="unpaid").length;
 const stats=[["Lectores del boletín",newsletter.length],["Lectores activos",activeReaders],["Suscriptores de pago",paidActive],["Suscripciones por revisar",pending]];
 kpis.innerHTML=stats.map(([label,value])=>'<div class="course-stat"><strong>'+value+'</strong><span>'+label+'</span></div>').join("");
 window.evofordAudienceData={newsletter,paid};
 renderNewsletterAudience();
 paidRoot.innerHTML=paid.length?paid.map(x=>{
  const statusLabels={active:"Activa",trialing:"Prueba",past_due:"Pago pendiente",incomplete:"Incompleta",unpaid:"Sin pagar",canceled:"Cancelada",paused:"Pausada",incomplete_expired:"Expirada"};
  const user=String(x.user_id||"");
  return '<article class="item"><div><h3>'+safe(x.plan_id||"Plan de suscripción")+'</h3><p><span class="pill">'+safe(statusLabels[x.status]||x.status||"Sin estado")+'</span> · '+safe(x.preferred_language||"Idioma no indicado")+'</p><p>Cuenta: '+safe(user?user.slice(0,8)+"…"+user.slice(-4):"No disponible")+' · Alta: '+(x.created_at?new Date(x.created_at).toLocaleDateString("es-GB"):"—")+'</p><p>Periodo: '+(x.current_period_start?new Date(x.current_period_start).toLocaleDateString("es-GB"):"—")+' → '+(x.current_period_end?new Date(x.current_period_end).toLocaleDateString("es-GB"):"—")+(x.cancel_at_period_end?" · Cancelación al final del periodo":"")+'</p></div></article>';
 }).join(""):'<p class="muted">Todavía no hay suscripciones digitales registradas.</p>';
}
function renderNewsletterAudience(){
 const root=$("newsletterAudienceList"),count=$("newsletterAudienceCount");
 if(!root)return;
 const rows=window.evofordAudienceData?.newsletter||[];
 const query=($("audienceSearch")?.value||"").trim().toLowerCase();
 const status=$("audienceStatusFilter")?.value||"";
 const filtered=rows.filter(x=>(!query||String(x.email||"").toLowerCase().includes(query))&&(!status||x.status===status));
 if(count)count.textContent=filtered.length+" de "+rows.length+" registros";
 root.innerHTML=filtered.length?filtered.map(x=>{
  const statusLabels={active:"Activo",unsubscribed:"Baja",pending:"Pendiente",inactive:"Inactivo"};
  return '<article class="item"><div><h3>'+safe(x.email)+'</h3><p><span class="pill">'+safe(statusLabels[x.status]||x.status||"Sin estado")+'</span> · '+safe((x.language||"").toUpperCase()||"Idioma no indicado")+' · Frecuencia: '+safe(x.frequency||"No indicada")+'</p><p>Consentimiento: '+(x.consent?"Sí":"No")+' · Alta: '+(x.created_at?new Date(x.created_at).toLocaleDateString("es-GB"):"—")+'</p></div></article>';
 }).join(""):'<p class="muted">No hay lectores que coincidan con el filtro.</p>';
}
function exportNewsletterAudienceCsv(){
 const rows=window.evofordAudienceData?.newsletter||[];
 if(!rows.length){say("audienceMessage","No hay registros para exportar.");return;}
 const columns=["email","language","consent","status","frequency","created_at","consent_at"];
 const csv=[columns.join(","),...rows.map(row=>columns.map(key=>'"'+String(row[key]??"").replace(/"/g,'""')+'"').join(","))].join("\r\n");
 const blob=new Blob(["\\uFEFF",csv],{type:"text/csv;charset=utf-8"});
 const url=URL.createObjectURL(blob),link=document.createElement("a");
 link.href=url;link.download="evoford-news-lectores-boletin.csv";document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(url);
 say("audienceMessage","Exportación CSV preparada. Incluye los registros del boletín y sus estados de consentimiento.");
}

function adCreativeMarkup(url,label){
 if(!url)return "";
 const safeUrl=safe(url);
 const isPdf=/\\.pdf(?:[?#]|$)/i.test(url);
 return '<div class="ad-creative-saved"><span class="muted">'+label+':</span> '+(isPdf?'<a href="'+safeUrl+'" target="_blank" rel="noopener noreferrer">Abrir PDF</a>':'<a href="'+safeUrl+'" target="_blank" rel="noopener noreferrer"><img src="'+safeUrl+'" alt="'+label+'" loading="lazy" style="display:block;max-width:220px;max-height:90px;width:auto;height:auto;object-fit:contain;margin-top:6px"></a>')+'</div>';
}
async function loadAds(){
 const campaignRoot=$("adCampaignList"),enquiryRoot=$("adEnquiryList"),statsRoot=$("adStats");
 if(!campaignRoot||!enquiryRoot||!statsRoot)return;
 campaignRoot.innerHTML='<p class="muted">Cargando campañas…</p>';
 enquiryRoot.innerHTML='<p class="muted">Cargando solicitudes comerciales…</p>';
 const [c,e]=await Promise.all([
  client.from("ad_campaigns").select("*").order("created_at",{ascending:false}),
  client.from("ad_enquiries").select("*").order("created_at",{ascending:false})
 ]);
 adCampaigns=c.data||[];
 if(c.error){
  campaignRoot.innerHTML='<p class="muted">No se pudieron cargar las campañas: '+safe(c.error.message)+'</p>';
  statsRoot.innerHTML="";
 }else{
  const stats=[["Campañas",adCampaigns.length],["Activas",adCampaigns.filter(x=>x.status==="active").length],["Pagadas",adCampaigns.filter(x=>x.payment_status==="paid").length],["Por cobrar",adCampaigns.filter(x=>["unpaid","pending","overdue"].includes(x.payment_status)).length]];
  statsRoot.innerHTML=stats.map(([t,n])=>'<div class="course-stat"><strong>'+n+'</strong><span>'+t+'</span></div>').join("");
  campaignRoot.innerHTML=adCampaigns.length?adCampaigns.map(a=>'<article class="item ad-item"><div><h3>'+safe(a.campaign_title)+'</h3><p>'+safe(a.advertiser_name)+' · '+safe(a.placement)+' · '+safe(adStatusText(a.status))+'</p><p>'+safe(a.amount)+' '+safe(a.currency)+' · Pago: '+safe(adStatusText(a.payment_status))+(a.invoice_reference?' · Factura: '+safe(a.invoice_reference):'')+'</p><p>'+safe(a.start_date||"Sin inicio")+' → '+safe(a.end_date||"Sin fin")+'</p>'+adCreativeMarkup(a.creative_url,"Creatividad principal")+adCreativeMarkup(a.creative_mobile_url,"Creatividad móvil")+'</div><div class="item-actions"><button class="secondary" data-ad-toggle="'+a.id+'" data-next-status="'+(a.status==="active"?"paused":"active")+'">'+(a.status==="active"?"Desactivar":"Activar")+'</button><button class="secondary" data-ad-edit="'+a.id+'">Editar</button><button class="secondary" data-ad-delete="'+a.id+'">Eliminar</button></div></article>').join(""):'<p class="muted">Todavía no hay campañas.</p>';
  campaignRoot.querySelectorAll("[data-ad-toggle]").forEach(b=>b.addEventListener("click",async()=>{const a=adCampaigns.find(x=>x.id===b.dataset.adToggle);if(!a)return;const next=b.dataset.nextStatus;const r=await client.from("ad_campaigns").update({status:next,updated_at:new Date().toISOString()}).eq("id",a.id);if(r.error){say("globalMessage","No se pudo "+(next==="active"?"activar":"desactivar")+" la campaña: "+r.error.message);return;}say("globalMessage",next==="active"?"Campaña activada.":"Campaña desactivada.");await loadAds();}));
  campaignRoot.querySelectorAll("[data-ad-edit]").forEach(b=>b.addEventListener("click",()=>editAd(adCampaigns.find(a=>a.id===b.dataset.adEdit))));
  campaignRoot.querySelectorAll("[data-ad-delete]").forEach(b=>b.addEventListener("click",async()=>{const a=adCampaigns.find(x=>x.id===b.dataset.adDelete);if(!a||!confirm("¿Eliminar esta campaña?"))return;const r=await client.from("ad_campaigns").delete().eq("id",a.id);if(r.error){say("globalMessage",r.error.message);return;}await loadAds();}));
 }
 if(e.error){
  enquiryRoot.innerHTML='<p class="muted">No se pudieron cargar las solicitudes: '+safe(e.error.message)+'</p>';
 }else{
  const enquiries=e.data||[];
  enquiryRoot.innerHTML=enquiries.length?enquiries.map(x=>{const linked=adCampaigns.some(a=>a.source_enquiry_id===x.id);return '<article class="item"><div><h3>'+safe(x.company_name)+'</h3><p>'+safe(x.contact_name)+' · '+safe(x.email)+' · '+safe(x.placement_interest||"Formato no indicado")+'</p><p>'+safe(x.message)+'</p><p>Estado: '+safe(x.status)+' · '+new Date(x.created_at).toLocaleString("es-GB")+'</p></div><div class="item-actions"><button type="button" class="secondary" data-ad-enquiry="'+safe(x.id)+'" '+(linked?"disabled":"")+' >'+(linked?"Campaña creada":"Crear campaña") +'</button></div></article>';}).join(""):'<p class="muted">No hay solicitudes comerciales.</p>';
  enquiryRoot.querySelectorAll("[data-ad-enquiry]").forEach(b=>b.addEventListener("click",()=>{const x=enquiries.find(item=>item.id===b.dataset.adEnquiry);if(!x)return;const placementMap={banner:"banner",homepage:"homepage",sidebar:"sidebar",article_ads:"article",print:"print",sponsored:"sponsored"};editAd({source_enquiry_id:x.id,advertiser_name:x.company_name,contact_name:x.contact_name,contact_email:x.email,contact_phone:x.phone,campaign_title:"Campaña · "+x.company_name,placement:placementMap[x.placement_interest]||"banner",status:"draft",amount:0,currency:"GBP",payment_status:"unpaid",internal_notes:[x.message,x.website?"Web: "+x.website:"",x.budget?"Presupuesto indicado: "+x.budget:""].filter(Boolean).join("\n\n")});}));
 }
}
function updateAdCreativePreview(){
 const preview=$("adCreativePreview"),file=$("adCreativeFile")?.files?.[0],url=$("adCreative")?.value.trim();
 if(!preview)return;
 if(file){
  if(file.type==="application/pdf"){preview.removeAttribute("src");preview.hidden=true;say("adMessage","PDF seleccionado. Se subirá como documento, sin vista previa de imagen.");return;}
  const reader=new FileReader();
  reader.onload=()=>{preview.src=String(reader.result||"");preview.hidden=!preview.src;};
  reader.onerror=()=>{preview.removeAttribute("src");preview.hidden=true;say("adMessage","No se pudo leer la creatividad principal.");};
  reader.readAsDataURL(file);
  return;
 }
 if(url){preview.src=url;preview.hidden=false;}
 else{preview.removeAttribute("src");preview.hidden=true;}
}
function updateAdMobilePreview(){
 const preview=$("adCreativeMobilePreview"),file=$("adCreativeMobileFile")?.files?.[0],url=$("adCreativeMobile")?.value.trim();
 if(!preview)return;
 if(file){
  const reader=new FileReader();
  reader.onload=()=>{preview.src=String(reader.result||"");preview.hidden=!preview.src;};
  reader.onerror=()=>{preview.removeAttribute("src");preview.hidden=true;say("adMessage","No se pudo leer la imagen móvil seleccionada.");};
  reader.readAsDataURL(file);
  return;
 }
 if(url){preview.src=url;preview.hidden=false;}
 else{preview.removeAttribute("src");preview.hidden=true;}
}
async function uploadAdCreative(file,label,allowPdf=false){
 if(!file)return null;
 const allowed=allowPdf?["image/jpeg","image/png","image/webp","application/pdf"]:["image/jpeg","image/png","image/webp"];
 if(!allowed.includes(file.type))throw new Error(label+": formato no admitido.");
 if(file.size>8*1024*1024)throw new Error(label+": el archivo supera el límite de 8 MB.");
 const extension=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp","application/pdf":"pdf"})[file.type];
 const path="ads/"+Date.now()+"-"+crypto.randomUUID()+"."+extension;
 const {error}=await client.storage.from("news-images").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
 if(error)throw error;
 return {url:client.storage.from("news-images").getPublicUrl(path).data.publicUrl,path};
}
function isSafeAdUrl(value){
 if(!value)return true;
 try{
  const parsed=new URL(value);
  return parsed.protocol==="https:"&&!parsed.username&&!parsed.password;
 }catch{return false;}
}
async function saveAd(event){
 event.preventDefault();
 const id=$("adId").value,amount=Number($("adAmount").value);
 const desktopFile=$("adCreativeFile").files?.[0]||null,mobileFile=$("adCreativeMobileFile").files?.[0]||null;
 const p={advertiser_name:$("adAdvertiser").value.trim(),contact_name:$("adContact").value.trim()||null,contact_email:$("adEmail").value.trim(),contact_phone:$("adPhone").value.trim()||null,campaign_title:$("adTitle").value.trim(),placement:$("adPlacement").value,status:$("adStatus").value,publication_mode:$("adPublicationMode").value,source_enquiry_id:$("adEnquiryId").value||null,creative_url:$("adCreative").value.trim()||null,creative_mobile_url:$("adCreativeMobile").value.trim()||null,target_url:$("adTarget").value.trim()||null,start_date:$("adStart").value||null,end_date:$("adEnd").value||null,amount,currency:$("adCurrency").value,payment_status:$("adPayment").value,invoice_reference:$("adInvoice").value.trim()||null,internal_notes:$("adNotes").value.trim()||null,updated_at:new Date().toISOString()};
 if(!p.advertiser_name||!p.contact_email||!p.campaign_title||!Number.isFinite(amount)||amount<0){say("adMessage","Revisa los campos obligatorios y el importe.");return;}
 if(p.start_date&&p.end_date&&p.end_date<p.start_date){say("adMessage","La fecha final no puede ser anterior al inicio.");return;}
 if(!isSafeAdUrl(p.creative_url)||!isSafeAdUrl(p.creative_mobile_url)||!isSafeAdUrl(p.target_url)){say("adMessage","Los enlaces de las creatividades y el destino deben ser direcciones HTTPS válidas, sin credenciales.");return;}
 if(desktopFile&&!["image/jpeg","image/png","image/webp","application/pdf"].includes(desktopFile.type)){say("adMessage","La creatividad principal debe ser JPG, PNG, WebP o PDF.");return;}
 if(mobileFile&&!["image/jpeg","image/png","image/webp"].includes(mobileFile.type)){say("adMessage","La creatividad móvil debe ser JPG, PNG o WebP.");return;}
 const submit=$("adForm").querySelector('button[type="submit"]');
 if(submit)submit.disabled=true;
 const uploaded=[];
 try{
  say("adMessage","Guardando campaña y subiendo creatividades…");
  if(desktopFile){const asset=await uploadAdCreative(desktopFile,"Creatividad principal",true);p.creative_url=asset.url;uploaded.push(asset.path);}
  if(mobileFile){const asset=await uploadAdCreative(mobileFile,"Creatividad móvil");p.creative_mobile_url=asset.url;uploaded.push(asset.path);}
  const r=id?await client.from("ad_campaigns").update(p).eq("id",id):await client.from("ad_campaigns").insert(p);
  if(r.error)throw r.error;
  say("adMessage","Campaña guardada y creatividades subidas.");
  $("adForm").hidden=true;$("adForm").reset();$("adId").value="";$("adEnquiryId").value="";$("adCreativeMobilePreview").hidden=true;
  await loadAds();
 }catch(error){
  if(uploaded.length)await client.storage.from("news-images").remove(uploaded);
  say("adMessage","No se pudo guardar la campaña: "+(error.message||"error desconocido"));
 }finally{
  if(submit)submit.disabled=false;
 }
}


function insertArticleFormat(textarea,format){
  const start=textarea.selectionStart,end=textarea.selectionEnd,value=textarea.value;
  const selected=value.slice(start,end);
  let before="",after="",replacement=selected||"Texto";
  if(format==="bold"){before="<strong>";after="</strong>";}
  else if(format==="italic"){before="<em>";after="</em>";}
  else if(format==="h2"){before="<h2>";after="</h2>";}
  else if(format==="h3"){before="<h3>";after="</h3>";}
  else if(format==="quote"){before="<blockquote>";after="</blockquote>";}
  else if(format==="ul"){
    const items=(selected||"Elemento de lista").split(/\r?\n/).filter(Boolean);
    replacement="<ul>"+items.map(item=>"<li>"+item+"</li>").join("")+"</ul>";
  }else if(format==="link"){
    const url=window.prompt("Dirección del enlace (https://…)");
    if(!url)return;
    if(!/^https:\/\//i.test(url)){window.alert("Introduce una dirección https:// válida.");return;}
    before='<a href="'+url.replace(/&/g,"&amp;").replace(/"/g,"&quot;")+'">';
    after="</a>";
  }
  const insert=before+replacement+after;
  textarea.setRangeText(insert,start,end,"select");
  textarea.focus();
  textarea.dispatchEvent(new Event("input",{bubbles:true}));
}
function wireArticleFormatters(){
  document.querySelectorAll(".rich-toolbar").forEach(toolbar=>{
    toolbar.addEventListener("click",event=>{
      const button=event.target.closest("button[data-format]");
      if(!button)return;
      const editor=document.getElementById(toolbar.dataset.editor);
      if(editor)insertArticleFormat(editor,button.dataset.format);
    });
  });
}


async function loadForumAdmin(){
  const list=$("forumAdminList"),summary=$("forumAdminSummary");
  if(!list||!summary)return;
  list.innerHTML='<p class="muted">Cargando debates y respuestas…</p>';
  const [topicsResult,repliesResult]=await Promise.all([
    client.from("startup_forum_topics").select("id,user_id,author_name,category,title,body,language,status,created_at").order("created_at",{ascending:false}).limit(150),
    client.from("startup_forum_replies").select("id,topic_id,user_id,author_name,body,status,created_at").order("created_at",{ascending:false}).limit(400)
  ]);
  if(topicsResult.error||repliesResult.error){
    const error=topicsResult.error||repliesResult.error;
    summary.innerHTML='<p class="muted">No se pudo consultar el foro: '+safe(error.message)+'</p>';
    list.replaceChildren();return;
  }
  const topics=topicsResult.data||[],replies=repliesResult.data||[];
  const count=(rows,status)=>rows.filter(x=>x.status===status).length;
  summary.innerHTML='<div class="forum-admin-stat"><strong>'+count(topics,"pending")+'</strong><span>Temas pendientes</span></div><div class="forum-admin-stat"><strong>'+count(replies,"pending")+'</strong><span>Respuestas pendientes</span></div><div class="forum-admin-stat"><strong>'+count(topics,"approved")+'</strong><span>Debates publicados</span></div><div class="forum-admin-stat"><strong>'+replies.length+'</strong><span>Respuestas recibidas</span></div>';
  const filter=$("forumAdminStatus")?.value||"pending";
  const visibleTopics=topics.filter(topic=>filter==="all"||topic.status===filter);
  if(!visibleTopics.length){list.innerHTML='<p class="muted">No hay debates en este filtro.</p>';return;}
  list.innerHTML=visibleTopics.map(topic=>{
    const topicReplies=replies.filter(reply=>reply.topic_id===topic.id);
    const statusLabel={pending:"Pendiente",approved:"Aprobado",rejected:"Rechazado"}[topic.status]||topic.status;
    const actions=topic.status==="pending"?'<div class="forum-admin-actions"><button type="button" data-forum-topic-approve="'+topic.id+'">Aprobar tema</button><button type="button" class="secondary" data-forum-topic-reject="'+topic.id+'">Rechazar tema</button></div>':"";
    const replyHtml=topicReplies.length?topicReplies.map(reply=>{
      const replyStatus={pending:"Pendiente",approved:"Aprobada",rejected:"Rechazada"}[reply.status]||reply.status;
      const replyActions=reply.status==="pending"?'<div class="forum-admin-actions"><button type="button" data-forum-reply-approve="'+reply.id+'">Aprobar respuesta</button><button type="button" class="secondary" data-forum-reply-reject="'+reply.id+'">Rechazar respuesta</button></div>':"";
      return '<article class="forum-admin-reply"><div class="forum-admin-meta"><strong>'+safe(reply.author_name)+'</strong><span>'+safe(replyStatus)+'</span><time>'+new Date(reply.created_at).toLocaleString("es-ES")+'</time></div><p>'+safe(reply.body).replace(/\n/g,"<br>")+'</p>'+replyActions+'</article>';
    }).join(""):'<p class="muted">Este debate todavía no tiene respuestas.</p>';
    return '<article class="forum-admin-topic"><div class="forum-admin-meta"><span>'+safe(topic.category)+'</span><span>'+safe(statusLabel)+'</span><time>'+new Date(topic.created_at).toLocaleString("es-ES")+'</time></div><h3>'+safe(topic.title)+'</h3><p class="forum-admin-author">Por '+safe(topic.author_name)+' · '+safe(topic.language.toUpperCase())+'</p><div class="forum-admin-body">'+safe(topic.body).replace(/\n/g,"<br>")+'</div>'+actions+'<div class="forum-admin-replies"><h4>Respuestas ('+topicReplies.length+')</h4>'+replyHtml+'</div></article>';
  }).join("");
  list.querySelectorAll("[data-forum-topic-approve]").forEach(button=>button.addEventListener("click",()=>updateForumStatus("startup_forum_topics",button.dataset.forumTopicApprove,"approved")));
  list.querySelectorAll("[data-forum-topic-reject]").forEach(button=>button.addEventListener("click",()=>updateForumStatus("startup_forum_topics",button.dataset.forumTopicReject,"rejected")));
  list.querySelectorAll("[data-forum-reply-approve]").forEach(button=>button.addEventListener("click",()=>updateForumStatus("startup_forum_replies",button.dataset.forumReplyApprove,"approved")));
  list.querySelectorAll("[data-forum-reply-reject]").forEach(button=>button.addEventListener("click",()=>updateForumStatus("startup_forum_replies",button.dataset.forumReplyReject,"rejected")));
}
async function updateForumStatus(table,id,status){
  const message=$("forumAdminMessage");
  const {error}=await client.from(table).update({status}).eq("id",id);
  if(error){message.textContent="No se pudo actualizar: "+error.message;return;}
  message.textContent=status==="approved"?"Aportación aprobada y visible en el foro.":"Aportación rechazada.";
  await loadForumAdmin();
}

function wire(){
  wireArticleFormatters();
  $("maintenanceToggleBtn").addEventListener("click",toggleMaintenance);
  $("loginForm").addEventListener("submit",login);
  $("logoutBtn").addEventListener("click",()=>client.auth.signOut());
  $("newArticleBtn").addEventListener("click",()=>editArticle(null));
  $("newBriefingBtn")?.addEventListener("click",openNewBriefing);
  $("articleSearch").addEventListener("input",filterArticles);
  $("articleStatusFilter").addEventListener("change",filterArticles);
  $("cancelEdit").addEventListener("click",()=>$("articleForm").hidden=true);
  $("articleForm").addEventListener("submit",e=>{e.preventDefault();saveArticle("draft");});
  $("submitReviewBtn").addEventListener("click",()=>saveArticle("pending"));
  $("approveArticleBtn").addEventListener("click",()=>saveArticle("approved"));
  $("publishArticleBtn").addEventListener("click",()=>saveArticle("published"));$("saveChangesBtn").addEventListener("click",()=>saveArticle(null,true));
  $("sourceForm").addEventListener("submit",addSource);
  $("refreshSourcesBtn")?.addEventListener("click",loadSources);
  $("refreshArticleCommentsBtn")?.addEventListener("click",loadArticleComments);
  $("refreshAudienceBtn")?.addEventListener("click",loadAudience);
  $("audienceSearch")?.addEventListener("input",renderNewsletterAudience);
  $("audienceStatusFilter")?.addEventListener("change",renderNewsletterAudience);
  $("exportNewsletterCsvBtn")?.addEventListener("click",exportNewsletterAudienceCsv);
  $("articleCommentsList")?.addEventListener("click",event=>{const button=event.target.closest("[data-delete-article-comment]");if(button)deleteArticleComment(button.dataset.deleteArticleComment,button);});
  $("refreshSubmissionsBtn").addEventListener("click",loadSubmissions);
  $("refreshDirectoryBtn").addEventListener("click",loadDirectoryAdmin);
  ["directoryRequestSearch","directoryRequestStatus"].forEach(id=>$(id)?.addEventListener(id.endsWith("Search")?"input":"change",renderDirectoryAdmin));
  ["directoryListingSearch","directoryListingStatus","directoryListingType","directoryListingSponsored"].forEach(id=>$(id)?.addEventListener(id.endsWith("Search")?"input":"change",()=>{directoryPage=1;renderDirectoryAdmin();}));
  $("directoryPrevPage")?.addEventListener("click",()=>{directoryPage=Math.max(1,directoryPage-1);renderDirectoryAdmin();});
  $("directoryNextPage")?.addEventListener("click",()=>{directoryPage++;renderDirectoryAdmin();});
  $("refreshCoursesBtn").addEventListener("click",loadCourses);
  $("refreshAcademyProjectsBtn")?.addEventListener("click",loadAcademyProjects);
  $("academyProjectSearch")?.addEventListener("input",filterAcademyProjects);
  $("academyProjectStatus")?.addEventListener("change",filterAcademyProjects);
  $("academyProjectList")?.addEventListener("click",e=>{const b=e.target.closest("[data-save-project-review]");if(b)saveAcademyProjectReview(b.dataset.saveProjectReview);});
  $("exportCoursesBtn").addEventListener("click",exportCoursesCsv);
  $("courseSearch").addEventListener("input",filterCourses);
  $("courseStatusFilter").addEventListener("change",filterCourses);
  $("courseEnquiryList").addEventListener("change",e=>{const select=e.target.closest(".course-card-status");if(select)updateCourseStatus(select.dataset.courseId,select.value);});
  $("courseEnquiryList").addEventListener("click",e=>{
   const b=e.target.closest("button");if(!b)return;
   if(b.dataset.saveCourseNotes){saveCourseNotes(b.dataset.saveCourseNotes);return;}
   if(b.dataset.discardCourse){discardCourse(b.dataset.discardCourse);return;}
   if(b.dataset.deleteCourse){deleteCourse(b.dataset.deleteCourse);return;}
  });
  $("directorySubmissionList").addEventListener("click",handleDirectoryAction);
  $("directoryAdminList").addEventListener("click",handleDirectoryAction);
  $("submissionsList").addEventListener("click",handleSubmissionAction);
  $("uploadImageBtn").addEventListener("click",uploadArticleImage);
  $("refreshInboxBtn").addEventListener("click",loadInbox);
  $("inboxList").addEventListener("click",async e=>{
    const draftButton=e.target.closest("[data-draft]");
    const openArticleButton=e.target.closest("[data-open-article]");
    const rejectButton=e.target.closest("[data-reject]");
    if(openArticleButton){
      const {data:article,error}=await client.from("articles").select("*").eq("id",openArticleButton.dataset.openArticle).single();
      if(error){say("globalMessage","No se pudo abrir el borrador: "+error.message);return;}
      editArticle(article);
      document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t.dataset.tab==="articles"));
      ["articles","inbox","sources","submissions","directory"].forEach(k=>$(k+"Tab").hidden=k!=="articles");
      return;
    }
    if(draftButton){
      const {data:item,error}=await client.from("imported_items").select("*").eq("id",draftButton.dataset.draft).single();
      if(error){say("globalMessage","No se pudo abrir la noticia: "+error.message);return;}
      editArticle(null);
      $("title").value=item.title||"";
      // The RSS text is retained only as research material inside the private draft.
      // Never place a third-party excerpt in the public summary field.
      const rssNote=(item.summary||"").trim();
      const guess=editorialSuggestion(item);
      const allowedCategories=["Internacional","Política","Economía","Seguridad","Tecnología","Opinión","Clima","Sociedad"];
      const suggested=item.suggested_category||guess.category;
      $("summary").value="";
      $("category").value=allowedCategories.includes(suggested)?suggested:"Internacional";
      $("country").value=item.country||guess.country;
      $("region").value=item.region||guess.region;
      $("language").value="es";
      $("summaryEn").value="";
      $("contentEn").value="";
      const {data:source}=await client.from("rss_sources").select("name").eq("id",item.source_id).maybeSingle();
      $("sourceTitle").value=source?.name||"";
      $("sourceUrl").value=item.article_url||"";
      $("author").value="Evoford News";
      const sourceNote=rssNote||"El feed no ofrece un extracto. Lee la fuente original y toma tus propias notas.";
      $("content").value=[
        "HOJA DE TRABAJO EDITORIAL · NO PUBLICAR SIN REVISIÓN",
        "",
        "FUENTE DE DETECCIÓN",
        "Medio: "+(source?.name||"Fuente RSS"),
        "Enlace: "+(item.article_url||""),
        "Fecha de la noticia: "+(item.published_at||"Por verificar"),
        "",
        "NOTA DEL RSS (MATERIAL DE CONSULTA; NO ES TEXTO DE EVOFORD)",
        sourceNote,
        "",
        "1. HECHOS QUE DEBES CONFIRMAR",
        "• ¿Qué ha ocurrido exactamente?",
        "• ¿Quién lo confirma y qué documento o declaración primaria existe?",
        "• ¿Cuándo y dónde ocurrió?",
        "• ¿Qué cifras, nombres o afirmaciones necesitan una segunda comprobación?",
        "",
        "2. CONTRASTE Y CONTEXTO",
        "• Segunda fuente independiente:",
        "• Documento o fuente primaria:",
        "• Antecedentes necesarios para entender el asunto:",
        "• Qué información falta o no se ha podido verificar:",
        "",
        "3. ENFOQUE PROPIO DE EVOFORD",
        "• ¿Por qué importa a nuestros lectores?",
        "• ¿Qué aporta este artículo que no ofrece la fuente original?",
        "• ¿A quién afecta y cuáles son las consecuencias?",
        "",
        "4. REDACCIÓN ORIGINAL",
        "Escribe aquí una pieza propia. Atribuye las declaraciones y enlaza las fuentes. No copies ni traduzcas el texto de terceros.",
        "",
        "5. REVISIÓN ANTES DE ENVIAR",
        "• Titular fiel a los hechos.",
        "• Datos y citas comprobados.",
        "• Contexto suficiente y lenguaje neutral.",
        "• Fuentes enlazadas y atribuidas.",
        "• Resumen público redactado por Evoford en su campo correspondiente.",
        "",
        "ESTADO: borrador interno. La importación RSS no autoriza la publicación."
      ].join("\n");
      say("editorMessage","Hoja editorial preparada. El extracto RSS queda identificado como material de consulta y no se ha copiado al resumen público. Completa la verificación y redacta el artículo original antes de enviarlo a revisión.");
      document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t.dataset.tab==="articles"));
      ["articles","inbox","sources","submissions","directory","courses"].forEach(k=>$(k+"Tab").hidden=k!=="articles");
      $("articleForm").scrollIntoView({behavior:"smooth",block:"start"});
      return;
    }
    if(rejectButton){
      const {error}=await client.from("imported_items").update({status:"rejected"}).eq("id",rejectButton.dataset.reject);
      if(error)say("globalMessage",error.message);
      await loadInbox();
    }
  });
  $("refreshForumAdminBtn")?.addEventListener("click",loadForumAdmin);$("forumAdminStatus")?.addEventListener("change",loadForumAdmin);
  $("runRssBtn").addEventListener("click",runRssImport);$("newAdBtn").addEventListener("click",()=>editAd(null));$("cancelAdBtn").addEventListener("click",()=>{$("adForm").hidden=true;});$("cancelAdBtn2").addEventListener("click",()=>{$("adForm").hidden=true;});$("adForm").addEventListener("submit",saveAd);$("adPlacement").addEventListener("change",renderAdPlacementPreview);$("adCreativeFile")?.addEventListener("change",updateAdCreativePreview);$("adCreative")?.addEventListener("input",()=>{if(!$("adCreativeFile")?.files?.length)updateAdCreativePreview();});$("adCreativeMobileFile")?.addEventListener("change",updateAdMobilePreview);$("adCreativeMobile")?.addEventListener("input",()=>{if(!$("adCreativeMobileFile")?.files?.length)updateAdMobilePreview();});
  document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>{
     const navGroup=b.closest(".editorial-nav-group");if(navGroup)navGroup.open=true;
    document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t===b));
    ["overview","articles","briefing","inbox","sources","submissions","directory","courses","ads","printEdition","editionPublish","editionPromotion","editionAudience","editionSubscriptions","printAccess","comments","opinionAuthors"].forEach(k=>{const panel=$(k+"Tab");if(panel)panel.hidden=k!==b.dataset.tab;});
    if(b.dataset.tab==="comments")loadArticleComments();
    if(b.dataset.tab==="briefing")loadBriefings();
    if(b.dataset.tab==="directory")loadDirectoryAdmin();
    if(b.dataset.tab==="courses"){loadCourses();loadAcademyProjects();}if(b.dataset.tab==="ads")loadAds();if(b.dataset.tab==="editionAudience"||b.dataset.tab==="editionSubscriptions")loadAudience();
  }));
}
window.addEventListener("error",event=>{
  const target=$("loginMessage");
  if(target) target.textContent="Error al cargar el panel: "+(event.message||"error de JavaScript");
});
document.addEventListener("DOMContentLoaded",()=>{
  try{
    wire();
    init();
  }catch(error){
    console.error("Evoford News startup:",error);
    say("loginMessage","No se pudo iniciar el panel: "+(error?.message||"error inesperado"));
  }
});
