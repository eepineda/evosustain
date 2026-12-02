(() => {
"use strict";
const URL = "https://poywsdigujbarvnzbfnz.supabase.co";
const KEY = "sb_publishable_1t7gv1Y9-6HHwMqW5E343A_51GH_L7f";
const ADMIN = "eepinedacarrasco@gmail.com";
const client = window.supabase?.createClient(URL, KEY, {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:"pkce",storageKey:"evoford-startup-forum-auth"}});
const root = document.getElementById("startupForum");
if (!root || !client) return;
let lang = localStorage.getItem("evoford-news-language") === "en" ? "en" : "es";
let user = null, selectedTopic = null, topics = [];
const words = {
es:{eyebrow:"COMUNIDAD EMPRENDEDORA",title:"EVOFORD STARTUPS Forum",intro:"Un punto de encuentro para emprendedores, fundadores y profesionales que conectan ideas, experiencia y oportunidades entre Europa, Reino Unido y República Dominicana.",login:"Inicia sesión con Google para abrir un tema o responder.",google:"Continuar con Google",logout:"Cerrar sesión",newTopic:"Abrir un tema",category:"Categoría",categories:{introductions:"Presentaciones",partners:"Busco socios o colaboradores",funding:"Financiación e inversión",business:"Negocios Europa–República Dominicana",questions:"Preguntas y orientación",experiences:"Experiencias y aprendizajes"},subject:"Título del tema",body:"Describe tu propuesta o pregunta",publish:"Enviar para revisión",topics:"Conversaciones",empty:"Todavía no hay conversaciones. Puedes iniciar la primera.",replies:"Respuestas",reply:"Escribe una respuesta",sendReply:"Enviar respuesta",pending:"Tu aportación queda pendiente de revisión editorial antes de aparecer públicamente.",admin:"Revisión editorial",approve:"Aprobar",reject:"Rechazar",noPending:"No hay aportaciones pendientes.",back:"Volver a conversaciones",error:"No se pudo completar la acción. Inténtalo de nuevo.",loading:"Cargando…",posted:"Enviado. Quedará visible cuando lo apruebe la redacción.",replySent:"Respuesta enviada para revisión.",signing:"Conectando con Google…",date:d=>new Date(d).toLocaleDateString("es-ES",{day:"numeric",month:"short",year:"numeric"})},
en:{eyebrow:"ENTREPRENEURIAL COMMUNITY",title:"EVOFORD STARTUPS Forum",intro:"A meeting point for entrepreneurs, founders and professionals connecting ideas, experience and opportunities across Europe, the UK and the Dominican Republic.",login:"Sign in with Google to start a topic or reply.",google:"Continue with Google",logout:"Sign out",newTopic:"Start a topic",category:"Category",categories:{introductions:"Introductions",partners:"Looking for partners or collaborators",funding:"Funding and investment",business:"Europe–Dominican Republic business",questions:"Questions and guidance",experiences:"Experiences and lessons"},subject:"Topic title",body:"Describe your idea or question",publish:"Submit for review",topics:"Conversations",empty:"No conversations yet. You can start the first one.",replies:"Replies",reply:"Write a reply",sendReply:"Submit reply",pending:"Your contribution will be reviewed by the editorial team before it appears publicly.",admin:"Editorial review",approve:"Approve",reject:"Reject",noPending:"There are no pending contributions.",back:"Back to conversations",error:"The action could not be completed. Please try again.",loading:"Loading…",posted:"Submitted. It will appear once approved by the newsroom.",replySent:"Reply submitted for review.",signing:"Connecting to Google…",date:d=>new Date(d).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})}
};
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const button=(label,cls,fn)=>{const b=el("button",cls,label);b.type="button";b.addEventListener("click",fn);return b;};
const profileName=u=>u?.user_metadata?.full_name||u?.user_metadata?.name||u?.user_metadata?.user_name||u?.email?.split("@")[0]||"Community member";
const safeError=(e)=>{console.error("Startup forum:",e);return words[lang].error;};
async function refreshUser(){const {data,error}=await client.auth.getSession();if(error){console.error("Startup forum session:",error);root.querySelector("[data-feedback]")?.replaceChildren(document.createTextNode(words[lang].error));}user=data?.session?.user||null;render();}
async function signIn(){const feedback=root.querySelector("[data-feedback]");if(feedback)feedback.textContent=words[lang].signing;const redirectTo=new URL("/news/startups.html#startup-forum",location.origin).href;const {error}=await client.auth.signInWithOAuth({provider:"google",options:{redirectTo,queryParams:{prompt:"select_account"}}});if(error&&feedback)feedback.textContent=safeError(error);}
async function changeStatus(table,id,status){const {error}=await client.from(table).update({status}).eq("id",id);if(error){root.querySelector("[data-feedback]").textContent=safeError(error);return;}selectedTopic=null;await load();}
function render(){
 const t=words[lang];root.replaceChildren();
 const head=el("div","forum-heading");head.append(el("div","forum-eyebrow",t.eyebrow),el("h2","",t.title),el("p","",t.intro));root.append(head);
 const actions=el("div","forum-actions");
 if(user){actions.append(el("span","forum-user",(lang==="en"?"Signed in as ":"Conectado como ")+profileName(user)),button(t.logout,"forum-quiet",async()=>{await client.auth.signOut();user=null;render();}));}
 else actions.append(el("span","forum-login-copy",t.login),button(t.google,"forum-primary",signIn));
 root.append(actions);
 const feedback=el("p","forum-feedback");feedback.dataset.feedback="";root.append(feedback);
 if(user){
  const form=el("form","forum-compose");form.append(el("h3","",t.newTopic));
  const category=el("select","");category.setAttribute("aria-label",t.category);
  Object.entries(t.categories).forEach(([v,label])=>{const o=el("option","",label);o.value=v;category.append(o);});
  const title=el("input","");title.required=true;title.minLength=8;title.maxLength=180;title.placeholder=t.subject;
  const body=el("textarea","");body.required=true;body.minLength=20;body.maxLength=5000;body.rows=4;body.placeholder=t.body;
  const submit=el("button","forum-primary",t.publish);submit.type="submit";
  form.append(el("label","",t.category),category,title,body,submit);
  form.addEventListener("submit",async e=>{e.preventDefault();submit.disabled=true;const {error}=await client.from("startup_forum_topics").insert({user_id:user.id,author_name:profileName(user),category:category.value,title:title.value.trim(),body:body.value.trim(),language:lang,status:"pending"});submit.disabled=false;feedback.textContent=error?safeError(error):t.posted;if(!error){form.reset();}});
  root.append(form);
 }
 const columns=el("div","forum-columns");
 const list=el("div","forum-list");list.append(el("h3","",t.topics));
 if(!topics.length)list.append(el("p","forum-muted",t.empty));
 topics.forEach(topic=>{const card=button("", "forum-topic",()=>{selectedTopic=topic;load();});card.append(el("span","forum-topic-category",t.categories[topic.category]||topic.category),el("strong","",topic.title),el("span","forum-topic-meta",topic.author_name+" · "+t.date(topic.created_at)));list.append(card);});
 columns.append(list);
 if(selectedTopic){
  const detail=el("section","forum-detail");detail.append(button("← "+t.back,"forum-back",()=>{selectedTopic=null;render();}),el("span","forum-topic-category",t.categories[selectedTopic.category]||selectedTopic.category),el("h3","",selectedTopic.title),el("p","forum-topic-meta",selectedTopic.author_name+" · "+t.date(selectedTopic.created_at)),el("p","forum-body",selectedTopic.body),el("h4","",t.replies));
  const replies=awaitRepliesPlaceholder();
  detail.append(replies);
  const replyForm=el("form","forum-reply");
  if(user){const input=el("textarea","");input.required=true;input.minLength=3;input.maxLength=3000;input.rows=3;input.placeholder=t.reply;const send=el("button","forum-primary",t.sendReply);send.type="submit";replyForm.append(input,send);replyForm.addEventListener("submit",async e=>{e.preventDefault();send.disabled=true;const {error}=await client.from("startup_forum_replies").insert({topic_id:selectedTopic.id,user_id:user.id,author_name:profileName(user),body:input.value.trim(),status:"pending"});send.disabled=false;feedback.textContent=error?safeError(error):t.replySent;if(!error)replyForm.reset();});}
  else replyForm.append(el("p","forum-muted",t.login),button(t.google,"forum-primary",signIn));
  detail.append(replyForm);columns.append(detail);
 }
 root.append(columns);
 if(user?.email?.toLowerCase()===ADMIN){
  const admin=el("section","forum-moderation");admin.append(el("h3","",t.admin));
  loadPending(admin);
  root.append(admin);
 }
}
function awaitRepliesPlaceholder(){return el("p","forum-muted",words[lang].loading);}
async function loadPending(container){
 const t=words[lang];
 const [a,b]=await Promise.all([
  client.from("startup_forum_topics").select("*").eq("status","pending").order("created_at",{ascending:true}).limit(50),
  client.from("startup_forum_replies").select("*").eq("status","pending").order("created_at",{ascending:true}).limit(100)
 ]);
 if(a.error||b.error){container.append(el("p","forum-muted",safeError(a.error||b.error)));return;}
 if(!a.data?.length&&!b.data?.length){container.append(el("p","forum-muted",t.noPending));return;}
 (a.data||[]).forEach(item=>{const card=el("article","forum-pending");card.append(el("b","",item.title),el("p","",item.author_name+" · "+(t.categories[item.category]||item.category)),el("p","",item.body),button(t.approve,"forum-approve",()=>changeStatus("startup_forum_topics",item.id,"approved")),button(t.reject,"forum-reject",()=>changeStatus("startup_forum_topics",item.id,"rejected")));container.append(card);});
 (b.data||[]).forEach(item=>{const card=el("article","forum-pending");card.append(el("b","",t.replies),el("p","",item.author_name),el("p","",item.body),button(t.approve,"forum-approve",()=>changeStatus("startup_forum_replies",item.id,"approved")),button(t.reject,"forum-reject",()=>changeStatus("startup_forum_replies",item.id,"rejected")));container.append(card);});
}
async function load(){
 const {data,error}=await client.from("startup_forum_topics").select("id,user_id,author_name,category,title,body,language,created_at").eq("status","approved").order("created_at",{ascending:false}).limit(40);
 if(error){root.textContent=words[lang].error;console.error(error);return;}
 topics=data||[];
 if(selectedTopic)selectedTopic=topics.find(x=>x.id===selectedTopic.id)||null;
 render();
 if(selectedTopic){
  const detail=root.querySelector(".forum-detail");
  const placeholder=detail?.querySelector(".forum-muted");
  const {data:replies,error:replyError}=await client.from("startup_forum_replies").select("author_name,body,created_at").eq("topic_id",selectedTopic.id).eq("status","approved").order("created_at",{ascending:true}).limit(100);
  if(placeholder){placeholder.remove();if(replyError)detail.insertBefore(el("p","forum-muted",words[lang].error),detail.querySelector(".forum-reply"));else if(!replies?.length)detail.insertBefore(el("p","forum-muted",lang==="en"?"No replies yet.":"Todavía no hay respuestas."),detail.querySelector(".forum-reply"));else replies.forEach(r=>{const item=el("article","forum-reply-item");item.append(el("b","",r.author_name+" · "+words[lang].date(r.created_at)),el("p","",r.body));detail.insertBefore(item,detail.querySelector(".forum-reply"));});}
 }
}
document.querySelectorAll("[data-language]").forEach(b=>b.addEventListener("click",()=>{lang=b.dataset.language==="en"?"en":"es";selectedTopic=null;load();}));
client.auth.onAuthStateChange((event, session)=>{user=session?.user||null;render();queueMicrotask(()=>{void load();});});
refreshUser().then(()=>load()).catch(error=>{console.error("Startup forum initialisation:",error);const feedback=root.querySelector("[data-feedback]");if(feedback)feedback.textContent=words[lang].error;});
})();