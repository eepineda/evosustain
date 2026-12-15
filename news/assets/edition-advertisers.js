(function(){
"use strict";
const URL="https://poywsdigujbarvnzbfnz.supabase.co";
const KEY="sb_publishable_1t7gv1Y9-6HHwMqW5E343A_51GH_L7f";
const ADMINS=["eepinedacarrasco@gmail.com","speepineda@gmail.com"];
const SLOT_KEYS=["advertising","businesses","institutions"];
const SLOT_LABELS=["Ficha destacada 1","Ficha destacada 2","Ficha destacada 3"];
const root=document.getElementById("printAdvertiserManager");
const choices=document.getElementById("printAdvertiserChoices");
const status=document.getElementById("printAdvertiserStatus");
const $=id=>document.getElementById(id);
const escape=value=>String(value||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let client=null,listings=[],sessionUser=null;
const DRAFT_KEY="evoford-edition-directory-selection-v1";
const AD_DRAFT_KEY="evoford-edition-print-ad-v1";
function readDraft(){
 try{const value=JSON.parse(localStorage.getItem(DRAFT_KEY)||"[]");return Array.isArray(value)?value.slice(0,3).map(String):["","",""];}
 catch(_){return ["","",""];}
}
let selectedIds=readDraft(),adCampaigns=[],selectedAdId="";
try{selectedAdId=localStorage.getItem(AD_DRAFT_KEY)||"";}catch(_){}
function setPdfSelection(){
 window.EvofordPrintAdvertisers=SLOT_KEYS.map((key,index)=>listings.find(item=>String(item.id)===String(selectedIds[index]))||null);
 window.EvofordSelectedPrintAd=adCampaigns.find(item=>String(item.id)===String(selectedAdId))||null;
 window.EvofordAdSelectionLoaded=true;
 if(typeof window.EvofordRefreshPrintAd==="function")window.EvofordRefreshPrintAd();
}
function clearDraft(){
 selectedIds=["","",""];selectedAdId="";
 try{localStorage.removeItem(DRAFT_KEY);localStorage.removeItem(AD_DRAFT_KEY);}catch(_){}
 setPdfSelection();
 if(choices&&listings.length)render();
 status.textContent="Borrador de directorio limpio. Puedes preparar la próxima edición.";
}
window.EvofordClearDirectoryDraft=clearDraft;
function saveSelection(ids){
 selectedIds=ids.slice(0,3);
 try{localStorage.setItem(DRAFT_KEY,JSON.stringify(selectedIds));}
 catch(_){throw new Error("No se pudo guardar el borrador en este navegador.");}
 setPdfSelection();
 status.textContent="Selección guardada en este navegador. Quedará vinculada a la edición al guardar el borrador para revisión.";
}
function render(){
 const current=selectedIds.slice();
 choices.innerHTML=`
 <div class="ad-manager-filters">
  <label class="ad-search"><span>Buscar negocio o institución</span><input id="printAdvertiserSearch" type="search" placeholder="Nombre, actividad, servicio o ciudad…" autocomplete="off"></label>
  <div class="ad-filter-grid">
   <label>Categoría<select id="printAdvertiserCategory"><option value="">Todas las categorías</option></select></label>
   <label>Ciudad o zona<select id="printAdvertiserCity"><option value="">Todas las ciudades</option></select></label>
   <label>Tipo de entidad<select id="printAdvertiserType"><option value="">Todos los tipos</option></select></label>
  </div>
  <div class="ad-filter-meta"><small id="printAdvertiserCount"></small><button type="button" id="printAdvertiserClearFilters">Limpiar filtros</button></div>
  <p class="ad-manager-help">Selecciona hasta tres negocios o instituciones para esta edición. Esta selección es un borrador independiente: no modifica ediciones ya publicadas.</p>
  <label class="ad-search"><span>Anuncio comercial para esta edición</span><select id="printEditionAdSelect"><option value="">Sin anuncio seleccionado</option>${adCampaigns.map(ad=>'<option value="'+escape(ad.id)+'" '+(String(ad.id)===String(selectedAdId)?'selected':'')+'>'+escape((ad.campaign_title||'Campaña publicitaria')+(ad.placement==="sidebar"?" · lateral web, seleccionable para impresión":""))+'</option>').join('')}</select></label>${adCampaigns.length?'':'<p class="ad-manager-help">No hay campañas de impresión activas en este momento. Activa o crea una campaña con ubicación «Impresión» desde Publicidad para que aparezca aquí.</p>'}
 </div>
 <div class="ad-results-heading"><h3>Asignar fichas destacadas</h3><span>Una lista por espacio</span></div>
 <p class="ad-manager-help">Selecciona una entidad del directorio para cada espacio destacado. No se generan tarjetas individuales y puedes dejar cualquier espacio vacío.</p>
 <div class="ad-slot-grid ad-slot-select-grid" id="printAdvertiserSlots"></div>
 <div class="ad-results-heading"><h3>Directorio completo</h3><span id="printAdvertiserResultsLabel">Fichas publicadas</span></div>
 <div class="ad-results-grid" id="printAdvertiserResults" aria-live="polite"></div>
 <div id="printAdvertiserSelected" class="ad-selected-summary"></div>`;
 const search=$("printAdvertiserSearch"),category=$("printAdvertiserCategory"),city=$("printAdvertiserCity"),type=$("printAdvertiserType"),slots=$("printAdvertiserSlots"),summary=$("printAdvertiserSelected"),count=$("printAdvertiserCount"),adSelect=$("printEditionAdSelect");
 const results=$("printAdvertiserResults"),resultsLabel=$("printAdvertiserResultsLabel");
 const norm=value=>String(value||"").normalize("NFD").replace(/\p{Diacritic}/gu,"").toLocaleLowerCase("es").trim();
 const values=key=>Array.from(new Set(listings.map(item=>String(item[key]||"").trim()).filter(Boolean))).sort((a,b)=>a.localeCompare(b,"es"));
 function fill(control,items,label){control.innerHTML='<option value="">'+label+'</option>'+items.map(value=>'<option value="'+escape(value)+'">'+escape(value)+'</option>').join("");}
 const directoryCategories=["Asociaciones","Instituciones dominicanas","Embajadas y consulados","Educación y formación","Vivienda y apoyo público","Vivienda e hipotecas","Banca y finanzas","Asesoría legal y migratoria","Salud y bienestar","Empleo y formación","Negocios dominicanos","Servicios profesionales","Comunidad y eventos"];\n fill(category,directoryCategories,"Todas las categorías");fill(city,values("city"),"Todas las ciudades");fill(type,values("listing_type"),"Todos los tipos");
 function filtered(){
  const q=norm(search.value);
  return listings.filter(item=>{
   const haystack=norm([item.name,item.category,item.city,item.address,item.postcode,item.phone,item.description,item.listing_type].join(" "));
   return (!q||haystack.includes(q))&&(!category.value||norm(item.category)===norm(category.value))&&(!city.value||norm(item.city)===norm(city.value))&&(!type.value||norm(item.listing_type)===norm(type.value));
  });
 }
 function draw(){
  const matches=filtered();
  count.textContent=matches.length+" de "+listings.length+" fichas publicadas";
  const options=matches.map(item=>'<option value="'+escape(item.id)+'">'+escape(item.name)+' · '+escape([item.city,item.category].filter(Boolean).join(" · "))+'</option>').join("");
  slots.innerHTML=SLOT_LABELS.map((label,index)=>{
   const item=listings.find(row=>String(row.id)===String(current[index]));
   return '<label class="ad-slot-select"><span>0'+(index+1)+' · '+escape(label)+'</span><select data-slot-index="'+index+'"><option value="">Sin asignar</option>'+options+'</select><small>'+(item?escape([item.name,item.city].filter(Boolean).join(" · ")):"Elige una entidad publicada")+'</small></label>';
  }).join("");
  slots.querySelectorAll("select[data-slot-index]").forEach(control=>{
   control.value=current[Number(control.dataset.slotIndex)]||"";
   control.addEventListener("change",()=>{
    const index=Number(control.dataset.slotIndex),id=control.value,next=current.slice();
    if(id){
     const duplicate=next.findIndex((value,i)=>String(value)===String(id)&&i!==index);
     if(duplicate>=0)next[duplicate]="";
    }
    next[index]=id;
    try{
     status.textContent="Guardando borrador…";
     saveSelection(next);
     current.splice(0,3,...next);
     draw();
    }catch(error){status.textContent="No se pudo guardar: "+(error.message||"error");draw();}
   });
  });
  if(results){
   resultsLabel.textContent=matches.length+" fichas visibles de "+listings.length+" publicadas";
   results.innerHTML=matches.length?matches.map(item=>{
    const selectedIndex=current.findIndex(id=>String(id)===String(item.id));
    const detail=[item.category,item.city,item.listing_type].filter(Boolean).join(" · ");
    const contact=[item.address,item.postcode,item.phone,item.email].filter(Boolean).join(" · ");
    return '<article class="ad-listing-card"><div class="ad-listing-top"><span class="ad-listing-type">'+escape(item.listing_type||"Entidad")+'</span><span class="ad-listing-type">'+(selectedIndex>=0?"Seleccionada · Ficha "+(selectedIndex+1):"Ficha publicada")+'</span></div><h4>'+escape(item.name)+'</h4>'+(detail?'<p class="ad-listing-location">'+escape(detail)+'</p>':"")+(item.description?'<p class="ad-listing-description">'+escape(item.description)+'</p>':"")+(contact?'<p class="ad-listing-description">'+escape(contact)+'</p>':"")+'<label class="ad-assign-label">Asignar a espacio destacado<select data-listing-id="'+escape(item.id)+'"><option value="">No destacar</option><option value="0" '+(selectedIndex===0?"selected":"")+'>Ficha destacada 1</option><option value="1" '+(selectedIndex===1?"selected":"")+'>Ficha destacada 2</option><option value="2" '+(selectedIndex===2?"selected":"")+'>Ficha destacada 3</option></select></label></article>';
   }).join(""):'<div class="ad-empty-results">No hay fichas que coincidan con estos filtros. Prueba otra categoría, ciudad o búsqueda.</div>';
   results.querySelectorAll("select[data-listing-id]").forEach(control=>control.addEventListener("change",()=>{
    const id=control.dataset.listingId,next=current.slice(),target=control.value;
    if(target===""){const oldIndex=next.findIndex(value=>String(value)===String(id));if(oldIndex>=0)next[oldIndex]="";}
    else{const index=Number(target);if(!Number.isInteger(index)||index<0||index>2)return;const duplicate=next.findIndex((value,i)=>String(value)===String(id)&&i!==index);if(duplicate>=0)next[duplicate]="";next[index]=id;}
    try{status.textContent="Guardando borrador…";saveSelection(next);current.splice(0,3,...next);draw();}
    catch(error){status.textContent="No se pudo guardar: "+(error.message||"error");draw();}
   }));
  }
  const chosen=current.map((id,index)=>({id,index,item:listings.find(row=>String(row.id)===String(id))})).filter(x=>x.item);
  const chosenAd=adCampaigns.find(item=>String(item.id)===String(selectedAdId));
  summary.innerHTML=(chosen.length?'<strong>Directorio de esta edición</strong><p>'+chosen.map(x=>escape(SLOT_LABELS[x.index])+': '+escape(x.item.name)).join(' · ')+'</p>':'<strong>Sin entidades seleccionadas</strong><p>La página del directorio conservará sus espacios disponibles.</p>')+
   (chosenAd?'<p><strong>Anuncio:</strong> '+escape(chosenAd.campaign_title||'Campaña publicitaria')+'</p>':'<p><strong>Anuncio:</strong> No se incluirá una campaña comercial.</p>');
 }
 adSelect.addEventListener("change",()=>{
  selectedAdId=adSelect.value;
  try{if(selectedAdId)localStorage.setItem(AD_DRAFT_KEY,selectedAdId);else localStorage.removeItem(AD_DRAFT_KEY);}catch(_){}
  setPdfSelection();
  if(typeof window.EvofordRefreshPrintAd==="function")window.EvofordRefreshPrintAd();
  status.textContent=selectedAdId?"Anuncio seleccionado para el borrador de esta edición.":"No se incluirá un anuncio comercial en esta edición.";
 });
 [search,category,city,type].forEach(control=>control.addEventListener(control===search?"input":"change",draw));
 $("printAdvertiserClearFilters").addEventListener("click",()=>{search.value="";category.value="";city.value="";type.value="";draw();});
 draw();
}
async function loadListings(){
 status.textContent="Consultando negocios e instituciones publicados…";
 const [listingResult,adResult]=await Promise.all([
  client.from("directory_listings").select("id,name,category,city,address,postcode,phone,email,website,description,listing_type,status").eq("status","published").order("name",{ascending:true}).limit(250),
  client.from("published_ad_campaigns").select("id,campaign_title,placement,creative_url,target_url").in("placement",["print","sidebar"])
 ]);
 if(listingResult.error)throw listingResult.error;
 listings=listingResult.data||[];
 adCampaigns=(adResult.data||[]).filter(item=>/^https:\/\//i.test(item.creative_url||""));
 selectedIds=readDraft();
 setPdfSelection();
 render();
 status.textContent=(listings.length?listings.length+" fichas publicadas disponibles.":"No hay fichas publicadas disponibles. Comprueba que los negocios estén publicados en el Directorio.");
}
async function authorize(){
 const result=await client.auth.getSession();
 sessionUser=result.data&&result.data.session&&result.data.session.user||null;
 const email=sessionUser&&sessionUser.email;
 return !!(email&&ADMINS.includes(email.toLowerCase()));
}
async function init(){
 if(!root)return;
 const toggles=[$("printAdvertiserToggle"),$("printAdvertiserToggleMain")].filter(Boolean);
 if(!toggles.length)return;
 toggles.forEach(toggle=>{toggle.hidden=false;toggle.style.display="";toggle.removeAttribute("hidden");});
 try{
  if(window.supabase&&typeof window.supabase.createClient==="function")client=window.supabase.createClient(URL,KEY);
  if(!client)throw new Error("No se pudo iniciar la conexión con Supabase.");
  toggles.forEach(toggle=>toggle.addEventListener("click",async()=>{
   const open=root.style.display!=="block";
   if(!open){root.hidden=true;root.style.display="none";toggles.forEach(item=>item.setAttribute("aria-expanded","false"));return;}
   root.hidden=false;root.style.display="block";toggles.forEach(item=>item.setAttribute("aria-expanded","true"));
   try{
    if(!await authorize()){
     status.textContent="Inicia sesión con un correo editorial autorizado para preparar la selección.";
     return;
    }
    await loadListings();
    status.textContent=listings.length+" fichas disponibles. La selección pertenece al borrador actual y no altera ediciones anteriores.";
   }catch(error){status.textContent="No se pudo consultar el directorio: "+(error.message||"error");}
  }));
  $("reloadPrintAdvertisers").addEventListener("click",async()=>{
   try{if(!await authorize())throw new Error("Acceso restringido.");await loadListings();}
   catch(error){status.textContent="No se pudo actualizar: "+(error.message||"error");}
  });
  window.EvofordPrintAdvertisersReady=(async()=>{
   if(await authorize()){await loadListings();}
   else{window.EvofordPrintAdvertisers=[];}
   return window.EvofordPrintAdvertisers||[];
  })().catch(error=>{console.warn("Evoford advertiser selection:",error);window.EvofordPrintAdvertisers=[];return [];});
  status.textContent="Pulsa «Preparar edición» para elegir las entidades que aparecerán en el próximo PDF.";
 }catch(error){
  window.EvofordPrintAdvertisersReady=Promise.resolve([]);
  status.textContent="No se pudo iniciar la selección comercial: "+(error.message||"error");
 }
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();