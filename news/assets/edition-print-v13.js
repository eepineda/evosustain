/* EVOFORD NEWS - portada de una pagina A4/A3 con reportaje adicional opcional.
   Mantiene el acceso y la carga de datos en Supabase; compone el PDF editorial. */
(function(){
"use strict";
var select=document.getElementById("paperSize");
var lang=function(){return document.documentElement.lang==="en"?"en":"es";};
var $=function(s,r){return (r||document).querySelector(s);};
var $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));};
function paper(){return select&&select.value==="A3"?"a3":"a4";}
function clean(s){return String(s||"").replace(/\u00a0/g," ").replace(/[\t ]+/g," ").replace(/[\u2010-\u2015]/g,"-").replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/\u2026/g,"...").trim();}
function plain(n){return clean(n&&n.innerText||"");}
function cropImage(url,aspect){
 if(!url||!/^https:\/\//i.test(url))return Promise.resolve(null);
 return fetch(url,{mode:"cors",credentials:"omit"}).then(function(r){if(!r.ok)throw Error("image");return r.blob();}).then(function(blob){
  return new Promise(function(resolve){
   var objectUrl=URL.createObjectURL(blob),img=new Image();
   img.onload=function(){
    try{
     var sw=img.naturalWidth||img.width,sh=img.naturalHeight||img.height,source=sw/sh;
     var sx=0,sy=0,sw2=sw,sh2=sh;
     if(source>aspect){sw2=sh*aspect;sx=(sw-sw2)/2;}else{sh2=sw/aspect;sy=(sh-sh2)/2;}
     var canvas=document.createElement("canvas");canvas.width=1200;canvas.height=Math.max(1,Math.round(1200/aspect));
     var ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
     ctx.drawImage(img,sx,sy,sw2,sh2,0,0,canvas.width,canvas.height);
     var data=canvas.toDataURL("image/jpeg",.88);URL.revokeObjectURL(objectUrl);
     resolve({data:data,type:"JPEG"});
    }catch(e){URL.revokeObjectURL(objectUrl);resolve(null);}
   };
   img.onerror=function(){URL.revokeObjectURL(objectUrl);resolve(null);};img.src=objectUrl;
  });
 }).catch(function(){return null;});
}
function generate(returnDocument,includeFeature){
 var en=lang()==="en",a3=paper()==="a3";
 if(!window.jspdf||!window.jspdf.jsPDF){
  var e=new Error(en?"The PDF engine did not load. Refresh and try again.":"No se cargo el motor PDF. Actualiza la pagina e intentalo de nuevo.");
  if(returnDocument)return Promise.reject(e);alert(e.message);return Promise.resolve(null);
 }
 var lead=$("#lead"),secondary=$(".secondary-area"),titleNode=$(".lead-headline h1",lead);
 if(!lead||!titleNode){
  var e2=new Error(en?"The edition is still loading.":"La edicion todavia se esta cargando.");
  if(returnDocument)return Promise.reject(e2);alert(e2.message);return Promise.resolve(null);
 }
 var JsPDF=window.jspdf.jsPDF;
 var doc=new JsPDF({orientation:"portrait",unit:"mm",format:a3?"a3":"a4",compress:true});
 var W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight();
 var m=a3?11:7.5,U=W-2*m,y=m;
 var navy=[16,43,78],red=[157,38,53],ink=[23,33,43],grey=[91,101,112],rule=[190,198,205];
 var leadTitle=clean(plain(titleNode));
 var leadSummary=clean(plain($(".lead-headline .summary",lead)));
 var leadCategory=clean(plain($(".lead-headline .category",lead))).toUpperCase();
 var leadByline=clean(plain($(".lead-headline .byline",lead)));
 var leadImg=$(".lead-photo img",lead);
 var side=$$(".side-story",lead).slice(0,3).map(function(n){return{
  category:clean(plain($(".category",n))).toUpperCase(),
  title:clean(plain($("h2",n))),
  summary:clean(plain($("p",n)))
 };});
 var storyNodes=$$(".story",secondary).slice(0,9);
 var scale=1;
 function font(style,size,color){doc.setFont("times",style);doc.setFontSize(size*scale);doc.setTextColor.apply(doc,color||ink);}
 function line(x1,y1,x2,y2,color,width){doc.setDrawColor.apply(doc,color||rule);doc.setLineWidth(width||.22);doc.line(x1,y1,x2,y2);}
 function wrapped(text,size,width,style){
  doc.setFont("times",style||"normal");doc.setFontSize(size*scale);
  return doc.splitTextToSize(clean(text),width);
 }
 function drawHeader(){
  font("normal",6.2,grey);
  doc.text(new Date().toLocaleDateString(en?"en-GB":"es-ES",{day:"numeric",month:"long",year:"numeric"}).toUpperCase(),m,y+2.5);
  doc.text(en?"EVOFORD NEWS · PRINT EDITION":"EVOFORD NEWS · EDICIÓN IMPRESA",W-m,y+2.5,{align:"right"});
  y+=4.3;line(m,y,W-m,y,navy,.75);y+=3.5;
  font("italic",6.2,grey);doc.text(en?"THE GLOBAL NEWSPAPER · INFORMATION WITH CONTEXT":"EL PERIÓDICO GLOBAL · INFORMACIÓN CON CONTEXTO",W/2,y+2,{align:"center"});y+=7;
  font("bold",a3?36:29,ink);doc.text("EVOFORD NEWS",W/2,y+(a3?9.5:8),{align:"center"});y+=a3?13:10.2;
  font("italic",6.3,grey);doc.text(en?"News to understand the world":"Noticias para entender el mundo",W/2,y,{align:"center"});y+=3.2;
  line(m,y,W-m,y,navy,.9);y+=2.3;
  font("bold",5.8,navy);
  doc.text(en?"INTERNATIONAL · ECONOMY · SOCIETY · TECHNOLOGY · OPINION":"INTERNACIONAL · ECONOMÍA · SOCIEDAD · TECNOLOGÍA · OPINIÓN",W/2,y+2,{align:"center"});
  y+=4.5;line(m,y,W-m,y,rule,.25);y+=4;
 }
 function drawLead(image){
  var catSize=5.5,titleSize=a3?29:22.5;
  font("bold",catSize,red);doc.text(leadCategory||"ACTUALIDAD",m,y+2);y+=4;
  var titleLines=wrapped(leadTitle,titleSize,U,"bold");
  if(titleLines.length>3){titleSize-=2;titleLines=wrapped(leadTitle,titleSize,U,"bold");}
  font("bold",titleSize,ink);
  titleLines.slice(0,3).forEach(function(t){doc.text(t,m,y+titleSize*.40);y+=titleSize*.42;});
  y+=1.2;
  var summaryLines=wrapped(leadSummary,a3?9:7.7,U*.76,"normal");
  font("normal",a3?9:7.7,grey);
  summaryLines.slice(0,3).forEach(function(t){doc.text(t,m,y+2);y+=3.1;});
  y+=.8;font("italic",5.2,grey);doc.text((en?"BY ":"POR ")+leadByline.slice(0,145),m,y+1.8);y+=4.3;
  var gap=a3?6:4,sideW=U*.31,photoW=U-sideW-gap,photoH=a3?82:57,top=y;
  if(image&&image.data){
   try{doc.addImage(image.data,"JPEG",m,top,photoW,photoH,undefined,"FAST");}
   catch(e){doc.setFillColor(239,242,245);doc.rect(m,top,photoW,photoH,"F");}
  }else{doc.setFillColor(239,242,245);doc.rect(m,top,photoW,photoH,"F");font("italic",8,grey);doc.text(en?"MAIN PHOTOGRAPH":"FOTOGRAFÍA PRINCIPAL",m+photoW/2,top+photoH/2,{align:"center"});}
  var sx=m+photoW+gap,sy=top+1;
  font("bold",6,navy);doc.text(en?"MORE HEADLINES":"OTROS TITULARES",sx,sy+2);sy+=5;
  side.forEach(function(item,index){
   if(sy>top+photoH-9)return;
   font("bold",5.1,red);doc.text(item.category||"NEWS",sx,sy+1.5);sy+=3;
   var lines=wrapped(item.title,a3?8:6.8,sideW,"bold").slice(0,2);
   font("bold",a3?8:6.8,ink);lines.forEach(function(t){doc.text(t,sx,sy+2.1);sy+=a3?3.6:3.05;});
   var sub=wrapped(item.summary,a3?6.6:5.6,sideW,"normal").slice(0,1);
   font("normal",a3?6.6:5.6,grey);sub.forEach(function(t){doc.text(t,sx,sy+1.8);sy+=a3?2.9:2.45;});
   sy+=1.7;line(sx,sy,sx+sideW,sy,rule,.18);sy+=2.2;
  });
  y=top+photoH+4;line(m,y,W-m,y,navy,.7);y+=4;
 }
 function prepareCards(images){
  var cols=3,gap=a3?5:3.6,cw=(U-gap*(cols-1))/cols;
  var imageH=a3?25:16.3;
  var cards=storyNodes.map(function(node,index){
   var title=clean(plain($("h2",node))),summary=clean(plain($("p",node))),category=clean(plain($(".category",node))).toUpperCase();
   var titleSize=a3?9.1:7.0,summarySize=a3?7:5.65;
   var titleLines=wrapped(title,titleSize,cw,"bold").slice(0,3);
   var summaryLines=wrapped(summary,summarySize,cw,"normal").slice(0,2);
   return{node:node,image:images[index],title:title,summary:summary,category:category,titleLines:titleLines,summaryLines:summaryLines,titleSize:titleSize,summarySize:summarySize,x:m+(index%3)*(cw+gap),width:cw};
  });
  var rowH=a3?47.5:35.2;
  return{cards:cards,cw:cw,imageH:imageH,rowH:rowH,gap:gap};
 }
 function drawCards(layout){
  var label=en?"MORE STORIES":"OTRAS NOTICIAS";
  font("bold",6.1,navy);doc.text(label,m,y+2);
  font("normal",5.2,grey);doc.text(storyNodes.length+" "+(en?"stories":"noticias"),W-m,y+2,{align:"right"});
  y+=4;line(m,y,W-m,y,rule,.25);y+=2;
  for(var row=0;row<3;row++){
   var start=y;
   for(var col=0;col<3;col++){
    var index=row*3+col,card=layout.cards[index];if(!card)continue;
    var x=card.x,cy=start;
    if(card.image&&card.image.data){try{doc.addImage(card.image.data,"JPEG",x,cy,card.width,layout.imageH,undefined,"FAST");}catch(e){}}
    cy+=layout.imageH+1;
    font("bold",5,red);doc.text((card.category||"NEWS").slice(0,34),x,cy+1.5);cy+=2.4;
    font("bold",card.titleSize,ink);
    card.titleLines.forEach(function(t){doc.text(t,x,cy+2.3);cy+=a3?3.8:3.0;});
    cy+=.5;font("normal",card.summarySize,grey);
    card.summaryLines.forEach(function(t){doc.text(t,x,cy+2);cy+=a3?3.0:2.45;});
    line(x,start+layout.rowH,x+card.width,start+layout.rowH,rule,.2);
   }
   y=start+layout.rowH+(a3?3.2:2.3);
  }
 }
 
 function featureArticle(){
  if(!includeFeature)return null;
  var control=document.getElementById("featureArticleSelect");
  var items=Array.isArray(window.EvofordEditionArticles)?window.EvofordEditionArticles:[];
  if(!control||control.value==="")return null;
  var index=Number(control.value);
  return Number.isInteger(index)&&index>=0?items[index]||null:null;
 }
 function articleBlocks(article){
  var raw=en?(article.content_en||article.content||article.content_es||""):(article.content_es||article.content||article.content_en||"");
  raw=String(raw||"").replace(/\\n/g,"\n").replace(/\r/g,"");
  if(/&lt;|&#0*60;|&#x0*3c;/i.test(raw)){var decoder=document.createElement("textarea");decoder.innerHTML=raw;raw=decoder.value;}
  var blocks=[];
  if(/<\/?[a-z][^>]*>/i.test(raw)){
   var parsed=new DOMParser().parseFromString(raw,"text/html");
   Array.prototype.forEach.call(parsed.body.children,function(node){
    var tag=node.tagName.toLowerCase(),value=clean(node.textContent||"");
    if(!value)return;
    if(/^h[2-4]$/.test(tag))blocks.push({type:"heading",text:value});
    else if(tag==="blockquote")blocks.push({type:"quote",text:value});
    else if(tag==="ul"||tag==="ol"){
     Array.prototype.forEach.call(node.querySelectorAll("li"),function(li){var t=clean(li.textContent||"");if(t)blocks.push({type:"list",text:t});});
    }else blocks.push({type:"paragraph",text:value});
   });
  }else{
   raw.split(/\n\s*\n/).map(function(v){return clean(v.replace(/\n/g," "));}).filter(Boolean).forEach(function(v){blocks.push({type:"paragraph",text:v});});
  }
  return blocks;
 }
 function drawFeaturePage(article,image,pageNumber){
  var title=clean(en?(article.title_en||article.title_es||article.title):(article.title_es||article.title||article.title_en));
  var category=clean(article.category||"ACTUALIDAD").toUpperCase();
  var summary=clean(en?(article.summary_en||article.summary_es||article.summary):(article.summary_es||article.summary||article.summary_en));
  var author=clean(article.author||"Evoford News");
  var blocks=articleBlocks(article);
  var top=m;
  font("normal",5.8,grey);
  doc.text(new Date().toLocaleDateString(en?"en-GB":"es-ES",{day:"numeric",month:"long",year:"numeric"}).toUpperCase(),m,top+2.2);
  doc.text("EVOFORD NEWS · "+(en?"SPECIAL REPORT":"REPORTAJE ESPECIAL"),W-m,top+2.2,{align:"right"});
  top+=4;line(m,top,W-m,top,navy,.8);top+=4;
  font("bold",a3?25:21,ink);doc.text("EVOFORD NEWS",W/2,top+5,{align:"center"});top+=8;
  font("italic",5.6,grey);doc.text(en?"THE GLOBAL NEWSPAPER · INFORMATION WITH CONTEXT":"EL PERIÓDICO GLOBAL · INFORMACIÓN CON CONTEXTO",W/2,top,{align:"center"});top+=4;
  line(m,top,W-m,top,navy,.65);top+=4;
  font("bold",5.8,red);doc.text(category,m,top+1.8);top+=4;
  // El titular y la entradilla se imprimen completos: nunca se recortan por número de líneas.
  var titleSize=a3?24:19.5;
  var titleLines=wrapped(title,titleSize,U,"bold");
  while(titleLines.length>3&&titleSize>(a3?13:11.5)){titleSize-=.75;titleLines=wrapped(title,titleSize,U,"bold");}
  font("bold",titleSize,ink);
  titleLines.forEach(function(t){doc.text(t,m,top+titleSize*.38);top+=titleSize*.39;});
  top+=1;
  var deckSize=a3?8:7.2;
  var deckLines=wrapped(summary,deckSize,U*.94,"normal");
  while(deckLines.length>3&&deckSize>(a3?6:5.4)){deckSize-=.4;deckLines=wrapped(summary,deckSize,U*.94,"normal");}
  font("normal",deckSize,grey);
  deckLines.forEach(function(t){doc.text(t,m,top+2);top+=2.8;});
  top+=.5;font("italic",5.2,grey);doc.text((en?"BY ":"POR ")+author.slice(0,120),m,top+1.8);top+=3.8;
  // Fotografía compacta para reservar espacio al texto íntegro del reportaje.
  var photoH=a3?48:34;
  if(image&&image.data){
   try{doc.addImage(image.data,"JPEG",m,top,U,photoH,undefined,"FAST");}
   catch(e){doc.setFillColor(239,242,245);doc.rect(m,top,U,photoH,"F");}
  }else{
   doc.setFillColor(239,242,245);doc.rect(m,top,U,photoH,"F");
   font("italic",8,grey);doc.text(en?"EVOFORD NEWS · SPECIAL REPORT":"EVOFORD NEWS · REPORTAJE ESPECIAL",W/2,top+photoH/2,{align:"center"});
  }
  top+=photoH+1.5;
  font("italic",4.8,grey);
  doc.text(en?"EVOFORD NEWS · EDITORIAL PHOTOGRAPH":"EVOFORD NEWS · FOTOGRAFÍA EDITORIAL",m,top+1.2);top+=3.8;
  line(m,top,W-m,top,rule,.25);top+=3;
  var cols=3,gap=a3?5:3.6,colW=(U-gap*(cols-1))/cols;
  var bottom=H-m-9,available=bottom-top;
  var bodySize=a3?7.2:6.2,lineH=a3?3.25:2.85,prepared=null;
  // Se ajusta la composición sin eliminar párrafos ni secciones del artículo.
  var candidates=a3?[7.2,6.8,6.4,6.0,5.6,5.2,4.9,4.6]:[6.2,5.9,5.6,5.3,5.0,4.8,4.6,4.4,4.2];
  candidates.some(function(size){
   var lh=size*(a3?.45:.46),total=0;
   blocks.forEach(function(block){
    var style=block.type==="heading"?"bold":block.type==="quote"?"italic":"normal";
    var blockSize=block.type==="heading"?size+1.0:block.type==="quote"?size+.1:size;
    var lines=wrapped((block.type==="list"?"•  ":"")+block.text,blockSize,colW,style);
    total+=lines.length*(block.type==="heading"?lh*1.12:lh)+(block.type==="heading"?1.5:block.type==="paragraph"?1.0:1.4);
   });
   if(total<=available*cols*.94){bodySize=size;lineH=lh;prepared={size:size,total:total};return true;}
   return false;
  });
  if(!prepared){
   cols=4;gap=a3?4.2:3;colW=(U-gap*(cols-1))/cols;
   candidates=a3?[5.2,4.9,4.6,4.4]:[4.8,4.6,4.4,4.2];
   candidates.some(function(size){
    var lh=size*(a3?.45:.46),total=0;
    blocks.forEach(function(block){
     var style=block.type==="heading"?"bold":block.type==="quote"?"italic":"normal";
     var blockSize=block.type==="heading"?size+1.0:block.type==="quote"?size+.1:size;
     var lines=wrapped((block.type==="list"?"•  ":"")+block.text,blockSize,colW,style);
     total+=lines.length*(block.type==="heading"?lh*1.12:lh)+(block.type==="heading"?1.5:block.type==="paragraph"?1.0:1.4);
    });
    if(total<=available*cols*.94){bodySize=size;lineH=lh;prepared={size:size,total:total};return true;}
    return false;
   });
  }
  if(!prepared){
   throw new Error(en
    ?"The complete story exceeds the legible space available on this carousel page. No text was cut; choose a shorter article or use a multi-page editorial format."
    :"El artículo completo supera el espacio legible disponible en esta página del carrusel. No se ha recortado el texto; selecciona una noticia más breve o utiliza un formato editorial de varias páginas.");
  }
  var col=0,x=m,cy=top;
  function nextColumn(){
   col++;
   if(col>=cols)throw new Error(en?"The story exceeds the one-page layout.":"El artículo supera el espacio disponible en una sola página.");
   x=m+col*(colW+gap);cy=top;
  }
  blocks.forEach(function(block){
   var size=block.type==="heading"?(bodySize+1.0):block.type==="quote"?(bodySize+.1):bodySize;
   var style=block.type==="heading"?"bold":block.type==="quote"?"italic":"normal";
   var lines=wrapped((block.type==="list"?"•  ":"")+block.text,size,colW,style);
   var lh=block.type==="heading"?lineH*1.12:lineH;
   var spacing=block.type==="heading"?1.5:block.type==="paragraph"?1.0:1.4;
   for(var li=0;li<lines.length;li++){
    if(cy+lh>bottom)nextColumn();
    if(block.type==="quote"){doc.setDrawColor.apply(doc,red);doc.setLineWidth(.45);doc.line(x,cy,x,cy+lh);}
    font(style,size,block.type==="heading"?navy:block.type==="quote"?grey:ink);
    doc.text(lines[li],x+(block.type==="quote"?1.6:0),cy+lh*.74);
    cy+=lh;
   }
   cy+=spacing;
  });
  var fy=H-m-3;line(m,fy-3,W-m,fy-3,navy,.65);
  font("normal",5.2,grey);doc.text(en?"EVOFORD NEWS · PRINT EDITION":"EVOFORD NEWS · EDICIÓN IMPRESA",m,fy);
  doc.text(String(pageNumber),W-m,fy,{align:"right"});
 }
 function footer(){
  var fy=H-m-3;
  line(m,fy-3,W-m,fy-3,navy,.65);
  font("normal",5.5,grey);doc.text(en?"EVOFORD NEWS · PRINT EDITION":"EVOFORD NEWS · EDICIÓN IMPRESA",m,fy);
  doc.text("1",W-m,fy,{align:"right"});
 }
 var selectedFeature=featureArticle();
 var featureImageUrl=selectedFeature&&/^https:\/\//i.test(selectedFeature.image_url||"")?selectedFeature.image_url:"";
 var leadAspect=(U*.68)/(a3?82:57);
 var imageJobs=[cropImage(leadImg&&(leadImg.currentSrc||leadImg.src),leadAspect)];
 storyNodes.forEach(function(node){
  var img=$("img",node),cw=(U-(a3?5:3.6)*2)/3;
  imageJobs.push(cropImage(img&&(img.currentSrc||img.src),cw/(a3?25:16.3)));
 });
 if(selectedFeature)imageJobs.push(cropImage(featureImageUrl,U/(a3?91:67)));
 return Promise.all(imageJobs).then(function(images){
  drawHeader();
  drawLead(images[0]);
  var layout=prepareCards(images.slice(1));
  var available=H-m-9-y;
  var desired=layout.rowH*3+(a3?15:12)+6;
  if(available<desired){
   var factor=Math.max(.84,Math.min(1,(available-18)/(layout.rowH*3+6)));
   layout.imageH*=factor;layout.rowH*=factor;
   layout.cards.forEach(function(card){card.titleSize*=factor;card.summarySize*=factor;});
  }
  drawCards(layout);
  footer();
  // The campaign carousel needs a real second PDF page; without addPage(),
  // the feature report was painted over page one and PDF.js returned one page.
  if(selectedFeature){
   doc.addPage();
   drawFeaturePage(selectedFeature,images[1+storyNodes.length],2);
  }
  if(returnDocument)return doc;
  doc.save("Evoford-News-"+(a3?"A3":"A4")+"-"+(en?"EN":"ES")+"-"+new Date().toISOString().slice(0,10)+".pdf");
  return doc;
 }).catch(function(err){
  console.error("Evoford single-page PDF:",err);
  if(returnDocument)throw err;
  alert(en?"Could not generate the PDF. Please retry.":"No se pudo generar el PDF. Inténtalo de nuevo.");
  return null;
 });
}
window.EvoPrintController={setSize:function(){return paper();},print:function(){return generate(false,false);},createDocument:function(){return generate(true,false);},createSocialDocument:function(){return generate(true,false);},createCampaignDocument:function(){return generate(true,true);}};
})();