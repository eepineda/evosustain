(function(){
"use strict";
const URL="https://poywsdigujbarvnzbfnz.supabase.co";
const KEY="sb_publishable_1t7gv1Y9-6HHwMqW5E343A_51GH_L7f";
const ADMINS=["eepinedacarrasco@gmail.com","speepineda@gmail.com"];
const STORAGE_KEY="evoford-print-advertisers-v1";
const root=document.getElementById("printAdvertiserManager");
const choices=document.getElementById("printAdvertiserChoices");
const status=document.getElementById("printAdvertiserStatus");
const $=id=>document.getElementById(id);
const escape=value=>String(value||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let client=null, listings=[];
function readSelection(){try{const value=JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]");return Array.isArray(value)?value.map(String).slice(0,3):[];}catch(_){return [];}}
function publishSelection(ids){
 const selected=ids.map(id=>listings.find(item=>String(item.id)===String(id))||null);
 window.EvofordPrintAdvertisers=selected;
 try{localStorage.setItem(STORAGE_KEY,JSON.stringify(ids));}catch(_){}
 status.textContent="Selección guardada en este navegador. Genera de nuevo el PDF para incorporar los cambios.";
}
function render(){
 const current=readSelection();
 const labels=["Espacio 1 · Publicidad","Espacio 2 · Negocios","Espacio 3 · Instituciones"];
 choices.innerHTML='<div style="grid-column:1/-1;display:grid;gap:12px"><div><label for="printAdvertiserSearch" style="display:block;font-weight:700;font-size:13px;margin-bottom:6px">Buscar negocio o institución</label><input id="printAdvertiserSearch" type="search" placeholder="Nombre, actividad, servicio o ciudad…" autocomplete="off" style="width:100%;box-sizing:border-box;padding:12px 13px;border:1px solid #cbd5df;border-radius:8px;font:inherit;background:#fff"></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px"><label style="display:grid;gap:5px;font-size:12px;font-weight:700;color:#334155">Categoría<select id="printAdvertiserCategory" style="padding:10px;border:1px solid #cbd5df;border-radius:7px;background:#fff;font:inherit"><option value="">Todas las categorías</option></select></label><label style="display:grid;gap:5px;font-size:12px;font-weight:700;color:#334155">Ciudad o zona<select id="printAdvertiserCity" style="padding:10px;border:1px solid #cbd5df;border-radius:7px;background:#fff;font:inherit"><option value="">Todas las ciudades</option></select></label><label style="display:grid;gap:5px;font-size:12px;font-weight:700;color:#334155">Tipo de entidad<select id="printAdvertiserType" style="padding:10px;border:1px solid #cbd5df;border-radius:7px;background:#fff;font:inherit"><option value="">Todos los tipos</option></select></label></div><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><small id="printAdvertiserCount" style="color:#64748b"></small><button type="button" id="printAdvertiserClearFilters" style="border:1px solid #cbd5df;border-radius:7px;padding:7px 11px;background:#fff;color:#24364a;cursor:pointer">Limpiar filtros</button></div><small style="color:#64748b">Solo aparecen fichas publicadas en el directorio. Filtra primero y asigna cada resultado a uno de los tres espacios del PDF.</small></div><div id="printAdvertiserSlots" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;grid-column:1/-1"></div><div id="printAdvertiserSelected" style="grid-column:1/-1;padding:12px 14px;border-radius:8px;background:#f7f4eb;border:1px solid #e6dcc2;color:#24364a;font-size:13px"></div>';
 const search=$("printAdvertiserSearch"),category=$("printAdvertiserCategory"),city=$("printAdvertiserCity"),type=$("printAdvertiserType"),slots=$("printAdvertiserSlots"),summary=$("printAdvertiserSelected"),count=$("printAdvertiserCount");
 function values(key){return Array.from(new Set(listings.map(item=>String(item[key]||"").trim()).filter(Boolean))).sort((a,b)=>a.localeCompare(b,"es"));}
 function fillFilter(control,items,placeholder){control.innerHTML='<option value="">'+placeholder+'</option>'+items.map(value=>'<option value="'+escape(value)+'">'+escape(value)+'</option>').join("");}
 fillFilter(category,values("category"),"Todas las categorías");
 fillFilter(city,values("city"),"Todas las ciudades");
 fillFilter(type,values("listing_type"),"Todos los tipos");
 function filtered(){
  const q=search.value.trim().toLocaleLowerCase("es");
  return listings.filter(item=>{
   const text=[item.name,item.category,item.city,item.description,item.listing_type].join(" ").toLocaleLowerCase("es");
   return (!q||text.includes(q))&&(!category.value||String(item.category||"")===category.value)&&(!city.value||String(item.city||"")===city.value)&&(!type.value||String(item.listing_type||"")===type.value);
  });
 }
 function optionList(selected,items){
  const matches=items.slice();
  const pinned=selected?listings.find(item=>String(item.id)===String(selected)):null;
  if(pinned&&!matches.some(item=>String(item.id)===String(pinned.id)))matches.unshift(pinned);
  return '<option value="">Dejar espacio disponible</option>'+matches.map(item=>'<option value="'+escape(item.id)+'" '+(String(selected)===String(item.id)?"selected":"")+'>'+escape(item.name)+' · '+escape(item.category||"Directorio")+(item.city?" · "+escape(item.city):"")+'</option>').join("");
 }
 function updateSummary(){
  const chosen=Array.from(slots.querySelectorAll("select")).map((control,index)=>({index,item:listings.find(item=>String(item.id)===control.value)})).filter(x=>x.item);
  summary.innerHTML=chosen.length?'<strong>En esta edición:</strong> '+chosen.map(x=>'<span style="display:inline-block;margin:5px 8px 0 0;padding:5px 8px;background:#fff;border:1px solid #e0d6bd;border-radius:5px">'+escape(labels[x.index].split(" · ")[0])+': '+escape(x.item.name)+'</span>').join(""):'<strong>Sin anunciantes seleccionados.</strong> Los espacios quedarán disponibles en el PDF.';
 }
 function drawSlots(){
  const matches=filtered();
  count.textContent=matches.length+" de "+listings.length+" fichas publicadas coinciden con los filtros.";
  slots.innerHTML=labels.map((label,index)=>'<label style="display:grid;gap:7px;padding:14px;border:1px solid #e0e5eb;border-radius:9px;background:#fcfaf5;font-weight:700;font-size:13px"><span>'+label+'</span><select data-ad-slot="'+index+'" style="width:100%;min-width:0;padding:10px;border:1px solid #cbd5df;border-radius:6px;background:#fff;font:inherit;font-weight:400">'+optionList(current[index]||"",matches)+'</select><small style="color:#64748b;font-weight:400">Selecciona un resultado filtrado o deja el espacio libre.</small></label>').join("");
  slots.querySelectorAll("select[data-ad-slot]").forEach(select=>select.addEventListener("change",()=>{
   const controls=Array.from(slots.querySelectorAll("select"));
   if(select.value&&controls.some(control=>control!==select&&control.value===select.value)){
    select.value="";status.textContent="Este negocio ya está asignado a otro espacio. Selecciona una ficha diferente.";return;
   }
   const ids=controls.map(control=>control.value);
   current.splice(0,3,...ids);publishSelection(ids);updateSummary();
  }));
  updateSummary();
 }
 [search,category,city,type].forEach(control=>control.addEventListener(control===search?"input":"change",drawSlots));
 $("printAdvertiserClearFilters").addEventListener("click",()=>{search.value="";category.value="";city.value="";type.value="";drawSlots();});
 drawSlots();publishSelection(current);
}
async function loadListings(){
 status.textContent="Consultando negocios e instituciones publicados…";
 const result=await client.from("directory_listings").select("id,name,category,city,description,listing_type,status").eq("status","published").order("name",{ascending:true}).limit(250);
 if(result.error){status.textContent="No se pudo consultar el directorio: "+result.error.message;return;}
 listings=result.data||[];
 render();
 status.textContent=listings.length?listings.length+" fichas publicadas disponibles. Elige hasta tres espacios.":"No hay fichas publicadas disponibles. Publica primero los negocios o instituciones en el directorio.";
}
async function init(){
 if(!root)return;
 try{
  if(window.supabase&&typeof window.supabase.createClient==="function")client=window.supabase.createClient(URL,KEY);
  const toggle=$("printAdvertiserToggle");
  if(!toggle||!root)return;
  // El acceso se valida al abrir el módulo, no al cargar la página.
  // Así el botón siempre está visible en la barra de edición y no depende
  // del momento en que Supabase restaure la sesión del administrador.
  toggle.hidden=false;toggle.style.display="";toggle.removeAttribute("hidden");
  toggle.addEventListener("click",async()=>{
   const open=root.style.display!=="block";
   if(!open){root.hidden=true;root.style.display="none";toggle.setAttribute("aria-expanded","false");return;}
   if(!client){root.hidden=false;root.style.display="block";status.textContent="No se pudo conectar con el servicio de acceso. Recarga la página e inténtalo de nuevo.";toggle.setAttribute("aria-expanded","true");return;}
   const sessionResult=await client.auth.getSession();
   const email=sessionResult.data&&sessionResult.data.session&&sessionResult.data.session.user&&sessionResult.data.session.user.email;
   if(!email||!ADMINS.includes(email.toLowerCase())){
    root.hidden=false;root.style.display="block";
    status.textContent="Acceso restringido. Inicia sesión con un correo autorizado en el Panel editorial y vuelve a intentarlo.";
    toggle.setAttribute("aria-expanded","true");
    return;
   }
   root.hidden=false;root.style.display="block";toggle.setAttribute("aria-expanded","true");
   if(listings.length===0)await loadListings();
  });
  $("reloadPrintAdvertisers").addEventListener("click",loadListings);
  status.textContent="Pulsa «Publicidad y directorio» para abrir el selector de anunciantes.";
 }catch(error){status.textContent="No se pudo iniciar la selección comercial: "+(error.message||"error");}
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();