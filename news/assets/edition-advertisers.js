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
 choices.innerHTML=labels.map((label,index)=>{
  const options=['<option value="">Dejar espacio disponible</option>'].concat(listings.map(item=>'<option value="'+escape(item.id)+'" '+(current[index]===String(item.id)?"selected":"")+'>'+escape(item.name)+(item.city?" · "+escape(item.city):"")+'</option>')).join("");
  return '<label style="display:grid;gap:7px;padding:14px;border:1px solid #e0e5eb;border-radius:9px;background:#fcfaf5;font-weight:700;font-size:13px"><span>'+label+'</span><select data-ad-slot="'+index+'" style="width:100%;min-width:0;padding:10px;border:1px solid #cbd5df;border-radius:6px;background:#fff;font:inherit;font-weight:400">'+options+'</select><small style="color:#64748b;font-weight:400">Solo fichas publicadas del directorio EVOFORD.</small></label>';
 }).join("");
 choices.querySelectorAll("select[data-ad-slot]").forEach(select=>select.addEventListener("change",()=>{
  const controls=Array.from(choices.querySelectorAll("select"));
  const changed=select.value;
  const otherIds=controls.filter(control=>control!==select).map(control=>control.value);
  if(changed&&otherIds.includes(changed)){
   select.value="";
   status.textContent="Cada anunciante solo puede ocupar un espacio. Elige una ficha diferente.";
   return;
  }
  const ids=controls.map(control=>control.value);
  publishSelection(ids);
 }));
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