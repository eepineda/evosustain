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
 choices.innerHTML='<div style="grid-column:1/-1;display:grid;gap:7px"><label for="printAdvertiserSearch" style="font-weight:700;font-size:13px">Buscar negocio o institución</label><input id="printAdvertiserSearch" type="search" placeholder="Escribe nombre, actividad o ciudad…" autocomplete="off" style="width:100%;box-sizing:border-box;padding:12px 13px;border:1px solid #cbd5df;border-radius:8px;font:inherit;background:#fff"><small style="color:#64748b">Busca en las fichas publicadas del directorio. Después selecciona el espacio donde aparecerá.</small></div><div id="printAdvertiserSlots" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;grid-column:1/-1"></div><div id="printAdvertiserSelected" style="grid-column:1/-1;padding:12px 14px;border-radius:8px;background:#f7f4eb;border:1px solid #e6dcc2;color:#24364a;font-size:13px"></div>';
 const search= $("printAdvertiserSearch"),slots=$("printAdvertiserSlots"),summary=$("printAdvertiserSelected");
 function optionList(selected,query){
  const q=String(query||"").trim().toLocaleLowerCase("es");
  const matches=listings.filter(item=>String(item.id)===String(selected)||!q||[item.name,item.category,item.city,item.description,item.listing_type].join(" ").toLocaleLowerCase("es").includes(q));
  return '<option value="">Dejar espacio disponible</option>'+matches.map(item=>'<option value="'+escape(item.id)+'" '+(selected===String(item.id)?"selected":"")+'>'+escape(item.name)+' · '+escape(item.category||"Directorio")+(item.city?" · "+escape(item.city):"")+'</option>').join("");
 }
 function updateSummary(){
  const chosen=Array.from(slots.querySelectorAll("select")).map((control,index)=>({index,item:listings.find(item=>String(item.id)===control.value)})).filter(x=>x.item);
  summary.innerHTML=chosen.length?'<strong>En esta edición:</strong> '+chosen.map(x=>'<span style="display:inline-block;margin:5px 8px 0 0;padding:5px 8px;background:#fff;border:1px solid #e0d6bd;border-radius:5px">'+escape(labels[x.index].split(" · ")[0])+': '+escape(x.item.name)+'</span>').join(""):'<strong>Sin anunciantes seleccionados.</strong> Los espacios quedarán disponibles en el PDF.';
 }
 function drawSlots(){
  slots.innerHTML=labels.map((label,index)=>'<label style="display:grid;gap:7px;padding:14px;border:1px solid #e0e5eb;border-radius:9px;background:#fcfaf5;font-weight:700;font-size:13px"><span>'+label+'</span><select data-ad-slot="'+index+'" style="width:100%;min-width:0;padding:10px;border:1px solid #cbd5df;border-radius:6px;background:#fff;font:inherit;font-weight:400">'+optionList(current[index]||"",search.value)+'</select><small style="color:#64748b;font-weight:400">Elige una ficha del directorio o deja el espacio libre.</small></label>').join("");
  slots.querySelectorAll("select[data-ad-slot]").forEach(select=>select.addEventListener("change",()=>{
   const controls=Array.from(slots.querySelectorAll("select"));
   if(select.value&&controls.some(control=>control!==select&&control.value===select.value)){
    select.value="";status.textContent="Este negocio ya está asignado a otro espacio. Selecciona una ficha diferente.";return;
   }
   const ids=controls.map(control=>control.value);
   publishSelection(ids);updateSummary();
  }));
 }
 search.addEventListener("input",()=>{
  const controls=Array.from(slots.querySelectorAll("select"));
  current.splice(0,3,...controls.map(control=>control.value));
  drawSlots();
 });
 drawSlots();updateSummary();
 publishSelection(current);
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
 if(!root||!window.supabase)return;
 try{
  client=window.supabase.createClient(URL,KEY);
  const sessionResult=await client.auth.getSession();
  const email=sessionResult.data&&sessionResult.data.session&&sessionResult.data.session.user&&sessionResult.data.session.user.email;
  if(!email||!ADMINS.includes(email.toLowerCase()))return;
  const toggle=$("printAdvertiserToggle");
  toggle.hidden=false;toggle.style.display="";
  toggle.addEventListener("click",()=>{
   const open=root.style.display!=="block";
   root.hidden=!open;root.style.display=open?"block":"none";
   toggle.setAttribute("aria-expanded",String(open));
   if(open&&listings.length===0)loadListings();
  });
  $("reloadPrintAdvertisers").addEventListener("click",loadListings);
  status.textContent="Abre «Publicidad y directorio» para elegir las fichas que aparecerán en el PDF.";
  await loadListings();
 }catch(error){status.textContent="No se pudo iniciar la selección comercial: "+(error.message||"error");}
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();