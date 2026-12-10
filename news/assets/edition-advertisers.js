(function(){
"use strict";
const URL="https://poywsdigujbarvnzbfnz.supabase.co";
const KEY="sb_publishable_1t7gv1Y9-6HHwMqW5E343A_51GH_L7f";
const ADMINS=["eepinedacarrasco@gmail.com","speepineda@gmail.com"];
const SLOT_KEYS=["advertising","businesses","institutions"];
const SLOT_LABELS=["Espacio 1 · Publicidad","Espacio 2 · Negocios","Espacio 3 · Instituciones"];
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
 choices.innerHTML='<div style="grid-column:1/-1;display:grid;gap:12px"><div><label for="printAdvertiserSearch" style="display:block;font-weight:700;font-size:13px;margin-bottom:6px">Buscar negocio o institución</label><input id="printAdvertiserSearch" type="search" placeholder="Nombre, actividad, servicio o ciudad…" autocomplete="off" style="width:100%;box-sizing:border-box;padding:12px 13px;border:1px solid #cbd5df;border-radius:8px;font:inherit;background:#fff"></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px"><label style="display:grid;gap:5px;font-size:12px;font-weight:700;color:#334155">Categoría<select id="printAdvertiserCategory" style="padding:10px;border:1px solid #cbd5df;border-radius:7px;background:#fff;font:inherit"><option value="">Todas las categorías</option></select></label><label style="display:grid;gap:5px;font-size:12px;font-weight:700;color:#334155">Ciudad o zona<select id="printAdvertiserCity" style="padding:10px;border:1px solid #cbd5df;border-radius:7px;background:#fff;font:inherit"><option value="">Todas las ciudades</option></select></label><label style="display:grid;gap:5px;font-size:12px;font-weight:700;color:#334155">Tipo de entidad<select id="printAdvertiserType" style="padding:10px;border:1px solid #cbd5df;border-radius:7px;background:#fff;font:inherit"><option value="">Todos los tipos</option></select></label></div><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><small id="printAdvertiserCount" style="color:#64748b"></small><button type="button" id="printAdvertiserClearFilters" style="border:1px solid #cbd5df;border-radius:7px;padding:7px 11px;background:#fff;color:#24364a;cursor:pointer">Limpiar filtros</button></div><small style="color:#64748b">Solo aparecen fichas publicadas. Selecciona hasta tres espacios; los cambios quedan guardados en la edición de Supabase y se incorporan al PDF.</small></div><div id="printAdvertiserSlots" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;grid-column:1/-1"></div><div id="printAdvertiserSelected" style="grid-column:1/-1;padding:12px 14px;border-radius:8px;background:#f7f4eb;border:1px solid #e6dcc2;color:#24364a;font-size:13px"></div>';
 const search=$("printAdvertiserSearch"),category=$("printAdvertiserCategory"),city=$("printAdvertiserCity"),type=$("printAdvertiserType"),slots=$("printAdvertiserSlots"),summary=$("printAdvertiserSelected"),count=$("printAdvertiserCount");
 function values(key){return Array.from(new Set(listings.map(item=>String(item[key]||"").trim()).filter(Boolean))).sort((a,b)=>a.localeCompare(b,"es"));}
 function fillFilter(control,items,placeholder){control.innerHTML='<option value="">'+placeholder+'</option>'+items.map(value=>'<option value="'+escape(value)+'">'+escape(value)+'</option>').join("");}
 fillFilter(category,values("category"),"Todas las categorías");fillFilter(city,values("city"),"Todas las ciudades");fillFilter(type,values("listing_type"),"Todos los tipos");
 function filtered(){
  const q=search.value.trim().toLocaleLowerCase("es");
  return listings.filter(item=>{
   const text=[item.name,item.category,item.city,item.description,item.listing_type].join(" ").toLocaleLowerCase("es");
   return (!q||text.includes(q))&&(!category.value||String(item.category||"")===category.value)&&(!city.value||String(item.city||"")===city.value)&&(!type.value||String(item.listing_type||"")===type.value);
  });
 }
 function optionList(selected,items){
  const matches=items.slice(),pinned=selected?listings.find(item=>String(item.id)===String(selected)):null;
  if(pinned&&!matches.some(item=>String(item.id)===String(pinned.id)))matches.unshift(pinned);
  return '<option value="">Dejar espacio disponible</option>'+matches.map(item=>'<option value="'+escape(item.id)+'" '+(String(selected)===String(item.id)?"selected":"")+'>'+escape(item.name)+' · '+escape(item.category||"Directorio")+(item.city?" · "+escape(item.city):"")+'</option>').join("");
 }
 function updateSummary(){
  const chosen=Array.from(slots.querySelectorAll("select[data-ad-slot]")).map((control,index)=>({index,item:listings.find(item=>String(item.id)===control.value)})).filter(x=>x.item);
  summary.innerHTML=chosen.length?'<strong>En esta edición:</strong> '+chosen.map(x=>'<span style="display:inline-block;margin:5px 8px 0 0;padding:5px 8px;background:#fff;border:1px solid #e0d6bd;border-radius:5px">'+escape(SLOT_LABELS[x.index].split(" · ")[0])+': '+escape(x.item.name)+'</span>').join(""):'<strong>Sin anunciantes seleccionados.</strong> Los tres espacios quedan disponibles en el PDF.';
 }
 function drawSlots(){
  const matches=filtered();count.textContent=matches.length+" de "+listings.length+" fichas publicadas coinciden con los filtros.";
  slots.innerHTML=SLOT_LABELS.map((label,index)=>'<label style="display:grid;gap:7px;padding:14px;border:1px solid #e0e5eb;border-radius:9px;background:#fcfaf5;font-weight:700;font-size:13px"><span>'+label+'</span><select data-ad-slot="'+index+'" style="width:100%;min-width:0;padding:10px;border:1px solid #cbd5df;border-radius:6px;background:#fff;font:inherit;font-weight:400">'+optionList(current[index]||"",matches)+'</select><small style="color:#64748b;font-weight:400">Selecciona una ficha o deja el espacio libre.</small></label>').join("");
  slots.querySelectorAll("select[data-ad-slot]").forEach(select=>select.addEventListener("change",async()=>{
   const controls=Array.from(slots.querySelectorAll("select[data-ad-slot]"));
   if(select.value&&controls.some(control=>control!==select&&control.value===select.value)){select.value="";status.textContent="Este negocio ya está asignado a otro espacio. Elige una ficha diferente.";return;}
   const ids=controls.map(control=>control.value);
   try{status.textContent="Guardando selección en Supabase…";await saveSelection(ids);current.splice(0,3,...ids);updateSummary();}
   catch(error){status.textContent="No se pudo guardar la selección: "+(error.message||"error");select.value=current[Number(select.dataset.adSlot)]||"";}
  }));
  updateSummary();
 }
 [search,category,city,type].forEach(control=>control.addEventListener(control===search?"input":"change",drawSlots));
 $("printAdvertiserClearFilters").addEventListener("click",()=>{search.value="";category.value="";city.value="";type.value="";drawSlots();});
 drawSlots();
}
async function loadListings(){
 status.textContent="Consultando negocios e instituciones publicados…";
 const result=await client.from("directory_listings").select("id,name,category,city,description,listing_type,status").eq("status","published").order("name",{ascending:true}).limit(250);
 if(result.error)throw result.error;
 listings=result.data||[];
 await loadSavedSelection();
 if(root.style.display==="block")render();
 status.textContent=listings.length?listings.length+" fichas publicadas disponibles. Selecciona hasta tres espacios.":"No hay fichas publicadas disponibles. Publica primero los negocios o instituciones en el directorio.";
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
    if(!await authorize()){status.textContent="Acceso restringido. Inicia sesión con un correo autorizado en el Workspace editorial.";return;}
    if(!editionId){await loadCurrentEdition();await loadListings();}else render();
   }catch(error){status.textContent="No se pudo cargar el directorio: "+(error.message||"error");}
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