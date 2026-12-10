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
let client=null,listings=[],editionId=null,sessionUser=null,selectedIds=["","",""];
function setPdfSelection(){
 window.EvofordPrintAdvertisers=SLOT_KEYS.map((key,index)=>listings.find(item=>String(item.id)===String(selectedIds[index]))||null);
}
async function loadCurrentEdition(){
 const result=await client.from("published_editions").select("id,issue_number,title").eq("status","published").order("published_at",{ascending:false}).limit(1).maybeSingle();
 if(result.error)throw result.error;
 if(!result.data)throw new Error("No hay una edición publicada para asociar los espacios comerciales.");
 editionId=result.data.id;
 return result.data;
}
async function loadSavedSelection(){
 const result=await client.from("print_edition_advertiser_slots").select("slot_key,listing_id").eq("edition_id",editionId);
 if(result.error)throw result.error;
 selectedIds=["","",""];
 (result.data||[]).forEach(row=>{const index=SLOT_KEYS.indexOf(row.slot_key);if(index>=0)selectedIds[index]=String(row.listing_id);});
 setPdfSelection();
}
async function saveSelection(ids){
 if(!editionId||!sessionUser)throw new Error("No se ha identificado la edición o la sesión editorial.");
 for(let index=0;index<SLOT_KEYS.length;index++){
  const slot=SLOT_KEYS[index],listingId=ids[index]||"";
  if(listingId){
   const result=await client.from("print_edition_advertiser_slots").upsert({
    edition_id:editionId,slot_key:slot,listing_id:listingId,selected_by:sessionUser.id,updated_at:new Date().toISOString()
   },{onConflict:"edition_id,slot_key"});
   if(result.error)throw result.error;
  }else{
   const result=await client.from("print_edition_advertiser_slots").delete().eq("edition_id",editionId).eq("slot_key",slot);
   if(result.error)throw result.error;
  }
 }
 selectedIds=ids.slice(0,3);
 setPdfSelection();
 status.textContent="Selección guardada en Supabase para la edición "+editionId+". El PDF utilizará estos espacios.";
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
  <p class="ad-manager-help">Elige hasta tres fichas publicadas para destacar en esta edición. La categoría de cada entidad se conserva según su registro en el directorio; no depende del espacio asignado.</p>
 </div>
 <div class="ad-slot-grid" id="printAdvertiserSlots"></div>
 <div class="ad-results-heading"><h3>Directorio disponible</h3><span>Resultados filtrados</span></div>
 <div class="ad-results-grid" id="printAdvertiserResults"></div>
 <div id="printAdvertiserSelected" class="ad-selected-summary"></div>`;
 const search=$("printAdvertiserSearch"),category=$("printAdvertiserCategory"),city=$("printAdvertiserCity"),type=$("printAdvertiserType"),slots=$("printAdvertiserSlots"),results=$("printAdvertiserResults"),summary=$("printAdvertiserSelected"),count=$("printAdvertiserCount");
 const norm=value=>String(value||"").normalize("NFD").replace(/\p{Diacritic}/gu,"").toLocaleLowerCase("es").trim();
 const values=key=>Array.from(new Set(listings.map(item=>String(item[key]||"").trim()).filter(Boolean))).sort((a,b)=>a.localeCompare(b,"es"));
 function fill(control,items,label){control.innerHTML='<option value="">'+label+'</option>'+items.map(value=>'<option value="'+escape(value)+'">'+escape(value)+'</option>').join("");}
 fill(category,values("category"),"Todas las categorías");fill(city,values("city"),"Todas las ciudades");fill(type,values("listing_type"),"Todos los tipos");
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
  slots.innerHTML=SLOT_LABELS.map((label,index)=>{
   const item=listings.find(row=>String(row.id)===String(current[index]));
   return '<article class="ad-slot-card"><span class="ad-slot-number">0'+(index+1)+'</span><div><small>'+escape(label)+'</small><strong>'+escape(item?item.name:"Espacio disponible")+'</strong><p>'+(item?escape([item.category,item.city].filter(Boolean).join(" · ")):"Selecciona un anunciante del directorio")+'</p></div></article>';
  }).join("");
  results.innerHTML=matches.length?matches.map(item=>{
   const assigned=current.findIndex(id=>String(id)===String(item.id));
   const description=String(item.description||"").trim();
   return '<article class="ad-listing-card"><div class="ad-listing-top"><span class="ad-listing-category">'+escape(item.category||"Directorio")+'</span><span class="ad-listing-type">'+escape(item.listing_type||"Entidad")+'</span></div><h4>'+escape(item.name)+'</h4><p class="ad-listing-location">'+escape(item.city||"Ubicación no indicada")+'</p>'+(description?'<p class="ad-listing-description">'+escape(description.slice(0,150))+'</p>':'')+'<label class="ad-assign-label">Asignar a espacio<select data-listing-id="'+escape(item.id)+'"><option value="">No incluir en esta edición</option>'+SLOT_LABELS.map((label,index)=>'<option value="'+index+'" '+(assigned===index?"selected":"")+'>'+escape(label)+'</option>').join("")+'</select></label></article>';
  }).join(""):'<div class="ad-empty-results">No hay fichas que coincidan. Prueba a quitar algún filtro o cambiar el término de búsqueda.</div>';
  const chosen=current.map((id,index)=>({id,index,item:listings.find(row=>String(row.id)===String(id))})).filter(x=>x.item);
  summary.innerHTML=chosen.length?'<strong>Seleccionados para el PDF</strong><p>'+chosen.map(x=>escape(SLOT_LABELS[x.index])+': '+escape(x.item.name)).join(' · ')+'</p>':'<strong>Aún no hay entidades seleccionadas para esta edición.</strong><p>Los espacios permanecerán vacíos en el PDF.</p>';
  results.querySelectorAll("select[data-listing-id]").forEach(control=>control.addEventListener("change",async()=>{
   const id=control.dataset.listingId,index=control.value===""?-1:Number(control.value);
   const next=current.slice();
   if(index>=0){
    const existing=next.findIndex((value,i)=>String(value)===String(id)&&i!==index);
    if(existing>=0)next[existing]="";
    next[index]=id;
   }else{
    const existing=next.findIndex(value=>String(value)===String(id));
    if(existing>=0)next[existing]="";
   }
   try{
    status.textContent="Guardando selección…";
    await saveSelection(next);
    current.splice(0,3,...next);
    draw();
   }catch(error){status.textContent="No se pudo guardar: "+(error.message||"error");draw();}
  }));
 }
 [search,category,city,type].forEach(control=>control.addEventListener(control===search?"input":"change",draw));
 $("printAdvertiserClearFilters").addEventListener("click",()=>{search.value="";category.value="";city.value="";type.value="";draw();});
 draw();
}
async function loadListings(loadSelection=true){
 status.textContent="Consultando negocios e instituciones publicados…";
 const result=await client.from("directory_listings").select("id,name,category,city,address,postcode,phone,email,website,description,listing_type,status").eq("status","published").order("name",{ascending:true}).limit(250);
 if(result.error)throw result.error;
 listings=result.data||[];
 let selectionWarning="";
 if(loadSelection){
  try{await loadSavedSelection();}
  catch(error){
   selectedIds=["","",""];
   setPdfSelection();
   selectionWarning=" No se pudo recuperar la selección guardada: "+(error.message||"error")+".";
  }
 }
 render();
 status.textContent=(listings.length?listings.length+" fichas publicadas disponibles.":"No hay fichas publicadas disponibles. Comprueba que los negocios estén publicados en el Directorio.") + selectionWarning;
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
    // El directorio publicado es de lectura pública. Cargarlo primero evita que
    // un fallo de sesión o de permisos de edición deje la lista completamente vacía.
    await loadListings(false);
    if(!await authorize()){
     status.textContent=listings.length+" fichas públicas visibles. Inicia sesión con un correo autorizado para asignarlas a los espacios del PDF.";
     return;
    }
    try{
     if(!editionId)await loadCurrentEdition();
     await loadSavedSelection();
     render();
     status.textContent=listings.length+" fichas publicadas disponibles. Puedes asignar hasta tres espacios.";
    }catch(error){
     status.textContent=listings.length+" fichas visibles, pero no se pudieron cargar los espacios de esta edición: "+(error.message||"error");
    }
   }catch(error){status.textContent="No se pudo consultar el directorio: "+(error.message||"error");}
  }));
  $("reloadPrintAdvertisers").addEventListener("click",async()=>{
   try{if(!await authorize())throw new Error("Acceso restringido.");await loadCurrentEdition();await loadListings();}
   catch(error){status.textContent="No se pudo actualizar: "+(error.message||"error");}
  });
  window.EvofordPrintAdvertisersReady=(async()=>{
   if(await authorize()){await loadCurrentEdition();await loadListings();}
   else{window.EvofordPrintAdvertisers=[];}
   return window.EvofordPrintAdvertisers||[];
  })().catch(error=>{console.warn("Evoford advertiser selection:",error);window.EvofordPrintAdvertisers=[];return [];});
  status.textContent="Pulsa «Publicidad y directorio» para gestionar los anunciantes de la edición.";
 }catch(error){
  window.EvofordPrintAdvertisersReady=Promise.resolve([]);
  status.textContent="No se pudo iniciar la selección comercial: "+(error.message||"error");
 }
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();