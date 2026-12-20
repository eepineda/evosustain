(function(){
"use strict";
const URL="https://poywsdigujbarvnzbfnz.supabase.co";
const KEY="sb_publishable_1t7gv1Y9-6HHwMqW5E343A_51GH_L7f";
const $=id=>document.getElementById(id);let language="es",articles=[],printAdCampaign=null,editionLoadPromise=Promise.resolve();
const ui={
es:{back:"← Volver a Evoford News",format:"Formato",a4:"A4 · Estándar",a3:"A3 · Periódico",refresh:"Actualizar edición",publish:"Publicar edición",print:"Imprimir / Guardar PDF",png:"Exportar PNG",campaign:"Promocionar edición",other:"English",date:"EDICIÓN DEL",descriptor:"INFORMACIÓN · OPINIÓN · ANÁLISIS",kicker:"EL PERIÓDICO GLOBAL · INFORMACIÓN CON CONTEXTO",motto:"Noticias para entender el mundo",sections:"INTERNACIONAL · ECONOMÍA · SOCIEDAD · TECNOLOGÍA · OPINIÓN",otherNews:"OTRAS NOTICIAS",paperFooter:"Edición digital preparada para impresión",empty:"Todavía no hay artículos publicados para esta edición.",noMore:"No hay más noticias en esta edición.",stories:"noticias",by:"POR"},
en:{back:"← Back to Evoford News",format:"Paper size",a4:"A4 · Standard",a3:"A3 · Newspaper",refresh:"Refresh edition",publish:"Publish edition",print:"Print / Save PDF",png:"Export PNG",campaign:"Promote edition",other:"Español",date:"EDITION OF",descriptor:"INFORMATION · OPINION · ANALYSIS",kicker:"THE GLOBAL NEWSPAPER · INFORMATION WITH CONTEXT",motto:"News to understand the world",sections:"INTERNATIONAL · ECONOMY · SOCIETY · TECHNOLOGY · OPINION",otherNews:"MORE STORIES",paperFooter:"Digital edition prepared for print",empty:"There are no published articles in this edition yet.",noMore:"There are no more stories in this edition.",stories:"stories",by:"BY"}};
const esc=v=>String(v||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeHttps=value=>{try{const parsed=new window.URL(value);return parsed.protocol==="https:"&&!parsed.username&&!parsed.password?parsed.href:"";}catch(_){return "";}};
const pick=(a,es,en)=>language==="en"?(a[en]||a[es]||""):(a[es]||a.title||"");
const url=a=>"articles/plantilla-articulo.html?slug="+encodeURIComponent(a.slug||"");
const category=a=>{const value=a.category||"ACTUALIDAD";const labels={Internacional:"International",Política:"Politics",Economía:"Economy",Seguridad:"Security",Tecnología:"Technology",Startups:"Startups",Innovación:"Innovation",Opinión:"Opinion",Sociedad:"Society"};return esc(language==="en"?(labels[value]||value):value);};
function renderPrintAd(){
 const slot=$("printAdSlot");if(!slot)return;
 const campaign=window.EvofordAdSelectionLoaded?window.EvofordSelectedPrintAd:printAdCampaign;
 const safeImage=safeHttps(campaign?.creative_url);
 if(!safeImage){slot.hidden=true;slot.innerHTML="";return;}
 const image=esc(safeImage),target=esc(safeHttps(campaign.target_url)||safeImage);
 const title=esc(campaign.campaign_title||"Evoford News");
 const isPdf=/\.pdf(?:$|[?#])/i.test(image);
 slot.innerHTML='<div class="print-ad-label">'+(language==="en"?"ADVERTISEMENT":"PUBLICIDAD")+'</div><a class="print-ad-link" href="'+target+'" target="_blank" rel="sponsored noopener noreferrer">'+(isPdf?'<span class="print-ad-pdf">'+(language==="en"?"View advertising material":"Ver material publicitario")+'</span>':'<img src="'+image+'" alt="'+title+'" loading="eager">')+'<span class="print-ad-title">'+title+'</span></a>';
 const rail=document.querySelector("#lead .lead-sidebar");
 if(rail){
  const firstStory=rail.querySelector(".side-story");
  if(firstStory)rail.insertBefore(slot,firstStory);else rail.appendChild(slot);
  slot.style.cssText="display:block!important;position:static!important;float:none!important;clear:both!important;width:100%!important;max-width:100%!important;min-width:0!important;box-sizing:border-box!important;grid-column:auto!important;grid-row:auto!important;margin:3mm 0!important;padding:2mm!important;break-inside:avoid!important;page-break-inside:avoid!important;";
  const adImage=slot.querySelector("img");
  if(adImage)adImage.style.cssText="display:block!important;width:auto!important;max-width:100%!important;height:auto!important;max-height:36mm!important;object-fit:contain!important;margin:0 auto!important;";
 }
 slot.hidden=false;
}
window.EvofordRefreshPrintAd=renderPrintAd;
async function loadPrintAd(){
 try{
  const client=window.supabase.createClient(URL,KEY);
  const result=await client.from("published_ad_campaigns").select("id,campaign_title,placement,creative_url,target_url").eq("placement","print");
  if(result.error)throw result.error;
  printAdCampaign=(result.data||[]).find(item=>safeHttps(item.creative_url))||null;
  renderPrintAd();
 }catch(error){console.warn("Evoford print advertising:",error.message||error);}
}
function populateFeatureArticleOptions(){
 const control=$("featureArticleSelect");if(!control)return;
 const selected=control.value;
 const none=document.createElement("option");none.value="";none.textContent=language==="en"?"Select a published story for page two…":"Selecciona una noticia publicada para la página 2…";
 control.innerHTML="";control.appendChild(none);
 articles.forEach((article,index)=>{
  const body=article.content_es||article.content_en||article.content||"";
  if(!String(body).trim())return;
  const title=language==="en"?(article.title_en||article.title_es||article.title):(article.title_es||article.title||article.title_en);
  const option=document.createElement("option");option.value=String(index);
  option.textContent=String(title||"Evoford News").slice(0,110);
  control.appendChild(option);
 });
 if(Array.from(control.options).some(option=>option.value===selected))control.value=selected;
}
function applyLanguage(){
 const t=ui[language];
 const featureLabel=$("featureArticleLabel");if(featureLabel)featureLabel.textContent=language==="en"?"Featured article after the cover":"Artículo destacado después de la portada";
 const featureHelp=$("featureArticleHelp");if(featureHelp)featureHelp.textContent=language==="en"?"This article leads the full-text editorial pages after the cover.":"Este artículo abrirá las páginas editoriales de texto completo después de la portada."
 populateFeatureArticleOptions();
 $("backLink").textContent=t.back;$("formatLabel").textContent=t.format;
 $("paperSize").options[0].textContent=t.a4;$("paperSize").options[1].textContent=t.a3;
 $("refreshBtn").textContent=language==="en"?"Refresh content":"Actualizar contenidos";$("printBtn").textContent=language==="en"?"Download PDF":"Descargar PDF";$("pngBtn").textContent=language==="en"?"Download PNG":"Descargar PNG";$("publishEditionBtn").textContent=language==="en"?"Create draft":"Crear borrador";const prepareDraftButton=$("prepareSaveDraftBtn");if(prepareDraftButton)prepareDraftButton.textContent=language==="en"?"Save draft for review":"Guardar borrador para revisión";
 const labels={editorialTabPrepare:language==="en"?"1. Prepare":"1. Preparar",editorialTabReview:language==="en"?"2. Review & publish":"2. Revisar y publicar",editorialTabLayout:language==="en"?"3. Export":"3. Exportar",editorialTabSocial:language==="en"?"4. Promotion":"4. Promoción",editionReviewTitle:language==="en"?"Editions awaiting approval":"Ediciones pendientes de aprobación",editionReviewDescription:language==="en"?"Review the original PDFs. Approval publishes those exact files and activates the subscriber queue.":"Revisa los PDF originales. La aprobación publicará esos mismos archivos y activará la cola de suscriptores.",reloadEditionReviews:language==="en"?"Refresh reviews":"Actualizar revisiones"};
 Object.keys(labels).forEach(id=>{const el=$(id);if(el)el.textContent=labels[id];});
 document.querySelectorAll("[data-approve-review]").forEach(button=>button.textContent=language==="en"?"Approve & distribute":"Aprobar y distribuir");
 $("languageToggle").textContent=t.other;$("languageToggle").setAttribute("aria-label",language==="es"?"Cambiar idioma a English":"Switch language to Spanish");$("languageToggle").title=language==="es"?"Cambiar a English":"Switch to Spanish";
 if(document.querySelector(".paper-topline span:nth-child(2)"))document.querySelector(".paper-topline span:nth-child(2)").textContent=t.descriptor;
 if(document.querySelector(".paper-kicker"))document.querySelector(".paper-kicker").textContent=t.kicker;
 if(document.querySelector(".paper-motto"))document.querySelector(".paper-motto").textContent=t.motto;
 if(document.querySelector(".paper-sections"))document.querySelector(".paper-sections").textContent=t.sections;
 if(document.querySelector(".section-label span:first-child"))document.querySelector(".section-label span:first-child").textContent=t.otherNews;
 if(document.querySelector(".paper-footer span:nth-child(2)"))document.querySelector(".paper-footer span:nth-child(2)").textContent=t.paperFooter;
 $("editionDate").textContent=t.date+" "+new Date().toLocaleDateString(language==="en"?"en-GB":"es-ES",{day:"numeric",month:"long",year:"numeric"}).toUpperCase();
 $("campaignBtn").textContent=t.campaign;document.documentElement.lang=language;renderPrintAd();document.dispatchEvent(new CustomEvent("edition:languagechange",{detail:{language}}));
}
function render(){
 const fullArticleSection=$("fullArticle");if(fullArticleSection)fullArticleSection.hidden=true;
 const lead=articles[0];
 if(!lead){$("lead").innerHTML='<p class="empty">'+ui[language].empty+'</p>';$("storyGrid").innerHTML="";$("storyCount").textContent="0 "+ui[language].stories;return;}
 const title=language==="en"?(lead.title_en||lead.title):(lead.title_es||lead.title),summary=language==="en"?(lead.summary_en||lead.summary):(lead.summary_es||lead.summary);
 const side=articles.slice(1,4);
 $("lead").innerHTML='<div class="lead-headline"><div class="category">'+category(lead)+'</div><h1>'+esc(title)+'</h1><p class="summary">'+esc(summary)+'</p><div class="byline">'+ui[language].by+' '+esc(lead.author||"Evoford News")+' · '+esc(lead.country||"Evoford News")+'</div></div><div class="lead-content"><div class="lead-photo">'+(lead.image_url&&/^https:\/\//i.test(lead.image_url)?'<img src="'+esc(lead.image_url)+'" alt="'+esc(title)+'">':'<div class="lead-placeholder">EVOFORD NEWS</div>')+'</div><aside class="lead-sidebar"><div class="sidebar-heading">'+(language==="en"?"MORE HEADLINES":"OTROS TITULARES")+'</div>'+side.map((a,i)=>'<article class="side-story"><span class="side-number">0'+(i+1)+'</span><div><div class="category">'+category(a)+'</div><h2><a href="'+url(a)+'">'+esc(pick(a,"title","title_en"))+'</a></h2><p>'+esc(pick(a,"summary","summary_en"))+'</p></div></article>').join("")+'</aside></div>';
 const fullText=language==="en"?(lead.content_en||lead.content||""):(lead.content_es||lead.content||"");
 let normalized=String(fullText).replace(/\n/g,"\n").replace(/\r/g,"");
 if(/&lt;|&#0*60;|&#x0*3c;/i.test(normalized)){
  const decoder=document.createElement("textarea");
  decoder.innerHTML=normalized;
  normalized=decoder.value;
 }
 const hasMarkup=/<\/?[a-z][^>]*>/i.test(normalized);
 let bodyHtml="";
 if(hasMarkup){
  const parsed=new DOMParser().parseFromString(normalized,"text/html");
  const allowed=new Set(["P","H2","H3","H4","UL","OL","LI","STRONG","B","EM","I","BLOCKQUOTE","BR","A"]);
  const cleanNode=node=>{
   if(node.nodeType===Node.TEXT_NODE)return document.createTextNode(node.nodeValue||"");
   if(node.nodeType!==Node.ELEMENT_NODE)return document.createDocumentFragment();
   const tag=node.tagName;
   if(!allowed.has(tag)){
    const fragment=document.createDocumentFragment();
    Array.from(node.childNodes).forEach(child=>fragment.appendChild(cleanNode(child)));
    return fragment;
   }
   const clean=document.createElement(tag.toLowerCase());
   if(tag==="A"){
    const href=node.getAttribute("href")||"";
    if(/^https:\/\//i.test(href)){
     clean.setAttribute("href",href);
     clean.setAttribute("target","_blank");
     clean.setAttribute("rel","noopener noreferrer");
    }
   }
   Array.from(node.childNodes).forEach(child=>clean.appendChild(cleanNode(child)));
   return clean;
  };
  let paragraphCount=0;
  Array.from(parsed.body.childNodes).forEach(node=>{
   const clean=cleanNode(node);
   const nodes=clean.nodeType===Node.DOCUMENT_FRAGMENT_NODE?Array.from(clean.childNodes):[clean];
   nodes.forEach(n=>{
    if(n.nodeType===Node.ELEMENT_NODE&&n.tagName==="P"){
     paragraphCount++;
     if(paragraphCount>5)return;
    }
    bodyHtml+=n.outerHTML||esc(n.textContent);
   });
  });
 }else{
  const blocks=normalized.split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean).filter((x,i)=>!(i===0&&x===String(title).trim())).slice(0,5);
  bodyHtml=blocks.map(x=>"<p>"+esc(x).replace(/\n/g,"<br>")+"</p>").join("");
 }
 if(!bodyHtml)bodyHtml='<p class="empty">'+(language==="en"?"The full article text is not available in this language.":"El texto completo de este artículo no está disponible.")+'</p>';
 $("fullArticle").classList.add("embedded-lead-story");
 $("fullArticle").innerHTML='<div class="full-article-heading"><span>'+(language==="en"?"FULL STORY":"ARTÍCULO COMPLETO")+'</span><h2>'+esc(title)+'</h2><div class="byline">'+ui[language].by+" "+esc(lead.author||"Evoford News")+'</div></div><div class="full-article-body">'+bodyHtml+'</div>';
 const rest=articles.slice(4,13);
 $("storyGrid").innerHTML=rest.map(a=>'<article class="story">'+(a.image_url&&/^https:\/\//i.test(a.image_url)?'<img loading="lazy" src="'+esc(a.image_url)+'" alt="'+esc(pick(a,"title","title_en"))+'">':'')+'<div class="category">'+category(a)+'</div><h2><a href="'+url(a)+'">'+esc(pick(a,"title","title_en"))+'</a></h2><p>'+esc(pick(a,"summary","summary_en"))+'</p><div class="byline">'+esc(a.author||"Evoford News")+'</div></article>').join("")||'<p class="empty">'+ui[language].noMore+'</p>';
 $("storyCount").textContent=rest.length+" "+ui[language].stories;
 renderPrintAd();
}
const authClient=window.supabase.createClient(URL,KEY);
window.EvofordSupabaseClient=authClient;
let accessPanel=null;
function accessText(key){
 const copy={
  es:{title:"Acceso editorial privado",intro:"Acceso reservado al equipo autorizado de Evoford News.",email:"Correo electrónico",send:"Enviar enlace de acceso",invalid:"Introduce un correo electrónico completo y válido.",sending:"Solicitando enlace de acceso…",sent:"Si el correo está autorizado, recibirás un enlace. Comprueba tu bandeja de entrada y la carpeta de correo no deseado.",sentHelp:"Si no llega, contacta con el administrador.",checking:"Comprobando autorización…",login:"Inicia sesión con tu correo autorizado.",denied:"No se pudo verificar el acceso. Inicia sesión con el correo autorizado o contacta con el administrador.",loading:"Enviando…"},
  en:{title:"Private editorial access",intro:"Access is restricted to the Evoford News authorised team.",email:"Email address",send:"Send sign-in link",invalid:"Enter a complete, valid email address.",sending:"Requesting sign-in link…",sent:"If this email is authorised, a sign-in link will arrive. Check your inbox and spam folder.",sentHelp:"If it does not arrive, contact the administrator.",checking:"Checking authorisation…",login:"Sign in with your authorised email address.",denied:"Access could not be verified. Sign in with an authorised email or contact the administrator.",loading:"Sending…"}
 };
 return copy[language][key]||copy.es[key]||key;
}
/* Bloqueo visual global: también cubre la navegación y los paneles que se crean dinámicamente después de comprobar la sesión. */
const editionLockStyle=document.createElement("style");
editionLockStyle.id="editionPrivateLockStyle";
editionLockStyle.textContent="body.edition-private-locked .edition-workspace-nav,body.edition-private-locked .edition-stage-panel,body.edition-private-locked .edition-stage-actions{display:none!important;visibility:hidden!important;pointer-events:none!important}";
document.head.appendChild(editionLockStyle);
document.body.classList.add("edition-private-locked");
const EDITION_PRIVATE_SELECTORS=[".toolbar","#editorialSectionNav","#editorialActionBars","#editionReviewPanel","#printAdvertiserManager","#socialHub","#editionCampaignPanel","#coverPreviewPanel","#newspaper",".edition-workspace-nav",".edition-stage-panel",".edition-stage-actions"];
function setEditionPrivateVisibility(isPrivate){
 document.body.classList.toggle("edition-private-locked",Boolean(isPrivate));
 EDITION_PRIVATE_SELECTORS.forEach(selector=>{
  document.querySelectorAll(selector).forEach(element=>{
   if(isPrivate){
    if(!element.hasAttribute("data-edition-gate-state")){
     element.dataset.editionGateState=JSON.stringify({hidden:element.hidden,display:element.style.display});
    }
    element.hidden=true;
    element.style.setProperty("display","none","important");
    element.setAttribute("aria-hidden","true");
    element.inert=true;
   }else{
    const raw=element.dataset.editionGateState;
    let previous={hidden:false,display:""};
    try{if(raw)previous=JSON.parse(raw);}catch(_error){}
    element.hidden=Boolean(previous.hidden);
    if(previous.display)element.style.display=previous.display;
    else element.style.removeProperty("display");
    element.removeAttribute("aria-hidden");
    element.inert=false;
    delete element.dataset.editionGateState;
   }
  });
 });
}
function showAccessPanel(message){
 document.body.classList.remove("edition-authenticated");
 setEditionPrivateVisibility(true);
 if(!accessPanel){
  accessPanel=document.createElement("section");
  accessPanel.id="editionAccess";
  accessPanel.style.cssText="max-width:560px;margin:48px auto;padding:28px;background:#fff;border:1px solid #dbe2ea;border-radius:8px;color:#17283c;font:15px Arial,sans-serif;line-height:1.5";
  accessPanel.innerHTML='<h1 id="editionAccessTitle" style="color:#102b4e"></h1><p id="editionAccessIntro"></p><form id="editionLoginForm"><label id="editionEmailLabel" for="editionEmail"></label><input id="editionEmail" type="email" required autocomplete="email" style="display:block;width:100%;padding:12px;margin:8px 0 14px;border:1px solid #cbd5e1;border-radius:4px;box-sizing:border-box"><button id="editionLoginSubmit" type="submit" style="padding:11px 16px;background:#102b4e;color:#fff;border:0;border-radius:4px;font-weight:700"></button></form><p id="editionAccessMessage" role="status"></p>';
  document.body.insertBefore(accessPanel,document.body.firstChild);
  const loginForm=accessPanel.querySelector("#editionLoginForm");
  const emailInput=accessPanel.querySelector("#editionEmail");
  const status=accessPanel.querySelector("#editionAccessMessage");
  emailInput.addEventListener("invalid",()=>{status.textContent=accessText("invalid");});
  emailInput.addEventListener("input",()=>{status.textContent="";});
  loginForm.addEventListener("submit",async event=>{
   event.preventDefault();
   const button=loginForm.querySelector("button");
   const email=emailInput.value.trim().toLowerCase();
   if(!emailInput.validity.valid){status.textContent=accessText("invalid");emailInput.focus();return;}
   button.disabled=true;button.textContent=accessText("loading");status.textContent=accessText("sending");
   try{
    await authClient.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+"/news/edicion.html",shouldCreateUser:false}});
    status.textContent=accessText("sent");
   }catch(error){
    status.textContent=accessText("sent")+" "+accessText("sentHelp");
    console.warn("Evoford editorial sign-in request could not be completed.");
   }finally{
    button.disabled=false;button.textContent=accessText("send");
   }
  });
 }
 accessPanel.querySelector("#editionAccessTitle").textContent=accessText("title");
 accessPanel.querySelector("#editionAccessIntro").textContent=accessText("intro");
 accessPanel.querySelector("#editionEmailLabel").textContent=accessText("email");
 accessPanel.querySelector("#editionLoginSubmit").textContent=accessText("send");
 accessPanel.hidden=false;
 accessPanel.querySelector("#editionAccessMessage").textContent=message||"";
 $("backLink").hidden=true;
}
function hideAccessPanel(){
 if(accessPanel)accessPanel.hidden=true;
 setEditionPrivateVisibility(false);
 document.body.classList.add("edition-authenticated");
 $("backLink").hidden=false;
}
async function load(accessTokenOverride){
 try{
  showAccessPanel(accessText("checking"));
  const {data:{session}}=await authClient.auth.getSession();
  const accessToken=accessTokenOverride||session?.access_token;
  if(!accessToken){showAccessPanel(accessText("login"));return false;}
  const {data,error}=await authClient.functions.invoke("print-edition",{body:{action:"load"},headers:{Authorization:"Bearer "+accessToken}});
  if(error)throw error;
  if(data&&data.error)throw new Error(data.error);
  articles=data.articles||[];printAdCampaign=data.printAd||null;window.EvofordEditionArticles=articles;populateFeatureArticleOptions();document.dispatchEvent(new CustomEvent("edition:articlesloaded",{detail:{articles}}));
  hideAccessPanel();render();renderPrintAd();return true;
 }catch(error){
  showAccessPanel(accessText("denied"));
  console.error("Evoford print edition access check failed:",error);
  return false;
 }
}
authClient.auth.onAuthStateChange((event,session)=>{
 if(event==="SIGNED_IN"||event==="TOKEN_REFRESHED"||event==="SIGNED_OUT"){
  setTimeout(()=>{editionLoadPromise=load();},0);
 }
});
function syncPrintPaper(){
 const raw=$("paperSize").value==="A3"?"A3":"A4";
 const a3=document.getElementById("paperA3");
 const a4=document.getElementById("paperA4");
 if(!a3||!a4)throw new Error("No se cargaron las hojas de tamaño A3/A4.");
 a3.media=raw==="A3"?"print":"not all";
 a4.media=raw==="A4"?"print":"not all";
 document.documentElement.dataset.printSize=raw.toLowerCase();
 return raw;
}
$("paperSize").addEventListener("change",syncPrintPaper);
window.addEventListener("beforeprint",syncPrintPaper);
/* Reader and subscriber master PDF: use the same styled document generator
   as the "Imprimir / Guardar PDF" control, always in the approved A4 format. */
async function createReaderEditionPdf(targetLanguage="es"){
 const paperSelect=$("paperSize");
 const previousPaper=paperSelect?.value||"A4";
 const previousLanguage=language;
 const target=targetLanguage==="en"?"en":"es";
 try{
  language=target;
  applyLanguage();
  render();
  await Promise.resolve(window.EvofordPrintAdvertisersReady||[]);
  renderPrintAd();
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const images=Array.from(document.querySelectorAll(".newspaper img"));
  images.forEach(img=>{img.loading="eager";});
  await Promise.all(images.map(img=>img.complete&&img.naturalWidth?Promise.resolve():typeof img.decode==="function"?img.decode().catch(()=>{}):new Promise(resolve=>{img.addEventListener("load",resolve,{once:true});img.addEventListener("error",resolve,{once:true});})));
  if(document.fonts?.ready)await document.fonts.ready;
  if(paperSelect){paperSelect.value="A4";syncPrintPaper();}
  if(!window.EvoPrintController?.createDocument)throw new Error("El módulo de maquetación PDF no se ha inicializado. Recarga la página; si persiste, comprueba que edition-print-v14.js se haya cargado correctamente.");
  return await window.EvoPrintController.createDocument();
 }finally{
  language=previousLanguage;
  applyLanguage();
  render();
  if(paperSelect){paperSelect.value=previousPaper;syncPrintPaper();}
 }
}
window.EvofordOpenPrintPreview=async function(){
 const previewWindow=window.open("about:blank","_blank");
 if(!previewWindow)throw new Error("El navegador ha bloqueado la ventana de vista previa. Permite las ventanas emergentes para evoford.com.");
 try{
  const doc=await createReaderEditionPdf(language);
  if(!doc)throw new Error("No se pudo generar el PDF de vista previa.");
  const blob=doc.output("blob");
  if(!blob||blob.type!=="application/pdf"||!blob.size)throw new Error("El generador no produjo un PDF válido.");
  const url=window.URL.createObjectURL(blob);
  previewWindow.location.replace(url);
  return true;
 }catch(error){previewWindow.close();throw error;}
};
async function createCoverImageBlob(pdfBlob){
 if(!window.pdfjsLib?.getDocument)throw new Error("No está disponible el lector PDF para crear la miniatura.");
 const pdfjs=window.pdfjsLib;
 if(pdfjs.GlobalWorkerOptions)pdfjs.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
 const pdf=await pdfjs.getDocument({data:await pdfBlob.arrayBuffer()}).promise;
 try{
  const page=await pdf.getPage(1),base=page.getViewport({scale:1}),scale=Math.min(2,1200/base.width),viewport=page.getViewport({scale});
  const canvas=document.createElement("canvas");canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
  const context=canvas.getContext("2d",{alpha:false});if(!context)throw new Error("No se pudo preparar la imagen de portada.");
  context.fillStyle="#fff";context.fillRect(0,0,canvas.width,canvas.height);
  await page.render({canvasContext:context,viewport}).promise;
  const image=await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("No se pudo convertir la portada a JPEG.")),"image/jpeg",0.9));
  if(!image||image.size<1000)throw new Error("La miniatura generada no es válida.");
  canvas.width=1;canvas.height=1;return image;
 }finally{await pdf.destroy();}
}
async function publishEdition(distributionMode){
 distributionMode=distributionMode==="review"?"review":"deploy";
 const button=$("publishEditionBtn");
 if(!button){throw new Error("No se encontró el control de publicación. Recarga el espacio editorial.");}
 if(!window.EvoPrintController||!window.EvoPrintController.createDocument){alert(language==="en"?"The PDF generator is unavailable. Refresh the page.":"No está disponible el generador PDF. Actualiza la página.");return false;}
 await editionLoadPromise;
 if(!articles.length||$("lead").querySelector(".loading")){alert(language==="en"?"Load the edition before publishing.":"Carga la edición antes de publicarla.");return false;}
 const title=String($("editionTitleInput")?.value||"").trim();
 if(!title){alert(language==="en"?"Enter an edition title first.":"Escribe primero el título de la edición.");$("editionTitleInput")?.focus();return false;}
 await Promise.resolve(window.EvofordPrintAdvertisersReady||[]);
 const issueNumber=new Date().toISOString().replace(/\D/g,"").slice(0,17);
 const description=String($("editionDescriptionInput")?.value||"").trim();
 const editionType=$("editionTypeInput")?.value==="special"?"special":"weekly";
 const directoryListingIds=(Array.isArray(window.EvofordPrintAdvertisers)?window.EvofordPrintAdvertisers:[]).slice(0,3).map(item=>item?String(item.id):"");
 const adCampaignId=window.EvofordSelectedPrintAd?.id?String(window.EvofordSelectedPrintAd.id):null;
 const safeIssue=issueNumber.trim().toLowerCase().replace(/[^a-z0-9-]+/g,"-").replace(/^-|-$/g,"").slice(0,30);
 if(!safeIssue){alert("El número de edición no es válido.");return false;}
 const slugBase=title.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,65);
 const slug=slugBase?slugBase+"-"+safeIssue:"issue-"+safeIssue;
 const {data:{session}}=await authClient.auth.getSession();
 if(!session){alert(language==="en"?"Your session has expired. Sign in again.":"Tu sesión ha caducado. Inicia sesión de nuevo.");return;}
 const old=button.textContent;button.disabled=true;button.textContent=distributionMode==="review"?"Preparando revisión…":"Desplegando edición…";
 const uploadedPaths=[];
 try{
  // Produce dos PDFs desde el mismo motor editorial: español e inglés.
  const stamp=Date.now();
  const pdfPaths={};
  let coverImagePath="";
  for(const targetLanguage of ["es","en"]){
   button.textContent=targetLanguage==="en"?"Generating English PDF…":"Generando PDF en español…";
   const doc=await createReaderEditionPdf(targetLanguage);
   if(!doc)throw new Error("No se pudo generar el PDF "+targetLanguage.toUpperCase()+".");
   const blob=doc.output("blob");
   if(targetLanguage==="es"){
    button.textContent="Generando miniatura de portada…";
    const coverBlob=await createCoverImageBlob(blob);
    coverImagePath="covers/"+slug+"-"+stamp+".jpg";
    const coverUpload=await authClient.storage.from("print-covers").upload(coverImagePath,coverBlob,{contentType:"image/jpeg",upsert:false});
    if(coverUpload.error)throw coverUpload.error;
    uploadedPaths.push(coverImagePath);
   }
   if(!blob||blob.type!=="application/pdf"||!blob.size)throw new Error("El PDF "+targetLanguage.toUpperCase()+" está vacío o no es válido.");
   if(blob.size>25*1024*1024)throw new Error("El PDF "+targetLanguage.toUpperCase()+" supera el límite de 25 MB.");
   const path="published/"+slug+"-"+targetLanguage+"-"+stamp+".pdf";
   const upload=await authClient.storage.from("weekly-editions").upload(path,blob,{contentType:"application/pdf",upsert:false});
   if(upload.error)throw upload.error;
   uploadedPaths.push(path);pdfPaths[targetLanguage]=path;
  }
  const uploadedPath=pdfPaths.es;
  button.textContent=distributionMode==="review"?"Guardando para revisión…":"Activando distribución…";
  const result=await authClient.functions.invoke("print-edition",{body:{action:"publish_edition",distribution_mode:distributionMode,title:title.trim(),issue_number:issueNumber.trim(),slug,description,edition_type:editionType,pdf_path:uploadedPath,pdf_path_en:pdfPaths.en,cover_image_path:coverImagePath,directory_listing_ids:directoryListingIds,ad_campaign_id:adCampaignId},headers:{Authorization:"Bearer "+session.access_token}});
  if(result.error)throw result.error;
  if(result.data&&result.data.error)throw new Error(result.data.error);
  const queued=result.data?.distribution?.queued;
  const warning=result.data?.distribution?.warning;
  const publishedMessage=distributionMode==="review"?"La edición se ha guardado como borrador privado para revisión. No se ha enviado ningún correo.":"La edición está publicada y la distribución se ha activado. "+(Number.isInteger(queued)?queued+" suscriptor(es) en cola.":"");
  if(distributionMode==="deploy"&&typeof window.EvofordClearDirectoryDraft==="function")window.EvofordClearDirectoryDraft();
  const readerUrl=window.location.origin+"/news/ediciones.html";
  if(distributionMode==="review"){const previewEs=result.data?.distribution?.preview_pdf_url_es;const previewEn=result.data?.distribution?.preview_pdf_url_en;if(previewEs)window.open(previewEs,"_blank","noopener");if(previewEn)window.open(previewEn,"_blank","noopener");alert(publishedMessage+(previewEs&&previewEn?"\nSe han abierto los PDF en español e inglés. Los enlaces caducan en una hora.":"\nNo se pudieron abrir las dos versiones PDF."));}
  else alert(publishedMessage+"\n"+readerUrl+(warning?"\n"+warning:""));
  if(distributionMode==="review")await loadEditionReviews();
  return true;
 }catch(error){
  if(uploadedPaths.length){try{await authClient.storage.from("weekly-editions").remove(uploadedPaths);}catch(cleanupError){console.warn("PDF cleanup failed.");}}
  console.error("Evoford edition publication failed:",error);
  alert(error.message|| (language==="en"?"Could not publish the edition.":"No se pudo publicar la edición."));
  return false;
 }finally{button.disabled=false;button.textContent=old;}
}
window.EvofordPublishEdition=publishEdition;

async function loadEditionReviews(){
 const root=$("editionReviewList");if(!root)return;
 root.innerHTML=language==="en"?"<p>Loading pending editions…</p>":"<p>Cargando ediciones pendientes…</p>";
 try{
  const {data:{session}}=await authClient.auth.getSession();
  if(!session)throw new Error(language==="en"?"Sign in as an administrator.":"Inicia sesión como administrador.");
  const result=await authClient.functions.invoke("print-edition",{body:{action:"list_review_editions"},headers:{Authorization:"Bearer "+session.access_token}});
  if(result.error)throw result.error;if(result.data?.error)throw new Error(result.data.error);
  const rows=result.data?.editions||[];
  if(!rows.length){root.innerHTML=language==="en"?"<p>There are no editions awaiting approval.</p>":"<p>No hay ediciones pendientes de aprobación.</p>";return;}
  root.innerHTML=rows.map(row=>{
   const safe=(v)=>String(v||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
   return '<article data-review-id="'+safe(row.id)+'" style="border:1px solid #dce2e8;border-radius:9px;padding:13px;display:grid;gap:9px"><strong>'+safe(row.title)+' · Nº '+safe(row.issue_number)+'</strong><div style="display:flex;gap:9px;flex-wrap:wrap">'+(row.preview_pdf_url_es?'<a href="'+safe(row.preview_pdf_url_es)+'" target="_blank" rel="noopener">'+(language==="en"?"Review Spanish PDF":"Revisar PDF español")+'</a>':'<span>'+(language==="en"?"Spanish PDF unavailable":"PDF español no disponible")+'</span>')+(row.preview_pdf_url_en?'<a href="'+safe(row.preview_pdf_url_en)+'" target="_blank" rel="noopener">'+(language==="en"?"Review English PDF":"Revisar PDF inglés")+'</a>':'')+'</div><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" data-approve-review="'+safe(row.id)+'" style="justify-self:start;padding:10px 14px;border:0;border-radius:7px;background:#102b4e;color:#fff;font-weight:800">'+(language==="en"?"Approve & distribute":"Aprobar y distribuir")+'</button><button type="button" data-delete-review="'+safe(row.id)+'" style="padding:10px 14px;border:1px solid #c53030;border-radius:7px;background:#fff;color:#a9232d;font-weight:800">'+(language==="en"?"Delete edition":"Eliminar edición")+'</button></div></article>';
  }).join("");
 }catch(error){root.innerHTML='<p style="color:#a9232d">'+String(error.message||(language==="en"?"Could not load reviews.":"No se pudieron cargar las revisiones."))+'</p>';}
}
async function deleteReviewedEdition(id,button){
 if(!id||!confirm(language==="en"?"Permanently delete this pending edition and its PDF files?":"¿Eliminar definitivamente esta edición pendiente y sus archivos PDF?"))return;
 button.disabled=true;button.textContent=language==="en"?"Deleting…":"Eliminando…";
 try{
  const {data:{session}}=await authClient.auth.getSession();if(!session)throw new Error(language==="en"?"Please sign in again.":"Inicia sesión de nuevo.");
  const result=await authClient.functions.invoke("print-edition",{body:{action:"delete_review_edition",edition_id:id},headers:{Authorization:"Bearer "+session.access_token}});
  if(result.error)throw result.error;if(result.data?.error)throw new Error(result.data.error);
  await loadEditionReviews();
 }catch(error){alert(error.message||(language==="en"?"Could not delete the edition.":"No se pudo eliminar la edición."));button.disabled=false;button.textContent=language==="en"?"Delete edition":"Eliminar edición";}
}
async function approveReviewedEdition(id,button){
 if(!id||!confirm(language==="en"?"Approve this edition and activate subscriber delivery? The exact PDFs you reviewed will be published.":"¿Aprobar esta edición y activar el envío a los suscriptores? Se publicarán los mismos PDF que has revisado."))return;
 button.disabled=true;button.textContent=language==="en"?"Approving…":"Aprobando…";
 try{
  const {data:{session}}=await authClient.auth.getSession();if(!session)throw new Error(language==="en"?"Please sign in again.":"Inicia sesión de nuevo.");
  const result=await authClient.functions.invoke("print-edition",{body:{action:"approve_review_edition",edition_id:id},headers:{Authorization:"Bearer "+session.access_token}});
  if(result.error)throw result.error;if(result.data?.error)throw new Error(result.data.error);
  const queued=result.data?.distribution?.queued??0;
  alert((language==="en"?"Edition approved. ":"Edición aprobada. ")+(language==="en"?"Prepared ":"Se han preparado ")+queued+(language==="en"?" deliveries. The reviewed PDFs are now published.":" envíos. Los PDF revisados son los publicados.")+(result.data?.distribution?.warning?"\n"+result.data.distribution.warning:""));
  await loadEditionReviews();
 }catch(error){alert(error.message||(language==="en"?"Could not approve the edition.":"No se pudo aprobar la edición."));button.disabled=false;button.textContent=language==="en"?"Approve & distribute":"Aprobar y distribuir";}
}
document.addEventListener("click",event=>{
 const del=event.target.closest("[data-delete-review]");if(del){deleteReviewedEdition(del.getAttribute("data-delete-review"),del);return;}
 const button=event.target.closest("[data-approve-review]");if(button)approveReviewedEdition(button.getAttribute("data-approve-review"),button);
});
$("reloadEditionReviews")?.addEventListener("click",loadEditionReviews);


loadEditionReviews();

 $("publishEditionBtn").addEventListener("click",()=>publishEdition("review"));
 $("prepareSaveDraftBtn")?.addEventListener("click",()=>publishEdition("review"));
async function printEdition(){
 const button=$("printBtn");if(!button)return;
 button.disabled=true;
 try{
  await editionLoadPromise;
  if($("lead").querySelector(".loading"))throw new Error("La edición todavía se está cargando. Inténtalo de nuevo en unos segundos.");
  const doc=await createReaderEditionPdf(language);
  if(!doc)throw new Error("No se pudo generar el PDF editorial.");
  const blob=doc.output("blob");
  if(!blob||blob.type!=="application/pdf"||!blob.size)throw new Error("El generador no devolvió un PDF A4 válido.");
  if(blob.size>30*1024*1024)throw new Error("El PDF supera el límite de 30 MB.");
  const lang=language==="en"?"EN":"ES";
  const filename="Evoford-News-A4-"+lang+"-"+new Date().toISOString().slice(0,10)+".pdf";
  doc.save(filename);
  alert(language==="en"
   ?"PDF downloaded. The published edition and subscriber delivery have not been changed."
   :"PDF descargado. No se ha modificado la edición publicada ni la distribución a suscriptores.");
 }catch(error){alert(error.message||(language==="en"?"Could not prepare the edition PDF.":"No se pudo preparar el PDF de la edición."));}
 finally{button.disabled=false;}
}
$("printBtn").addEventListener("click",printEdition);
$("languageToggle").addEventListener("click",()=>{language=language==="es"?"en":"es";try{localStorage.setItem("evoford-news-language",language)}catch(e){}applyLanguage();render();loadEditionReviews();if(accessPanel&&!accessPanel.hidden)showAccessPanel(accessPanel.querySelector("#editionAccessMessage").textContent);});
$("refreshBtn").addEventListener("click",()=>{window.EvofordReloadEdition();});
window.EvofordReloadEdition=async function(){
 $("lead").innerHTML='<p class="loading">'+(language==="en"?"Refreshing edition…":"Actualizando edición…")+'</p>';
 editionLoadPromise=load();
 return await editionLoadPromise;
};
window.EvofordSetEditionLanguage=function(targetLanguage){
 const next=targetLanguage==="en"?"en":"es";
 language=next;
 applyLanguage();
 render();
 return language;
};
window.EvofordCreateReviewPdf=async function(accessToken){
 if(accessToken)editionLoadPromise=load(accessToken);
 await editionLoadPromise;
 if(!articles.length||$("lead").querySelector(".loading"))throw new Error("La edición todavía no está cargada. Pulsa «Actualizar edición» e inténtalo de nuevo.");
 const missing=articles.filter(article=>{
  const original=String(article.language||"es").toLowerCase().startsWith(language);
  return language==="en"
   ? (original?!(article.title&&article.content):!(article.title_en&&article.content_en))
   : (original?!(article.title&&article.content):!(article.title_es&&article.content_es));
 });
 if(missing.length)throw new Error(language==="en"
  ?"No se puede generar un PDF íntegramente en inglés: "+missing.length+" artículo(s) publicado(s) todavía no tienen titular y texto completos en inglés. Completa las traducciones o retira esos artículos de la edición."
  :"No se puede generar un PDF íntegramente en español: "+missing.length+" artículo(s) publicado(s) todavía no tienen titular y texto completos en español. Completa las traducciones o retira esos artículos de la edición.");
 await Promise.resolve(window.EvofordPrintAdvertisersReady||[]);
 if(!window.EvoPrintController?.createDocument)throw new Error("No está disponible el generador de «Imprimir / Guardar PDF».");
 const paperSelect=$("paperSize");
 const previousPaper=paperSelect?.value||"A4";
 try{
  if(paperSelect){paperSelect.value="A4";syncPrintPaper();}
  const doc=await window.EvoPrintController.createDocument();
  if(!doc)throw new Error("No se pudo generar el PDF editorial.");
  const lang=language==="en"?"EN":"ES";
  const filename="Evoford-News-A4-"+lang+"-"+new Date().toISOString().slice(0,10)+".pdf";
  const blob=doc.output("blob");
  if(!blob||blob.type!=="application/pdf"||!blob.size)throw new Error("El generador no devolvió un PDF A4 válido.");
  return {blob,filename,title:String($("editionTitleInput")?.value||"Evoford News"),format:"A4"};
 }finally{
  if(paperSelect){paperSelect.value=previousPaper;syncPrintPaper();}
 }
};
syncPrintPaper();
applyLanguage();editionLoadPromise=load();
})();