const ADMIN_LIST_PAGE_SIZE=20;
let submissionRows=[],submissionPage=1,directorySubmissionRows=[],directorySubmissionPage=1,directoryListingRows=[],directoryListingPage=1,inboxRows=[],inboxSources=[],inboxArticles=[],inboxPage=1;
function adminPager(page,total,attribute){
 const pages=Math.max(1,Math.ceil(total/ADMIN_LIST_PAGE_SIZE));
 if(total<=ADMIN_LIST_PAGE_SIZE)return "";
 return '<nav class="admin-pagination" aria-label="Paginación"><button type="button" class="secondary" data-'+attribute+'="'+(page-1)+'" '+(page<=1?'disabled':'')+'>Anterior</button><span>Página '+page+' / '+pages+' · '+total+' registros</span><button type="button" class="secondary" data-'+attribute+'="'+(page+1)+'" '+(page>=pages?'disabled':'')+'>Siguiente</button></nav>';
}
/*
  Evoford News admin panel.
  Configure the two public Supabase values below before deployment.
  Never put a service_role or GitHub token in this file.
*/
const SUPABASE_URL = "https://poywsdigujbarvnzbfnz.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_1t7gv1Y9-6HHwMqW5E343A_51GH_L7f";
const ADMIN_EMAILS = ["eepinedacarrasco@gmail.com", "speepineda@gmail.com"];
const isAdminEmail = email => ADMIN_EMAILS.includes((email || "").trim().toLowerCase());

let client = null;
let currentUser = null;
const $ = (id) => document.getElementById(id);

window.runOldEditionPdfCleanup = async function(button){
  if(button?.dataset.running==="true")return;
  const status=document.getElementById("purgeOldEditionPdfsStatus");
  const confirmation="Esta acción eliminará los PDF históricos del almacenamiento y conservará únicamente los dos PDF (español e inglés) vinculados a la edición publicada más reciente. No borra artículos, suscripciones ni lectores. Es irreversible. ¿Confirmas la purga?";
  if(!window.confirm(confirmation))return;
  if(button){button.dataset.running="true";button.disabled=true;button.textContent="Purgando archivos…";}
  if(status)status.textContent="Solicitud recibida. Comprobando sesión de administrador y archivos de la edición vigente…";
  try{
    if(!client)throw new Error("El servicio del panel aún no está inicializado. Recarga la página e inténtalo de nuevo.");
    const result=await invokePrintEdition("cleanup_old_edition_pdfs");
    if(!result?.verified)throw new Error("La verificación no confirma que queden exactamente los dos PDF permitidos.");
    if(status)status.textContent="Purga verificada: "+result.removed+" PDF antiguos eliminados. Se conservan los 2 PDF de la edición vigente ("+(result.edition_title||"edición publicada")+", "+new Date(result.published_at).toLocaleDateString("es-GB")+").";
    if(button){button.textContent="Purga completada";button.classList.remove("danger");}
  }catch(error){
    console.error("PDF cleanup:",error);
    if(status)status.textContent="No se pudo completar la purga: "+(error?.message||"Error inesperado.");
    if(button){button.disabled=false;button.textContent="Reintentar purga";delete button.dataset.running;}
  }
};
window.runFailedDeliveryEmailPurge=async function(button){
 if(button?.dataset.running==="true")return;
 const status=document.getElementById("purgeFailedDeliveryEmailsStatus");
 if(!window.confirm("Se eliminarán únicamente los registros con estado «failed» de la cola de distribución. No se borrarán correos enviados, suscriptores, cuentas, ediciones ni documentos PDF. Esta acción no reenvía mensajes. ¿Confirmas?"))return;
 if(button){button.dataset.running="true";button.disabled=true;button.textContent="Purgando…";}
 if(status)status.textContent="Comprobando permisos y purgando solo los registros fallidos…";
 try{
  const result=await invokePrintEdition("purge_failed_delivery_emails");
  if(!result?.verified||Number(result.remaining)!==0)throw new Error("No se pudo verificar que la cola de fallidos haya quedado vacía.");
  if(status)status.textContent=result.removed+" registros de correo fallido eliminados. Los correos enviados y las cuentas de lectores se conservaron.";
  if(button){button.textContent="Purga completada";button.classList.remove("danger");}
  await loadEditionDistribution();
 }catch(error){
  console.error("Failed delivery email purge:",error);
  if(status)status.textContent="No se pudo completar la purga: "+(error?.message||"Error inesperado.");
  if(button){button.disabled=false;button.textContent="Reintentar purga";delete button.dataset.running;}
 }
};
document.addEventListener("click",event=>{
 const button=event.target instanceof Element?event.target.closest("#purgeFailedDeliveryEmailsBtn"):null;
 if(button){event.preventDefault();window.runFailedDeliveryEmailPurge(button);}
},true);

document.addEventListener("click",event=>{
  const button=event.target instanceof Element?event.target.closest("#purgeOldEditionPdfsBtn"):null;
  if(button){event.preventDefault();window.runOldEditionPdfCleanup(button);}
},true);

const slugify = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,90);

function say(id, message){ $(id).textContent = message || ""; }
function safe(value=""){ return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }

function detectRssLanguage(title="", summary="", declared=""){
 const tag=String(declared||"").trim().toLowerCase().replace("_","-");
 if(/^es(?:-|$)/.test(tag))return {language:"es",confidence:0.99,method:"rss-metadata"};
 if(/^en(?:-|$)/.test(tag))return {language:"en",confidence:0.99,method:"rss-metadata"};
 const normalized=(String(title)+" "+String(summary)).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
 const words=normalized.match(/[a-z]+/g)||[];
 const es=new Set(["el","la","los","las","de","del","en","por","para","con","que","una","un","unos","unas","sobre","segun","desde","entre","tambien","pero","como","este","esta","estos","estas","fue","son","han","sus","mas","al","ante","hacia","hasta","donde","cuando","quien","cual","se","su","ha","es","y","o","no","tras","durante","contra","gobierno","presidente","ministro","pais","mundo","noticias","seguridad","economia","internacional"]);
 const en=new Set(["the","of","to","in","for","with","on","by","from","that","this","these","those","a","an","and","or","is","are","was","were","has","have","had","their","after","before","about","also","but","as","at","into","over","under","who","which","what","when","where","its","his","her","they","will","would","could","should","government","president","minister","world","news","security","economy","international"]);
 let esScore=0,enScore=0;
 for(const w of words){if(es.has(w))esScore+=1;if(en.has(w))enScore+=1;}
 const total=esScore+enScore,difference=Math.abs(esScore-enScore);
 if(total<2||difference<2)return {language:null,confidence:0,method:"uncertain"};
 const confidence=Math.min(0.96,0.62+difference/(total+2)*0.38);
 return confidence>=0.70?{language:esScore>enScore?"es":"en",confidence,method:"text-analysis"}:{language:null,confidence,method:"uncertain"};
}

function withTimeout(promise, timeoutMs, fallback){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>resolve(fallback),timeoutMs);
    Promise.resolve(promise).then(
      value=>{clearTimeout(timer);resolve(value);},
      error=>{clearTimeout(timer);reject(error);}
    );
  });
}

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
let maintenanceSchedule={enabled:false,startAt:"",endAt:""};
let maintenanceScheduleActive=false;
function formatLocalDateTime(value){
  if(!value)return "";
  const date=new Date(value);
  if(Number.isNaN(date.getTime()))return "";
  const pad=n=>String(n).padStart(2,"0");
  return date.getFullYear()+"-"+pad(date.getMonth()+1)+"-"+pad(date.getDate())+"T"+pad(date.getHours())+":"+pad(date.getMinutes());
}
async function loadMaintenanceControl(){
  const button=$("maintenanceToggleBtn");
  const {data,error}=await client.from("site_settings").select("value").eq("key","maintenance").maybeSingle();
  if(error){
    $("maintenanceStatus").textContent="No se pudo leer la configuración de mantenimiento.";
    button.textContent="No disponible";button.disabled=true;return;
  }
  const value=data?.value||{};
  maintenanceEnabled=value.enabled===true;
  maintenanceSchedule={
    enabled:value.scheduleEnabled===true,
    startAt:typeof value.startAt==="string"?value.startAt:"",
    endAt:typeof value.endAt==="string"?value.endAt:""
  };
  const now=Date.now(),start=Date.parse(maintenanceSchedule.startAt),end=Date.parse(maintenanceSchedule.endAt);
  maintenanceScheduleActive=maintenanceSchedule.enabled&&Number.isFinite(start)&&Number.isFinite(end)&&now>=start&&now<end;
  $("maintenanceStartAt").value=formatLocalDateTime(maintenanceSchedule.startAt);
  $("maintenanceEndAt").value=formatLocalDateTime(maintenanceSchedule.endAt);
  const scheduleText=maintenanceSchedule.enabled
    ?(maintenanceScheduleActive?"Programación activa ahora. Finaliza "+new Date(end).toLocaleString():"Programado para "+new Date(start).toLocaleString()+" y finalizará "+new Date(end).toLocaleString())
    :"No hay ningún mantenimiento programado.";
  $("maintenanceStatus").textContent=maintenanceEnabled
    ?"Mantenimiento activado manualmente. El panel editorial sigue disponible. "+scheduleText
    :maintenanceScheduleActive
      ?"Mantenimiento programado activo. El panel editorial sigue disponible. "+scheduleText
      :"La web pública está visible. "+scheduleText;
  button.textContent=(maintenanceEnabled||maintenanceScheduleActive)?"Desactivar mantenimiento":"Activar ahora";
  button.classList.toggle("maintenance-active",maintenanceEnabled||maintenanceScheduleActive);
  button.disabled=false;
  $("saveMaintenanceScheduleBtn").disabled=false;
  $("cancelMaintenanceScheduleBtn").disabled=!maintenanceSchedule.enabled;
}
async function persistMaintenanceValue(value,message){
  const result=await client.from("site_settings").update({value,updated_at:new Date().toISOString()}).eq("key","maintenance");
  if(result.error){say("globalMessage","No se pudo guardar el mantenimiento: "+result.error.message);return false;}
  try{sessionStorage.removeItem("evoford-maintenance-state");}catch(_){}
  await loadMaintenanceControl();
  say("globalMessage",message);
  return true;
}
async function toggleMaintenance(){
  const button=$("maintenanceToggleBtn");
  const nextEnabled=!(maintenanceEnabled||maintenanceScheduleActive);
  const prompt=nextEnabled
    ?"La web pública dejará de estar visible inmediatamente. ¿Quieres activar el mantenimiento ahora?"
    :"La web volverá a estar visible y se cancelará también cualquier programación activa. ¿Quieres continuar?";
  if(!window.confirm(prompt))return;
  button.disabled=true;
  const value={
    enabled:nextEnabled,
    scheduleEnabled:nextEnabled?maintenanceSchedule.enabled:false,
    startAt:maintenanceSchedule.startAt,
    endAt:maintenanceSchedule.endAt
  };
  await persistMaintenanceValue(value,nextEnabled
    ?"Mantenimiento activado inmediatamente."
    :"Mantenimiento desactivado. La web vuelve a estar visible y la programación activa ha quedado cancelada.");
}
async function saveMaintenanceSchedule(){
  const startValue=$("maintenanceStartAt").value,endValue=$("maintenanceEndAt").value;
  if(!startValue||!endValue){say("globalMessage","Indica la fecha y hora de inicio y de finalización.");return;}
  const start=new Date(startValue),end=new Date(endValue),now=Date.now();
  if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start){
    say("globalMessage","La fecha de finalización debe ser posterior al inicio.");return;
  }
  if(end.getTime()<=now){say("globalMessage","La fecha de finalización debe estar en el futuro.");return;}
  if(!window.confirm("Se programará el mantenimiento desde "+start.toLocaleString()+" hasta "+end.toLocaleString()+". ¿Confirmas?"))return;
  const button=$("saveMaintenanceScheduleBtn");button.disabled=true;
  await persistMaintenanceValue({
    enabled:maintenanceEnabled,
    scheduleEnabled:true,
    startAt:start.toISOString(),
    endAt:end.toISOString()
  },"Programación guardada. El mantenimiento se activará y finalizará automáticamente.");
}
async function cancelMaintenanceSchedule(){
  if(!maintenanceSchedule.enabled)return;
  if(!window.confirm("¿Cancelar la programación? La web quedará visible salvo que el mantenimiento manual esté activado."))return;
  const button=$("cancelMaintenanceScheduleBtn");button.disabled=true;
  await persistMaintenanceValue({
    enabled:maintenanceEnabled,
    scheduleEnabled:false,
    startAt:"",
    endAt:""
  },"Programación cancelada.");
}

async function init(){
  try{
    say("loginMessage","Conectando con el servicio de acceso…");
    if(!window.supabase){
      say("loginMessage","No se ha cargado la biblioteca de acceso de Supabase. Recarga la página.");
      return;
    }
    client = window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{
      auth:{detectSessionInUrl:false}
    });

    // Attach the OTP form immediately. Do not make login depend on getSession(),
    // which can be delayed or fail independently of sending an email code.
    wireOtpLogin();

    client.auth.onAuthStateChange((event,session)=>{
      // Ignore INITIAL_SESSION/null callbacks: they must not reset the OTP form.
      if(event==="SIGNED_IN"&&session){adminActivity();void showApp(session.user);}
      if(event==="SIGNED_OUT") showLogin();
    });

    const {data,error}=await client.auth.getSession();
    if(error) throw error;
    if(data?.session){adminActivity();await showApp(data.session.user);}
    else showLogin();

    if(!data?.session) say("loginMessage","");
  }catch(error){
    console.error("Evoford News init:",error);
    say("loginMessage","Error al iniciar el panel: "+(error?.message||"comprueba la conexión y recarga."));
  }
}

function wireOtpLogin(){
  const form=$("loginForm");
  const emailInput=$("email");
  const codeInput=$("otpCode");
  const message=$("loginMessage");
  const button=form?.querySelector('button[type="submit"]');
  if(!form||!emailInput||!codeInput||!message||!button||form.dataset.otpWired==="1")return;
  form.dataset.otpWired="1";
  let awaitingCode=false;
  let requestedEmail="";

  form.addEventListener("submit",async event=>{
    event.preventDefault();
    if(button.disabled)return;
    message.textContent="";
    button.disabled=true;
    try{
      if(!awaitingCode){
        const email=emailInput.value.trim().toLowerCase();
        if(!isAdminEmail(email))throw new Error("Correo no autorizado.");
        const {error}=await client.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:"https://evoford.com/news/admin/"}});
        if(error)throw error;
        requestedEmail=email;
        awaitingCode=true;
        $("emailStepLabel").hidden=true;
        $("otpStepLabel").hidden=false;
        codeInput.hidden=false;
        codeInput.disabled=false;
        codeInput.required=true;
        codeInput.focus();
        button.textContent="Verificar e iniciar sesión";
        message.textContent="Código enviado. Introduce los ocho dígitos recibidos.";
      }else{
        const token=codeInput.value.replace(/\D/g,"").slice(0,8);
        if(!/^\d{8}$/.test(token))throw new Error("Introduce el código completo de ocho dígitos.");
        message.textContent="Verificando código…";
        const {data,error}=await client.auth.verifyOtp({email:requestedEmail,token,type:"email"});
        if(error)throw error;
        const session=data?.session;
        if(!session)throw new Error("El código se ha validado, pero no se ha recuperado la sesión. Recarga e inténtalo una sola vez.");
        await showApp(session.user);
      }
    }catch(error){
      console.error("Evoford News OTP login:",error);
      message.textContent=error?.message||"No se pudo completar el acceso.";
    }finally{
      button.disabled=false;
    }
  });

  codeInput.addEventListener("input",()=>{
    codeInput.value=codeInput.value.replace(/\D/g,"").slice(0,8);
  });
}
function showLogin(){ currentUser=null; $("loginView").hidden=false; $("appView").hidden=true; }

const ADMIN_IDLE_LIMIT=5*60*1000;
let adminIdleTimer=null,adminLastActivity=Date.now(),adminIdleSigningOut=false;
function adminActivity(){
 adminLastActivity=Date.now();
 if(adminIdleTimer)clearTimeout(adminIdleTimer);
 adminIdleTimer=setTimeout(checkAdminIdle,ADMIN_IDLE_LIMIT+50);
}
async function checkAdminIdle(){
 if(adminIdleSigningOut)return;
 const remaining=ADMIN_IDLE_LIMIT-(Date.now()-adminLastActivity);
 if(remaining>0){adminIdleTimer=setTimeout(checkAdminIdle,remaining+50);return;}
 const {data}=await client.auth.getSession();
 if(!data?.session)return;
 adminIdleSigningOut=true;
 try{await client.auth.signOut({scope:"local"});}catch(error){console.error("Admin idle sign-out:",error);}
 showLogin();
 say("loginMessage","Sesión cerrada automáticamente tras 5 minutos sin actividad por seguridad.");
 adminIdleSigningOut=false;
}
["pointerdown","pointermove","keydown","scroll","touchstart","click"].forEach(type=>document.addEventListener(type,adminActivity,{passive:true}));
document.addEventListener("visibilitychange",()=>{if(!document.hidden)adminActivity();else checkAdminIdle();});
window.addEventListener("focus",adminActivity);


const overviewQueryCache=new Map();
const OVERVIEW_QUERY_CACHE_TTL_MS=30_000;
async function cachedOverviewQuery(key,query,force=false){
 const cached=overviewQueryCache.get(key);
 if(!force&&cached&&Date.now()-cached.at<OVERVIEW_QUERY_CACHE_TTL_MS)return cached.value;
 const value=await query();
 overviewQueryCache.set(key,{at:Date.now(),value});
 return value;
}
async function renderOverview(){
 const $id=id=>$(id);
 const kpis=$id("overviewKpis"),activity=$id("overviewActivity"),statusRoot=$id("overviewStatus"),operations=$id("overviewOperations");
 if(!kpis)return;
 const range=Math.max(7,Math.min(90,Number($id("overviewRange")?.value||30)));
 const cutoff=new Date(Date.now()-range*86400000).toISOString();
 const updated=$id("overviewUpdated");
 for(const [node,msg] of [[kpis,"Consultando indicadores…"],[activity,"Consultando actividad…"],[statusRoot,"Consultando estados…"],[operations,"Consultando contenido…"],[$id("overviewCategories"),"Consultando secciones…"],[$id("overviewRss"),"Consultando bandeja RSS…"]])if(node)node.innerHTML='<p class="muted">'+msg+'</p>';
 const specs=[
  ["articlesTotal","articles"],["articlesPublished","articles","published"],["articlesPending","articles","pending"],["articlesDraft","articles","draft"],["articlesApproved","articles","approved"],
  ["submissionsTotal","article_submissions"],["submissionsReceived","article_submissions","received"],["submissionsRejected","article_submissions","rejected"],["submissionsPeriod","article_submissions",null,cutoff],
  ["coursesTotal","course_enquiries"],["coursesReceived","course_enquiries","received"],["coursesContacted","course_enquiries","contacted"],["coursesEnrolled","course_enquiries","enrolled"],["coursesClosed","course_enquiries","closed"],["coursesDiscarded","course_enquiries","discarded"],["coursesPeriod","course_enquiries",null,cutoff],
  ["directoryRequestsTotal","directory_submissions"],["directoryRequestsReceived","directory_submissions","received"],["directoryRequestsPublished","directory_submissions","published"],["directoryRequestsRejected","directory_submissions","rejected"],["directoryPeriod","directory_submissions",null,cutoff],
  ["listingsTotal","directory_listings"],["listingsPublished","directory_listings","published"],["listingsDraft","directory_listings","draft"],
  ["rssTotal","imported_items"],["rssPending","imported_items","pending"],["rssRejected","imported_items","rejected"],["rssPeriod","imported_items",null,cutoff],
  ["sourcesTotal","rss_sources"],["sourcesActive","rss_sources",true],
 ];
 const results=await Promise.all(specs.map(async ([key,table,status,since])=>{
  try{
   let query=client.from(table).select("id",{count:"exact",head:true});
   if(table==="rss_sources"&&typeof status==="boolean")query=query.eq("active",status);
   else if(status)query=query.eq("status",status);
   if(since)query=query.gte("created_at",since);
   const run=()=>withTimeout(query,12000,{count:null,error:{message:"Tiempo de espera agotado"}});
   const result=since?await run():await cachedOverviewQuery("count:"+key,run);
   return {key,table,count:result.count??0,error:result.error||null};
  }catch(error){return {key,table,count:0,error};}
 }));
 const distributionRpc=await client.rpc("admin_edition_distribution_overview");
 const distributionData=distributionRpc.error?null:distributionRpc.data;
 const by=Object.fromEntries(results.map(x=>[x.key,x]));
 if(distributionData){
  const sub=distributionData.subscriptions||{},delivery=distributionData.deliveries||{};
  [["subscribersActive",sub.active],["subscribersTrialing",sub.trialing],["subscribersCanceled",sub.canceled],["subscribersPastDue",sub.past_due],
   ["editionsPublished",distributionData.editions_published],["deliveriesPending",delivery.pending],["deliveriesSending",delivery.sending],["deliveriesSent",delivery.sent],["deliveriesFailed",delivery.failed]
  ].forEach(([key,count])=>{by[key]={key,count:Number(count)||0,error:null};});
 }else{
  by.distributionOverview={key:"distributionOverview",table:"suscripciones y distribución",count:0,error:distributionRpc.error};
 }
 const val=key=>by[key]?.count??0;
 const adSpecs=[["adCampaignsTotal","ad_campaigns"],["adCampaignsActive","ad_campaigns","active"],["adCampaignsPaid","ad_campaigns",null,null,"paid"],["adCampaignsUnpaid","ad_campaigns",null,null,"unpaid"],["adEnquiriesTotal","ad_enquiries"],["adEnquiriesReceived","ad_enquiries","received"],["adEnquiriesPeriod","ad_enquiries",null,cutoff]];
 const adResults=await Promise.all(adSpecs.map(async ([key,table,status,since,payment])=>{try{let q=client.from(table).select("id",{count:"exact",head:true});if(status)q=q.eq("status",status);if(payment)q=q.eq("payment_status",payment);if(since)q=q.gte("created_at",since);const run=()=>withTimeout(q,12000,{count:null,error:{message:"Tiempo de espera agotado"}});const r=since?await run():await cachedOverviewQuery("count:"+key,run);return {key,count:r.count??0,error:r.error||null};}catch(error){return {key,count:0,error};}}));
 const adBy=Object.fromEntries(adResults.map(x=>[x.key,x])),adVal=key=>adBy[key]?.count??0;
 const cards=[
  ["Artículos publicados",val("articlesPublished"),"de "+val("articlesTotal")+" artículos"],
  ["Envíos editoriales",val("submissionsTotal"),val("submissionsReceived")+" recibidos"],
  ["Solicitudes de formación",val("coursesTotal"),val("coursesReceived")+" recibidas"],
  ["Solicitudes de directorio",val("directoryRequestsTotal"),val("directoryRequestsReceived")+" pendientes"],
  ["Fichas del directorio",val("listingsTotal"),val("listingsPublished")+" publicadas"],
  ["Noticias RSS pendientes",val("rssPending"),"En cola de revisión"],
  ["Artículos en revisión",val("articlesPending"),val("articlesDraft")+" borradores"],
  ["Solicitudes en el periodo",val("submissionsPeriod")+val("coursesPeriod")+val("directoryPeriod"),"Últimos "+range+" días"],
  ["Campañas publicitarias",adVal("adCampaignsTotal"),adVal("adCampaignsActive")+" activas"],
  ["Solicitudes comerciales",adVal("adEnquiriesTotal"),adVal("adEnquiriesReceived")+" recibidas"],
  ["Campañas pagadas",adVal("adCampaignsPaid"),adVal("adCampaignsUnpaid")+" sin pagar"],
  ["Suscriptores activos",val("subscribersActive")+val("subscribersTrialing"),val("subscribersActive")+" activos · "+val("subscribersTrialing")+" en prueba"],
  ["Ediciones publicadas",val("editionsPublished"),"Archivo de la edición semanal"],
  ["Correos pendientes",val("deliveriesPending")+val("deliveriesSending"),val("deliveriesSending")+" en proceso"],
  ["Correos enviados",val("deliveriesSent"),"Entregas confirmadas por SMTP"],
  ["Correos fallidos",val("deliveriesFailed"),"Requieren revisión"]
 ];
 const kpiTone=label=>({
  "Artículos publicados":"success",
  "Envíos editoriales":"info",
  "Solicitudes de formación":"warning",
  "Solicitudes de directorio":"warning",
  "Fichas del directorio":"success",
  "Noticias RSS pendientes":"danger",
  "Artículos en revisión":"danger",
  "Solicitudes en el periodo":"info",
  "Campañas publicitarias":"info",
  "Solicitudes comerciales":"warning",
  "Campañas pagadas":"success","Suscriptores activos":"success","Ediciones publicadas":"info","Correos pendientes":"warning","Correos enviados":"success","Correos fallidos":"danger"
}[label]||"info");
 kpis.innerHTML=cards.map(([label,value,note])=>'<article class="overview-kpi tone-'+kpiTone(label)+'"><span>'+safe(label)+'</span><strong>'+value+'</strong><small>'+safe(note)+'</small></article>').join("");
 const subscriptionStats=$id("overviewSubscriptionStats");
 if(subscriptionStats)subscriptionStats.innerHTML=[
  ["Suscriptores activos",val("subscribersActive")+val("subscribersTrialing"),val("subscribersActive")+" activos · "+val("subscribersTrialing")+" en prueba"],
  ["Pagos pendientes",val("subscribersPastDue"),"Requieren seguimiento"],
  ["Correos pendientes",val("deliveriesPending")+val("deliveriesSending"),val("deliveriesSending")+" en proceso"],
  ["Correos enviados",val("deliveriesSent"),"Confirmados por el servidor de correo"],
  ["Correos fallidos",val("deliveriesFailed"),"Revisar antes de reintentar"]
 ].map(([label,value,note])=>'<article class="overview-kpi"><span>'+safe(label)+'</span><strong>'+value+'</strong><small>'+safe(note)+'</small></article>').join("");

 const bins=range===7?7:range===30?10:12;
 const rangeEnd=Date.now();
 const rangeStart=rangeEnd-range*86400000;
 const bucketMs=(rangeEnd-rangeStart)/bins;
 const binStarts=Array.from({length:bins},(_,i)=>new Date(rangeStart+i*bucketMs));
 const dailyTables=[["Editorial","article_submissions"],["Formación","course_enquiries"],["Directorio","directory_submissions"]];
 const dailyResults=await Promise.all(dailyTables.map(async ([label,table])=>{
  const counts=Array(bins).fill(0);
  let offset=0,error=null;
  try{
   while(true){
    const result=await withTimeout(
     client.from(table).select("created_at").gte("created_at",new Date(rangeStart).toISOString()).lt("created_at",new Date(rangeEnd).toISOString()).order("created_at",{ascending:true}).range(offset,offset+999),
     12000,
     {data:null,error:{message:"Tiempo de espera agotado"}}
    );
    if(result.error)throw result.error;
    const rows=result.data||[];
    for(const row of rows){
     const timestamp=Date.parse(row.created_at);
     if(!Number.isFinite(timestamp))continue;
     const index=Math.min(bins-1,Math.max(0,Math.floor((timestamp-rangeStart)/bucketMs)));
     counts[index]++;
    }
    if(rows.length<1000)break;
    offset+=rows.length;
   }
  }catch(err){error=err;}
  return {label,counts,error};
 }));
 const activityErrors=dailyResults.filter(result=>result.error);
 const max=dailyResults.reduce((current,result)=>result.counts.reduce((value,count)=>Math.max(value,count),current),1);
 activity.innerHTML='<div class="overview-legend"><span>Editorial</span><span>Formación</span><span>Directorio</span></div>'+binStarts.map((d,i)=>{
  const nums=dailyResults.map(x=>x.counts[i]),total=nums.reduce((a,b)=>a+b,0);
  const label=range===7?d.toLocaleDateString("es-ES",{weekday:"short",day:"2-digit"}):d.toLocaleDateString("es-ES",{day:"2-digit",month:"short"});
  return '<div class="overview-day"><span>'+label+'</span><div class="overview-bar"><i style="width:'+Math.round(total/max*100)+'%"></i></div><b>'+total+'</b><small>'+nums.join(" / ")+'</small></div>';
 }).join("")+(activityErrors.length?'<p class="message">No se pudo cargar la actividad de: '+safe(activityErrors.map(x=>x.label).join(", "))+'</p>':'');
 const groups=[
  ["Envíos editoriales",[["Recibidos",val("submissionsReceived")],["Descartados",val("submissionsRejected")]]],
  ["Formación",[["Recibidas",val("coursesReceived")],["Contactadas",val("coursesContacted")],["Matriculadas",val("coursesEnrolled")],["Cerradas",val("coursesClosed")],["Descartadas",val("coursesDiscarded")]]],
  ["Directorio",[["Recibidas",val("directoryRequestsReceived")],["Publicadas / vinculadas",val("directoryRequestsPublished")],["Rechazadas",val("directoryRequestsRejected")]]],
  ["Publicidad y colaboraciones",[["Solicitudes recibidas",adVal("adEnquiriesReceived")],["Campañas activas",adVal("adCampaignsActive")],["Campañas pagadas",adVal("adCampaignsPaid")],["Pendientes de cobro",adVal("adCampaignsUnpaid")]]]
 ];
 statusRoot.innerHTML=groups.map(([name,states])=>'<div class="overview-status-group"><strong>'+name+'</strong>'+states.map(([label,n])=>'<span>'+label+' <b>'+n+'</b></span>').join("")+'</div>').join("");
 const [articleRows,rssRows]=await Promise.all([
  cachedOverviewQuery("overview:categories",()=>client.from("articles").select("category,status").limit(500)),
  cachedOverviewQuery("overview:rss-status",()=>client.from("imported_items").select("status").limit(1500))
 ]);
 const categoryRoot=$id("overviewCategories");
 if(articleRows.error)categoryRoot.innerHTML='<p class="muted">No se pudieron consultar las secciones: '+safe(articleRows.error.message)+'</p>';
 else{
  const cats={};(articleRows.data||[]).forEach(x=>{const name=x.category||"Sin sección";cats[name]=(cats[name]||0)+1;});
  const entries=Object.entries(cats).sort((a,b)=>b[1]-a[1]);let maxCat=1;for(const [,count] of entries)if(count>maxCat)maxCat=count;
  categoryRoot.innerHTML=entries.length?entries.map(([name,n])=>'<div class="overview-rank"><span>'+safe(name)+'</span><div class="overview-bar"><i style="width:'+Math.round(n/maxCat*100)+'%"></i></div><b>'+n+'</b></div>').join(""):'<p class="muted">No hay artículos registrados.</p>';
 }
 const rssRoot=$id("overviewRss");
 if(rssRows.error)rssRoot.innerHTML='<p class="muted">No se pudo consultar RSS: '+safe(rssRows.error.message)+'</p>';
 else{
  const states={};(rssRows.data||[]).forEach(x=>states[x.status||"Sin estado"]=(states[x.status||"Sin estado"]||0)+1);
  const rssEntries=Object.entries(states).sort((a,b)=>b[1]-a[1]);let maxRss=1;for(const [,count] of rssEntries)if(count>maxRss)maxRss=count;rssRoot.innerHTML=rssEntries.map(([name,n])=>'<div class="overview-rank"><span>'+safe(name==="pending"?"Pendientes":name==="rejected"?"Descartadas":name)+'</span><div class="overview-bar"><i style="width:'+Math.round(n/maxRss*100)+'%"></i></div><b>'+n+'</b></div>').join("")+'<p class="muted">'+val("sourcesActive")+' fuentes activas de '+val("sourcesTotal")+'</p>';
 }
  const errorTables=new Set();let errorCount=0;for(const result of results){if(result.error){errorCount++;errorTables.add(result.table);}}
 operations.innerHTML='<div class="overview-operation-row"><span>Artículos en total</span><b>'+val("articlesTotal")+'</b><span>Borradores</span><b>'+val("articlesDraft")+'</b></div><div class="overview-operation-row"><span>Artículos aprobados</span><b>'+val("articlesApproved")+'</b><span>Fichas en borrador</span><b>'+val("listingsDraft")+'</b></div><div class="overview-operation-row"><span>Noticias RSS registradas</span><b>'+val("rssTotal")+'</b><span>Fuentes RSS activas</span><b>'+val("sourcesActive")+'</b></div><div class="overview-operation-row"><span>Campañas publicitarias</span><b>'+adVal("adCampaignsTotal")+'</b><span>Solicitudes comerciales</span><b>'+adVal("adEnquiriesTotal")+'</b></div><div class="overview-operation-row"><span>Campañas pagadas</span><b>'+adVal("adCampaignsPaid")+'</b><span>Por cobrar</span><b>'+adVal("adCampaignsUnpaid")+'</b></div>'+'<div class="overview-operation-row"><span>Suscriptores activos</span><b>'+(val("subscribersActive")+val("subscribersTrialing"))+'</b><span>Pagos pendientes</span><b>'+val("subscribersPastDue")+'</b></div><div class="overview-operation-row"><span>Correos pendientes</span><b>'+val("deliveriesPending")+'</b><span>Correos fallidos</span><b>'+val("deliveriesFailed")+'</b></div>'+(errorCount?'<p class="message">Algunos recuentos no se pudieron consultar: '+safe([...errorTables].join(", "))+'.</p>':'');
 if(updated)updated.textContent="Última actualización: "+new Date().toLocaleString("es-ES")+(errorCount?" · "+errorCount+" consultas con incidencias":"");
}


let overviewLoadedAt=0;
let overviewLoadPromise=null;
const OVERVIEW_CACHE_TTL_MS=30_000;
async function loadOverview(force=false){
 if(force)overviewQueryCache.clear();
 if(!force&&overviewLoadedAt&&Date.now()-overviewLoadedAt<OVERVIEW_CACHE_TTL_MS)return;
 if(overviewLoadPromise)return overviewLoadPromise;
 overviewLoadPromise=(async()=>{
  await renderOverview();
  overviewLoadedAt=Date.now();
 })();
 try{return await overviewLoadPromise;}
 finally{overviewLoadPromise=null;}
}

const adminTabLoadPromises=new Map();
function loadAdminTabOnce(tab,loader){
 const pending=adminTabLoadPromises.get(tab);
 if(pending)return pending;
 const task=Promise.resolve().then(loader).finally(()=>{if(adminTabLoadPromises.get(tab)===task)adminTabLoadPromises.delete(tab);});
 adminTabLoadPromises.set(tab,task);
 return task;
}
async function showApp(user){
  if(!isAdminEmail(user.email)){
    await client.auth.signOut();
    say("loginMessage","Este correo no está autorizado para administrar Evoford News.");
    return;
  }
  if(currentUser?.id===user.id&&!$("appView").hidden)return;
  currentUser=user; $("loginView").hidden=true; $("appView").hidden=false;
  $("signedInAs").textContent=user.email;
  await Promise.all([loadOverview(),loadMaintenanceControl()]);
}
async function login(e){
  e.preventDefault();
  const button=$("loginForm").querySelector("button[type=submit]");
  const email=$("email").value.trim().toLowerCase();
  say("loginMessage","");
  if(!client){say("loginMessage","El servicio de acceso todavía está iniciándose. Recarga la página e inténtalo de nuevo.");return;}
  if(!isAdminEmail(email)){say("loginMessage","Correo no autorizado.");return;}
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
async function invokePrintEdition(action,extra={}){const {data:sessionData,error:sessionError}=await client.auth.getSession();if(sessionError)throw sessionError;const accessToken=sessionData?.session?.access_token;if(!accessToken)throw new Error("La sesión del panel ha caducado. Cierra sesión y vuelve a entrar.");const {data,error}=await client.functions.invoke("print-edition",{body:{action,...extra},headers:{Authorization:"Bearer "+accessToken}});if(error)throw error;if(data?.error)throw new Error(data.error);return data;}
function printAccessMessage(message){say("printAccessMessage",message);}
async function loadArticleCommentsAdmin(){
 const root=$("articleCommentsList");if(!root)return;
 root.innerHTML='<p class="muted">Consultando comentarios…</p>';
 say("articleCommentsMessage","");
 try{
  const {data:comments,error}=await client.from("article_comments").select("id,article_id,author_name,body,status,created_at,user_id").order("created_at",{ascending:false}).limit(200);
  if(error)throw error;
  if(!comments?.length){root.innerHTML='<p class="muted">No hay comentarios registrados.</p>';return;}
  const articleIds=[...new Set(comments.map(c=>c.article_id).filter(Boolean))];
  let articles=[];
  if(articleIds.length){
   const result=await client.from("articles").select("id,title,title_en,title_es,slug").in("id",articleIds);
   if(result.error)throw result.error;
   articles=result.data||[];
  }
  const articleById=new Map(articles.map(a=>[a.id,a]));
  root.innerHTML=comments.map(c=>{
   const article=articleById.get(c.article_id);
   const date=c.created_at?new Date(c.created_at).toLocaleString("es-GB",{dateStyle:"medium",timeStyle:"short"}):"Fecha no disponible";
   const status=String(c.status||"sin estado");
   return '<article class="item"><div><h3>'+safe(c.author_name||"Lector")+'</h3><p>'+safe(article?.title_es||article?.title||article?.title_en||"Artículo no disponible")+' · '+safe(status)+' · '+safe(date)+'</p><p style="white-space:pre-wrap">'+safe(c.body||"")+'</p></div><div class="item-actions"><button type="button" class="secondary danger" data-article-comment-delete="'+safe(c.id)+'">Eliminar</button></div></article>';
  }).join("");
  root.querySelectorAll("[data-article-comment-delete]").forEach(button=>button.addEventListener("click",async()=>{
   const id=button.dataset.articleCommentDelete;
   if(!id||!confirm("¿Eliminar este comentario? Esta acción no se puede deshacer."))return;
   button.disabled=true;button.textContent="Eliminando…";
   const {error}=await client.from("article_comments").delete().eq("id",id);
   if(error){button.disabled=false;button.textContent="Eliminar";say("articleCommentsMessage","No se pudo eliminar el comentario: "+error.message);return;}
   await loadArticleCommentsAdmin();
  }));
 }catch(error){
  root.innerHTML='<p class="muted">No se pudieron cargar los comentarios.</p>';
  say("articleCommentsMessage","Error al consultar comentarios: "+(error?.message||"Error desconocido"));
  console.error("Evoford comments admin:",error);
 }
}
async function loadOpinionAuthorsAdmin(){
 const root=$("opinionAuthorsAdminList");if(!root)return;
 const {data,error}=await client.from("opinion_authors").select("*").order("display_order",{ascending:true}).order("name",{ascending:true});
 if(error){root.innerHTML='<p class="muted">No se pudieron cargar los perfiles: '+safe(error.message)+'</p>';return;}
 root.innerHTML=data?.length?data.map(a=>'<article class="item"><div>'+(a.photo_url?'<img src="'+safe(a.photo_url)+'" alt="" style="width:54px;height:54px;object-fit:cover;border-radius:50%;float:left;margin:0 14px 8px 0">':'')+'<h3>'+safe(a.name)+'</h3><p>'+safe(a.profession||"Sin especialidad indicada")+' · '+(a.active?"Visible":"Oculto")+'</p><p style="margin:5px 0 0"><span style="display:inline-block;padding:3px 9px;border-radius:999px;background:#e8eef7;color:#18365a;font-size:11px;font-weight:700;letter-spacing:.02em">'+(a.profile_type==="collaborator"?"COLABORADOR":"AUTOR")+'</span></p>'+(a.bio?'<p>'+safe(a.bio)+'</p>':'')+((()=>{const socials=[["linkedin_url","linkedin_public","LinkedIn"],["facebook_url","facebook_public","Facebook"],["instagram_url","instagram_public","Instagram"],["x_url","x_public","X"],["tiktok_url","tiktok_public","TikTok"]].filter(([url,visible])=>a[url]&&a[visible]!==false);return socials.length?'<p class="admin-author-socials"><strong>Redes públicas:</strong> '+socials.map(([url,,label])=>'<a href="'+safe(a[url])+'" target="_blank" rel="noopener noreferrer">'+label+'</a>').join(" · ")+'</p>':"";})())+'</div><div class="item-actions"><button type="button" class="secondary" data-opinion-author-edit="'+a.id+'">Editar</button><button type="button" class="secondary danger" data-opinion-author-delete="'+a.id+'">Eliminar</button></div></article>').join(""):'<p class="muted">Todavía no hay autores registrados.</p>';
 root.querySelectorAll("[data-opinion-author-edit]").forEach(b=>b.addEventListener("click",()=>editOpinionAuthor(data.find(a=>a.id===b.dataset.opinionAuthorEdit))));
 root.querySelectorAll("[data-opinion-author-delete]").forEach(b=>b.addEventListener("click",async()=>{const a=data.find(x=>x.id===b.dataset.opinionAuthorDelete);if(!a||!confirm("¿Eliminar el perfil de "+a.name+"? Los artículos publicados no se eliminarán."))return;const {error}=await client.from("opinion_authors").delete().eq("id",a.id);if(error){say("opinionAuthorMessage",error.message);return;}await loadOpinionAuthorsAdmin();}));
}
function editOpinionAuthor(a){
 $("opinionAuthorFormPanel").hidden=false;$("opinionAuthorFormTitle").textContent=a?"Editar perfil":"Nuevo autor";
 $("opinionAuthorId").value=a?.id||"";$("opinionAuthorIsCollaborator").checked=a?.profile_type==="collaborator";$("opinionAuthorName").value=a?.name||"";$("opinionAuthorProfession").value=a?.profession||"";$("opinionAuthorBio").value=a?.bio||"";$("opinionAuthorProfessionEn").value=a?.profession_en||"";$("opinionAuthorBioEn").value=a?.bio_en||"";$("opinionAuthorPhotoUrl").value=a?.photo_url||"";$("opinionAuthorLinkedin").value=a?.linkedin_url||"";$("opinionAuthorLinkedinPublic").checked=a?.linkedin_public!==false;$("opinionAuthorFacebook").value=a?.facebook_url||"";$("opinionAuthorFacebookPublic").checked=a?.facebook_public!==false;$("opinionAuthorInstagram").value=a?.instagram_url||"";$("opinionAuthorInstagramPublic").checked=a?.instagram_public!==false;$("opinionAuthorX").value=a?.x_url||"";$("opinionAuthorXPublic").checked=a?.x_public!==false;$("opinionAuthorTiktok").value=a?.tiktok_url||"";$("opinionAuthorTiktokPublic").checked=a?.tiktok_public!==false;$("opinionAuthorPhotoPreview").src=a?.photo_url||"";$("opinionAuthorPhotoPreview").hidden=!a?.photo_url;$("opinionAuthorPhotoFile").value="";$("opinionAuthorOrder").value=a?.display_order??100;$("opinionAuthorActive").checked=a?.active!==false;say("opinionAuthorPhotoMessage","");say("opinionAuthorMessage","");$("opinionAuthorFormPanel").scrollIntoView({behavior:"smooth",block:"start"});
}
async function uploadOpinionAuthorPhoto(){
 const file=$("opinionAuthorPhotoFile").files?.[0];if(!file)return;
 const allowed=["image/jpeg","image/png","image/webp"];if(!allowed.includes(file.type)){say("opinionAuthorPhotoMessage","Formato no admitido. Usa JPG, PNG o WebP.");return;}
 if(file.size>8*1024*1024){say("opinionAuthorPhotoMessage","La imagen supera el límite de 8 MB.");return;}
 const button=$("uploadOpinionAuthorPhotoBtn");button.disabled=true;say("opinionAuthorPhotoMessage","Subiendo retrato…");
 try{const ext=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp"})[file.type];const path="authors/"+crypto.randomUUID()+"-"+Date.now()+"."+ext;const {error}=await client.storage.from("news-images").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});if(error)throw error;const url=client.storage.from("news-images").getPublicUrl(path).data.publicUrl;$("opinionAuthorPhotoUrl").value=url;$("opinionAuthorPhotoPreview").src=url;$("opinionAuthorPhotoPreview").hidden=false;say("opinionAuthorPhotoMessage","Fotografía subida. Guarda el perfil para publicarla.");}
 catch(error){say("opinionAuthorPhotoMessage","No se pudo subir la fotografía: "+(error.message||"error desconocido"));}
 finally{button.disabled=false;}
}
function normalizeSocialUrl(value, network){
 const raw=String(value||"").trim();if(!raw)return null;
 if(/^https?:\/\//i.test(raw))return raw;
 const handle=raw.replace(/^@/,"").replace(/^\/+|\/+$/g,"");
 const bases={linkedin:"https://www.linkedin.com/in/",facebook:"https://facebook.com/",instagram:"https://www.instagram.com/",x:"https://x.com/",tiktok:"https://www.tiktok.com/@"};
 return bases[network]+handle;
}
async function saveOpinionAuthor(event){
 event.preventDefault();
 const form=$("opinionAuthorForm"),button=form.querySelector('button[type="submit"]');
 const name=$("opinionAuthorName").value.trim(),photo=$("opinionAuthorPhotoUrl").value.trim();
 if(!name){say("opinionAuthorMessage","Escribe el nombre del autor.");$("opinionAuthorName").focus();return;}
 if(photo&&!/^https:\/\//i.test(photo)){say("opinionAuthorMessage","La URL de fotografía debe comenzar por https://.");return;}
 const socials={linkedin:normalizeSocialUrl($("opinionAuthorLinkedin").value,"linkedin"),facebook:normalizeSocialUrl($("opinionAuthorFacebook").value,"facebook"),instagram:normalizeSocialUrl($("opinionAuthorInstagram").value,"instagram"),x:normalizeSocialUrl($("opinionAuthorX").value,"x"),tiktok:normalizeSocialUrl($("opinionAuthorTiktok").value,"tiktok")};
 const patterns={linkedin:/^https:\/\/(www\.)?linkedin\.com\//i,facebook:/^https:\/\/(www\.)?facebook\.com\//i,instagram:/^https:\/\/(www\.)?instagram\.com\//i,x:/^https:\/\/(www\.)?(x\.com|twitter\.com)\//i,tiktok:/^https:\/\/(www\.)?tiktok\.com\//i};
 const labels={linkedin:"LinkedIn",facebook:"Facebook",instagram:"Instagram",x:"X",tiktok:"TikTok"};
 const invalid=Object.keys(socials).find(key=>socials[key]&&!patterns[key].test(socials[key]));
 if(invalid){say("opinionAuthorMessage","Revisa la dirección de "+labels[invalid]+". Puedes escribir el usuario o pegar el enlace completo.");return;}
 const id=$("opinionAuthorId").value;
 const payload={name,profile_type:$("opinionAuthorIsCollaborator").checked?"collaborator":"author",linkedin_url:socials.linkedin,facebook_url:socials.facebook,instagram_url:socials.instagram,x_url:socials.x,tiktok_url:socials.tiktok,linkedin_public:$("opinionAuthorLinkedinPublic").checked,facebook_public:$("opinionAuthorFacebookPublic").checked,instagram_public:$("opinionAuthorInstagramPublic").checked,x_public:$("opinionAuthorXPublic").checked,tiktok_public:$("opinionAuthorTiktokPublic").checked,profession:$("opinionAuthorProfession").value.trim()||null,bio:$("opinionAuthorBio").value.trim()||null,profession_en:$("opinionAuthorProfessionEn").value.trim()||null,bio_en:$("opinionAuthorBioEn").value.trim()||null,photo_url:photo||null,display_order:Math.max(0,Math.min(999,Number($("opinionAuthorOrder").value)||0)),active:$("opinionAuthorActive").checked,updated_at:new Date().toISOString()};
 button.disabled=true;button.textContent="Guardando…";say("opinionAuthorMessage","Guardando el perfil…");
 try{
  const result=id?await client.from("opinion_authors").update(payload).eq("id",id):await client.from("opinion_authors").insert(payload);
  if(result.error)throw result.error;
  say("opinionAuthorMessage","Perfil guardado correctamente.");
  await loadOpinionAuthorsAdmin();
  $("opinionAuthorForm").reset();$("opinionAuthorFormPanel").hidden=true;
 }catch(error){say("opinionAuthorMessage","No se pudo guardar el perfil: "+(error.message||"Error desconocido")+". Revisa los datos e inténtalo de nuevo.");}
 finally{button.disabled=false;button.textContent="Guardar perfil";}
}
let editionDeliveryHistoryRows=[];
function renderEditionDeliveryHistory(){
 const root=$("editionDistributionHistory"),count=$("editionHistoryCount");if(!root)return;
 const rows=editionDeliveryHistoryRows.filter(row=>row.status==="sent");
 if(count)count.textContent=rows.length+" correos enviados correctamente.";
 root.innerHTML=rows.map(row=>'<article class="list-item delivery-history-row"><div class="delivery-history-main"><strong>'+safe(row.recipient_email)+'</strong><p class="muted">'+(row.language==="en"?"English":"Español")+' · '+new Date(row.created_at).toLocaleString("es-ES")+' · Intentos: '+Number(row.attempts||0)+'</p></div><span class="status-pill delivery-status-sent">Enviado</span></article>').join("")||'<p class="muted">Todavía no hay correos enviados.</p>';
}
let editionAutoSendEnabled=false;
async function loadEditionAutoSendControl(){
 const button=$("editionAutoSendToggleBtn"),status=$("editionAutoSendStatus");
 if(!button||!status)return;
 button.disabled=true;button.textContent="Comprobando…";
 try{
  const {data,error}=await client.from("site_settings").select("value").eq("key","edition_auto_send").maybeSingle();
  if(error)throw error;
  if(!data)throw new Error("La configuración aún no está instalada en Supabase.");
  editionAutoSendEnabled=data.value?.enabled===true;
  button.textContent=editionAutoSendEnabled?"Desactivar envío automático":"Activar envío automático";
  button.setAttribute("aria-pressed",String(editionAutoSendEnabled));
  button.classList.toggle("edition-auto-send-active",editionAutoSendEnabled);
  button.disabled=false;
  status.textContent=editionAutoSendEnabled
   ?"ACTIVADO. Los nuevos trabajos aprobados se procesan por eventos. No hay polling periódico."
   :"DESACTIVADO. No se lanzan procesos automáticos ni consultas periódicas a la cola.";
 }catch(error){
  editionAutoSendEnabled=false;
  button.textContent="No disponible";button.disabled=true;
  status.textContent="No se pudo cargar el control: "+(error?.message||"error inesperado");
 }
}
async function toggleEditionAutoSend(){
 const button=$("editionAutoSendToggleBtn"),status=$("editionAutoSendStatus");
 if(!button||button.disabled)return;
 const nextEnabled=!editionAutoSendEnabled;
 const confirmation=nextEnabled
  ?"Se activará el envío automático para las ediciones publicadas y aprobadas. También se procesarán los envíos pendientes elegibles. Los correos ya enviados no se repetirán. ¿Quieres activarlo?"
  :"Se detendrán los nuevos envíos automáticos. Un correo que ya esté siendo procesado podría terminar. Los envíos manuales seguirán disponibles. ¿Quieres desactivarlo?";
 if(!window.confirm(confirmation))return;
 button.disabled=true;button.textContent=nextEnabled?"Activando…":"Desactivando…";
 status.textContent="Guardando el cambio en Supabase…";
 try{
  const {data,error}=await client.from("site_settings")
   .update({value:{enabled:nextEnabled},updated_at:new Date().toISOString()})
   .eq("key","edition_auto_send").select("key").maybeSingle();
  if(error)throw error;
  if(!data)throw new Error("No se actualizó la configuración. Comprueba los permisos de administrador.");
  editionAutoSendEnabled=nextEnabled;
  button.textContent=nextEnabled?"Desactivar envío automático":"Activar envío automático";
  button.setAttribute("aria-pressed",String(nextEnabled));
  button.classList.toggle("edition-auto-send-active",nextEnabled);
  button.disabled=false;
  status.textContent=nextEnabled
   ?"ACTIVADO. Se procesarán por eventos las ediciones aprobadas y los trabajos pendientes elegibles."
   :"DESACTIVADO. No se lanzarán nuevos procesos automáticos. Los envíos manuales siguen disponibles.";
 }catch(error){
  status.textContent="No se pudo guardar el cambio: "+(error?.message||"error inesperado");
  await loadEditionAutoSendControl();
 }
}
async function loadEditionDistribution(){
 const stats=$("editionDistributionStats"),history=$("editionDistributionHistory"),message=$("editionDistributionMessage");
 if(!stats||!history)return;
 stats.innerHTML='<p class="muted">Actualizando…</p>';history.innerHTML='<p class="muted">Consultando historial…</p>';
 try{
  const result=await client.rpc("admin_edition_distribution_overview");
  if(result.error)throw result.error;
  const data=result.data||{},delivery=data.deliveries||{},labels={pending:"Pendientes",sending:"En proceso",sent:"Enviados",failed:"Fallidos"};
  stats.innerHTML='<article class="overview-kpi tone-info"><span>Suscriptores activos</span><strong>'+ (Number(data.subscriptions?.active||0)+Number(data.subscriptions?.trialing||0))+'</strong><small>Incluye periodos de prueba</small></article><article class="overview-kpi tone-info"><span>Ediciones publicadas</span><strong>'+(data.editions_published||0)+'</strong><small>Archivo privado</small></article>'+["pending","sending","sent","failed"].map(status=>'<article class="overview-kpi tone-'+(status==="sent"?"success":status==="failed"?"danger":status==="pending"?"warning":"info")+'"><span>'+labels[status]+'</span><strong>'+(delivery[status]||0)+'</strong><small>Correos en cola</small></article>').join("");
  editionDeliveryHistoryRows=data.recent||[];renderEditionDeliveryHistory();
  if(message)message.textContent="Datos de distribución actualizados.";
 }catch(error){stats.innerHTML='<p class="message">No se pudieron consultar las métricas: '+safe(error.message||"error")+'</p>';history.innerHTML="";if(message)message.textContent="Comprueba que tu sesión editorial siga activa.";}
}
async function reconcileStripeSubscriptions(button){
 const output=$("stripeReconcileMessage");if(button)button.disabled=true;
 if(output)output.textContent="Consultando Stripe y comparando los registros de Supabase…";
 try{
  const {data,error}=await client.functions.invoke("stripe-reconcile",{body:{}});
  if(error)throw error;if(data?.error)throw new Error(data.error);
  const s=data.summary||{};
  const headline="Conciliación completada · "+s.matched+" coincidentes · "+s.mismatched+" con diferencias · "+s.stripe_only+" solo en Stripe · "+s.supabase_only+" solo en Supabase.";
  const details=(data.subscriptions||[]).map(row=>{
   const failed=Object.entries(row.checks||{}).filter(([,ok])=>!ok).map(([key])=>key);
   return '<li><strong>'+safe(row.plan||"Plan")+'</strong>: '+safe(row.local_status||"—")+' / '+safe(row.stripe_status||"—")+(failed.length?' · Revisar: '+safe(failed.join(", ")):" · Coincide")+'</li>';
  }).join("");
  if(output)output.innerHTML='<strong>'+safe(headline)+'</strong><p class="muted">Modo Stripe: '+safe(data.stripe_mode||"no determinado")+' · '+safe(new Date(data.checked_at).toLocaleString("es-ES"))+'</p>'+(details?'<ul class="stripe-reconcile-list">'+details+'</ul>':"");
 }catch(error){if(output)output.textContent="No se pudo completar la conciliación: "+safe(error.message||"Error desconocido");}
 finally{if(button)button.disabled=false;}
}
async function createEditorialReviewPdf(targetLanguage="es"){
 const {data,error}=await client.auth.getSession();
 if(error)throw error;
 const accessToken=data?.session?.access_token;
 if(!accessToken)throw new Error("La sesión editorial ha caducado. Cierra sesión, vuelve a entrar e inténtalo de nuevo.");
 const frame=document.createElement("iframe");
 frame.title="Generador aislado de PDF editorial";
 frame.setAttribute("aria-hidden","true");
 frame.tabIndex=-1;
 frame.style.cssText="position:fixed;left:-10000px;top:0;width:1200px;height:900px;border:0;visibility:hidden;pointer-events:none";
 document.body.appendChild(frame);
 try{
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(new Error("El generador editorial no terminó de cargar en 45 segundos. Comprueba la conexión e inténtalo de nuevo.")),45000);
   frame.addEventListener("load",()=>{clearTimeout(timer);resolve();},{once:true});
   frame.src="/news/edicion.html?adminEmbed=1&reviewPdf=1";
  });
  const doc=frame.contentDocument;
  const setLanguage=frame.contentWindow?.EvofordSetEditionLanguage;
  if(typeof setLanguage!=="function")throw new Error("La herramienta editorial no permite fijar el idioma de la edición.");
  const selectedLanguage=setLanguage(targetLanguage==="en"?"en":"es");
  if(selectedLanguage!==(targetLanguage==="en"?"en":"es")||doc?.documentElement?.lang!==selectedLanguage)throw new Error("No se pudo fijar el idioma solicitado para el PDF.");
  const generator=frame.contentWindow?.EvofordCreateReviewPdf;
  if(typeof generator!=="function")throw new Error("La herramienta editorial se abrió, pero no inicializó el generador de PDF.");
  const result=await generator(accessToken);
  const expectedCode=selectedLanguage==="en"?"-EN-":"-ES-";
  if(!String(result?.filename||"").includes(expectedCode))throw new Error("El PDF generado no corresponde al idioma solicitado ("+selectedLanguage+").");
  return result;
 }finally{
  frame.remove();
 }
}
let editorialReviewPdfCache={};
async function getEditorialReviewPdf(targetLanguage="es"){
 const cached=editorialReviewPdfCache[targetLanguage];
 if(cached&&Date.now()-cached.createdAt<10*60*1000)return cached.result;
 const result=await createEditorialReviewPdf(targetLanguage);
 if(!result.blob||result.blob.type!=="application/pdf"||!result.blob.size)throw new Error("El generador no devolvió un PDF válido.");
 editorialReviewPdfCache[targetLanguage]={result,createdAt:Date.now()};
 return result;
}
let editorialReviewPdfPublishedAt={};
async function ensureReviewPdfIsPublished(result,targetLanguage="es"){
 const cached=editorialReviewPdfCache[targetLanguage];
 if(editorialReviewPdfPublishedAt[targetLanguage]===cached?.createdAt)return null;
 const form=new FormData();form.append("action","replace_published_pdf");form.append("language",targetLanguage);form.append("pdf",result.blob,result.filename||"Evoford-News-Revision.pdf");
 const {data,error}=await client.functions.invoke("print-edition",{body:form});
 if(error)throw error;if(data?.error)throw new Error(data.error);if(!data?.ok)throw new Error("No se confirmó la actualización del PDF de la edición.");
 editorialReviewPdfPublishedAt[targetLanguage]=cached?.createdAt||Date.now();
 return data;
}
async function generateEnglishEditionPdf(button){
 const output=$("sendEditionTestMessage");if(button)button.disabled=true;
 const preview=window.open("about:blank","_blank");
 try{
  if(!preview)throw new Error("Permite las ventanas emergentes para revisar el PDF inglés antes de guardarlo.");
  preview.document.title="English edition PDF review";
  preview.document.body.innerHTML="<p style='font:16px Arial,sans-serif;padding:24px'>Generating English PDF…</p>";
  if(output)output.textContent="Generando la versión inglesa A4 para revisión…";
  const result=await getEditorialReviewPdf("en");
  const url=URL.createObjectURL(result.blob);
  preview.location.href=url;
  const approved=window.confirm("Se ha generado el PDF inglés de la edición actual y se ha abierto para revisión. Comprueba que todos los artículos estén en inglés. ¿Guardar esta versión en la cuenta de lectores sin enviar correos?");
  if(!approved){URL.revokeObjectURL(url);if(output)output.textContent="PDF inglés generado para revisión, pero no se ha publicado.";return;}
  if(output)output.textContent="Guardando el PDF inglés en la cuenta privada de lectores…";
  const saved=await ensureReviewPdfIsPublished(result,"en");
  if(output)output.textContent="PDF inglés guardado para «"+(saved?.edition?.title||"la edición publicada")+"». El PDF español y los correos anteriores permanecen intactos. No se ha enviado ningún correo.";
  await loadSubscriberLanguageSettings();
 }catch(error){if(preview&&!preview.closed)preview.close();if(output)output.textContent="No se pudo generar el PDF inglés: "+safe(error.message||"Error desconocido");}
 finally{if(button)button.disabled=false;}
}
async function uploadExactPublishedEditionPdf(file,button){
 const output=$("sendEditionTestMessage");if(button)button.disabled=true;
 try{
  if(!file)return;
  if(file.type!=="application/pdf"||file.size<8||file.size>30*1024*1024)throw new Error("Selecciona un PDF válido de hasta 30 MB.");
  if(!window.confirm("Se reemplazará el PDF que aparece en la cuenta de los lectores por el archivo seleccionado: "+file.name+". El PDF anterior se conservará como respaldo. ¿Continuar?"))return;
  if(output)output.textContent="Subiendo el PDF adjunto y actualizando la cuenta de lectores…";
  const form=new FormData();form.append("action","replace_published_pdf");form.append("pdf",file,file.name);
  const {data,error}=await client.functions.invoke("print-edition",{body:form});
  if(error)throw error;if(data?.error)throw new Error(data.error);if(!data?.ok)throw new Error("No se confirmó la actualización del PDF publicado.");
  editorialReviewPdfCache={};editorialReviewPdfPublishedAt={};
  if(output)output.textContent="PDF actualizado correctamente: "+file.name+". La cuenta de lectores abrirá este archivo. El anterior se conserva como respaldo.";
 }catch(error){if(output)output.textContent="No se pudo actualizar el PDF: "+safe(error.message||"Error desconocido");}
 finally{if(button)button.disabled=false;}
}
async function replacePublishedEditionPdf(button){
 const output=$("sendEditionTestMessage");if(button)button.disabled=true;
 try{
  if(!window.confirm("Se guardará el PDF de revisión actual como archivo oficial de la última edición publicada. El perfil de los lectores abrirá este nuevo PDF. El archivo anterior se conservará como respaldo. ¿Continuar?"))return;
  if(output)output.textContent="Preparando el PDF revisado para actualizar la edición publicada…";
  const result=await getEditorialReviewPdf("es");
  const form=new FormData();form.append("action","replace_published_pdf");form.append("pdf",result.blob,result.filename||"Evoford-News-Revision.pdf");
  const {data,error}=await client.functions.invoke("print-edition",{body:form});
  if(error)throw error;if(data?.error)throw new Error(data.error);if(!data?.ok)throw new Error("No se confirmó la actualización del PDF publicado.");
  editorialReviewPdfCache={};
  if(output)output.textContent="PDF oficial actualizado para «"+(data.edition?.title||"la última edición")+"». El perfil de suscriptor ya apunta al nuevo archivo. El PDF anterior se conserva como respaldo.";
 }catch(error){if(output)output.textContent="No se pudo actualizar el PDF publicado: "+safe(error.message||"Error desconocido");}
 finally{if(button)button.disabled=false;}
}
async function previewEditionTestPdf(button){
 const output=$("sendEditionTestMessage");if(button)button.disabled=true;
 const preview=window.open("about:blank","_blank");
 try{
  if(!preview)throw new Error("El navegador ha bloqueado la ventana de vista previa. Permite las ventanas emergentes para este sitio e inténtalo de nuevo.");
  preview.document.title="Vista previa del PDF de prueba";
  preview.document.body.innerHTML="<p style='font:16px Arial,sans-serif;padding:24px'>Generando el PDF para revisión…</p>";
  if(output)output.textContent="Generando el PDF de prueba para abrirlo…";
  const result=await getEditorialReviewPdf("es");
  if(output)output.textContent="Guardando el PDF de vista previa como edición visible en la cuenta de lectores…";
  await ensureReviewPdfIsPublished(result);
  const url=URL.createObjectURL(result.blob);
  preview.location.href=url;
  if(output)output.textContent="Vista previa abierta y sincronizada con «Tu cuenta de lector»: "+result.filename+" ("+Math.round(result.blob.size/1024)+" KB). «Abrir PDF», la descarga y el correo de prueba utilizarán exactamente este mismo archivo durante los próximos 10 minutos.";
 }catch(error){
  if(preview&&!preview.closed)preview.close();
  if(output)output.textContent="No se pudo abrir la vista previa: "+safe(error.message||"Error desconocido");
 }finally{if(button)button.disabled=false;}
}
async function downloadEditionTestPdf(button,targetLanguage="es"){
 const output=$("sendEditionTestMessage");if(button)button.disabled=true;
 try{
  if(!window.confirm("Se generará el PDF de prueba y se actualizará con ese mismo archivo el PDF que aparece en la cuenta de los lectores. El archivo anterior se conservará como respaldo. No se enviará a suscriptores. ¿Continuar?"))return;
  if(output)output.textContent="Generando el PDF de revisión desde el espacio editorial…";
  const result=await getEditorialReviewPdf(targetLanguage);
  if(output)output.textContent=targetLanguage==="en"?"Updating the English PDF in the reader account…":"Actualizando el PDF español en la cuenta de lectores…";
  await ensureReviewPdfIsPublished(result,targetLanguage);
  const url=URL.createObjectURL(result.blob),link=document.createElement("a");link.href=url;link.download=result.filename;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  if(output)output.textContent=(targetLanguage==="en"?"English PDF downloaded and updated in the reader account: ":"PDF español descargado y actualizado en la cuenta de lectores: ")+result.filename+". The previous file is kept as a backup.";
 }catch(error){if(output)output.textContent="No se pudo generar el PDF de revisión: "+safe(error.message||"Error desconocido");}
 finally{if(button)button.disabled=false;}
}
async function sendOneEditionPdf(button,targetLanguage="es"){
 const output=$("sendEditionTestMessage");if(button)button.disabled=true;
 try{
  if(!window.confirm((targetLanguage==="en"?"The English test PDF":"El PDF de prueba en español")+" will be saved in the matching language slot and sent only to eepinedacarrasco@gmail.com. The previous file will be kept as a backup. No other subscribers will receive it. Continue?"))return;
  if(output)output.textContent="Generando el PDF editorial de revisión…";
  const result=await getEditorialReviewPdf(targetLanguage);
  if(output)output.textContent=targetLanguage==="en"?"Updating the English PDF in the reader account…":"Actualizando el PDF español en la cuenta de lectores…";
  await ensureReviewPdfIsPublished(result,targetLanguage);
  if(output)output.textContent="Enviando el mismo PDF de revisión a tu correo…";
  const form=new FormData();
  form.append("action","send_test_generated");
  form.append("language",targetLanguage);
  form.append("filename",result.filename);
  form.append("edition_title",result.title||"Evoford News");
  form.append("pdf",result.blob,result.filename||"Evoford-News-Revision.pdf");
  const {data,error}=await client.functions.invoke("send-edition-email",{body:form});
  if(error)throw error;if(data?.error)throw new Error(data.error);
  if(output)output.textContent=data.sent?(targetLanguage==="en"?"English review PDF sent to ":"PDF de revisión en español enviado a ")+data.recipient+" · "+result.filename+" ("+Math.round(data.attachment_bytes/1024)+" KB). The same PDF is saved in the reader account.":(data.message||"No se pudo completar el envío de prueba.");
 }catch(error){if(output)output.textContent="No se pudo enviar el PDF de revisión: "+safe(error.message||"Error desconocido");}
 finally{if(button)button.disabled=false;}
}
async function loadPrintAccess(){const list=$("printAccessList");if(!list)return;list.innerHTML='<p class="muted">Cargando accesos…</p>';try{const data=await invokePrintEdition("list_access");const entries=data.access||[];list.innerHTML=entries.map(item=>'<div class="list-item" style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #e5eaf0"><div><strong>'+safe(item.email)+'</strong><p class="muted">'+(item.approved?"APROBADO":"REVOCADO")+'</p></div>'+(isAdminEmail(item.email)?'<span>Administrador</span>':'<button type="button" class="secondary" data-delete-print-access="'+safe(item.email)+'">Eliminar</button>')+'</div>').join("")||'<p class="muted">No hay correos registrados.</p>';}catch(error){list.textContent="No se pudo cargar la lista: "+(error.message||"error");}}
async function addPrintAccess(event){event.preventDefault();const email=$("newPrintAccessEmail").value.trim().toLowerCase();try{await invokePrintEdition("add_access",{email});$("newPrintAccessEmail").value="";printAccessMessage("Correo aprobado.");await loadPrintAccess();}catch(error){printAccessMessage(error.message||"No se pudo aprobar el correo.");}}
async function deletePrintAccess(email,button){if(!confirm("¿Eliminar "+email+" de la lista de correos autorizados?"))return;button.disabled=true;try{await invokePrintEdition("delete_access",{email});printAccessMessage("Correo eliminado.");await loadPrintAccess();}catch(error){printAccessMessage(error.message||"No se pudo eliminar el correo.");button.disabled=false;}}
function filterArticles(){
  if(typeof window.renderArticlePage==="function"){
    window.renderArticlePage();
    return;
  }
  const query=($("articleSearch")?.value||"").trim().toLocaleLowerCase("es");
  const status=$("articleStatusFilter")?.value||"";
  const items=$("articleList").querySelectorAll("[data-article-item]");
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
  ["overview","articles","opinionAuthors","briefing","inbox","sources","submissions","directory","courses","ads","printEdition","editionPublish","editionPromotion","editionAudience","editionSubscriptions","printAccess","comments"].forEach(key=>{const panel=$(key+"Tab");if(panel)panel.hidden=key!=="articles";});
  editArticle(article);say("formHeading","Editar Evoford Briefing");
 }));
}
function openNewBriefing(){
 document.querySelectorAll(".tab").forEach(tab=>tab.classList.toggle("active",tab.dataset.tab==="articles"));
 ["overview","articles","opinionAuthors","briefing","inbox","sources","submissions","directory","courses","ads","printEdition","editionPublish","editionPromotion","editionAudience","editionSubscriptions","printAccess","comments"].forEach(key=>{const panel=$(key+"Tab");if(panel)panel.hidden=key!=="articles";});
 editArticle(null);$("category").value="Evoford Briefing";$("formHeading").textContent="Nueva edición · Evoford Briefing";$("author").value="Evoford News";
 $("summary").placeholder="Resumen breve de la edición semanal…";
 $("content").placeholder="Escribe aquí el guion y la transcripción de la edición. Incluye apertura, noticias seleccionadas, contexto, cierre y fuentes verificadas…";
 $("title").placeholder="Evoford Briefing · Semana del…";
}

async function loadArticles(){
  const {data,error}=await client.from("articles").select("id,title,title_en,title_es,content,content_en,content_es,language,category,author,status,created_at").order("created_at",{ascending:false});
  if(error){$("articleList").innerHTML=`<p class="muted">${safe(error.message)}</p>`;return;}
  $("articleList").innerHTML=data.length?data.map(a=>{const translation=translationStatus(a);return `<article class="item" data-article-item data-status="${safe(a.status)}" data-category="${safe(a.category||"")}" data-created="${safe(a.created_at||"")}" data-title="${safe(a.title||"")}" data-search="${safe((String(a.title||"")+" "+String(a.category||"")+" "+String(a.author||"")).trim().toLocaleLowerCase("es"))}"><div><h3>${safe(a.title)}</h3><p>${safe(a.category)} · ${safe(a.author)} · <span class="pill">${safe(({draft:"Borrador",pending:"En revisión",approved:"Aprobado",published:"Publicado",rejected:"Descartado"})[a.status]||a.status)}</span> · <span class="translation-pill ${translation.kind}">${translation.label}</span></p></div><div class="item-actions"><button class="secondary" data-edit="${a.id}">Editar</button>${a.status!=="published"?`<button class="secondary" data-discard="${a.id}">Descartar</button>`:""}<button class="secondary" data-delete="${a.id}">Eliminar</button></div></article>`;}).join(""):'<p class="muted">Todavía no hay artículos.</p>';
  const articleById=new Map(data.map(article=>[String(article.id),article]));
  $("articleList").querySelectorAll("[data-edit]").forEach(b=>b.addEventListener("click",async()=>{const id=b.dataset.edit;b.disabled=true;const {data:article,error}=await client.from("articles").select("*").eq("id",id).single();b.disabled=false;if(error){say("globalMessage","No se pudo abrir el artículo: "+error.message);return;}editArticle(article);}));
  $("articleList").querySelectorAll("[data-discard]").forEach(b=>b.addEventListener("click",async()=>{
    const article=articleById.get(b.dataset.discard);
    if(!article||!window.confirm(`¿Descartar «${article.title}»? Seguirá guardado, pero dejará de estar en el flujo editorial.`))return;
    const {error}=await client.from("articles").update({status:"rejected",updated_at:new Date().toISOString()}).eq("id",article.id);
    if(error){say("globalMessage","No se pudo descartar: "+error.message);return;}
    say("globalMessage","Artículo descartado. Puedes recuperarlo cambiando su estado desde edición.");
    await loadArticles();
  }));
  $("articleList").querySelectorAll("[data-delete]").forEach(b=>b.addEventListener("click",async()=>{
    const article=articleById.get(b.dataset.delete);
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
  $("articleId").value=a?.id||"";$("isFeatured").checked=a?.is_featured===true;$("publishArticleBtn").hidden=!(a?.status==="approved");$("saveChangesBtn").hidden=!a;$("title").value=a?.title||"";$("titleEn").value=a?.title_en||"";$("titleEs").value=a?.title_es||"";$("category").value=a?.category||"Internacional";
  $("author").value=a?.author||"Evoford News";$("summary").value=a?.summary||"";
  $("content").value=a?.content||"";$("imageUrl").value=a?.image_url||"";$("imageFile").value="";$("imagePreview").src=a?.image_url||"";$("imagePreview").hidden=!a?.image_url;say("imageMessage","");$("country").value=a?.country||"";$("region").value=a?.region||"";$("language").value=a?.language||"es";$("summaryEn").value=a?.summary_en||"";$("contentEn").value=a?.content_en||"";$("summaryEs").value=a?.summary_es||"";$("contentEs").value=a?.content_es||"";$("seoKeyword").value=a?.seo_keyword||"";$("seoKeywords").value=a?.seo_keywords||"";$("seoKeywordEn").value=a?.seo_keyword_en||"";$("seoKeywordsEn").value=a?.seo_keywords_en||"";const translation=translationStatus(a||{language:"es"});say("translationStatus",translation.label+". Completa los campos de titular y texto en ambos idiomas antes de considerar la versión bilingüe terminada.");$("sourceTitle").value=a?.source_title||"";$("sourceUrl").value=a?.source_url||"";
  $("articleForm").scrollIntoView({behavior:"smooth",block:"start"});
}
async function saveArticle(status,preserveStatus=false){
  const title=$("title").value.trim(),content=$("content").value.trim();
  if(!title||!content){say("editorMessage","El titular y el texto son obligatorios.");return;}
  if(!["es","en"].includes($("language").value)){say("editorMessage","Selecciona el idioma original antes de guardar el artículo.");return;}
  const id=$("articleId").value;
  const sourceUrl=$("sourceUrl").value.trim();if(sourceUrl&&!/^https:\/\//i.test(sourceUrl)){say("editorMessage","El enlace de la fuente debe comenzar por https://.");return;}const titleEn=$("titleEn").value.trim();const payload={title,title_en:titleEn||null,title_es:$("titleEs").value.trim()||null,slug:slugify(title),category:$("category").value,author:$("author").value.trim()||null,summary:$("summary").value.trim(),content,image_url:$("imageUrl").value.trim()||null,country:$("country").value.trim()||null,region:$("region").value.trim()||null,language:$("language").value,summary_en:$("summaryEn").value.trim(),content_en:$("contentEn").value.trim(),summary_es:$("summaryEs").value.trim(),content_es:$("contentEs").value.trim(),seo_keyword:$("seoKeyword").value.trim()||null,seo_keywords:$("seoKeywords").value.trim()||null,seo_keyword_en:$("seoKeywordEn").value.trim()||null,seo_keywords_en:$("seoKeywordsEn").value.trim()||null,source_title:$("sourceTitle").value.trim()||null,source_url:sourceUrl?sourceUrl.replace(/[?&]utm_[^&]+/g,"").replace(/[?&]$/,""):null,is_featured:$("isFeatured").checked,status,updated_at:new Date().toISOString()};if(preserveStatus){if(!id){say("editorMessage","No hay un artículo existente que actualizar.");return;}const {data:current,error:statusError}=await client.from("articles").select("status,slug").eq("id",id).single();if(statusError){say("editorMessage","No se pudo conservar el estado: "+statusError.message);return;}payload.status=current.status;payload.slug=current.slug;if(["approved","published"].includes(current.status)){const gateMessage=editorialGate(payload);if(gateMessage){say("editorMessage",gateMessage);return;}}}
  if((status==="approved"||status==="published")&&!preserveStatus){const gateMessage=editorialGate(payload);if(gateMessage){say("editorMessage",gateMessage);return;}}
  if(status==="published"&&!preserveStatus){
    payload.published_at=new Date().toISOString();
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
  say("editorMessage",error?error.message:(preserveStatus?"Cambios guardados sin modificar el estado de publicación.":({draft:"Borrador guardado.",pending:"Artículo enviado a revisión.",approved:"Artículo aprobado. Sigue sin publicarse.",published:"Artículo publicado y visible en la web."}[status]||"Artículo actualizado.")));
  if(!error){$("articleForm").hidden=true;await loadArticles();}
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
    let failed=0,invalid=0,duplicates=0;
    const detailLines=[];
    for(const item of results){
      if(item.error)failed++;
      invalid+=Number(item.invalid||0);
      duplicates+=Number(item.duplicates||0);
      const time=(Number(item.duration_ms||0)/1000).toFixed(1)+" s";
      detailLines.push("• "+item.source+": "+(item.error?"ERROR · "+item.error:Number(item.imported||0)+" nuevas · "+Number(item.duplicates||0)+" repetidas · "+Number(item.invalid||0)+" inválidas")+" · "+time);
    }
    const details=detailLines.join("\n");
    const summary="Proceso terminado: "+imported+" noticias nuevas de "+checked+" fuentes. Repetidas: "+duplicates+". Inválidas: "+invalid+".";
    say("rssRunMessage",summary+"\n"+(failed?"Fuentes con errores:":"Detalle por fuente:")+"\n"+details);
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
  for(const [name,words] of rules){let matched=false;for(const word of words){if(text.includes(word)){matched=true;break;}}if(matched){category=name;break;}}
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
  let country="";
  for(const [name,terms] of countries){let matched=false;for(const term of terms){if(text.includes(term)){matched=true;break;}}if(matched){country=name;break;}}
  let region="";
  if(["España","Italia","Reino Unido","Francia","Alemania","Ucrania","Rusia"].includes(country)) region="Europa";
  else if(country==="Estados Unidos"||country==="México") region="América del Norte";
  else if(["Brasil","Argentina","Chile","Colombia"].includes(country)) region="América Latina";
  else if(/africa|africano|africana|sahel/.test(text)) region="África";
  else if(/asia|china|japon|india|corea/.test(text)) region="Asia";
  return {category,country,region};
}

function renderInbox(){
 const data=inboxRows.slice((inboxPage-1)*ADMIN_LIST_PAGE_SIZE,inboxPage*ADMIN_LIST_PAGE_SIZE);
 const sourceMap=new Map((inboxSources||[]).map(x=>[String(x.id),x]));
 const articleBySource=new Map();for(const article of inboxArticles||[])if(article.source_url)articleBySource.set(article.source_url,article);
 const html=data.map(n=>{
  const source=sourceMap.get(String(n.source_id)),linkedArticle=articleBySource.get(n.article_url),guess=editorialSuggestion(n);
  const suggested=n.suggested_category||guess.category,country=n.country||guess.country,region=n.region||guess.region;
  const workflowLabel=linkedArticle?"Borrador vinculado · "+({draft:"Borrador",pending:"En revisión",approved:"Aprobado",published:"Publicado",rejected:"Descartado"}[linkedArticle.status]||linkedArticle.status):"Pendiente de borrador";
  const publishedAt=n.published_at?new Date(n.published_at):null;
  const importedAt=n.imported_at||n.created_at?new Date(n.imported_at||n.created_at):null;
  const fresh=publishedAt&&!Number.isNaN(publishedAt.getTime())&&(Date.now()-publishedAt.getTime())<=72*60*60*1000&&(Date.now()-publishedAt.getTime())>=-60*60*1000;
  const justAdded=!fresh&&importedAt&&!Number.isNaN(importedAt.getTime())&&(Date.now()-importedAt.getTime())<=24*60*60*1000;
  const freshnessLabel=fresh?'<span class="pill rss-fresh-pill">NUEVA · NEW</span>':justAdded?'<span class="pill">RECIÉN IMPORTADA · JUST ADDED</span>':"";
  const lang=String(n.source_language||"").toLowerCase().startsWith("es")?"es":String(n.source_language||"").toLowerCase().startsWith("en")?"en":"";
  const languageLabel=lang?'<span class="pill">'+(lang==="es"?"ORIGINAL ES · SPANISH":"ORIGINAL EN · ENGLISH")+'</span><span class="pill">'+(lang==="es"?"INGLÉS PENDIENTE · ENGLISH PENDING":"ESPAÑOL PENDIENTE · SPANISH PENDING")+'</span>':'<span class="pill">IDIOMA POR VERIFICAR · LANGUAGE TO VERIFY</span>';
  const action=linkedArticle?'<button type="button" class="secondary" data-open-article="'+linkedArticle.id+'">Abrir borrador</button>':'<button type="button" class="secondary" data-chatgpt="'+n.id+'">Preparar con ChatGPT</button><button type="button" class="secondary" data-draft="'+n.id+'">Pasar extracto al editor</button>';
  return '<article class="item"><div><h3>'+safe(n.title)+'</h3><p>'+freshnessLabel+' '+languageLabel+' · '+safe(source?.name||"Fuente RSS")+' · Sección sugerida: '+safe(suggested)+' · <a href="'+safe(n.article_url)+'" target="_blank" rel="noopener noreferrer">Consultar fuente original</a> · <span class="pill">'+safe(n.status)+'</span> · <span class="rss-workflow-pill '+(linkedArticle?"linked":"waiting")+'">'+safe(workflowLabel)+'</span></p>'+(n.summary?'<p class="rss-extract"><strong>Extracto RSS:</strong> '+safe(n.summary)+'</p><p class="muted">Material de consulta de la fuente; no es una traducción ni redacción propia.</p>':"<p class='muted'>El RSS no proporciona un extracto de texto.</p>")+'<p>Clasificación orientativa: '+safe(country||"País por verificar")+' · '+safe(region||"Región por verificar")+'</p></div><div class="item-actions">'+action+'<button class="secondary" data-reject="'+n.id+'">Descartar</button></div></article>';
 }).join("");
 $("inboxList").innerHTML=(html||'<p class="muted">No hay noticias importadas. Añade fuentes RSS activas e inicia una importación.</p>')+adminPager(inboxPage,inboxRows.length,"inbox-page");
}
async function loadInbox(){
 const fiveDaysAgo=new Date(Date.now()-5*24*60*60*1000).toISOString();
 const [{data,error},{data:sources},{data:articles,error:articlesError}]=await Promise.all([
  client.from("imported_items").select("id,title,source_id,article_url,status,summary,suggested_category,country,region,created_at,imported_at,published_at,source_language").gte("published_at",fiveDaysAgo).order("published_at",{ascending:false}),
  client.from("rss_sources").select("id,name"),
  client.from("articles").select("id,source_url,status").not("source_url","is",null)
 ]);
 if(error){$("inboxList").innerHTML='<p class="muted">'+safe(error.message)+'</p>';return;}
 if(articlesError){$("inboxList").innerHTML='<p class="muted">No se pudo comprobar la relación con los borradores: '+safe(articlesError.message)+'</p>';return;}
 inboxRows=data||[];inboxSources=sources||[];inboxArticles=articles||[];inboxPage=1;renderInbox();
}
function renderSubmissions(){
 const root=$("submissionsList"),pages=Math.max(1,Math.ceil(submissionRows.length/ADMIN_LIST_PAGE_SIZE));
 submissionPage=Math.min(Math.max(1,submissionPage),pages);
 const rows=submissionRows.slice((submissionPage-1)*ADMIN_LIST_PAGE_SIZE,submissionPage*ADMIN_LIST_PAGE_SIZE);
 root.innerHTML=(rows.length?rows.map(x=>'<article class="item"><div><h3>'+safe(x.title)+'</h3><p>'+safe(x.sender_name)+' · '+safe(x.sender_email)+' · '+safe(x.submission_type)+' · '+new Date(x.created_at).toLocaleString("es-ES")+' · <span class="pill">'+safe(x.status)+'</span></p><p>'+safe((x.body||"").slice(0,240))+((x.body||"").length>240?"…":"")+'</p><p class="muted">'+(x.attachment_paths||[]).length+' adjunto(s)</p></div><div class="item-actions">'+(x.status==="received"?'<button class="secondary" data-convert-sub="'+x.id+'">Convertir en borrador</button><button class="secondary" data-reject-sub="'+x.id+'">Descartar</button>':'')+((x.attachment_paths||[]).length?'<button class="secondary" data-files-sub="'+x.id+'">Ver adjuntos</button>':'')+'<button class="secondary danger" data-delete-sub="'+x.id+'">Eliminar</button></div></article>').join(""):'<p class="muted">No hay envíos recibidos.</p>')+adminPager(submissionPage,submissionRows.length,"submission-page");
}
async function loadSubmissions(){
 const root=$("submissionsList");root.innerHTML='<p class="muted">Cargando envíos…</p>';
 const {data,error}=await client.from("article_submissions").select("id,title,sender_name,sender_email,submission_type,created_at,status,body,attachment_paths").order("created_at",{ascending:false});
 if(error){root.innerHTML='<p class="muted">No se pudieron cargar: '+safe(error.message)+'</p>';return;}
 submissionRows=data||[];submissionPage=1;renderSubmissions();
}
async function handleSubmissionAction(e){const c=e.target.closest("[data-convert-sub]"),r=e.target.closest("[data-reject-sub]"),f=e.target.closest("[data-files-sub]"),d=e.target.closest("[data-delete-sub]");if(d){if(!window.confirm("¿Eliminar definitivamente este envío y sus archivos adjuntos? Esta acción no se puede deshacer."))return;d.disabled=true;const {data:record,error:readError}=await client.from("article_submissions").select("attachment_paths").eq("id",d.dataset.deleteSub).single();if(readError){say("globalMessage","No se pudo leer el envío: "+readError.message);d.disabled=false;return;}const paths=record.attachment_paths||[];if(paths.length){const {error:storageError}=await client.storage.from("news-submissions").remove(paths);if(storageError){say("globalMessage","No se pudieron eliminar los adjuntos: "+storageError.message);d.disabled=false;return;}}const {error:deleteError}=await client.from("article_submissions").delete().eq("id",d.dataset.deleteSub);if(deleteError){say("globalMessage","No se pudo eliminar el envío: "+deleteError.message);d.disabled=false;return;}say("globalMessage","Envío y adjuntos eliminados definitivamente.");await loadSubmissions();return;}if(c){const {data:s,error}=await client.from("article_submissions").select("id,title,sender_name,sender_email,submission_type,body").eq("id",c.dataset.convertSub).single();if(error){say("globalMessage",error.message);return;}const {data:a,error:ie}=await client.from("articles").insert({title:s.title,slug:slugify(s.title)+"-"+s.id.slice(0,8),category:s.submission_type==="opinion"?"Opinión":"Internacional",author:s.sender_name,summary:"Envío recibido de "+s.sender_name+" ("+s.sender_email+"). Pendiente de edición y verificación.",content:s.body,language:"es",source_title:"Envío externo",status:"draft",updated_at:new Date().toISOString()}).select("id").single();if(ie){say("globalMessage","No se pudo crear el borrador: "+ie.message);return;}const {error:ue}=await client.from("article_submissions").update({status:"converted",article_id:a.id}).eq("id",s.id);if(ue){say("globalMessage","Borrador creado, pero no se pudo vincular: "+ue.message);return;}await loadSubmissions();document.querySelector('[data-tab="articles"]').click();const {data:created}=await client.from("articles").select("*").eq("id",a.id).single();if(created)editArticle(created);say("globalMessage","Envío convertido en borrador. Revísalo antes de aprobarlo.");return;}if(r){if(!confirm("¿Descartar este envío?"))return;const {error}=await client.from("article_submissions").update({status:"rejected"}).eq("id",r.dataset.rejectSub);if(error)say("globalMessage",error.message);await loadSubmissions();return;}if(f){const {data:s}=await client.from("article_submissions").select("attachment_paths").eq("id",f.dataset.filesSub).single();let count=0;for(const path of s.attachment_paths||[]){const {data,error}=await client.storage.from("news-submissions").createSignedUrl(path,300);if(!error){window.open(data.signedUrl,"_blank","noopener");count++;}}if(!count)say("globalMessage","No se pudieron abrir los adjuntos.");}}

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
async function loadSources(){
  const {data,error}=await client.from("rss_sources").select("id,name,feed_url,category,active").order("created_at",{ascending:false});
  if(error){$("sourceList").innerHTML=`<p class="muted">${safe(error.message)}</p>`;return;}
  const sourceById=new Map(data.map(source=>[String(source.id),source]));
  $("sourceList").innerHTML=data.length?data.map(s=>`<article class="item"><div><h3>${safe(s.name)}</h3><p>${safe(s.feed_url)} · ${safe(s.category||"General")} · ${s.active?"Activa":"Pausada"}</p></div><div class="item-actions"><button type="button" class="secondary" data-edit-source="${safe(s.id)}">Editar</button><button type="button" class="secondary" data-toggle-source="${safe(s.id)}">${s.active?"Pausar":"Activar"}</button><button type="button" class="secondary" data-delete-source="${safe(s.id)}">Eliminar fuente</button></div></article>`).join(""):'<p class="muted">Aún no hay fuentes RSS configuradas.</p>';
  $("sourceList").querySelectorAll("[data-toggle-source]").forEach(button=>button.addEventListener("click",async()=>{
    const source=sourceById.get(button.dataset.toggleSource);
    if(!source)return;
    button.disabled=true;
    const {error}=await client.from("rss_sources").update({active:!source.active}).eq("id",source.id);
    if(error){say("sourceMessage","No se pudo cambiar el estado: "+error.message);button.disabled=false;return;}
    say("sourceMessage",source.active?"Fuente pausada. No se consultará en próximas importaciones.":"Fuente activada. Volverá a consultarse en próximas importaciones.");
    await loadSources();
  }));
  $("sourceList").querySelectorAll("[data-edit-source]").forEach(button=>button.addEventListener("click",()=>{
    const source=sourceById.get(button.dataset.editSource);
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
    const source=sourceById.get(button.dataset.deleteSource);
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

const DIRECTORY_COUNTRY_CODES={GB:"Reino Unido",DE:"Alemania",IT:"Italia",BE:"Bélgica",ES:"España",FR:"Francia",NL:"Países Bajos",PT:"Portugal",CH:"Suiza",GR:"Grecia",DO:"República Dominicana",IE:"Irlanda",AT:"Austria",US:"Estados Unidos",CA:"Canadá",MX:"México",SE:"Suecia",NO:"Noruega",CZ:"República Checa",RU:"Rusia",OTHER:"Otro país"};
function directoryCountryCode(value,city){
  const raw=String(value||"").trim();
  if(raw&&DIRECTORY_COUNTRY_CODES[raw])return raw;
  const byName=Object.entries(DIRECTORY_COUNTRY_CODES).find(([,name])=>name.toLocaleLowerCase("es")===raw.toLocaleLowerCase("es"));
  if(byName)return byName[0];
  const legacy=String(city||"");
  const suffix=legacy.includes(",")?legacy.split(",").slice(1).join(",").trim():"";
  const inferred=Object.entries(DIRECTORY_COUNTRY_CODES).find(([,name])=>name.toLocaleLowerCase("es")===suffix.toLocaleLowerCase("es"));
  return inferred?.[0]||"";
}
function openDirectoryEdit(item){
  $("directoryEditId").value=item.id;
  $("directoryEditName").value=item.name||"";
  $("directoryEditSlug").value=item.slug||"";
  $("directoryEditCategory").value=(item.category==="Instituciones dominicanas"?"Instituciones":item.category==="Negocios dominicanos"?"Negocios":item.category)||"Instituciones";
  $("directoryEditType").value=item.listing_type||"community";
  $("directoryEditCity").value=item.city||"";
  const countrySelect=$("directoryEditCountry");
  if(countrySelect){const countryCode=directoryCountryCode(item.country,item.city);countrySelect.value=countryCode;if(countryCode&&!countrySelect.value){const option=document.createElement("option");option.value=countryCode;option.textContent=DIRECTORY_COUNTRY_CODES[countryCode]||countryCode;countrySelect.appendChild(option);countrySelect.value=countryCode;}}
  $("directoryEditPostcode").value=item.postcode||"";
  $("directoryEditAddress").value=item.address||"";
  $("directoryEditLatitude").value=item.latitude??"";$("directoryEditLongitude").value=item.longitude??"";$("directoryEditGeocodeStatus").value=item.geocode_status||"pending";$("directoryGeocodeStatus").textContent="Busca la dirección postal y revisa el punto antes de guardar.";
  $("directoryEditContactName").value=item.contact_name||"";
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
$("directoryGeocodeBtn")?.addEventListener("click",async()=>{const address=[$("directoryEditAddress").value,$("directoryEditPostcode").value,$("directoryEditCity").value,DIRECTORY_COUNTRY_CODES[$("directoryEditCountry").value]||$("directoryEditCountry").value].filter(Boolean).join(", ");if(!$("directoryEditAddress").value.trim()||!$("directoryEditCity").value.trim()||!$("directoryEditCountry").value){$("directoryGeocodeStatus").textContent="Completa dirección, ciudad y país antes de localizar.";return;}const btn=$("directoryGeocodeBtn");btn.disabled=true;$("directoryGeocodeStatus").textContent="Buscando coincidencia cartográfica…";try{const url="https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=1&q="+encodeURIComponent(address);const response=await fetch(url,{headers:{Accept:"application/json"}});if(!response.ok)throw new Error("Servicio de geolocalización no disponible ("+response.status+").");const results=await response.json();if(!results.length)throw new Error("No se encontró esa dirección. Revisa el texto postal.");const exact=results.find(x=>/house|building|entrance|address/.test(x.addresstype||"")||/house|building|entrance/.test(x.type||""))||results[0];$("directoryEditLatitude").value=Number(exact.lat).toFixed(7);$("directoryEditLongitude").value=Number(exact.lon).toFixed(7);const precise=/house|building|entrance|address/.test(exact.addresstype||"")||/house|building|entrance/.test(exact.type||"");$("directoryEditGeocodeStatus").value=precise?"verified":"approximate";$("directoryGeocodeStatus").textContent=(precise?"Coincidencia a nivel de dirección/edificio.":"Coincidencia aproximada; comprueba el punto en el mapa.")+" "+exact.display_name;}catch(error){$("directoryGeocodeStatus").textContent=error.message;}finally{btn.disabled=false;}});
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
  const services=[];for(const line of $("directoryEditServices").value.split("\n")){const service=line.trim();if(service)services.push(service);}
  const payload={
    name,slug,category:$("directoryEditCategory").value,listing_type:$("directoryEditType").value,
    city:$("directoryEditCity").value.trim()||null,country:$("directoryEditCountry").value||null,postcode:$("directoryEditPostcode").value.trim()||null,
    address:$("directoryEditAddress").value.trim()||null,latitude:$("directoryEditLatitude").value.trim()?Number($("directoryEditLatitude").value):null,longitude:$("directoryEditLongitude").value.trim()?Number($("directoryEditLongitude").value):null,geocode_status:$("directoryEditGeocodeStatus").value,contact_name:$("directoryEditContactName").value.trim()||null,phone:$("directoryEditPhone").value.trim()||null,
    email:$("directoryEditEmail").value.trim()||null,website:website||null,
    description:$("directoryEditDescription").value.trim(),services,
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


let academyStudents=[];
async function loadAcademyStudents(){
 const root=$("academyStudentList");if(!root)return;
 root.innerHTML='<p class="muted">Consultando alumnos y progreso…</p>';
 const {data,error}=await client.functions.invoke("academy-admin",{body:{action:"list"}});
 if(error||data?.error){root.innerHTML='<p class="muted">No se pudieron cargar los alumnos: '+safe(data?.error||error?.message||"error desconocido")+'</p>';return;}
 academyStudents=data?.students||[];filterAcademyStudents();
}
function filterAcademyStudents(){
 const q=($("academyStudentSearch")?.value||"").trim().toLocaleLowerCase("es"),status=$("academyStudentStatus")?.value||"";
 const rows=academyStudents.filter(x=>(!status||x.status===status)&&[x.full_name,x.email,x.course_title,x.course_slug].some(v=>String(v||"").toLocaleLowerCase("es").includes(q)));
 $("academyStudentCount").textContent=rows.length+" de "+academyStudents.length+" matrículas";
 $("academyStudentList").innerHTML=rows.length?rows.map(x=>'<article class="item"><div><p class="eyebrow">'+safe(x.status_label)+' · '+safe(x.course_title)+'</p><h3>'+safe(x.full_name||"Alumno")+'</h3><p><a href="mailto:'+safe(x.email||"")+'">'+safe(x.email||"Correo no disponible")+'</a></p><p class="muted">Matrícula: '+safe(x.created_at?new Date(x.created_at).toLocaleDateString("es-GB"):"—")+' · '+x.completed_lessons+' lecciones completadas</p><div class="progress-track" style="height:8px;background:#e8edf4;border-radius:8px;overflow:hidden;max-width:420px"><span style="display:block;height:100%;width:'+Math.min(100,Math.round(x.completed_lessons/40*100))+'%;background:#28618e"></span></div><p class="muted">'+Math.min(40,x.completed_lessons)+' / 40 lecciones · '+Math.min(100,Math.round(x.completed_lessons/40*100))+'%</p></div><div class="item-actions"><label>Estado<select data-academy-enrollment="'+safe(x.id)+'"><option value="active" '+(x.status==="active"?"selected":"")+'>Activo</option><option value="suspended" '+(x.status==="suspended"?"selected":"")+'>Suspendido</option><option value="completed" '+(x.status==="completed"?"selected":"")+'>Finalizado</option></select></label><button type="button" class="secondary" data-academy-progress="'+safe(x.user_id)+'" data-course="'+safe(x.course_slug)+'">Ver progreso</button></div></article>').join(""):'<p class="muted">No hay matrículas que coincidan con estos filtros.</p>';
}
async function updateAcademyEnrollment(id,status){
 const {data,error}=await client.functions.invoke("academy-admin",{body:{action:"update_status",enrollment_id:id,status}});
 if(error||data?.error){say("globalMessage","No se pudo actualizar la matrícula: "+(data?.error||error?.message));await loadAcademyStudents();return;}
 const item=academyStudents.find(x=>x.id===id);if(item)item.status=status;
 filterAcademyStudents();say("globalMessage","Estado de matrícula actualizado.");
}
async function showAcademyProgress(userId,courseSlug){
 const item=academyStudents.find(x=>x.user_id===userId&&x.course_slug===courseSlug);if(!item)return;
 const {data,error}=await client.functions.invoke("academy-admin",{body:{action:"progress",user_id:userId,course_slug:courseSlug}});
 if(error||data?.error){say("globalMessage","No se pudo consultar el progreso: "+(data?.error||error?.message));return;}
 const lessons=data.lessons||[],completed=lessons.length,total=40,pct=Math.min(100,Math.round(completed/total*100));
 item.completed_lessons=completed;
 const dialog=$("academyProgressDialog");if(!dialog)return;
 $("academyProgressTitle").textContent=item.full_name||item.email||"Alumno";
 $("academyProgressCourse").textContent=item.course_title||"Curso";
 $("academyProgressSummary").innerHTML='<div class="academy-progress-kpis"><div><strong>'+completed+'</strong><span>Lecciones completadas</span></div><div><strong>'+pct+'%</strong><span>Progreso del curso</span></div></div><div class="academy-progress-track"><span style="width:'+pct+'%"></span></div>';
 $("academyProgressLessons").innerHTML=lessons.length?'<h4>Lecciones completadas</h4>'+lessons.map(x=>'<div class="academy-lesson-row"><span><i></i>Lección '+(x.lesson_index+1)+'</span><time>'+new Date(x.completed_at).toLocaleDateString("es-GB")+'</time></div>').join(""):'<p class="muted">Todavía no hay lecciones completadas.</p>';
 dialog.hidden=false;document.body.classList.add("academy-dialog-open");
 filterAcademyStudents();
}

let courseEnquiries=[];
let courseEnquiryById=new Map();
let courseEnquiryPage=1,coursePageSize=20;
const courseSelectedIds=new Set();
const COURSE_ENQUIRIES_PER_PAGE=20;
function courseLocation(item){const raw=String(item.message||"");const match=raw.match(/Pa[ií]s:\s*([\s\S]*?)(?:\\n|\n)Ciudad:\s*([\s\S]*?)(?:(?:\\n|\n)\\n|(?:\\n|\n){2}|$)/i);return match?{country:match[1].trim(),city:match[2].trim(),message:raw.slice(match[0].length).trim()}:{country:"",city:"",message:raw.replace(/\\n/g,"\n").trim()};}
function courseStatusLabel(status){return ({received:"Recibida",contacted:"Contactada",enrolled:"Matriculada",closed:"Cerrada",discarded:"Descartada"})[status]||status;}
function indexCourseSearch(item){const loc=courseLocation(item);item._country=loc.country;item._city=loc.city;item._cleanMessage=loc.message;item._searchText=[item.full_name,item.email,item.course_interest,item.message,item.internal_notes,loc.country,loc.city].join(" ").toLocaleLowerCase("es");return item;}
function courseFilteredRows(){const q=($("courseSearch")?.value||"").trim().toLocaleLowerCase("es"),status=$("courseStatusFilter")?.value||"";return courseEnquiries.filter(x=>(!status||x.status===status)&&(!q||(x._searchText||"").includes(q)));}
function setCourseStatusFilter(status){$("courseStatusFilter").value=status;courseEnquiryPage=1;courseSelectedIds.clear();filterCourses();}
function filterCourses(){
 const filtered=courseFilteredRows(),counts={received:0,contacted:0,enrolled:0,closed:0,discarded:0};for(const x of courseEnquiries)if(counts[x.status]!==undefined)counts[x.status]++;
 const pages=Math.max(1,Math.ceil(filtered.length/coursePageSize));courseEnquiryPage=Math.min(Math.max(1,courseEnquiryPage),pages);const rows=filtered.slice((courseEnquiryPage-1)*coursePageSize,courseEnquiryPage*coursePageSize);
 $("courseCount").textContent=filtered.length+" de "+courseEnquiries.length+" solicitudes · Página "+courseEnquiryPage+" de "+pages;
 $("courseStats").innerHTML=[["Recibidas","received",counts.received],["Contactadas","contacted",counts.contacted],["Matriculadas","enrolled",counts.enrolled],["Cerradas","closed",counts.closed],["Descartadas","discarded",counts.discarded]].map(([l,k,n])=>'<button type="button" class="course-stat '+($("courseStatusFilter").value===k?"is-active":"")+'" data-course-stat="'+k+'" aria-pressed="'+($("courseStatusFilter").value===k)+'"><strong>'+n+'</strong><span>'+l+'</span></button>').join("");
 const cards=rows.map(x=>{const date=x.created_at?new Date(x.created_at).toLocaleString("es-GB",{dateStyle:"medium",timeStyle:"short"}):"Fecha no disponible",loc=courseLocation(x),sel=courseSelectedIds.has(String(x.id));return '<article class="item course-enquiry-card '+(sel?'is-selected':'')+'"><div class="course-enquiry-main"><div class="course-card-top"><label class="course-row-select"><input type="checkbox" data-course-select="'+safe(x.id)+'" '+(["received","contacted"].includes(x.status)?"":"disabled ")+(sel?'checked':'')+' aria-label="Seleccionar solicitud de '+safe(x.full_name)+'"></label><p class="eyebrow">'+safe(date)+' · '+safe(courseStatusLabel(x.status))+'</p></div><h3>'+safe(x.full_name)+'</h3><p><a href="mailto:'+safe(x.email)+'">'+safe(x.email)+'</a></p><p><strong>Curso:</strong> '+safe(x.course_interest)+'</p>'+(loc.country||loc.city?'<p class="course-location"><strong>Ubicación:</strong> '+safe([loc.city,loc.country].filter(Boolean).join(", "))+'</p>':'')+'<p class="course-message">'+safe(loc.message).replace(/\n/g,"<br>")+'</p></div><div class="course-enquiry-manage"><label>Estado<select class="course-card-status" data-course-id="'+safe(x.id)+'"><option value="received" '+(x.status==="received"?"selected":"")+'>Recibida</option><option value="contacted" '+(x.status==="contacted"?"selected":"")+'>Contactada</option><option value="enrolled" disabled '+(x.status==="enrolled"?"selected":"")+'>Matriculada · solo por aprobación</option><option value="closed" '+(x.status==="closed"?"selected":"")+'>Cerrada</option><option value="discarded" '+(x.status==="discarded"?"selected":"")+'>Descartada</option></select></label><label>Notas internas<textarea class="course-card-notes" data-course-notes="'+safe(x.id)+'" rows="3" maxlength="3000" placeholder="Próxima acción, fecha de seguimiento…">'+safe(x.internal_notes||"")+'</textarea></label>'+(x.status==="contacted"?'<button type="button" class="primary" data-approve-course-access="'+safe(x.id)+'">Aprobar matrícula y enviar invitación</button>':'')+'<button type="button" class="secondary" data-save-course-notes="'+safe(x.id)+'">Guardar notas</button><div class="course-danger-actions">'+(x.status!=="discarded"?'<button type="button" class="secondary" data-discard-course="'+safe(x.id)+'">Descartar solicitud</button>':'')+'<button type="button" class="danger" data-delete-course="'+safe(x.id)+'">Eliminar definitivamente</button></div></div></article>';}).join("");
 const pager=filtered.length>coursePageSize?'<nav class="admin-pagination" aria-label="Páginas de solicitudes"><button type="button" class="secondary" data-course-page="'+(courseEnquiryPage-1)+'" '+(courseEnquiryPage===1?'disabled':'')+'>Anterior</button><span>Página '+courseEnquiryPage+' / '+pages+' · '+filtered.length+' resultados</span><button type="button" class="secondary" data-course-page="'+(courseEnquiryPage+1)+'" '+(courseEnquiryPage===pages?'disabled':'')+'>Siguiente</button></nav>':"";
 $("courseEnquiryList").innerHTML=cards+pager+(filtered.length?"":'<p class="muted">No hay solicitudes que coincidan con estos filtros.</p>');
 const ids=rows.filter(x=>["received","contacted"].includes(x.status)).map(x=>String(x.id)),n=ids.filter(id=>courseSelectedIds.has(id)).length;$("courseSelectPage").checked=ids.length>0&&n===ids.length;$("courseSelectPage").indeterminate=n>0&&n<ids.length;$("courseSelectedCount").textContent=courseSelectedIds.size+" seleccionadas";["courseBulkContact","courseBulkClose","courseClearSelection"].forEach(id=>$(id).disabled=courseSelectedIds.size===0);
}
async function bulkUpdateCourseStatus(status){const ids=[...courseSelectedIds];if(!ids.length)return;const label=status==="contacted"?"marcar como contactadas":"cerrar";if(!confirm("¿"+label.charAt(0).toUpperCase()+label.slice(1)+" "+ids.length+" solicitudes?"))return;const {error}=await client.from("course_enquiries").update({status}).in("id",ids);if(error){say("globalMessage","No se pudieron actualizar las solicitudes: "+error.message);return;}courseEnquiries.forEach(x=>{if(ids.includes(String(x.id)))x.status=status;});courseSelectedIds.clear();filterCourses();say("globalMessage",ids.length+" solicitudes actualizadas.");}

function exportCoursesCsv(){
 const rows=[["Fecha","Nombre","Correo","Curso","País","Ciudad","Consulta","Estado","Notas internas"],...courseFilteredRows().map(x=>[x.created_at?new Date(x.created_at).toISOString():"",x.full_name,x.email,x.course_interest,x._country,x._city,x._cleanMessage,courseStatusLabel(x.status),x.internal_notes||""])];
 const csv="\uFEFF"+rows.map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");
 const blob=new Blob([csv],{type:"text/csv;charset=utf-8"});
 const url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download="evoford-solicitudes-formacion.csv";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
}

let academyProjectSubmissions=[];
const academyRubricLabels=["Problema y usuario claramente definidos","Prototipo funcional o proceso reproducible","Prueba y resultados registrados","Precisión, seguridad, privacidad y supervisión","Métrica antes/después y próximos pasos"];
function filterAcademyProjects(){
 const q=($("academyProjectSearch")?.value||"").trim().toLocaleLowerCase("es"),status=$("academyProjectStatus")?.value||"";
 const rows=academyProjectSubmissions.filter(x=>(!status||x.status===status)&&[x.student_name,x.student_email,x.project_name,x.problem,x.solution].some(v=>String(v||"").toLocaleLowerCase("es").includes(q)));
 const counts={pending_review:0,approved:0,revision_requested:0};academyProjectSubmissions.forEach(x=>{if(counts[x.status]!==undefined)counts[x.status]++;});
 $("academyProjectStats").innerHTML=[["Pendientes",counts.pending_review],["Aprobados",counts.approved],["Con mejoras",counts.revision_requested]].map(([label,n])=>'<div class="course-stat"><strong>'+n+'</strong><span>'+label+'</span></div>').join("");
 $("academyProjectCount").textContent=rows.length+" de "+academyProjectSubmissions.length+" proyectos";
 $("academyProjectList").innerHTML=rows.length?rows.map(x=>{
  const date=x.created_at?new Date(x.created_at).toLocaleString("es-GB",{dateStyle:"medium",timeStyle:"short"}):"Fecha no disponible",rubric=x.rubric||{};
  const options=value=>[0,1,2].map(n=>'<option value="'+n+'" '+(Number(value??0)===n?'selected':'')+'>'+n+' · '+(n===0?'No demostrado':n===1?'Parcial':'Con evidencia')+'</option>').join("");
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
 const final_score=Object.values(rubric).reduce((a,b)=>a+b,0),status=$("academyProjectList").querySelector('[data-project-status="'+id+'"]').value,reviewer_notes=$("academyProjectList").querySelector('[data-project-notes="'+id+'"]').value.trim();
 if(status==="approved"&&final_score<8&&!confirm("La puntuación es "+final_score+"/10. El objetivo recomendado es 8/10. ¿Quieres aprobarlo igualmente?"))return;
 if(status==="revision_requested"&&!reviewer_notes){say("globalMessage","Añade comentarios para indicar al alumno qué debe mejorar.");return;}
 const button=$("academyProjectList").querySelector('[data-save-project-review="'+id+'"]');button.disabled=true;
 const {error}=await client.from("academy_project_submissions").update({rubric,final_score,status,reviewer_notes,reviewed_by:currentUser.email,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",id);
 button.disabled=false;if(error){say("globalMessage","No se pudo guardar la evaluación: "+error.message);return;}
 say("globalMessage",status==="approved"?"Proyecto aprobado. El resultado ya está disponible para el alumno.":status==="revision_requested"?"Se han guardado las indicaciones de mejora para el alumno.":"Revisión guardada.");
 await loadAcademyProjects();
}

let academyCatalogRows=[];
function curriculumToText(curriculum){
 return (Array.isArray(curriculum)?curriculum:[]).map((m,i)=>'Módulo '+(i+1)+': '+(m.title||'')+'\\n'+(m.lessons||[]).map((lesson,j)=>'- Lección '+(j+1)+': '+(typeof lesson==='string'?lesson:lesson.title||'')).join('\\n')).join('\\n\\n');
}
function curriculumFromText(value){
 const modules=[];let current=null;
 String(value||'').split(/\\r?\\n/).forEach(line=>{
  const text=line.trim();if(!text)return;
  const m=text.match(/^(?:m[oó]dulo|module)\\s*(?:\\d+)?\\s*[:.-]\\s*(.+)$/i);
  const l=text.match(/^(?:[-•]\\s*)?(?:lecci[oó]n|lesson)\\s*(?:\\d+)?\\s*[:.-]\\s*(.+)$/i);
  if(m){current={title:m[1].trim(),lessons:[]};modules.push(current);}
  else if(l){if(!current)throw new Error('Añade primero un módulo antes de sus lecciones.');current.lessons.push({title:l[1].trim()});}
  else throw new Error('Formato no reconocido: "'+text+'". Usa «Módulo 1: título» y «- Lección 1: título».');
 });
 return modules;
}
function renderAcademyCatalog(){
 const root=$("academyCatalogList");if(!root)return;
 root.innerHTML=academyCatalogRows.length?academyCatalogRows.map(x=>'<article class="item"><div><h3>'+safe(x.title)+'</h3><p>'+safe(x.category||'Sin categoría')+' · '+safe(({draft:"Borrador",coming_soon:"Próximamente",available:"Disponible",closed:"Cerrado"})[x.status]||x.status)+' · '+(Array.isArray(x.curriculum)?x.curriculum.length:0)+' módulos</p><p>'+safe(x.summary||"Sin descripción")+'</p></div><div class="item-actions"><button type="button" class="secondary" data-academy-course-edit="'+x.id+'">Editar programa</button></div></article>').join(""):'<p class="muted">Todavía no hay cursos creados. Puedes crear el primero con «Crear curso».</p>';
}
async function loadAcademyCatalog(){
 const root=$("academyCatalogList");if(!root)return;
 const {data,error}=await client.from("academy_courses").select("*").order("display_order").order("created_at",{ascending:false});
 if(error){root.innerHTML='<p class="muted">No se pudo cargar el catálogo: '+safe(error.message)+'</p>';return;}
 academyCatalogRows=data||[];renderAcademyCatalog();
}
function editAcademyCourse(course){
 $("academyCourseForm").hidden=false;$("academyCourseMessage").textContent="";
 $("academyCourseFormTitle").textContent=course?"Editar curso y programa":"Nuevo curso";
 $("academyCourseId").value=course?.id||"";
 ["Title","TitleEn","Category","Summary","SummaryEn","Objectives","ObjectivesEn","Requirements","RequirementsEn"].forEach(k=>{const id="academyCourse"+k;const prop=k.replace(/[A-Z]/g,m=>"_"+m.toLowerCase()).replace(/^_/,"");$(id).value=course?.[prop]||"";});
 $("academyCourseLanguage").value=course?.language||"es";
 $("academyCourseStatus").value=course?.status||"draft";
 $("academyCourseOrder").value=course?.display_order??100;
 $("academyCourseModuleCount").value=course?.module_count??course?.curriculum?.length??0;
 $("academyCourseLessonCount").value=course?.lesson_count??(course?.curriculum||[]).reduce((n,m)=>n+(m.lessons?.length||0),0);
 $("academyCourseCurriculum").value=curriculumToText(course?.curriculum);
 $("academyCourseForm").scrollIntoView({behavior:"smooth",block:"start"});
}
async function saveAcademyCourse(event){
 event.preventDefault();
 let curriculum;try{curriculum=curriculumFromText($("academyCourseCurriculum").value);}catch(error){say("academyCourseMessage",error.message);return;}
 const title=$("academyCourseTitle").value.trim();if(!title){say("academyCourseMessage","Escribe el título del curso.");return;}
 const payload={title,title_en:$("academyCourseTitleEn").value.trim(),slug:slugify(title),category:$("academyCourseCategory").value.trim(),summary:$("academyCourseSummary").value.trim(),summary_en:$("academyCourseSummaryEn").value.trim(),objectives:$("academyCourseObjectives").value.trim(),objectives_en:$("academyCourseObjectivesEn").value.trim(),requirements:$("academyCourseRequirements").value.trim(),requirements_en:$("academyCourseRequirementsEn").value.trim(),language:$("academyCourseLanguage").value,status:$("academyCourseStatus").value,display_order:Number($("academyCourseOrder").value)||100,module_count:Number($("academyCourseModuleCount").value)||curriculum.length,lesson_count:Number($("academyCourseLessonCount").value)||curriculum.reduce((n,m)=>n+m.lessons.length,0),curriculum,updated_at:new Date().toISOString()};
 const id=$("academyCourseId").value;const query=id?client.from("academy_courses").update(payload).eq("id",id):client.from("academy_courses").insert(payload);
 const {error}=await query;if(error){say("academyCourseMessage","No se pudo guardar: "+error.message);return;}
 say("academyCourseMessage","Curso y programa guardados correctamente.");
 $("academyCourseForm").hidden=true;await loadAcademyCatalog();
}

async function loadCourses(){
 const root=$("courseEnquiryList");if(!root)return;
 root.innerHTML='<p class="muted">Cargando solicitudes…</p>';
 const {data,error}=await client.from("course_enquiries").select("id,full_name,email,course_interest,message,internal_notes,status,created_at").order("created_at",{ascending:false});
 if(error){root.innerHTML='<p class="muted">No se pudieron cargar las solicitudes: '+safe(error.message)+'</p>';return;}
 courseEnquiries=(data||[]).map(indexCourseSearch);courseEnquiryById=new Map(courseEnquiries.map(item=>[String(item.id),item]));filterCourses();
}
async function updateCourseStatus(id,status){
 if(!["received","contacted","closed","discarded"].includes(status)){filterCourses();say("globalMessage","La matrícula solo se completa mediante la aprobación y el envío de invitación.");return;}
 const {error}=await client.from("course_enquiries").update({status}).eq("id",id);
 if(error){say("globalMessage","No se pudo actualizar el estado: "+error.message);return;}
 const item=courseEnquiryById.get(String(id));if(item)item.status=status;
 filterCourses();
}
async function approveCourseAccess(id){
 const item=courseEnquiryById.get(String(id));if(!item)return;
 if(item.status!=="contacted"){say("globalMessage","Primero marca la solicitud como Contactada. Después podrás aprobar la matrícula.");return;}
 if(!confirm("¿Aprobar el acceso de "+item.full_name+" y enviarle una invitación por correo?"))return;
 say("globalMessage","Creando cuenta e invitación para "+item.email+"…");
 const {data,error}=await client.functions.invoke("academy-access",{body:{request_id:id}});
 if(error||data?.error){say("globalMessage","No se pudo autorizar el acceso: "+(data?.error||error?.message||"error desconocido"));return;}
 item.status="enrolled";filterCourses();
 say("globalMessage","Acceso aprobado. Se ha enviado la invitación a "+item.email+".");
}
async function discardCourse(id){
 const item=courseEnquiryById.get(String(id));if(!item)return;
 if(!confirm("¿Descartar la solicitud de "+item.full_name+"? Se conservará en el sistema con estado «Descartada» y podrás consultarla filtrando por ese estado."))return;
 const {error}=await client.from("course_enquiries").update({status:"discarded"}).eq("id",id);
 if(error){say("globalMessage","No se pudo descartar la solicitud: "+error.message);return;}
 item.status="discarded";filterCourses();say("globalMessage","Solicitud descartada. Se ha conservado en el registro.");
}
async function deleteCourse(id){
 const item=courseEnquiryById.get(String(id));if(!item)return;
 if(!confirm("¿Eliminar definitivamente la solicitud de "+item.full_name+"? Esta acción no se puede deshacer."))return;
 const {error}=await client.from("course_enquiries").delete().eq("id",id);
 if(error){say("globalMessage","No se pudo eliminar la solicitud: "+error.message);return;}
 courseEnquiries=courseEnquiries.filter(x=>x.id!==id);courseEnquiryById.delete(String(id));filterCourses();say("globalMessage","Solicitud eliminada definitivamente.");
}
async function saveCourseNotes(id){
 const field=document.querySelector('[data-course-notes="'+id+'"]');if(!field)return;
 const {error}=await client.from("course_enquiries").update({internal_notes:field.value}).eq("id",id);
 if(error){say("globalMessage","No se pudieron guardar las notas: "+error.message);return;}
 const item=courseEnquiryById.get(String(id));if(item){item.internal_notes=field.value;indexCourseSearch(item);}
 say("globalMessage","Notas internas guardadas.");
}

function renderDirectoryAdmin(){
 const subRoot=$("directorySubmissionList"),listRoot=$("directoryAdminList");
 const requestQuery=($("directoryRequestSearch")?.value||"").trim().toLocaleLowerCase("es");
 const requestStatus=$("directoryRequestStatus")?.value||"";
 const requests=directorySubmissionRows.filter(x=>(!requestStatus||x.status===requestStatus)&&[x.listing_name,x.category,x.listing_type,x.contact_name,x.contact_email,x.city,x.country,x.description].some(v=>String(v||"").toLocaleLowerCase("es").includes(requestQuery)));
 const listingQuery=($("directoryListingSearch")?.value||"").trim().toLocaleLowerCase("es");
 const listingStatus=$("directoryListingStatus")?.value||"";
 const listingType=$("directoryListingType")?.value||"";
 const sponsored=$("directoryListingSponsored")?.value||"";
 const listings=directoryListingRows.filter(x=>(!listingStatus||x.status===listingStatus)&&(!listingType||x.listing_type===listingType)&&(!sponsored||(sponsored==="yes"?Boolean(x.sponsored):!x.sponsored))&&[x.name,x.category,x.city,x.country,x.address,x.email,x.description].some(v=>String(v||"").toLocaleLowerCase("es").includes(listingQuery)));
 const counts={draft:0,pending:0,published:0,rejected:0};directoryListingRows.forEach(x=>{if(counts[x.status]!==undefined)counts[x.status]++;});
 const received=directorySubmissionRows.filter(x=>x.status==="received").length;
 const stats=$("directoryStats");
 if(stats)stats.innerHTML=[["Fichas totales",directoryListingRows.length],["Borradores",counts.draft],["Pendientes",counts.pending],["Publicadas",counts.published],["Solicitudes por revisar",received]].map(([label,n])=>'<div class="directory-stat"><strong>'+n+'</strong><span>'+label+'</span></div>').join("");
 const requestCount=$("directoryRequestCount");if(requestCount)requestCount.textContent=requests.length+" de "+directorySubmissionRows.length+" solicitudes";
 const listingCount=$("directoryListingCount");if(listingCount)listingCount.textContent=listings.length+" de "+directoryListingRows.length+" fichas";
 const sp=Math.max(1,Math.ceil(requests.length/ADMIN_LIST_PAGE_SIZE)),lp=Math.max(1,Math.ceil(listings.length/ADMIN_LIST_PAGE_SIZE));
 directorySubmissionPage=Math.min(Math.max(1,directorySubmissionPage),sp);directoryListingPage=Math.min(Math.max(1,directoryListingPage),lp);
 const subs=requests.slice((directorySubmissionPage-1)*ADMIN_LIST_PAGE_SIZE,directorySubmissionPage*ADMIN_LIST_PAGE_SIZE);
 const items=listings.slice((directoryListingPage-1)*ADMIN_LIST_PAGE_SIZE,directoryListingPage*ADMIN_LIST_PAGE_SIZE);
 subRoot.innerHTML=(subs.length?subs.map(x=>'<article class="item directory-record"><div class="directory-record-main"><div class="directory-record-top"><span class="directory-status directory-status--'+safe(x.status)+'">'+safe(({received:"Recibida",converted:"Convertida",rejected:"Descartada"})[x.status]||x.status)+'</span></div><h3>'+safe(x.listing_name)+'</h3><p>'+safe(x.category)+' · '+safe(x.listing_type)+' · '+safe(x.contact_name)+' · '+safe(x.contact_email)+'</p><p>'+safe(x.description)+'</p></div><div class="item-actions">'+(x.status==="received"?'<button type="button" class="secondary" data-directory-convert="'+safe(x.id)+'">Crear borrador</button><button type="button" class="secondary" data-directory-reject="'+safe(x.id)+'">Descartar</button>':x.status==="converted"&&x.listing_id?'<button type="button" class="secondary" data-directory-edit="'+safe(x.listing_id)+'">Abrir ficha creada</button>':'')+'</div></article>').join(""):'<p class="muted">No hay solicitudes que coincidan con estos filtros.</p>')+adminPager(directorySubmissionPage,requests.length,"directory-sub-page");
 listRoot.innerHTML=(items.length?items.map(x=>'<article class="item directory-record"><div class="directory-record-main"><div class="directory-record-top"><span class="directory-status directory-status--'+safe(x.status)+'">'+safe(({draft:"Borrador",pending:"Pendiente",published:"Publicado",rejected:"Rechazado"})[x.status]||x.status)+'</span>'+(x.sponsored?'<span class="directory-sponsored">Patrocinado</span>':'<span class="directory-ordinary">No patrocinado</span>')+'</div><h3>'+safe(x.name)+'</h3><p>'+safe(x.category)+' · '+safe(x.city||"Ubicación por confirmar")+' · '+safe(x.listing_type==="business"?"Empresa / negocio":"Comunidad / institución")+'</p><p>'+safe(x.email||"Sin correo registrado")+'</p></div><div class="item-actions"><button type="button" class="secondary" data-directory-edit="'+safe(x.id)+'">Editar</button><button type="button" class="secondary" data-directory-toggle="'+safe(x.id)+'" data-status="'+safe(x.status)+'">'+(x.status==="published"?"Retirar":"Publicar")+'</button><button type="button" class="secondary" data-directory-delete="'+safe(x.id)+'">Eliminar</button></div></article>').join(""):'<p class="muted">No hay fichas que coincidan con estos filtros.</p>')+adminPager(directoryListingPage,listings.length,"directory-list-page");
}
async function loadDirectoryAdmin(){
 const [sub,items]=await Promise.all([
  client.from("directory_submissions").select("*").order("created_at",{ascending:false}),
  client.from("directory_listings").select("*").order("created_at",{ascending:false})
 ]);
 if(sub.error){$("directorySubmissionList").innerHTML='<p class="muted">'+safe(sub.error.message)+'</p>';directorySubmissionRows=[];}
 else directorySubmissionRows=sub.data||[];
 if(items.error){$("directoryAdminList").innerHTML='<p class="muted">'+safe(items.error.message)+'</p>';directoryListingRows=[];}
 else directoryListingRows=items.data||[];
 directorySubmissionPage=1;directoryListingPage=1;renderDirectoryAdmin();
}
async function handleDirectoryAction(e){
 const b=e.target.closest("button");if(!b)return;
 if(b.dataset.directoryEdit){
  const {data:item,error}=await client.from("directory_listings").select("*").eq("id",b.dataset.directoryEdit).single();
  if(error){say("globalMessage","No se pudo abrir la ficha: "+error.message);return;}
  openDirectoryEdit(item);return;
 }
 if(b.dataset.directoryConvert){
  const {data:s,error}=await client.from("directory_submissions").select("id,listing_name,category,listing_type,description,address,postcode,phone,contact_email,website,city,country,contact_name").eq("id",b.dataset.directoryConvert).single();
  if(error){say("globalMessage",error.message);return;}
  const slug=slugify(s.listing_name)+"-"+Math.random().toString(36).slice(2,7);
  const payload={name:s.listing_name,slug,category:s.category,listing_type:s.listing_type,description:s.description,address:s.address,postcode:s.postcode,phone:s.phone,email:s.contact_email,contact_name:s.contact_name||null,website:s.website,city:s.city||null,country:s.country||null,status:"draft"};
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
function adStatusText(s){return ({draft:"Borrador",pending:"Pendiente",active:"Activa",paused:"Pausada",completed:"Finalizada",cancelled:"Cancelada",unpaid:"Sin pagar",paid:"Pagado",overdue:"Vencido",waived:"Exento"})[s]||s;}
function editAd(a){
 $("adForm").hidden=false;
 $("adForm").reset();
 $("adId").value=a?.id||"";
 $("adEnquiryId").value=a?.source_enquiry_id||"";
 $("adAdvertiser").value=a?.advertiser_name||"";
 $("adContact").value=a?.contact_name||"";
 $("adEmail").value=a?.contact_email||"";
 $("adPhone").value=a?.contact_phone||"";
 $("adTitle").value=a?.campaign_title||"";
 $("adPlacement").value=a?.placement||"banner";
 $("adStatus").value=a?.status||"draft";
 $("adPublicationMode").value=a?.publication_mode||"manual";
 $("adCreative").value=a?.creative_url||"";
 $("adCreativeFile").value="";
 $("adCreativeMobile").value=a?.creative_mobile_url||"";
 $("adCreativeMobileFile").value="";
 updateMobileCreativePreview();
 $("adTarget").value=a?.target_url||"";
 $("adStart").value=a?.start_date||"";
 $("adEnd").value=a?.end_date||"";
 $("adAmount").value=a?.amount??0;
 $("adCurrency").value=a?.currency||"GBP";
 $("adPayment").value=a?.payment_status||"unpaid";
 $("adInvoice").value=a?.invoice_reference||"";
 $("adNotes").value=a?.internal_notes||"";
 $("adForm").scrollIntoView({behavior:"smooth",block:"start"});
}
async function loadSubscriberLanguageSettings(){
 const root=$("subscriberLanguageList"),stats=$("subscriberLanguageStats"),message=$("subscriberLanguageMessage");
 if(!root||!stats)return;
 root.innerHTML='<p class="muted">Consultando preferencias…</p>';
 stats.innerHTML='<p class="muted">Cargando recuentos…</p>';
 const {data,error}=await client.functions.invoke("print-edition",{body:{action:"list_subscriber_languages"}});
 if(error||data?.error){root.innerHTML='<p class="muted">No se pudieron cargar las preferencias: '+safe(error?.message||data?.error||"Error")+'</p>';return;}
 const rows=data?.subscribers||[],edition=data?.latest_edition||{};
 const es=rows.filter(x=>x.language==="es").length,en=rows.filter(x=>x.language==="en").length;
 const issue=edition.issue_number?("Edición "+edition.issue_number):"Sin edición publicada";
 stats.innerHTML=[["Español",es],["English",en],["Total de lectores",rows.length],["PDF español",edition.spanish_pdf_available?"Disponible":"Pendiente"],["PDF inglés",edition.english_pdf_available?"Disponible":"No generado"]].map(([label,value])=>'<div class="course-stat"><strong>'+safe(value)+'</strong><span>'+safe(label)+'</span></div>').join("");
 root.innerHTML=rows.length?rows.map(x=>{
  const canDeliver=x.source==="reader"&&x.status_label==="active";
  const pdfAvailable=x.language==="en"?edition.english_pdf_available:edition.spanish_pdf_available;
  const deliveryButton=canDeliver?'<button type="button" class="secondary" data-deliver-latest="'+safe(x.user_id||"")+'" data-email="'+safe(x.email)+'" data-language="'+safe(x.language)+'" '+(!pdfAvailable?'disabled title="Falta el PDF de este idioma"':'')+'>Entregar última edición</button>':"";
  return '<article class="item"><div><h3>'+safe(x.email)+'</h3><p>'+safe(x.source_label)+' · '+safe(x.status_label)+' · '+safe((x.language||"es").toUpperCase())+'</p></div><div class="item-actions"><label class="field">Idioma<select data-subscriber-language data-source="'+safe(x.source)+'" data-id="'+safe(x.id)+'"><option value="es" '+(x.language==="es"?"selected":"")+'>Español</option><option value="en" '+(x.language==="en"?"selected":"")+'>English</option></select></label>'+deliveryButton+'</div></article>';
 }).join(""):'<p class="muted">No hay lectores registrados con preferencias de idioma.</p>';
 if(message)message.textContent=issue+" · Preferencias cargadas. Los cambios actualizan los envíos pendientes y las próximas distribuciones; los correos enviados no se modifican.";
}
async function sendLatestEditionToSubscriber(userId,button){
 const email=button.dataset.email||"este suscriptor";
 const language=button.dataset.language==="en"?"inglés":"español";
 if(!userId)return;
 if(!window.confirm("Se enviará la última edición publicada a "+email+" en "+language+". Solo recibirá el correo esta persona. ¿Continuar?"))return;
 const original=button.textContent;
 button.disabled=true;button.textContent="Preparando envío…";
 const message=$("subscriberLanguageMessage");
 if(message)message.textContent="Preparando la entrega individual…";
 try{
  const {data,error}=await client.functions.invoke("send-edition-email",{body:{action:"send_latest_to_subscriber",user_id:userId}});
  if(error||data?.error)throw new Error(error?.message||data?.error||"No se pudo completar el envío.");
  button.textContent="Edición entregada";
  if(message)message.textContent="Edición "+safe(data.issue_number||"")+" enviada a "+safe(data.recipient||email)+" en "+(data.language==="en"?"inglés":"español")+".";
 }catch(error){
  button.disabled=false;button.textContent=original;
  if(message)message.textContent="No se pudo entregar la edición: "+(error?.message||"Error desconocido");
 }
}
async function updateSubscriberLanguage(control){
 const message=$("subscriberLanguageMessage"),previous=control.dataset.previous||control.value;
 control.disabled=true;
 if(message)message.textContent="Guardando preferencia…";
 const {data,error}=await client.functions.invoke("print-edition",{body:{action:"update_subscriber_language",source:control.dataset.source,subscriber_id:control.dataset.id,language:control.value}});
 if(error||data?.error){
  control.value=previous;
  if(message)message.textContent="No se pudo guardar: "+(error?.message||data?.error||"Error");
 }else{
  control.dataset.previous=control.value;
  if(message)message.textContent="Idioma actualizado. Envíos pendientes sincronizados: "+Number(data?.pending_deliveries_updated||0)+". Los correos ya enviados no se modifican.";
  await loadSubscriberLanguageSettings();
 }
 control.disabled=false;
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


async function loadAds(){
 const campaignRoot=$("adCampaignList"),enquiryRoot=$("adEnquiryList"),statsRoot=$("adStats");
 if(!campaignRoot||!enquiryRoot||!statsRoot)return;
 campaignRoot.innerHTML='<p class="muted">Cargando campañas…</p>';
 enquiryRoot.innerHTML='<p class="muted">Cargando solicitudes comerciales…</p>';
 const [c,e]=await Promise.all([
  client.from("ad_campaigns").select("id,campaign_title,advertiser_name,placement,status,publication_mode,amount,currency,payment_status,invoice_reference,start_date,end_date,source_enquiry_id,contact_name,contact_email,contact_phone,creative_url,creative_mobile_url,target_url,internal_notes,created_at").order("created_at",{ascending:false}),
  client.from("ad_enquiries").select("id,company_name,advertiser_type,contact_name,email,phone,website,attachment_path,attachment_name,attachment_mime,budget,placement_interest,message,status,created_at,internal_notes").order("created_at",{ascending:false})
 ]);
 adCampaigns=c.data||[];
 if(c.error){
  campaignRoot.innerHTML='<p class="muted">No se pudieron cargar las campañas: '+safe(c.error.message)+'</p>';
  statsRoot.innerHTML="";
 }else{
  let activeCampaigns=0,paidCampaigns=0,pendingPaymentCampaigns=0;
  const campaignById=new Map();
  for(const item of adCampaigns){
   campaignById.set(String(item.id),item);
   if(item.status==="active")activeCampaigns++;
   if(item.payment_status==="paid")paidCampaigns++;
   if(["unpaid","pending","overdue"].includes(item.payment_status))pendingPaymentCampaigns++;
  }
  const stats=[["Campañas",adCampaigns.length],["Activas",activeCampaigns],["Pagadas",paidCampaigns],["Por cobrar",pendingPaymentCampaigns]];
  statsRoot.innerHTML=stats.map(([t,n])=>'<div class="course-stat"><strong>'+n+'</strong><span>'+t+'</span></div>').join("");
  campaignRoot.innerHTML=adCampaigns.length?adCampaigns.map(a=>'<article class="item ad-item"><div><h3>'+safe(a.campaign_title)+'</h3><p>'+safe(a.advertiser_name)+' · '+safe(adPlacementText(a.placement))+' · '+safe(adStatusText(a.status))+' · '+(a.publication_mode==='scheduled'?'Programada':'Manual')+'</p><p>'+safe(a.amount)+' '+safe(a.currency)+' · Pago: '+safe(adStatusText(a.payment_status))+(a.invoice_reference?' · Factura: '+safe(a.invoice_reference):'')+'</p><p>'+safe(a.start_date||"Sin inicio")+' → '+safe(a.end_date||"Sin fin")+'</p></div><div class="item-actions"><button class="secondary" data-ad-edit="'+a.id+'">Editar</button><button class="secondary" data-ad-delete="'+a.id+'">Eliminar</button></div></article>').join(""):'<p class="muted">Todavía no hay campañas.</p>';
  campaignRoot.querySelectorAll("[data-ad-edit]").forEach(b=>b.addEventListener("click",()=>editAd(campaignById.get(b.dataset.adEdit))));
  campaignRoot.querySelectorAll("[data-ad-delete]").forEach(b=>b.addEventListener("click",async()=>{const a=campaignById.get(b.dataset.adDelete);if(!a||!confirm("¿Eliminar esta campaña?"))return;const r=await client.from("ad_campaigns").delete().eq("id",a.id);if(r.error){say("globalMessage",r.error.message);return;}await loadAds();}));
 }
 if(e.error){
  enquiryRoot.innerHTML='<p class="muted">No se pudieron cargar las solicitudes: '+safe(e.error.message)+'</p>';
  return;
 }
 const enquiries=e.data||[];
 const enquiryById=new Map(enquiries.map(item=>[String(item.id),item]));
 enquiryRoot.innerHTML=enquiries.length?enquiries.map(x=>'<article class="item ad-enquiry" data-enquiry-id="'+x.id+'"><div class="ad-enquiry-main"><h3>'+safe(x.company_name)+'</h3><p>'+(x.advertiser_type==="individual"?"Particular":"Empresa")+"</p><p>"+safe(x.contact_name)+' · <a href="mailto:'+encodeURIComponent(x.email)+'">'+safe(x.email)+'</a>'+(x.phone?' · '+safe(x.phone):'')+'</p>'+(x.website?'<p><a href="'+safe(x.website)+'" target="_blank" rel="noopener">Web de la empresa</a></p>':'')+(x.attachment_path?'<p class="ad-attachment"><button type="button" class="secondary" data-ad-attachment="'+x.id+'">Abrir adjunto: '+safe(x.attachment_name||"Ver archivo")+'</button></p>':'<p>Sin material adjunto</p>')+'<p>Presupuesto: '+safe(x.budget||"No indicado")+' · Formato: '+safe(x.placement_interest||"No indicado")+'</p><p class="ad-enquiry-message">'+safe(x.message)+'</p><p>Estado: <strong>'+safe(adEnquiryStatusText(x.status))+'</strong> · '+new Date(x.created_at).toLocaleString("es-GB")+'</p>'+(x.internal_notes?'<p><strong>Notas internas:</strong> '+safe(x.internal_notes)+'</p>':'')+'</div><div class="item-actions ad-enquiry-actions"><button type="button" class="secondary" data-enquiry-edit="'+x.id+'">Editar</button><button type="button" class="secondary" data-enquiry-campaign="'+x.id+'">Preparar campaña</button><a class="secondary" href="'+adReplyHref(x)+'">Responder por correo</a><button type="button" class="secondary" data-enquiry-delete="'+x.id+'">Eliminar</button></div><form class="panel ad-enquiry-edit" data-enquiry-form="'+x.id+'" hidden><div class="form-grid"><div class="field"><label>Empresa</label><input name="company_name" required maxlength="180" value="'+safe(x.company_name)+'"></div><div class="field"><label>Persona de contacto</label><input name="contact_name" required maxlength="120" value="'+safe(x.contact_name)+'"></div><div class="field"><label>Correo</label><input name="email" type="email" required maxlength="254" value="'+safe(x.email)+'"></div><div class="field"><label>Teléfono</label><input name="phone" value="'+safe(x.phone||"")+'"></div><div class="field"><label>Web</label><input name="website" type="url" value="'+safe(x.website||"")+'"></div><div class="field"><label>Presupuesto</label><input name="budget" value="'+safe(x.budget||"")+'"></div><div class="field"><label>Formato de interés</label><input name="placement_interest" value="'+safe(x.placement_interest||"")+'"></div><div class="field"><label>Estado</label><select name="status">'+adEnquiryStatusOptions(x.status)+'</select></div><div class="field full"><label>Mensaje recibido</label><textarea name="message" rows="4" required>'+safe(x.message)+'</textarea></div><div class="field full"><label>Notas internas (solo equipo editorial)</label><textarea name="internal_notes" rows="3">'+safe(x.internal_notes||"")+'</textarea></div></div><p class="message" data-enquiry-message></p><div class="actions"><button type="submit">Guardar cambios</button><button type="button" class="secondary" data-enquiry-cancel>Cancelar</button></div></form></article>').join(""):'<p class="muted">No hay solicitudes comerciales.</p>';
 enquiryRoot.querySelectorAll("[data-ad-attachment]").forEach(button=>button.addEventListener("click",async()=>{const item=enquiryById.get(button.dataset.adAttachment);if(!item?.attachment_path)return;button.disabled=true;const originalLabel=button.textContent;button.textContent="Preparando enlace seguro…";try{const {data,error}=await client.storage.from("news-submissions").createSignedUrl(item.attachment_path,3600);if(error)throw error;const link=document.createElement("a");link.href=data.signedUrl;link.target="_blank";link.rel="noopener";link.textContent=originalLabel.replace("Abrir adjunto: ","");link.className="secondary";link.textContent="Descargar: "+link.textContent;button.replaceWith(link);}catch(error){button.disabled=false;button.textContent=originalLabel;say("globalMessage","No se pudo abrir el adjunto: "+(error?.message||"error de Storage"));}}));
 enquiryRoot.querySelectorAll("[data-enquiry-campaign]").forEach(b=>b.addEventListener("click",()=>prepareAdFromEnquiry(enquiryById.get(b.dataset.enquiryCampaign))));
 enquiryRoot.querySelectorAll("[data-enquiry-edit]").forEach(b=>b.addEventListener("click",()=>{const form=enquiryRoot.querySelector('[data-enquiry-form="'+b.dataset.enquiryEdit+'"]');form.hidden=!form.hidden;}));
 enquiryRoot.querySelectorAll("[data-enquiry-cancel]").forEach(b=>b.addEventListener("click",()=>{b.closest("form").hidden=true;}));
 enquiryRoot.querySelectorAll("[data-enquiry-form]").forEach(form=>form.addEventListener("submit",saveAdEnquiry));
 enquiryRoot.querySelectorAll("[data-enquiry-delete]").forEach(b=>b.addEventListener("click",async()=>{if(!confirm("¿Eliminar definitivamente esta solicitud comercial? Esta acción no se puede deshacer."))return;const r=await client.from("ad_enquiries").delete().eq("id",b.dataset.enquiryDelete);if(r.error){say("globalMessage","No se pudo eliminar la solicitud: "+r.error.message);return;}say("globalMessage","Solicitud comercial eliminada.");await loadAds();}));
}
async function prepareAdFromEnquiry(x){
 if(!x)return;
 editAd(null);
 $("adEnquiryId").value=x.id;
 $("adAdvertiser").value=x.company_name||"";
 $("adContact").value=x.contact_name||"";
 $("adEmail").value=x.email||"";
 $("adPhone").value=x.phone||"";
 $("adTitle").value="Publicidad · "+(x.company_name||"Nuevo anunciante");
 const placements={banner:"banner",homepage:"homepage",sidebar:"sidebar",article_ads:"article",print:"print",sponsored:"sponsored"};
 $("adPlacement").value=placements[x.placement_interest]||"banner";
 $("adStatus").value="draft";
 $("adPublicationMode").value="manual";
 $("adNotes").value="Creada desde solicitud comercial. Revisar diseño, ubicación, fechas e importe antes de activar.";
 if(x.attachment_path){
  say("adMessage","Copiando el material recibido al espacio público de campañas…");
  try{
   const {data,error}=await client.storage.from("news-submissions").createSignedUrl(x.attachment_path,300);
   if(error)throw error;
   const response=await fetch(data.signedUrl);
   if(!response.ok)throw new Error("No se pudo descargar el archivo recibido.");
   const blob=await response.blob();
   const file=new File([blob],x.attachment_name||"material-publicitario",{type:x.attachment_mime||blob.type||"application/octet-stream"});
   const publicUrl=await uploadAdCreative(file);
   $("adCreative").value=publicUrl;
   say("adMessage","Material copiado. Revisa la creatividad, elige ubicación, modalidad y fechas antes de activar.");
  }catch(error){say("adMessage","No se pudo copiar el adjunto: "+(error.message||"Error desconocido")+". Puedes subirlo manualmente.");}
 }else{
  say("adMessage","Datos copiados. Sube el diseño, elige ubicación, modalidad y fechas antes de activar.");
 }
}
function adPlacementText(value){
 return ({banner:"Banner web",homepage:"Portada",sidebar:"Columna lateral",article:"Publicidad en artículos",print:"Edición impresa",sponsored:"Artículo patrocinado"})[value]||value||"Sin ubicación";
}
function adEnquiryStatusText(status){
 return ({received:"Recibida",contacted:"Contactada",quoted:"Presupuesto enviado",converted:"Convertida",closed:"Cerrada",discarded:"Descartada"})[status]||status||"Recibida";
}
function adEnquiryStatusOptions(current){
 return [["received","Recibida"],["contacted","Contactada"],["quoted","Presupuesto enviado"],["converted","Convertida"],["closed","Cerrada"],["discarded","Descartada"]].map(([v,t])=>'<option value="'+v+'"'+(current===v?" selected":"")+'>'+t+'</option>').join("");
}
function adReplyHref(enquiry){
 const subject="Re: solicitud de publicidad en Evoford News";
 const body="Hola "+(enquiry.contact_name||"")+",%0D%0A%0D%0AGracias por contactar con Evoford News. Hemos recibido tu solicitud sobre "+(enquiry.placement_interest||"publicidad y colaboraciones")+".%0D%0A%0D%0A";
 return "mailto:"+encodeURIComponent(enquiry.email)+"?subject="+encodeURIComponent(subject)+"&body="+body;
}
async function saveAdEnquiry(event){
 event.preventDefault();
 const form=event.currentTarget,id=form.dataset.enquiryForm;
 const data=Object.fromEntries(new FormData(form).entries());
 for(const key of ["company_name","contact_name","email","message"])data[key]=String(data[key]||"").trim();
 for(const key of ["phone","website","budget","placement_interest","internal_notes"])data[key]=String(data[key]||"").trim()||null;
 const message=form.querySelector("[data-enquiry-message]");
 const {error}=await client.from("ad_enquiries").update(data).eq("id",id);
 if(error){message.textContent="No se pudieron guardar los cambios: "+error.message;return;}
 say("globalMessage","Solicitud comercial actualizada.");
 await loadAds();
}
function updateMobileCreativePreview(file){
 const image=$("adCreativeMobilePreview");
 if(!image)return;
 const url=file?URL.createObjectURL(file):$("adCreativeMobile").value.trim();
 image.src=url||"";
 image.hidden=!url;
}
async function uploadAdCreative(file,inputId="adCreative"){
 if(!file)return $(inputId).value.trim()||null;
 const allowed=["image/jpeg","image/png","image/webp","application/pdf"];
 if(!allowed.includes(file.type))throw new Error("Formato no admitido. Utiliza JPG, PNG, WebP o PDF.");
 if(file.size>8*1024*1024)throw new Error("El archivo supera el límite de 8 MB.");
 const ext=(file.name.split(".").pop()||"file").toLowerCase().replace(/[^a-z0-9]/g,"");
 const path="ads/"+crypto.randomUUID()+"."+ext;
 const {error}=await client.storage.from("news-images").upload(path,file,{contentType:file.type,upsert:false});
 if(error)throw error;
 return client.storage.from("news-images").getPublicUrl(path).data.publicUrl;
}
async function saveAd(event){
 event.preventDefault();
 const id=$("adId").value,amount=Number($("adAmount").value),mode=$("adPublicationMode").value;
 const status=$("adStatus").value;
 let startDate=$("adStart").value||null;
 if(status==="active"&&mode==="manual"){const now=new Date();startDate=now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0");}
 if(status==="active"&&mode==="scheduled"&&!startDate){say("adMessage","Indica la fecha de inicio para programar la campaña.");return;}
 if(startDate&&$("adEnd").value&&$("adEnd").value<startDate){say("adMessage","La fecha final no puede ser anterior al inicio.");return;}
 if(!$("adAdvertiser").value.trim()||!$("adEmail").value.trim()||!$("adTitle").value.trim()||!Number.isFinite(amount)||amount<0){say("adMessage","Revisa los campos obligatorios y el importe.");return;}
 const submit=$("adForm").querySelector('button[type="submit"]');submit.disabled=true;say("adMessage","Guardando campaña y material gráfico…");
 try{
  const creative=await uploadAdCreative($("adCreativeFile").files[0],"adCreative");
  const creativeMobile=await uploadAdCreative($("adCreativeMobileFile").files[0],"adCreativeMobile");
  const p={advertiser_name:$("adAdvertiser").value.trim(),contact_name:$("adContact").value.trim()||null,contact_email:$("adEmail").value.trim(),contact_phone:$("adPhone").value.trim()||null,campaign_title:$("adTitle").value.trim(),placement:$("adPlacement").value,status,publication_mode:mode,source_enquiry_id:$("adEnquiryId").value||null,creative_url:creative,creative_mobile_url:creativeMobile,target_url:$("adTarget").value.trim()||null,start_date:startDate,end_date:$("adEnd").value||null,amount,currency:$("adCurrency").value,payment_status:$("adPayment").value,invoice_reference:$("adInvoice").value.trim()||null,internal_notes:$("adNotes").value.trim()||null,updated_at:new Date().toISOString()};
  const r=id?await client.from("ad_campaigns").update(p).eq("id",id):await client.from("ad_campaigns").insert(p);
  if(r.error)throw r.error;
  say("adMessage",status==="active"?(mode==="scheduled"?"Campaña guardada y programada. Se mostrará automáticamente en sus fechas.":"Campaña activada. Ya puede aparecer en el espacio seleccionado."):"Campaña guardada como borrador o pendiente.");
  $("adForm").hidden=true;$("adForm").reset();$("adId").value="";$("adEnquiryId").value="";await loadAds();
 }catch(error){say("adMessage","No se pudo guardar la campaña: "+(error.message||"Error desconocido"));}finally{submit.disabled=false;}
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
    replacement="<ul>"+(selected||"Elemento de lista").split(/\r?\n/).filter(Boolean).map(item=>"<li>"+item+"</li>").join("")+"</ul>";
  }else if(format==="link"){
    const url=window.prompt("Dirección del enlace (https://…)");
    if(!url)return;
    if(!/^https:\/\//i.test(url)){window.alert("Introduce una dirección https:// válida.");return;}
    before='<a href="'+url.replace(/&/g,"&amp;").replace(/"/g,"&quot;")+'">';
    after="</a>";
  }
  textarea.setRangeText(before+replacement+after,start,end,"select");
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


function wire(){
  wireArticleFormatters();

  $("maintenanceToggleBtn").addEventListener("click",toggleMaintenance);
  $("saveMaintenanceScheduleBtn")?.addEventListener("click",saveMaintenanceSchedule);
  $("cancelMaintenanceScheduleBtn")?.addEventListener("click",cancelMaintenanceSchedule);
  $("refreshSubscriberLanguagesBtn")?.addEventListener("click",loadSubscriberLanguageSettings);$("generateEnglishEditionPdfBtn")?.addEventListener("click",event=>generateEnglishEditionPdf(event.currentTarget));$("subscriberLanguageList")?.addEventListener("change",event=>{const control=event.target.closest("[data-subscriber-language]");if(control)updateSubscriberLanguage(control);});$("subscriberLanguageList")?.addEventListener("click",event=>{const button=event.target.closest("[data-deliver-latest]");if(button)sendLatestEditionToSubscriber(button.dataset.deliverLatest,button);});$("refreshPrintAccessBtn")?.addEventListener("click",loadPrintAccess);$("refreshAudienceBtn")?.addEventListener("click",loadAudience);$("audienceSearch")?.addEventListener("input",renderNewsletterAudience);$("audienceStatusFilter")?.addEventListener("change",renderNewsletterAudience);$("exportNewsletterCsvBtn")?.addEventListener("click",exportNewsletterAudienceCsv);$("refreshEditionDistributionBtn")?.addEventListener("click",()=>{loadEditionDistribution();loadEditionAutoSendControl();});$("editionAutoSendToggleBtn")?.addEventListener("click",toggleEditionAutoSend);
  document.querySelectorAll("#editionDistributionPanel [data-subview]")?.forEach(button=>button.addEventListener("click",()=>{
   const target=button.dataset.subview;
   document.querySelectorAll("#editionDistributionPanel [data-subview]")?.forEach(item=>{const active=item===button;item.classList.toggle("active",active);item.setAttribute("aria-selected",String(active));});
   ["editionSubscribersView","subscriberLanguageSettings","editionHistoryView"].forEach(id=>{const panel=$(id);if(panel)panel.hidden=id!==target;});
   if(target==="subscriberLanguageSettings")loadSubscriberLanguageSettings();
   if(target==="editionHistoryView")renderEditionDeliveryHistory();
  }));$("verifyStripeSyncBtn")?.addEventListener("click",event=>reconcileStripeSubscriptions(event.currentTarget));$("previewEditionTestPdfBtn")?.addEventListener("click",event=>previewEditionTestPdf(event.currentTarget));$("replacePublishedEditionPdfBtn")?.addEventListener("click",event=>replacePublishedEditionPdf(event.currentTarget));$("uploadPublishedEditionPdfBtn")?.addEventListener("click",()=> $("publishedEditionPdfFile")?.click());$("publishedEditionPdfFile")?.addEventListener("change",event=>{const file=event.currentTarget.files?.[0];uploadExactPublishedEditionPdf(file,$("uploadPublishedEditionPdfBtn"));event.currentTarget.value="";});$("downloadEditionTestPdfBtn")?.addEventListener("click",event=>downloadEditionTestPdf(event.currentTarget,"es"));$("sendEditionTestBtn")?.addEventListener("click",event=>sendOneEditionPdf(event.currentTarget,"es"));$("downloadEnglishEditionTestPdfBtn")?.addEventListener("click",event=>downloadEditionTestPdf(event.currentTarget,"en"));$("sendEnglishEditionTestBtn")?.addEventListener("click",event=>sendOneEditionPdf(event.currentTarget,"en"));document.querySelector("[data-open-print-distribution]")?.addEventListener("click",event=>{event.preventDefault();document.querySelector('[data-tab="printEdition"]')?.click();});
  $("addPrintAccessForm")?.addEventListener("submit",addPrintAccess);
  $("printAccessList")?.addEventListener("click",event=>{const button=event.target.closest("[data-delete-print-access]");if(button)deletePrintAccess(button.dataset.deletePrintAccess,button);});
  $("refreshOverviewBtn").addEventListener("click",()=>loadOverview(true));
  $("overviewRange").addEventListener("change",()=>loadOverview(true));
  $("logoutBtn").addEventListener("click",()=>client.auth.signOut());
  $("newArticleBtn").addEventListener("click",()=>editArticle(null));
  $("refreshArticleCommentsBtn")?.addEventListener("click",loadArticleCommentsAdmin);
  $("newOpinionAuthorBtn")?.addEventListener("click",()=>editOpinionAuthor(null));
  $("cancelOpinionAuthorBtn")?.addEventListener("click",()=>{$("opinionAuthorFormPanel").hidden=true;});
  $("opinionAuthorForm")?.addEventListener("submit",saveOpinionAuthor);
  $("uploadOpinionAuthorPhotoBtn")?.addEventListener("click",uploadOpinionAuthorPhoto);
  $("newBriefingBtn")?.addEventListener("click",openNewBriefing);
  $("articleSearch").addEventListener("input",filterArticles);
  $("articleStatusFilter").addEventListener("change",filterArticles);
  $("cancelEdit").addEventListener("click",()=>$("articleForm").hidden=true);
  $("articleForm").addEventListener("submit",e=>{e.preventDefault();saveArticle("draft");});
  $("submitReviewBtn").addEventListener("click",()=>saveArticle("pending"));
  $("approveArticleBtn").addEventListener("click",()=>saveArticle("approved"));
  $("publishArticleBtn").addEventListener("click",()=>saveArticle("published"));$("saveChangesBtn").addEventListener("click",()=>saveArticle(null,true));
  $("sourceForm").addEventListener("submit",addSource);
  $("refreshSubmissionsBtn").addEventListener("click",loadSubmissions);
  $("refreshDirectoryBtn").addEventListener("click",loadDirectoryAdmin);
  ["directoryRequestSearch","directoryRequestStatus"].forEach(id=>$(id)?.addEventListener(id.endsWith("Search")?"input":"change",()=>{directorySubmissionPage=1;renderDirectoryAdmin();}));
  ["directoryListingSearch","directoryListingStatus","directoryListingType","directoryListingSponsored"].forEach(id=>$(id)?.addEventListener(id.endsWith("Search")?"input":"change",()=>{directoryListingPage=1;renderDirectoryAdmin();}));
  $("refreshCoursesBtn").addEventListener("click",()=>{loadCourses();loadAcademyCatalog();});
  $("newAcademyCourseBtn")?.addEventListener("click",()=>editAcademyCourse(null));
  $("cancelAcademyCourseBtn")?.addEventListener("click",()=>{$("academyCourseForm").hidden=true;});
  $("academyCourseForm")?.addEventListener("submit",saveAcademyCourse);
  $("academyCatalogList")?.addEventListener("click",e=>{const b=e.target.closest("[data-academy-course-edit]");if(b)editAcademyCourse(academyCatalogRows.find(x=>String(x.id)===b.dataset.academyCourseEdit));});
  $("refreshAcademyProjectsBtn")?.addEventListener("click",loadAcademyProjects);
  $("academyProjectSearch")?.addEventListener("input",filterAcademyProjects);
  $("academyProjectStatus")?.addEventListener("change",filterAcademyProjects);
  $("academyProjectList")?.addEventListener("click",e=>{const b=e.target.closest("[data-save-project-review]");if(b)saveAcademyProjectReview(b.dataset.saveProjectReview);});
  $("refreshAcademyStudentsBtn")?.addEventListener("click",loadAcademyStudents);
  $("academyStudentSearch")?.addEventListener("input",filterAcademyStudents);
  $("academyStudentStatus")?.addEventListener("change",filterAcademyStudents);
  $("academyStudentList")?.addEventListener("change",e=>{const s=e.target.closest("[data-academy-enrollment]");if(s)updateAcademyEnrollment(s.dataset.academyEnrollment,s.value);});
  $("academyStudentList")?.addEventListener("click",e=>{const b=e.target.closest("[data-academy-progress]");if(b)showAcademyProgress(b.dataset.academyProgress,b.dataset.course);});
  $("academyProgressDialog")?.addEventListener("click",e=>{if(e.target.closest("[data-close-academy-progress]")){$("academyProgressDialog").hidden=true;document.body.classList.remove("academy-dialog-open");}});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$("academyProgressDialog")&&!$("academyProgressDialog").hidden){$("academyProgressDialog").hidden=true;document.body.classList.remove("academy-dialog-open");}});
  $("newAdBtn").addEventListener("click",()=>editAd(null));
  $("adForm").addEventListener("submit",saveAd);
  $("adCreativeMobileFile").addEventListener("change",()=>updateMobileCreativePreview($("adCreativeMobileFile").files[0]));
  $("adCreativeMobile").addEventListener("input",()=>{if(!$("adCreativeMobileFile").files[0])updateMobileCreativePreview();});
  $("cancelAdBtn").addEventListener("click",()=>{$("adForm").hidden=true;});
  $("cancelAdBtn2").addEventListener("click",()=>{$("adForm").hidden=true;});
  $("exportCoursesBtn").addEventListener("click",exportCoursesCsv);
  $("courseSearch").addEventListener("input",()=>{courseEnquiryPage=1;courseSelectedIds.clear();filterCourses();});
  $("courseStatusFilter").addEventListener("change",()=>{courseEnquiryPage=1;courseSelectedIds.clear();filterCourses();});
  $("coursePageSize")?.addEventListener("change",e=>{coursePageSize=Number(e.target.value)||20;courseEnquiryPage=1;filterCourses();});
  $("courseStats")?.addEventListener("click",e=>{const b=e.target.closest("[data-course-stat]");if(b)setCourseStatusFilter($("courseStatusFilter").value===b.dataset.courseStat?"":b.dataset.courseStat);});
  $("courseSelectPage")?.addEventListener("change",e=>{const rows=courseFilteredRows().slice((courseEnquiryPage-1)*coursePageSize,courseEnquiryPage*coursePageSize).filter(x=>["received","contacted"].includes(x.status));rows.forEach(x=>e.target.checked?courseSelectedIds.add(String(x.id)):courseSelectedIds.delete(String(x.id)));filterCourses();});
  $("courseBulkContact")?.addEventListener("click",()=>bulkUpdateCourseStatus("contacted"));
  $("courseBulkClose")?.addEventListener("click",()=>bulkUpdateCourseStatus("closed"));
  $("courseClearSelection")?.addEventListener("click",()=>{courseSelectedIds.clear();filterCourses();});
  $("courseEnquiryList").addEventListener("change",e=>{const check=e.target.closest("[data-course-select]");if(check){check.checked?courseSelectedIds.add(String(check.dataset.courseSelect)):courseSelectedIds.delete(String(check.dataset.courseSelect));filterCourses();return;}const select=e.target.closest(".course-card-status");if(select)updateCourseStatus(select.dataset.courseId,select.value);});
  $("courseEnquiryList").addEventListener("click",e=>{
   const b=e.target.closest("button");if(!b)return;
   if(b.dataset.approveCourseAccess){approveCourseAccess(b.dataset.approveCourseAccess);return;}
   if(b.dataset.coursePage){courseEnquiryPage=Number(b.dataset.coursePage);filterCourses();return;}
   if(b.dataset.saveCourseNotes){saveCourseNotes(b.dataset.saveCourseNotes);return;}
   if(b.dataset.discardCourse){discardCourse(b.dataset.discardCourse);return;}
   if(b.dataset.deleteCourse){deleteCourse(b.dataset.deleteCourse);return;}
  });
  $("directorySubmissionList").addEventListener("click",handleDirectoryAction);
  $("directoryAdminList").addEventListener("click",handleDirectoryAction);
  $("submissionsList").addEventListener("click",handleSubmissionAction);
  $("submissionsList").addEventListener("click",e=>{const b=e.target.closest("[data-submission-page]");if(b){submissionPage=Number(b.dataset.submissionPage);renderSubmissions();}});
  $("directorySubmissionList").addEventListener("click",e=>{const b=e.target.closest("[data-directory-sub-page]");if(b){directorySubmissionPage=Number(b.dataset.directorySubPage);renderDirectoryAdmin();}});
  $("directoryAdminList").addEventListener("click",e=>{const b=e.target.closest("[data-directory-list-page]");if(b){directoryListingPage=Number(b.dataset.directoryListPage);renderDirectoryAdmin();}});

  $("uploadImageBtn").addEventListener("click",uploadArticleImage);
  $("refreshInboxBtn").addEventListener("click",loadInbox);
  $("inboxList").addEventListener("click",async e=>{
    const pageButton=e.target.closest("[data-inbox-page]");
    if(pageButton){inboxPage=Number(pageButton.dataset.inboxPage);renderInbox();return;}
    const draftButton=e.target.closest("[data-draft]") || (e.target.closest("[data-chatgpt]") ? {dataset:{draft:e.target.closest("[data-chatgpt]").dataset.chatgpt}} : null);
    const openArticleButton=e.target.closest("[data-open-article]");
    const rejectButton=e.target.closest("[data-reject]");
    if(openArticleButton){
      const {data:article,error}=await client.from("articles").select("*").eq("id",openArticleButton.dataset.openArticle).single();
      if(error){say("globalMessage","No se pudo abrir el borrador: "+error.message);return;}
      editArticle(article);
      document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t.dataset.tab==="articles"));
      ["overview","articles","opinionAuthors","briefing","inbox","sources","submissions","directory","courses","ads","printEdition","editionPublish","editionPromotion","editionAudience","editionSubscriptions","printAccess","comments"].forEach(k=>{const panel=$(k+"Tab");if(panel)panel.hidden=k!=="articles";});
      return;
    }
    if(draftButton){
      const {data:item,error}=await client.from("imported_items").select("id,title,summary,suggested_category,country,region,source_id,article_url,source_language,classification_confidence,raw_payload").eq("id",draftButton.dataset.draft).single();
      if(error){say("globalMessage","No se pudo abrir la noticia: "+error.message);return;}
      const rawSummary=String(item.summary||"").trim();
      const rssNote=rawSummary.split(/\n\s*\n+/).map(part=>part.trim()).filter(Boolean).slice(0,4).join("\n\n");
      const detected=detectRssLanguage(item.title||"",rssNote,item.source_language||"");
      const language=detected.language||"";
      const guess=editorialSuggestion(item);
      const allowedCategories=["Internacional","Política","Economía","Seguridad","Tecnología","Opinión","Clima","Sociedad"];
      const suggested=item.suggested_category||guess.category;
      const {data:source}=await client.from("rss_sources").select("name").eq("id",item.source_id).maybeSingle();
      let articleText="";
      let extractionMessage="";
      if(item.article_url){
        say("editorMessage","Recuperando la noticia original y extrayendo sus cuatro primeros párrafos…");
        try{
          const {data:extracted,error:extractError}=await client.functions.invoke("article-extract",{body:{url:item.article_url}});
          if(extractError)throw extractError;
          articleText=String(extracted?.text||"").trim();
          if(!articleText)throw new Error(extracted?.error||"La página no contiene párrafos extraíbles.");
          extractionMessage="Se han recuperado los cuatro primeros párrafos de la noticia original.";
        }catch(extractError){
          extractionMessage="No se pudo extraer el artículo completo de la fuente ("+(extractError?.message||"acceso bloqueado") + "). Se ha conservado el extracto RSS; no se ha sustituido por texto inventado.";
        }
      }else{
        extractionMessage="La noticia no incluye una URL de origen. Solo se dispone del extracto RSS.";
      }
      const bodyText=articleText||rssNote;
      editArticle(null);
      $("title").value=item.title||"";
      $("titleEn").value=language==="en"?(item.title||""):"";
      $("titleEs").value=language==="es"?(item.title||""):"";
      $("summary").value=rssNote;
      $("summaryEn").value=language==="en"?rssNote:"";
      $("summaryEs").value=language==="es"?rssNote:"";
      $("contentEn").value=language==="en"?bodyText:"";
      $("contentEs").value=language==="es"?bodyText:"";
      $("category").value=allowedCategories.includes(suggested)?suggested:"Internacional";
      $("country").value=item.country||guess.country;
      $("region").value=item.region||guess.region;
      $("language").value=language;
      $("sourceTitle").value=source?.name||"";
      $("sourceUrl").value=item.article_url||"";
      $("author").value="Evoford News";
      $("content").value=bodyText+"\n\nFuente original: "+(item.article_url||"");
      const confidence=Number(item.classification_confidence||detected.confidence||0);
      const languageMessage=language
        ?(" Idioma detectado: "+(language==="es"?"español":"inglés")+" ("+Math.round(confidence*100)+"% de confianza). La versión en el otro idioma queda pendiente; no se ha generado una traducción.")
        :" El idioma no se pudo verificar con suficiente confianza; selecciona español o inglés manualmente.";
      say("editorMessage",extractionMessage+languageMessage+" Revisa el texto y la atribución antes de publicar.");
      document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t.dataset.tab==="articles"));
      ["overview","articles","opinionAuthors","briefing","inbox","sources","submissions","directory","courses","ads","printEdition","editionPublish","editionPromotion","editionAudience","editionSubscriptions","printAccess","comments"].forEach(k=>{const panel=$(k+"Tab");if(panel)panel.hidden=k!=="articles";});
      $("articleForm").scrollIntoView({behavior:"smooth",block:"start"});
      return;
    }
    if(rejectButton){
      const {error}=await client.from("imported_items").update({status:"rejected"}).eq("id",rejectButton.dataset.reject);
      if(error)say("globalMessage",error.message);
      await loadInbox();
    }
  });
  $("runRssBtn").addEventListener("click",runRssImport);
  document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>{
    const sharedWorkspace=$("editionSharedWorkspace");
    if(sharedWorkspace){sharedWorkspace.hidden=true;sharedWorkspace.style.display="none";}
    document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t===b));
    ["overview","articles","opinionAuthors","briefing","inbox","sources","submissions","directory","courses","ads","printEdition","editionPublish","editionPromotion","editionAudience","editionSubscriptions","printAccess","comments"].forEach(k=>{const panel=$(k+"Tab");if(panel)panel.hidden=k!==b.dataset.tab;});
    const tabLoaders={articles:loadArticles,opinionAuthors:loadOpinionAuthorsAdmin,briefing:loadBriefings,inbox:loadInbox,sources:loadSources,submissions:loadSubmissions,overview:loadOverview,directory:loadDirectoryAdmin,courses:async()=>{await Promise.all([loadCourses(),loadAcademyCatalog(),loadAcademyStudents(),loadAcademyProjects()]);},ads:loadAds,editionAudience:loadAudience,editionSubscriptions:async()=>{await Promise.all([loadEditionDistribution(),loadSubscriberLanguageSettings(),loadEditionAutoSendControl()]);},printAccess:loadPrintAccess,comments:loadArticleCommentsAdmin};
    const loader=tabLoaders[b.dataset.tab];
    if(loader)loadAdminTabOnce(b.dataset.tab,loader);
  }));
}
window.addEventListener("error",event=>{
  const target=$("loginMessage");
  if(target) target.textContent="Error al cargar el panel: "+(event.message||"error de JavaScript");
});
document.addEventListener("DOMContentLoaded",()=>{
  try{wire();}
  catch(error){
    console.error("Evoford News wiring:",error);
    const target=$("loginMessage");
    if(target)target.textContent="Se ha producido un error al preparar algunas funciones del panel. El acceso se mantiene disponible. "+(error?.message||"");
  }
  init().catch(error=>{
    console.error("Evoford News startup:",error);
    const target=$("loginMessage");
    if(target)target.textContent="No se pudo iniciar el servicio de acceso: "+(error?.message||"error inesperado");
  });
});