/* EVOFORD NEWS - revista semanal multipagina A4/A3. Portada, sumario, panorama y reportajes completos. */
(function(){
"use strict";
var select=document.getElementById("paperSize");
var lang=function(){return document.documentElement.lang==="en"?"en":"es";};
var $=function(s,r){return (r||document).querySelector(s);};
var $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));};
function paper(){return select&&select.value==="A3"?"a3":"a4";}
function clean(s){return String(s||"").replace(/\u00a0/g," ").replace(/[\t ]+/g," ").replace(/[\u2010-\u2015]/g,"-").replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/\u2026/g,"...").trim();}
function plain(n){return clean(n&&n.innerText||"");}
function cropCircularImage(url){
 if(!url||!/^https:\/\//i.test(url))return Promise.resolve(null);
 return fetch(url,{mode:"cors",credentials:"omit"}).then(function(r){if(!r.ok)throw Error("favicon");return r.blob();}).then(function(blob){
  return new Promise(function(resolve){
   var objectUrl=URL.createObjectURL(blob),img=new Image();
   img.onload=function(){
    try{
     var size=256,canvas=document.createElement("canvas");canvas.width=size;canvas.height=size;
     var ctx=canvas.getContext("2d");ctx.clearRect(0,0,size,size);
     var side=Math.min(img.naturalWidth||img.width,img.naturalHeight||img.height);
     var sx=((img.naturalWidth||img.width)-side)/2,sy=((img.naturalHeight||img.height)-side)/2;
     ctx.save();ctx.beginPath();ctx.arc(size/2,size/2,size/2,0,Math.PI*2);ctx.closePath();ctx.clip();
     ctx.drawImage(img,sx,sy,side,side,0,0,size,size);ctx.restore();
     var data=canvas.toDataURL("image/png");URL.revokeObjectURL(objectUrl);
     resolve({data:data,type:"PNG"});
    }catch(e){URL.revokeObjectURL(objectUrl);resolve(null);}
   };
   img.onerror=function(){URL.revokeObjectURL(objectUrl);resolve(null);};img.src=objectUrl;
  });
 }).catch(function(){return null;});
}
function cropImage(url,aspect){
 if(!url||!/^https:\/\//i.test(url))return Promise.resolve(null);
 return fetch(url,{mode:"cors",credentials:"omit"}).then(function(r){if(!r.ok)throw Error("image");return r.blob();}).then(function(blob){
  return new Promise(function(resolve){
   var objectUrl=URL.createObjectURL(blob),img=new Image();
   img.onload=function(){
    try{
     var sw=img.naturalWidth||img.width,sh=img.naturalHeight||img.height;
     var canvas=document.createElement("canvas");canvas.width=1200;canvas.height=Math.max(1,Math.round(1200/aspect));
     var ctx=canvas.getContext("2d");ctx.fillStyle="#f3f5f7";ctx.fillRect(0,0,canvas.width,canvas.height);
     var fit=Math.min(canvas.width/sw,canvas.height/sh),dw=sw*fit,dh=sh*fit;
     ctx.drawImage(img,(canvas.width-dw)/2,(canvas.height-dh)/2,dw,dh);
     var data=canvas.toDataURL("image/jpeg",.88);URL.revokeObjectURL(objectUrl);
     resolve({data:data,type:"JPEG"});
    }catch(e){URL.revokeObjectURL(objectUrl);resolve(null);}
   };
   img.onerror=function(){URL.revokeObjectURL(objectUrl);resolve(null);};img.src=objectUrl;
  });
 }).catch(function(){return null;});
}
function loadPrintAdImage(url){
 if(!url||!/^https:\/\//i.test(url))return Promise.resolve(null);
 return fetch(url,{mode:"cors",credentials:"omit"}).then(function(r){if(!r.ok)throw Error("image");return r.blob();}).then(function(blob){
  return new Promise(function(resolve){
   var objectUrl=URL.createObjectURL(blob),img=new Image();
   img.onload=function(){
    try{
     var sw=img.naturalWidth||img.width,sh=img.naturalHeight||img.height;
     var factor=Math.min(1,1600/Math.max(sw,sh)),canvas=document.createElement("canvas");
     canvas.width=Math.max(1,Math.round(sw*factor));canvas.height=Math.max(1,Math.round(sh*factor));
     var ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
     ctx.drawImage(img,0,0,canvas.width,canvas.height);
     var data=canvas.toDataURL("image/jpeg",.9);URL.revokeObjectURL(objectUrl);
     resolve({data:data,type:"JPEG",width:canvas.width,height:canvas.height});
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
 var navy=[13,35,62],red=[190,145,48],ink=[27,35,43],grey=[91,99,106],rule=[205,202,194],paperTone=[250,248,243],pale=[248,242,226];
 var leadTitle=clean(plain(titleNode));
 var leadSummary=clean(plain($(".lead-headline .summary",lead)));
 var leadCategory=clean(plain($(".lead-headline .category",lead))).toUpperCase();
 var leadByline=clean(plain($(".lead-headline .byline",lead))).replace(/^POR\s+/i,"").replace(/^BY\s+/i,"");
 var leadImg=$(".lead-photo img",lead);
 var side=$$(".side-story",lead).slice(0,3).map(function(n){return{
  category:clean(plain($(".category",n))).toUpperCase(),
  title:clean(plain($("h2",n))),
  summary:clean(plain($("p",n)))
 };});
 var storyNodes=$$(".story",secondary).slice(0,9);
 var scale=1;
 function font(style,size,color){doc.setFont("times",style);doc.setFontSize(size*scale);doc.setTextColor.apply(doc,color||ink);}
 function sans(style,size,color){doc.setFont("helvetica",style||"normal");doc.setFontSize(size*scale);doc.setTextColor.apply(doc,color||grey);}
 function folio(number){var fy=H-m-3;line(m,fy-3,W-m,fy-3,navy,.65);sans("normal",5.2,grey);doc.text(en?"EVOFORD NEWS · WEEKLY REVIEW":"EVOFORD NEWS · REVISTA SEMANAL",m,fy);doc.text(String(number).padStart(2,"0"),W-m,fy,{align:"right"});}
 function line(x1,y1,x2,y2,color,width){doc.setDrawColor.apply(doc,color||rule);doc.setLineWidth(width||.22);doc.line(x1,y1,x2,y2);}
 function wrapped(text,size,width,style){
  doc.setFont("times",style||"normal");doc.setFontSize(size*scale);
  return doc.splitTextToSize(clean(text),width);
 }
 function drawHeader(){
  sans("bold",5.8,grey);
  doc.text(new Date().toLocaleDateString(en?"en-GB":"es-ES",{day:"numeric",month:"long",year:"numeric"}).toUpperCase(),m,y+2.5);
  doc.text(en?"EVOFORD NEWS · PRINT EDITION":"EVOFORD NEWS · EDICIÓN IMPRESA",W-m,y+2.5,{align:"right"});
  y+=4.3;line(m,y,W-m,y,navy,.75);y+=3.5;
  sans("normal",5.6,grey);doc.text(en?"INDEPENDENT JOURNALISM · WEEKLY REVIEW":"PERIODISMO INDEPENDIENTE · REVISTA SEMANAL",W/2,y+2,{align:"center"});y+=7;
  font("bold",a3?38:31,navy);doc.text("EVOFORD NEWS",W/2,y+(a3?9.5:8),{align:"center"});y+=a3?13:10.2;
  font("italic",6.3,grey);doc.text(en?"News to understand the world":"Noticias para entender el mundo",W/2,y,{align:"center"});y+=3.2;
  line(m,y,W-m,y,navy,.9);y+=2.3;
  font("bold",5.8,navy);
  doc.text(en?"INTERNATIONAL · ECONOMY · SOCIETY · TECHNOLOGY · OPINION":"INTERNACIONAL · ECONOMÍA · SOCIEDAD · TECNOLOGÍA · OPINIÓN",W/2,y+2,{align:"center"});
  y+=4.5;line(m,y,W-m,y,rule,.25);y+=4;
 }
 function drawMagazineCover(image,extraImages){
  doc.setFillColor(255,255,255);doc.rect(0,0,W,H,"F");
  var dateLabel=new Date().toLocaleDateString(en?"en-GB":"es-ES",{day:"numeric",month:"long",year:"numeric"}).toUpperCase();
  var selectedAd=window.EvofordSelectedPrintAd||null,adImage=window.EvofordPrintAdCreative||null;
  // Masthead: clear newspaper identity, date and editorial strapline.
  doc.setFillColor.apply(doc,navy);doc.rect(0,0,W,2.2,"F");
  sans("bold",5.2,grey);doc.text(dateLabel,m,m+7);
  doc.text(en?"INTERNATIONAL EDITION  ·  WEEKLY":"EDICIÓN INTERNACIONAL  ·  SEMANAL",W-m,m+7,{align:"right"});
  line(m,m+10,W-m,m+10,navy,.65);
  font("bold",a3?45:37,[10,18,29]);doc.text("EVOFORD NEWS",W/2,m+(a3?29:24),{align:"center"});
  font("italic",a3?6.5:5.8,grey);doc.text(en?"Independent journalism · News to understand the world":"Periodismo independiente · Noticias para entender el mundo",W/2,m+(a3?35:29),{align:"center"});
  line(m,m+(a3?39:33),W-m,m+(a3?39:33),navy,1.1);
  var navY=m+(a3?44:37.5);
  font("bold",5.4,navy);
  doc.text(en?"INTERNATIONAL     ECONOMY     SOCIETY     TECHNOLOGY     OPINION":"INTERNACIONAL     ECONOMÍA     SOCIEDAD     TECNOLOGÍA     OPINIÓN",W/2,navY,{align:"center"});
  line(m,navY+3,W-m,navY+3,rule,.35);
  var cursor=navY+5;
  // Never reserve a large empty ad box. Show a compact sponsor strip only when a real campaign exists.
  if(selectedAd){
   var adY=cursor,adH=a3?17:13;
   doc.setFillColor(250,248,242);doc.setDrawColor(205,195,174);doc.setLineWidth(.3);doc.roundedRect(m,adY,U,adH,1,1,"FD");
   if(adImage&&adImage.data){
    var maxW=U-8,maxH=adH-3,fit=Math.min(maxW/adImage.width,maxH/adImage.height),dw=adImage.width*fit,dh=adImage.height*fit;
    try{doc.addImage(adImage.data,"JPEG",m+(U-dw)/2,adY+(adH-dh)/2, dw,dh,undefined,"FAST");}catch(e){}
   }else{
    sans("bold",4.2,red);doc.text(en?"SPONSORED":"PATROCINADO",m+3,adY+4);
    font("bold",7.2,navy);doc.text(clean(selectedAd.campaign_title||selectedAd.title||"EVOFORD NEWS").slice(0,100),m+3,adY+9.5);
   }
   cursor+=adH+4;
  }
  var heroTop=cursor+2;
  // Main headline and deck.
  sans("bold",5.5,red);doc.text(leadCategory||"ACTUALIDAD",m,heroTop+2);
  var titleSize=a3?29:23,titleLines=wrapped(leadTitle,titleSize,U,"bold");
  while(titleLines.length>3&&titleSize>(a3?23:17)){titleSize-=.8;titleLines=wrapped(leadTitle,titleSize,U,"bold");}
  font("bold",titleSize,[12,17,24]);
  var ty=heroTop+10,titleLH=titleSize*(a3?.43:.42);
  titleLines.slice(0,3).forEach(function(t){doc.text(t,m,ty);ty+=titleLH;});
  ty+=1.2;
  var deckSize=a3?9.2:8.1,deckLines=wrapped(leadSummary,deckSize,U*.91,"normal").slice(0,3);
  font("normal",deckSize,ink);
  deckLines.forEach(function(t,index){
   var words=t.trim().split(/\s+/),lineWidth=doc.getTextWidth(t),gapCount=words.length-1;
   if(index<deckLines.length-1&&gapCount>0&&lineWidth<U*.91){
    var extra=(U*.91-lineWidth)/gapCount,cx=m;
    words.forEach(function(word,wi){doc.text(word,cx,ty);cx+=doc.getTextWidth(word)+(wi<gapCount?extra:0);});
   }else{doc.text(t,m,ty);}
   ty+=deckSize*.46;
  });
  ty+=1.2;
  font("italic",4.9,grey);doc.text((en?"BY ":"POR ")+leadByline.slice(0,110),m,ty);
  line(m,ty+2.5,W-m,ty+2.5,navy,.55);
  var photoY=ty+6,photoW=U*.61,photoH=Math.min(a3?94:70,photoW/(16/9)),sideX=m+photoW+5,sideW=U-photoW-5;
  if(image&&image.data){try{doc.addImage(image.data,"JPEG",m,photoY,photoW,photoH,undefined,"FAST");}catch(e){doc.setFillColor.apply(doc,pale);doc.rect(m,photoY,photoW,photoH,"F");}}
  else{doc.setFillColor.apply(doc,pale);doc.rect(m,photoY,photoW,photoH,"F");}
  line(sideX-2.5,photoY,sideX-2.5,photoY+photoH,navy,.65);
  sans("bold",5.2,red);doc.text(en?"OTHER HEADLINES":"OTROS TITULARES",sideX,photoY+3);
  var sideY=photoY+8,sideGap=2.5,sideItemH=(photoH-8-sideGap*2)/3;
  side.slice(0,3).forEach(function(item,index){
   if(index>0)line(sideX,sideY-1.5,sideX+sideW,sideY-1.5,rule,.35);
   sans("bold",4.5,red);doc.text(String(index+1).padStart(2,"0")+"  "+(item.category||"ACTUALIDAD").slice(0,25),sideX,sideY+1.5);
   var headline=wrapped(item.title,a3?10:8.1,sideW,"bold").slice(0,4);
   font("bold",a3?10:8.1,navy);
   var headlineY=sideY+6;
   headline.forEach(function(t){doc.text(t,sideX,headlineY);headlineY+=a3?4.2:3.4;});
   var brief=clean(item.summary||"");
   if(brief&&headlineY<sideY+sideItemH-1){
    var briefLines=wrapped(brief,a3?6.3:5.3,sideW,"normal");
    sans("normal",a3?6.3:5.3,grey);
    briefLines.slice(0,Math.max(0,Math.floor((sideY+sideItemH-headlineY-1)/(a3?2.8:2.35)))).forEach(function(t){doc.text(t,sideX,headlineY);headlineY+=a3?2.8:2.35;});
   }
   sideY+=sideItemH+sideGap;
  });
  sans("italic",4.5,grey);doc.text(en?"EVOFORD NEWS · EDITORIAL PHOTOGRAPH":"EVOFORD NEWS · FOTOGRAFÍA EDITORIAL",m,photoY+photoH+2.5);
  var articleTop=photoY+photoH+6;
  line(m,articleTop,W-m,articleTop,navy,.7);
  sans("bold",5.2,red);doc.text(en?"FULL LEAD STORY":"REPORTAJE PRINCIPAL",m,articleTop+4);
  var leadBlocks=leadFullArticle?articleBlocks(leadFullArticle):[];
  if(!leadBlocks.length)leadBlocks=[{type:"paragraph",text:leadSummary}];
  var selectedBlocks=[],paragraphs=0;
  leadBlocks.forEach(function(block){
   if(block.type==="paragraph"){if(paragraphs>=7)return;paragraphs++;selectedBlocks.push(block);}
   else if(paragraphs<7)selectedBlocks.push(block);
  });
  var colGap=a3?8:6,colW=(U-colGap)/2,bodyTop=articleTop+8,bodyBottom=H-m-(a3?51:48);
  var bodySize=a3?10:8.1,lineH=a3?4.35:3.55,bodyRecords=[];
  selectedBlocks.forEach(function(block){
   var heading=block.type==="heading",quote=block.type==="quote",list=block.type==="list";
   var value=(list?"•  ":"")+clean(block.text),size=heading?bodySize+.7:bodySize,style=heading?"bold":quote?"italic":"normal";
   var blockLines=wrapped(value,size,colW-(quote?2:0),style);
   bodyRecords.push({lines:blockLines,size:size,style:style,lineH:lineH,height:blockLines.length*lineH,type:heading?"heading":quote?"quote":list?"list":"paragraph"});
   bodyRecords.push({spacer:true,height:heading?1.6:1.8});
  });
  function drawBodyColumns(records,startY){
   var capacity=bodyBottom-startY,capacityAll=capacity*2,chunk=[],used=0;
   function recordHeight(r){return r.spacer?r.height:(r.height||r.lineH);}
   while(records.length&&used+recordHeight(records[0])<=capacityAll){var item=records.shift();chunk.push(item);used+=recordHeight(item);}
   if(!chunk.length&&records.length)chunk.push(records.shift());
   var total=chunk.reduce(function(sum,r){return sum+recordHeight(r);},0),target=total/2,columns=[[],[]],heights=[0,0],column=0;
   chunk.forEach(function(r){var h=recordHeight(r);if(column===0&&heights[0]>0&&heights[0]+h>target)column=1;columns[column].push(r);heights[column]+=h;});
   columns.forEach(function(items,index){
    var x=m+index*(colW+colGap),cy=startY;
    items.forEach(function(r){
     if(r.spacer){cy+=r.height;return;}
     if(r.type==="quote"){doc.setDrawColor.apply(doc,red);doc.setLineWidth(.45);doc.line(x,cy-1,x,cy+r.height-1);}
     font(r.style,r.size,[43,43,43]);
     var textX=x+(r.type==="quote"?1.8:0),textWidth=colW-(r.type==="quote"?2:0);
     r.lines.forEach(function(lineText,lineIndex){
      var words=lineText.trim().split(/\s+/),naturalWidth=doc.getTextWidth(lineText),spaces=words.length-1;
      var justify=r.type==="paragraph"&&lineIndex<r.lines.length-1&&spaces>0&&naturalWidth<textWidth;
      if(justify){
       var extraSpace=(textWidth-naturalWidth)/spaces,cursorX=textX;
       words.forEach(function(word,wordIndex){
        doc.text(word,cursorX,cy+r.lineH*.76);
        cursorX+=doc.getTextWidth(word)+(wordIndex<spaces?extraSpace:0);
       });
      }else{
       doc.text(lineText,textX,cy+r.lineH*.76);
      }
      cy+=r.lineH;
     });
    });
   });
   line(m+colW+colGap/2,startY,m+colW+colGap/2,Math.max(startY+heights[0],startY+heights[1]),[195,195,195],.3);
  }
  drawBodyColumns(bodyRecords,bodyTop);
  var teaserY=H-m-(a3?44:41),teaserH=a3?34:31,teaserGap=4,teaserW=(U-teaserGap*2)/3;
  line(m,teaserY-4,W-m,teaserY-4,navy,.65);
  sans("bold",5.2,red);doc.text(en?"IN THIS EDITION":"EN ESTA EDICIÓN",m,teaserY-1);
  (coverExtraArticles||[]).slice(0,3).forEach(function(article,index){
   var x=m+index*(teaserW+teaserGap),img=extraImages&&extraImages[index],category=clean(article.category||"ACTUALIDAD").toUpperCase();
   if(index>0)line(x-teaserGap/2,teaserY+2,x-teaserGap/2,teaserY+teaserH,[205,210,214],.3);
   if(img&&img.data){try{doc.addImage(img.data,"JPEG",x,teaserY+3,teaserW,teaserH*.48,undefined,"FAST");}catch(e){}}
   else{doc.setFillColor.apply(doc,pale);doc.rect(x,teaserY+3,teaserW,teaserH*.48,"F");}
   sans("bold",4.2,red);doc.text(category.slice(0,30),x,teaserY+teaserH*.48+6);
   var t=clean(en?(article.title_en||article.title_es||article.title):(article.title_es||article.title||article.title_en));
   var titleLines=wrapped(t,a3?8.1:6.6,teaserW,"bold").slice(0,3);
   font("bold",a3?8.1:6.6,navy);titleLines.forEach(function(v,i){doc.text(v,x,teaserY+teaserH*.48+10+i*(a3?3.5:2.9));});
   line(x,teaserY+teaserH-1,x+teaserW,teaserY+teaserH-1,rule,.25);
  });
  var pageNo=1;
  while(bodyRecords.length){
   doc.addPage();pageNo++;var contTop=m;
   sans("bold",5.4,grey);doc.text(en?"EVOFORD NEWS · CONTINUED":"EVOFORD NEWS · CONTINUACIÓN",m,contTop+2);
   doc.text(en?"WEEKLY EDITION":"EDICIÓN SEMANAL",W-m,contTop+2,{align:"right"});
   contTop+=5;line(m,contTop,W-m,contTop,navy,.7);contTop+=7;
   font("bold",a3?15:12,navy);wrapped(leadTitle,a3?15:12,U,"bold").slice(0,2).forEach(function(t){doc.text(t,m,contTop+4);contTop+=a3?6.2:5.1;});
   contTop+=3;line(m,contTop,W-m,contTop,rule,.35);contTop+=6;
   var oldBottom=bodyBottom;bodyBottom=H-m-10;drawBodyColumns(bodyRecords,contTop);bodyBottom=oldBottom;
  }
  folio(1);
 }
 function drawContents(){
  doc.setFillColor.apply(doc,paperTone);doc.rect(0,0,W,H,"F");var top=m;
  font("normal",5.8,grey);doc.text(en?"EVOFORD NEWS · THE WEEKLY EDITION":"EVOFORD NEWS · LA EDICIÓN SEMANAL",m,top+2);
  doc.text(new Date().toLocaleDateString(en?"en-GB":"es-ES",{day:"numeric",month:"long",year:"numeric"}).toUpperCase(),W-m,top+2,{align:"right"});
  top+=5;line(m,top,W-m,top,navy,.8);top+=12;
  font("bold",a3?30:25,navy);doc.text(en?"IN THIS ISSUE":"EN ESTA EDICIÓN",m,top+7);top+=13;
  font("italic",8,grey);doc.text(en?"A guide to this week's reporting and analysis.":"Una guía de las noticias, reportajes y análisis de esta semana.",m,top+2);top+=12;
  line(m,top,W-m,top,navy,.8);top+=8;
  var entries=issueArticles.filter(function(article){var body=en?(article.content_en||article.content||article.content_es):(article.content_es||article.content||article.content_en);return !!String(body||article.summary||article.summary_es||"").trim();});
  var gap=9,colW=(U-gap)/2,colH=(H-m-top-18)/Math.max(1,Math.ceil(entries.length/2));
  entries.forEach(function(article,index){var half=Math.ceil(entries.length/2),col=index<half?0:1,row=col===0?index:index-half,x=m+col*(colW+gap),y0=top+row*colH;
   doc.setFillColor.apply(doc,pale);doc.rect(x,y0,colW,2.2,"F");line(x,y0+2.2,x+colW,y0+2.2,rule,.28);sans("bold",5.5,red);doc.text(String(index+1).padStart(2,"0")+"  /  "+(article.category||"ACTUALIDAD").toUpperCase().slice(0,32),x,y0+7);
   var title=clean(en?(article.title_en||article.title_es||article.title):(article.title_es||article.title||article.title_en)),titleSize=a3?12:9.4,titleLines=wrapped(title,titleSize,colW,"bold");
   font("bold",titleSize,navy);titleLines.slice(0,3).forEach(function(value,i){doc.text(value,x,y0+13+i*(a3?5:4));});
   var summary=clean(en?(article.summary_en||article.summary||article.summary_es):(article.summary_es||article.summary||article.summary_en)),sy=y0+15+Math.min(3,titleLines.length)*(a3?5:4);
   font("normal",a3?8:6.7,grey);wrapped(summary,a3?8:6.7,colW,"normal").slice(0,3).forEach(function(value,i){doc.text(value,x,sy+i*(a3?3.8:3.2));});
   sans("normal",5,grey);doc.text((en?"BY ":"POR ")+clean(article.author||"Evoford News").slice(0,75),x,y0+colH-3);
  });
  var fy=H-m-3;line(m,fy-3,W-m,fy-3,navy,.6);font("normal",5.3,grey);doc.text(en?"EVOFORD NEWS · CONTENTS":"EVOFORD NEWS · SUMARIO",m,fy);doc.text("02",W-m,fy,{align:"right"});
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
  var imageH=a3?28:19;
  var cards=storyNodes.map(function(node,index){
   var title=clean(plain($("h2",node))),summary=clean(plain($("p",node))),category=clean(plain($(".category",node))).toUpperCase();
   var titleSize=a3?9.6:7.5,summarySize=a3?7.2:5.9;
   var titleLines=wrapped(title,titleSize,cw,"bold").slice(0,3);
   var summaryLines=wrapped(summary,summarySize,cw,"normal").slice(0,2);
   return{node:node,image:images[index],title:title,summary:summary,category:category,titleLines:titleLines,summaryLines:summaryLines,titleSize:titleSize,summarySize:summarySize,x:m+(index%3)*(cw+gap),width:cw};
  });
  var rowH=a3?49:37.5;
  return{cards:cards,cw:cw,imageH:imageH,rowH:rowH,gap:gap};
 }
 function drawCommercialBand(){
  var bandH=19,bandY=H-m-31,gap=3.2,boxW=(U-gap*2)/3;
  var selected=Array.isArray(window.EvofordPrintAdvertisers)?window.EvofordPrintAdvertisers.slice():[];
  var categoryOrder={"Embajadas y consulados":1,"Instituciones públicas dominicanas":2,"Instituciones dominicanas":3,"Asociaciones dominicanas":4,"Cámaras de comercio y negocios":5,"Redes profesionales y empresariales":6,"Centros culturales y comunitarios":7,"Educación y formación":8};
  selected=selected.filter(Boolean).sort(function(a,b){
   var ca=clean(a.category),cb=clean(b.category);
   var orderA=categoryOrder[ca]||99,orderB=categoryOrder[cb]||99;
   if(orderA!==orderB)return orderA-orderB;
   var countryA=directoryCountry(a).name,countryB=directoryCountry(b).name;
   return countryA.localeCompare(countryB,"es")||clean(a.name).localeCompare(clean(b.name),"es");
  });
  sans("bold",5.8,red);doc.text(en?"ADVERTISING · BUSINESS DIRECTORY · INSTITUTIONS":"PUBLICIDAD · DIRECTORIO DE NEGOCIOS · INSTITUCIONES",m,bandY-2);
  ["PUBLICIDAD","NEGOCIOS","INSTITUCIONES"].forEach(function(label,index){
   var item=selected[index]||null,x=m+index*(boxW+gap);
   doc.setFillColor(252,249,240);doc.setDrawColor.apply(doc,red);doc.setLineWidth(.35);doc.roundedRect(x,bandY,boxW,bandH,1.2,1.2,"FD");
   sans("bold",5.1,red);doc.text(en?["ADVERTISING","BUSINESS DIRECTORY","INSTITUTIONS"][index]:label,x+3,bandY+5);
   var name=item?clean(item.name):"";
   font("bold",6.1,navy);doc.text(doc.splitTextToSize(name||(en?"Space available":"Espacio disponible"),boxW-6).slice(0,1),x+3,bandY+10);
   var detail=item?clean([item.category,item.city].filter(Boolean).join(" · ")):(en?"Contact us":"Contacta con EVOFORD");
   sans("normal",4.5,grey);doc.text(doc.splitTextToSize(detail,boxW-6).slice(0,1),x+3,bandY+15);
  });
 }
 function directoryCountry(item){
  var identity=[item&&item.name,item&&item.description,item&&item.category].join(" ").toLocaleLowerCase();
  // For consulates and explicitly named national institutions, show the represented country's flag,
  // not the country where the office happens to be located.
  var represented=[
   {code:"DO",terms:["consulado general dominicano","consulado dominicano","república dominicana","republica dominicana","dominican republic"]},
   {code:"EC",terms:["consulado de ecuador","consulado general de ecuador","ecuador"]},
   {code:"CO",terms:["consulado de colombia","colombia"]},
   {code:"PE",terms:["consulado de peru","consulado del peru","perú","peru"]},
   {code:"AR",terms:["consulado de argentina","argentina"]},
   {code:"MX",terms:["consulado de mexico","consulado de méxico","méxico","mexico"]},
   {code:"US",terms:["consulado de estados unidos","united states consulate"]},
   {code:"ES",terms:["consulado de españa","consulado de espana","spanish consulate"]},
   {code:"GB",terms:["consulado británico","consulado britanico","british consulate"]}
  ];
  for(var ri=0;ri<represented.length;ri++)if(represented[ri].terms.some(function(t){return identity.indexOf(t)>=0;})){
   var representedNames={DO:"República Dominicana",EC:"Ecuador",CO:"Colombia",PE:"Perú",AR:"Argentina",MX:"México",US:"Estados Unidos",ES:"España",GB:"Reino Unido"};
   return{name:representedNames[represented[ri].code],code:represented[ri].code};
  }
  var raw=String(item&&item.country||"").trim().toUpperCase();
  var byCode={GB:"Reino Unido",UK:"Reino Unido",EC:"Ecuador",CO:"Colombia",PE:"Perú",AR:"Argentina",DE:"Alemania",IT:"Italia",BE:"Bélgica",ES:"España",FR:"Francia",NL:"Países Bajos",PT:"Portugal",CH:"Suiza",GR:"Grecia",DO:"República Dominicana",IE:"Irlanda",AT:"Austria",US:"Estados Unidos",CA:"Canadá",MX:"México",SE:"Suecia",NO:"Noruega",CZ:"República Checa",RU:"Rusia"};
  if(byCode[raw])return{name:byCode[raw],code:raw==="UK"?"GB":raw};
  var normalized=raw.normalize?raw.normalize("NFD").replace(/[\\u0300-\\u036f]/g,""):raw;
  var names={"ECUADOR":"EC","REINO UNIDO":"GB","UNITED KINGDOM":"GB","ALEMANIA":"DE","GERMANY":"DE","ITALIA":"IT","ITALY":"IT","BELGICA":"BE","BELGIUM":"BE","ESPANA":"ES","SPAIN":"ES","FRANCIA":"FR","FRANCE":"FR","PAISES BAJOS":"NL","NETHERLANDS":"NL","PORTUGAL":"PT","SUIZA":"CH","SWITZERLAND":"CH","GRECIA":"GR","GREECE":"GR","REPUBLICA DOMINICANA":"DO","DOMINICAN REPUBLIC":"DO","IRLANDA":"IE","IRELAND":"IE","AUSTRIA":"AT","ESTADOS UNIDOS":"US","UNITED STATES":"US","CANADA":"CA","MEXICO":"MX","SUECIA":"SE","SWEDEN":"SE","NORUEGA":"NO","NORWAY":"NO","REPUBLICA CHECA":"CZ","CZECH REPUBLIC":"CZ","RUSIA":"RU","RUSSIA":"RU"};
  var nameCode=names[normalized];if(nameCode)return{name:byCode[nameCode],code:nameCode};
  var text=[item&&item.city,item&&item.address,item&&item.postcode].join(" ").toLocaleLowerCase();
  var places=[
   {name:"Suecia",code:"SE",terms:["suecia","sweden","estocolmo","stockholm","västra frölunda","gotemburgo","gothenburg"]},
   {name:"Noruega",code:"NO",terms:["noruega","norway","oslo","bergen","trondheim"]},
   {name:"República Checa",code:"CZ",terms:["república checa","republica checa","czech republic","praga","prague"]},
   {name:"Rusia",code:"RU",terms:["rusia","russia","san petersburgo","saint petersburg","moscú","moscow"]},
   {name:"Austria",code:"AT",terms:["austria","viena","vienna","salzburgo","salzburg"]},
   {name:"Grecia",code:"GR",terms:["grecia","greece","atenas","athens","thessaloniki"]},
   {name:"Italia",code:"IT",terms:["italia","italy","venezia","venice","roma","rome","bolonia","bologna","nápoles","napoles","milan","milán","florencia","florence","turin","torino"]},
   {name:"Reino Unido",code:"GB",terms:["reino unido","united kingdom","london","londres","england","escocia","scotland","wales","manchester","birmingham","edinburgh","glasgow"]},
   {name:"España",code:"ES",terms:["españa","spain","madrid","barcelona","valencia","sevilla","malaga","málaga"]},
   {name:"Francia",code:"FR",terms:["francia","france","paris","parís","lyon","marseille","marsella","toulouse"]},
   {name:"Alemania",code:"DE",terms:["alemania","germany","frankfurt","fráncfort","berlin","berlín","munich","múnich","hamburg","hamburgo","cologne","colonia"]},
   {name:"Países Bajos",code:"NL",terms:["países bajos","netherlands","amsterdam","rotterdam","the hague","la haya","utrecht"]},
   {name:"Portugal",code:"PT",terms:["portugal","lisboa","lisbon","porto"]},
   {name:"Bélgica",code:"BE",terms:["bélgica","belgica","belgium","bruselas","brussels","amberes","antwerp","antwerpen","berchem","ghent","gante","liege","lieja"]},
   {name:"Suiza",code:"CH",terms:["suiza","switzerland","zurich","zúrich","geneva","ginebra","basel","basilea","bern","berna"]},
   {name:"República Dominicana",code:"DO",terms:["república dominicana","republica dominicana","dominican republic","santo domingo","santiago de los caballeros"]}
  ];
  for(var i=0;i<places.length;i++)if(places[i].terms.some(function(t){return text.indexOf(t)>=0;}))return places[i];
  return{name:"País no indicado",code:""};
 }
 function drawDirectoryFlag(code,x,y,w,h){
  var stripe;
  if(code==="IT"||code==="FR"||code==="BE"||code==="IE"){
   var colors=code==="IT"?[[0,146,70],[255,255,255],[206,43,55]]:code==="FR"?[[0,35,149],[255,255,255],[237,41,57]]:code==="BE"?[[0,0,0],[250,224,66],[237,41,57]]:[[22,155,98],[255,255,255],[255,136,62]];
   colors.forEach(function(col,i){doc.setFillColor.apply(doc,col);doc.rect(x+i*w/3,y,w/3,h,"F");});
  }else if(code==="GR"){
   for(var i=0;i<9;i++){doc.setFillColor.apply(doc,i%2===0?[13,94,175]:[255,255,255]);doc.rect(x,y+i*h/9,w,h/9,"F");}
   doc.setFillColor(13,94,175);doc.rect(x,y,w*.42,h*5/9,"F");
   doc.setFillColor(255,255,255);doc.rect(x+w*.17,y,w*.09,h*5/9,"F");doc.rect(x,y+h*2/9,w*.42,h/9,"F");
  }else if(code==="ES"||code==="DE"||code==="NL"||code==="RU"||code==="SE"||code==="AT"||code==="CZ"){
   var rows=code==="ES"?[[170,21,27],[241,191,0],[170,21,27]]:code==="DE"?[[0,0,0],[221,0,0],[255,206,0]]:code==="NL"?[[174,28,40],[255,255,255],[33,70,139]]:code==="SE"?[[0,106,167],[255,204,0],[0,106,167]]:code==="AT"?[[237,41,57],[255,255,255],[237,41,57]]:code==="CZ"?[[255,255,255],[255,255,255],[215,20,26]]:[[255,255,255],[0,57,166],[213,43,30]];
   rows.forEach(function(col,i){doc.setFillColor.apply(doc,col);doc.rect(x,y+i*h/3,w,h/3,"F");});
   if(code==="SE"){doc.setFillColor(0,106,167);doc.rect(x+w*.28,y,w*.12,h,"F");doc.rect(x,y+h*.42,w,h*.16,"F");doc.setFillColor(255,204,0);doc.rect(x+w*.31,y,w*.06,h,"F");doc.rect(x,y+h*.46,w,h*.08,"F");}
   if(code==="CZ"){doc.setFillColor(17,69,126);doc.triangle(x,y,x,y+h,x+w*.52,y+h/2,"F");}
  }else if(code==="NO"){
   doc.setFillColor(186,12,47);doc.rect(x,y,w,h,"F");doc.setFillColor(255,255,255);doc.rect(x+w*.27,y,w*.18,h,"F");doc.rect(x,y+h*.38,w,h*.24,"F");doc.setFillColor(0,32,91);doc.rect(x+w*.31,y,w*.10,h,"F");doc.rect(x,y+h*.43,w,h*.14,"F");
  }else if(code==="US"){
   for(var r=0;r<13;r++){doc.setFillColor(r%2===0?178:255,r%2===0?34:255,r%2===0?52:255);doc.rect(x,y+r*h/13,w,h/13,"F");}doc.setFillColor(60,59,110);doc.rect(x,y,w*.42,h*7/13,"F");
  }else if(code==="CA"){
   doc.setFillColor(255,255,255);doc.rect(x,y,w,h,"F");doc.setFillColor(213,0,50);doc.rect(x,y,w*.25,h,"F");doc.rect(x+w*.75,y,w*.25,h,"F");doc.setFillColor(213,0,50);doc.triangle(x+w*.5,y+h*.2,x+w*.38,y+h*.76,x+w*.62,y+h*.76,"F");
  }else if(code==="MX"){
   doc.setFillColor(0,104,71);doc.rect(x,y,w/3,h,"F");doc.setFillColor(255,255,255);doc.rect(x+w/3,y,w/3,h,"F");doc.setFillColor(206,17,38);doc.rect(x+2*w/3,y,w/3,h,"F");
  }else if(code==="EC"||code==="CO"){
   var colors=code==="EC"?[[255,221,0],[255,221,0],[0,56,147],[206,17,38]]:[[252,209,22],[37,61,142],[206,17,38]];
   colors.forEach(function(col,i){doc.setFillColor.apply(doc,col);doc.rect(x,y+i*h/colors.length,w,h/colors.length,"F");});
  }else if(code==="PE"){
   doc.setFillColor(208,28,45);doc.rect(x,y,w/3,h,"F");doc.setFillColor(255,255,255);doc.rect(x+w/3,y,w/3,h,"F");doc.setFillColor(208,28,45);doc.rect(x+2*w/3,y,w/3,h,"F");
  }else if(code==="AR"){
   [[116,172,223],[255,255,255],[116,172,223]].forEach(function(col,i){doc.setFillColor.apply(doc,col);doc.rect(x,y+i*h/3,w,h/3,"F");});
  }else if(code==="PT"){
   doc.setFillColor(0,102,0);doc.rect(x,y,w*.4,h,"F");doc.setFillColor(255,0,0);doc.rect(x+w*.4,y,w*.6,h,"F");
  }else if(code==="CH"){
   var side=Math.min(w,h),sx=x+(w-side)/2,sy=y+(h-side)/2;
   doc.setFillColor(220,20,45);doc.rect(sx,sy,side,side,"F");
   doc.setFillColor(255,255,255);doc.rect(sx+side*.39,sy+side*.19,side*.22,side*.62,"F");doc.rect(sx+side*.19,sy+side*.39,side*.62,side*.22,"F");
  }else if(code==="DO"){
   doc.setFillColor(0,45,98);doc.rect(x,y,w/2,h/2,"F");doc.setFillColor(206,17,38);doc.rect(x+w/2,y,w/2,h/2,"F");
   doc.setFillColor(206,17,38);doc.rect(x,y+h/2,w/2,h/2,"F");doc.setFillColor(0,45,98);doc.rect(x+w/2,y+h/2,w/2,h/2,"F");
   doc.setFillColor(255,255,255);doc.rect(x+w*.44,y,w*.12,h,"F");doc.rect(x,y+h*.39,w,h*.22,"F");
  }else if(code==="GB"){
   doc.setFillColor(1,33,105);doc.rect(x,y,w,h,"F");doc.setDrawColor(255,255,255);doc.setLineWidth(h*.27);doc.line(x,y,x+w,y+h);doc.line(x+w,y,x,y+h);doc.setDrawColor(200,16,46);doc.setLineWidth(h*.11);doc.line(x,y,x+w,y+h);doc.line(x+w,y,x,y+h);doc.setFillColor(255,255,255);doc.rect(x+w*.39,y,w*.22,h,"F");doc.rect(x,y+h*.36,w,h*.28,"F");doc.setFillColor(200,16,46);doc.rect(x+w*.44,y,w*.12,h,"F");doc.rect(x,y+h*.42,w,h*.16,"F");
  }else{
   doc.setFillColor(235,235,235);doc.rect(x,y,w,h,"F");
  }
  doc.setDrawColor(205,205,205);doc.setLineWidth(.15);doc.rect(x,y,w,h,"S");
 }
 function drawDirectoryPage(pageNumber,brandFavicon,adCreative){
  var selected=Array.isArray(window.EvofordPrintAdvertisers)?window.EvofordPrintAdvertisers:[];
  y=m;drawHeader();
  sans("bold",6.2,red);doc.text(en?"COMMUNITY DIRECTORY":"DIRECTORIO DE LA COMUNIDAD",m,y+1.8);
  y+=5.5;font("bold",a3?24:19,navy);
  doc.text(en?"A community connected across borders":"Una comunidad conectada más allá de las fronteras",m,y+5.5);
  y+=a3?10:8;font("italic",7,grey);
  doc.text(en?"Institutions, associations and businesses serving the Dominican community abroad.":"Instituciones, asociaciones y negocios que acompañan a la comunidad dominicana en el exterior.",m,y+1.8);
  y+=6;line(m,y,W-m,y,navy,.8);y+=7;
  var fallbackLabel=en?"FEATURED LISTING":"FICHA DESTACADA";
  var gap=a3?6:4,cardW=(U-gap*2)/3,cardH=a3?69:61;
  for(var i=0;i<3;i++){
   var item=selected[i]||null;
   var name=item?clean(item.name):(en?"Your organisation here":"Tu institución aquí");
   var city=item?clean(item.city):"",address=item?clean([item.address,item.postcode].filter(Boolean).join(", ")):"";
   var phone=item?clean(item.phone):"",description=item?clean(item.description):"";
   var country=directoryCountry(item||{}),x=m+i*(cardW+gap),yy=y,w=cardW;
   doc.setFillColor(255,255,255);doc.setDrawColor(204,211,216);doc.setLineWidth(.45);
   doc.roundedRect(x,yy,w,cardH,2.5,2.5,"FD");
   doc.setFillColor.apply(doc,navy);doc.roundedRect(x,yy,w,13,2.5,2.5,"F");
   doc.setFillColor.apply(doc,[196,151,53]);doc.roundedRect(x,yy+13,1.4,cardH-13,0.5,0.5,"F");
   doc.setFillColor.apply(doc,[196,151,53]);doc.circle(x+7,yy+6.5,3.2,"F");
   if(brandFavicon&&brandFavicon.data){
    try{doc.addImage(brandFavicon.data,"PNG",x+4,yy+2,6,6,undefined,"FAST");}catch(e){}
   }else{
    font("bold",5.2,[255,255,255]);doc.text("E",x+7,yy+6.8,{align:"center"});
   }
   sans("bold",4.4,[255,255,255]);
   doc.text(String(i+1).padStart(2,"0")+"  ·  "+(country.name||"COMUNIDAD").toLocaleUpperCase(),x+13,yy+7.8);
   drawDirectoryFlag(country.code,x+w-15,yy+3.2,9,5.5);
   sans("bold",4.5,red);
   var cat=clean(item&&item.category||fallbackLabel).toLocaleUpperCase();
   doc.text(wrapped(cat,4.5,w-8,"bold").slice(0,2),x+5,yy+20);
   font("bold",a3?11:8.8,navy);
   var nameSize=a3?11:8.8,nameLines=wrapped(name,nameSize,w-8,"bold");
   while(nameLines.length>3&&nameSize>(a3?8:7)){nameSize-=.4;nameLines=wrapped(name,nameSize,w-8,"bold");}
   font("bold",nameSize,navy);
   var nameY=yy+28,nameLH=a3?5:4;
   nameLines.slice(0,3).forEach(function(t,j){doc.text(t,x+4,nameY+j*nameLH);});
   var descY=nameY+Math.min(3,nameLines.length)*nameLH+2;
   if(description){
    sans("normal",a3?6:5.1,grey);
    wrapped(description,a3?6:5.1,w-8,"normal").slice(0,3).forEach(function(t,j){doc.text(t,x+4,descY+j*(a3?3.1:2.7));});
   }
   var dividerY=yy+cardH-14;
   line(x+4,dividerY,x+w-4,dividerY,[224,216,198],.3);
   sans("normal",a3?5.5:4.8,grey);
   var addressText=address||city||(en?"Address not provided":"Dirección no indicada");
   wrapped(addressText,a3?5.5:4.8,w-8,"normal").slice(0,2).forEach(function(t,j){doc.text(t,x+4,dividerY+4+j*(a3?3:2.5));});
   sans("bold",a3?5.6:4.8,red);
   var phoneText=phone?(en?"TEL ":"TEL. ")+phone:(en?"CONTACT DETAILS":"CONTACTO");
   doc.text(wrapped(phoneText,a3?5.6:4.8,w-8,"bold").slice(0,1),x+4,yy+cardH-2.8);
   if(city){sans("italic",4.3,grey);doc.text(city,x+w-4,yy+cardH-2.8,{align:"right"});}
  }
  var endY=y+cardH+9;
  var selectedAd=window.EvofordSelectedPrintAd||null;
  var chosenPlacement=selectedAd?String(selectedAd.print_placement||selectedAd.print_slot||selectedAd.placement||"").toLowerCase():"";
  var alreadyOnCover=!!selectedAd&&(!chosenPlacement||["sidebar","lateral","side","column","columna_lateral","cover","portada"].indexOf(chosenPlacement)>=0);
  if(selectedAd&&!alreadyOnCover){
   var adH=a3?27:22;
   doc.setFillColor(250,248,242);doc.setDrawColor(218,210,190);doc.roundedRect(m,endY,U,adH,1.5,1.5,"FD");
   if(adCreative&&adCreative.data){try{doc.addImage(adCreative.data,"JPEG",m+1,endY+1,U-2,adH-2,undefined,"FAST");}catch(e){}}
   doc.setFillColor.apply(doc,navy);doc.roundedRect(m+2,endY+2,24,5,1,1,"F");
   sans("bold",3.8,[255,255,255]);doc.text(en?"ADVERTISEMENT":"PUBLICIDAD",m+14,endY+5.4,{align:"center"});
   sans("bold",4.8,navy);doc.text(clean(selectedAd.campaign_title||"EVOFORD NEWS").slice(0,90),m+4,endY+adH-2.5);
   endY+=adH+4;
  }
  doc.setFillColor.apply(doc,navy);doc.roundedRect(m,endY,U,22,2,2,"F");
  sans("bold",5.5,[196,151,53]);doc.text(en?"THE DOMINICAN COMMUNITY ABROAD":"COMUNIDAD DOMINICANA EN EL EXTERIOR",m+6,endY+7);
  font("bold",a3?12:9.5,[255,255,255]);
  doc.text(en?"Institutions · Business · Community":"Instituciones · Negocios · Comunidad",m+6,endY+14);
  sans("normal",4.8,[235,235,235]);
  doc.text(en?"Connecting people and organisations across borders.":"Conectamos personas y organizaciones más allá de las fronteras.",W-m-6,endY+14,{align:"right"});
  var footerY=endY+29;line(m,footerY,W-m,footerY,navy,.65);
  sans("normal",5.6,grey);doc.text(en?"EVOFORD NEWS · COMMUNITY DIRECTORY":"EVOFORD NEWS · DIRECTORIO DE LA COMUNIDAD",m,footerY+4);
  folio(pageNumber);
 }
 function drawCards(layout){
  var label=en?"MORE STORIES":"OTRAS NOTICIAS";
  sans("bold",6.1,navy);doc.text(label,m,y+2);
  font("normal",5.2,grey);doc.text(storyNodes.length+" "+(en?"stories":"noticias"),W-m,y+2,{align:"right"});
  y+=4;line(m,y,W-m,y,rule,.25);y+=2;
  for(var row=0;row<3;row++){
   var start=y;
   for(var col=0;col<3;col++){
    var index=row*3+col,card=layout.cards[index];if(!card)continue;
    var x=card.x,cy=start;
    if(card.image&&card.image.data){try{doc.addImage(card.image.data,"JPEG",x,cy,card.width,layout.imageH,undefined,"FAST");}catch(e){}}
    cy+=layout.imageH+1;
    sans("bold",5.1,red);doc.text((card.category||"NEWS").slice(0,34),x,cy+1.5);cy+=2.4;
    font("bold",card.titleSize,ink);
    card.titleLines.forEach(function(t){doc.text(t,x,cy+2.3);cy+=a3?3.8:3.0;});
    cy+=.5;font("normal",card.summarySize,grey);
    card.summaryLines.forEach(function(t){doc.text(t,x,cy+2);cy+=a3?3.0:2.45;});
    line(x,start+layout.rowH,x+card.width,start+layout.rowH,rule,.2);
   }
   y=start+layout.rowH+(a3?3.2:2.3);
  }
 }
 
 function drawNewspaperGrid(){
  var cards=storyNodes.slice(0,9),gap=a3?8:6,colW=(U-gap)/2;
  var titleSize=a3?11:8.4,summarySize=a3?8:6.2;
  var prepared=cards.map(function(node,index){
   var title=clean(plain($("h2",node))),summary=clean(plain($("p",node)));
   var category=clean(plain($(".category",node))).toLocaleUpperCase();
   var titleLines=wrapped(title,titleSize,colW-1,"bold").slice(0,3);
   var summaryLines=wrapped(summary,summarySize,colW-1,"normal").slice(0,5);
   var height=3.8+3.2+titleLines.length*(a3?4.5:3.6)+summaryLines.length*(a3?3.3:2.75)+5.8;
   return{title:title,summary:summary,category:category,titleLines:titleLines,summaryLines:summaryLines,height:height};
  });
  var total=prepared.reduce(function(sum,item){return sum+item.height;},0),split=0,best=Infinity,acc=0;
  for(var i=1;i<prepared.length;i++){acc+=prepared[i-1].height;var diff=Math.abs(total-2*acc);if(diff<best){best=diff;split=i;}}
  var groups=[prepared.slice(0,split),prepared.slice(split)];
  for(var col=0;col<2;col++){
   var x=m+col*(colW+gap),cursor=y;
   groups[col].forEach(function(item){
    line(x,cursor,x+colW,cursor,navy,.7);cursor+=3.8;
    sans("bold",5.1,red);doc.text(item.category||"ACTUALIDAD",x,cursor);cursor+=3.5;
    font("bold",titleSize,ink);
    item.titleLines.forEach(function(value){doc.text(value,x,cursor+2.3);cursor+=a3?4.5:3.6;});
    font("normal",summarySize,grey);
    item.summaryLines.forEach(function(value){doc.text(value,x,cursor+1.8);cursor+=a3?3.3:2.75;});
    sans("italic",4.5,grey);doc.text("EVOFORD NEWS",x,cursor+1.6);
    cursor+=5.8;
   });
   line(x,cursor,x+colW,cursor,rule,.3);
  }
  y=H-m-10;
 }
 function drawFourStoryEditorialPage(entries,images,pageNumber,sectionTitle,top,bottom){
  var gap=a3?9:6,colW=(U-gap)/2,storyGap=a3?10:7,groupTop=top,storyH=(bottom-top-storyGap)/2;
  entries.slice(0,4).forEach(function(entry,index){
   var col=index%2,row=Math.floor(index/2),x=m+col*(colW+gap),y0=groupTop+row*(storyH+storyGap);
   if(col===1)line(x-gap/2,y0,x-gap/2,y0+storyH,[205,210,214],.3);
   var node=entry.node,img=images[entry.index]||null;
   var category=clean(plain($(".category",node))).toUpperCase()||"ACTUALIDAD";
   var title=clean(plain($("h2",node))),summary=clean(plain($("p",node)));
   sans("bold",5.2,red);doc.text(category.slice(0,36),x,y0+2);
   var photoW=colW*.38,photoH=a3?35:25,textX=x+photoW+4,textW=colW-photoW-4;
   if(img&&img.data){try{doc.addImage(img.data,"JPEG",x,y0+5,photoW,photoH,undefined,"FAST");}catch(e){}}
   var titleSize=a3?14:10.4,titleLines=wrapped(title,titleSize,textW,"bold");
   while(titleLines.length>4&&titleSize>(a3?11:8.4)){titleSize-=.4;titleLines=wrapped(title,titleSize,textW,"bold");}
   font("bold",titleSize,navy);
   var ty=y0+9,titleLH=a3?5.2:4.0;
   titleLines.slice(0,4).forEach(function(lineText,i){doc.text(lineText,textX,ty+i*titleLH);});
   var deckSize=a3?8.5:6.8,deckLines=wrapped(summary,deckSize,textW,"normal");
   font("normal",deckSize,ink);
   var dy=ty+Math.min(4,titleLines.length)*titleLH+2;
   deckLines.slice(0,a3?7:6).forEach(function(lineText,i){doc.text(lineText,textX,dy+i*(a3?3.6:2.9));});
   var bodyY=y0+photoH+9,bodyW=colW;
   var match=issueArticles.find(function(article){return articleTitle(article).toLocaleLowerCase()===title.toLocaleLowerCase();});
   var bodyBlocks=match?articleBlocks(match).filter(function(block){return block.type==="paragraph"||block.type==="quote";}):[];
   var bodyText=bodyBlocks.length?bodyBlocks[0].text:summary;
   var bodySize=a3?8.4:6.8,bodyLines=wrapped(bodyText,bodySize,bodyW,"normal");
   var maxBody=Math.max(3,Math.floor((y0+storyH-bodyY-5)/(a3?3.6:2.9)));
   font("normal",bodySize,grey);
   bodyLines.slice(0,maxBody).forEach(function(lineText,i){doc.text(lineText,x,bodyY+i*(a3?3.6:2.9));});
   sans("italic",4.7,grey);doc.text("EVOFORD NEWS",x,y0+storyH-2);
   line(x,y0+storyH+1,x+colW,y0+storyH+1,rule,.3);
  });
 }
 function drawNewsSectionPage(entries,images,pageNumber,sectionTitle){
  doc.addPage();doc.setFillColor(255,255,255);doc.rect(0,0,W,H,"F");
  var top=m;
  sans("bold",5.2,grey);
  doc.text(new Date().toLocaleDateString(en?"en-GB":"es-ES",{day:"numeric",month:"long",year:"numeric"}).toUpperCase(),m,top+2.5);
  doc.text(en?"EVOFORD NEWS · WEEKLY JOURNAL":"EVOFORD NEWS · REVISTA SEMANAL",W-m,top+2.5,{align:"right"});
  top+=4;line(m,top,W-m,top,navy,.8);top+=6;
  sans("bold",5.3,red);doc.text(en?"THE NEWSROOM":"ACTUALIDAD",m,top);
  top+=3;font("bold",a3?27:21,navy);doc.text(sectionTitle,m,top+5);top+=7;
  font("italic",a3?8:6.8,grey);
  doc.text(en?"Reporting, context and voices from our international community.":"Información, contexto y voces de nuestra comunidad internacional.",m,top+2);
  top+=5;line(m,top,W-m,top,navy,.8);top+=4;
  var bottom=H-m-12;
  var gap=a3?8:6,colGap=a3?8:6,gridCols=3;
  var cardW=(U-colGap*(gridCols-1))/gridCols;
  var available=bottom-top,rowGap=a3?5:3.5,rows=Math.ceil(entries.length/gridCols),rowH=Math.min(a3?88:72,(available-rowGap*(rows-1))/rows);
  var imageH=Math.min(a3?42:27,rowH*.36);
  entries.slice(0,9).forEach(function(entry,index){
   var row=Math.floor(index/gridCols),col=index%gridCols;
   var x=m+col*(cardW+colGap),y0=top+row*(rowH+rowGap);
   var node=entry.node,img=images[entry.index]||null;
   doc.setFillColor(252,250,246);doc.setDrawColor(224,220,211);doc.setLineWidth(.25);
   doc.roundedRect(x,y0,cardW,rowH,1.1,1.1,"FD");
   doc.setFillColor.apply(doc,navy);doc.rect(x,y0,cardW,1.2,"F");
   if(img&&img.data){try{doc.addImage(img.data,"JPEG",x+2,y0+3,cardW-4,imageH,undefined,"FAST");}catch(e){doc.setFillColor.apply(doc,pale);doc.rect(x+2,y0+3,cardW-4,imageH,"F");}}
   else{doc.setFillColor.apply(doc,pale);doc.rect(x+2,y0+3,cardW-4,imageH,"F");}
   var textX=x+4,textW=cardW-8,catY=y0+imageH+7;
   sans("bold",5.2,red);doc.text((clean(plain($(".category",node))).toUpperCase()||"ACTUALIDAD").slice(0,38),textX,catY);
   var title=clean(plain($("h2",node))),summary=clean(plain($("p",node)));
   var titleSize=a3?13:9.8,titleLines=wrapped(title,titleSize,textW,"bold");
   while(titleLines.length>3&&titleSize>(a3?10.5:7.8)){titleSize-=.4;titleLines=wrapped(title,titleSize,textW,"bold");}
   var titleY=catY+6,titleLH=a3?5:3.8;
   font("bold",titleSize,navy);
   titleLines.slice(0,3).forEach(function(value,i){doc.text(value,textX,titleY+i*titleLH);});
   var summaryY=titleY+Math.min(3,titleLines.length)*titleLH+2;
   var summarySize=a3?8:6.2,summaryLines=wrapped(summary,summarySize,textW,"normal");
   font("normal",summarySize,ink);
   summaryLines.slice(0,4).forEach(function(value,i){doc.text(value,textX,summaryY+i*(a3?3.5:2.7));});
   var creditY=y0+rowH-4;
   sans("italic",4.7,grey);doc.text("EVOFORD NEWS",textX,creditY);
   line(textX,creditY+1.5,x+cardW-4,creditY+1.5,rule,.25);
  });
  folio(pageNumber);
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
  var original=String(article.language||"es").toLowerCase().startsWith(en?"en":"es");
  var raw=en?(original?article.content:(article.content_en||"")):(original?article.content:(article.content_es||""));
  raw=String(raw||"").replace(/\\n/g,"\n").replace(/\r/g,"");
  if(/&lt;|&#0*60;|&#x0*3c;/i.test(raw)){var decoder=document.createElement("textarea");decoder.innerHTML=raw;raw=decoder.value;}
  var blocks=[];
  function add(type,text){text=clean(text);if(text)blocks.push({type:type,text:text});}
  if(/<\/?[a-z][^>]*>/i.test(raw)){
   var parsed=new DOMParser().parseFromString(raw,"text/html");
   function visit(node){
    if(node.nodeType===Node.TEXT_NODE){add("paragraph",node.nodeValue||"");return;}
    if(node.nodeType!==Node.ELEMENT_NODE)return;
    var tag=node.tagName.toLowerCase();
    if(/^h[1-4]$/.test(tag)){add("heading",node.textContent||"");return;}
    if(tag==="blockquote"){add("quote",node.textContent||"");return;}
    if(tag==="li"){add("list",node.textContent||"");return;}
    if(tag==="p"){add("paragraph",node.textContent||"");return;}
    if(tag==="br"){return;}
    Array.prototype.forEach.call(node.childNodes,visit);
   }
   Array.prototype.forEach.call(parsed.body.childNodes,visit);
  }else{
   raw.split(/\n\s*\n/).map(function(value){return clean(value.replace(/\n/g," "));}).filter(Boolean).forEach(function(value){add("paragraph",value);});
  }
  return blocks;
 }
 function drawFeaturePage(article,image,pageNumber){
  var original=String(article.language||"es").toLowerCase().startsWith(en?"en":"es");
  var title=clean(en?(original?article.title:(article.title_en||"")):(original?article.title:(article.title_es||"")));
  var category=clean(article.category||"ACTUALIDAD").toUpperCase();
  var summary=clean(en?(article.summary_en||article.summary_es||article.summary):(article.summary_es||article.summary||article.summary_en));
  var author=clean(article.author||"Evoford News").replace(/^POR\s+/i,"").replace(/^BY\s+/i,"");
  var blocks=articleBlocks(article);
  if(!blocks.length)throw new Error(en?"The selected story has no full article text in this language.":"La noticia seleccionada no contiene el texto completo en este idioma.");
  var dateText=new Date().toLocaleDateString(en?"en-GB":"es-ES",{day:"numeric",month:"long",year:"numeric"}).toUpperCase();
  var isOpinion=/OPINI[ÓO]N/.test(category),isBriefing=/BRIEFING/.test(category);
  var top=m,currentPage=pageNumber,cols=(isBriefing&&a3)?3:2,colGap=a3?7:6;
  var colW=(U-colGap*(cols-1))/cols,bottom=H-m-10;
  var bodySize=isBriefing?(a3?10.8:9.8):(a3?11.2:10.2);
  var records=[];
  function addSpacer(height){records.push({spacer:true,height:height});}
  blocks.forEach(function(block){
   var heading=block.type==="heading",quote=block.type==="quote",list=block.type==="list";
   var size=heading?bodySize+1.5:quote?bodySize+.25:bodySize;
   var style=heading?"bold":quote?"italic":"normal";
   var textValue=(list?"•  ":"")+block.text;
   var lines=wrapped(textValue,size,colW-(quote?2:0),style);
   if(heading)addSpacer(2.4);
   var lineHeight=heading?5.1:quote?4.55:4.25;
   lines.forEach(function(lineText){
    records.push({text:lineText,lines:[lineText],height:lineHeight,lineHeight:lineHeight,
     size:size,style:style,color:heading?navy:ink,type:heading?"heading":quote?"quote":"paragraph"});
   });
   addSpacer(heading?1.8:quote?2.1:1.7);
  });
  function drawMasthead(continuation){
   font("normal",5.8,grey);doc.text(dateText,m,top+2.2);
   doc.text(continuation?(en?"EVOFORD NEWS · CONTINUED":"EVOFORD NEWS · CONTINUACIÓN"):(isBriefing?"EVOFORD BRIEFING":isOpinion?(en?"EVOFORD NEWS · OPINION":"EVOFORD NEWS · OPINIÓN"):(en?"EVOFORD NEWS · IN-DEPTH NEWS":"EVOFORD NEWS · NOTICIA EN PROFUNDIDAD")),W-m,top+2.2,{align:"right"});
   top+=4;line(m,top,W-m,top,navy,.8);top+=2.8;
   font("italic",5.5,grey);doc.text(en?"THE GLOBAL NEWSPAPER · INFORMATION WITH CONTEXT":"EL PERIÓDICO GLOBAL · INFORMACIÓN CON CONTEXTO",W/2,top+1.5,{align:"center"});
   top+=4.4;font("bold",a3?34:29,ink);doc.text("EVOFORD NEWS",W/2,top+(a3?9:8),{align:"center"});
   top+=a3?12:10.2;font("italic",5.7,grey);doc.text(en?"News to understand the world":"Noticias para entender el mundo",W/2,top,{align:"center"});
   top+=2.8;line(m,top,W-m,top,navy,.9);top+=2.5;font("bold",5.5,navy);
   doc.text(en?"INTERNATIONAL · ECONOMY · SOCIETY · TECHNOLOGY · OPINION":"INTERNACIONAL · ECONOMÍA · SOCIEDAD · TECNOLOGÍA · OPINIÓN",W/2,top+1.6,{align:"center"});
   top+=4;line(m,top,W-m,top,rule,.25);top+=4;
  }
  function drawFooter(){folio(currentPage); }
  function makeColumns(pageRecords,startY,maxHeight){
   var total=pageRecords.reduce(function(sum,item){return sum+item.height;},0);
   var columns=[];
   if(cols===2){
    /* Reparto equilibrado por líneas: permite continuar párrafos largos sin
       invadir el pie de página ni desbordar una columna. */
    var cumulative=0,splitAt=0,bestDifference=Infinity;
    for(var i=1;i<pageRecords.length;i++){
     cumulative+=pageRecords[i-1].height;
     var difference=Math.abs(total-2*cumulative);
     if(difference<bestDifference){bestDifference=difference;splitAt=i;}
    }
    columns=[
     {items:pageRecords.slice(0,splitAt),height:pageRecords.slice(0,splitAt).reduce(function(s,item){return s+item.height;},0)},
     {items:pageRecords.slice(splitAt),height:pageRecords.slice(splitAt).reduce(function(s,item){return s+item.height;},0)}
    ];
   }else{
    var remaining=total,index=0;
    for(var c=0;c<cols;c++){
     var target=remaining/(cols-c),height=0,items=[];
     while(index<pageRecords.length){
      var item=pageRecords[index];
      if(items.length&&height+item.height>target&&c<cols-1)break;
      if(height+item.height>maxHeight&&items.length)break;
      items.push(item);height+=item.height;index++;
      if(height>=target&&c<cols-1)break;
     }
     columns.push({items:items,height:height});remaining-=height;
    }
   }
   var columnTop=startY;
   for(var c=0;c<cols;c++){
    var cx=m+c*(colW+colGap),cy=columnTop;
    if(c>0)line(cx-colGap/2,columnTop,cx-colGap/2,bottom,[218,222,226],.2);
    columns[c].items.forEach(function(item){
     if(item.spacer){cy+=item.height;return;}
     if(item.type==="heading"&&cy>columnTop+2)line(cx,cy-1,cx+colW,cy-1,rule,.25);
     if(item.type==="quote"){
      doc.setDrawColor.apply(doc,red);doc.setLineWidth(.55);doc.line(cx,cy,cx,cy+item.height);
     }
     font(item.style,item.size,item.color);
     var lineFactor=item.lineHeight/(item.size*25.4/72);
     doc.text(item.lines,cx+(item.type==="quote"?2:0),cy+item.lineHeight*.76,{
      align:"justify",maxWidth:colW-(item.type==="quote"?2:0),lineHeightFactor:lineFactor
     });
     cy+=item.height;
    });
   }
  }
  drawMasthead(false);
  font("bold",5.8,red);doc.text(category,m,top+1.8);top+=5;
  var titleSize=a3?31:25.5,titleLines=wrapped(title,titleSize,U,"bold");
  while(titleLines.length>3&&titleSize>(a3?22:17)){titleSize-=1;titleLines=wrapped(title,titleSize,U,"bold");}
  var titleLineH=titleSize*(a3?.43:.44);
  font("bold",titleSize,ink);
  titleLines.forEach(function(value){doc.text(value,m,top+titleLineH*.78);top+=titleLineH;});
  top+=2;
  line(m,top,W-m,top,navy,.55);top+=3;
  var photoW=U*(isOpinion?.43:isBriefing?.52:.66),infoX=m+photoW+4,infoW=U-photoW-4,heroH=isOpinion?(a3?68:43):isBriefing?(a3?76:48):(a3?88:54),bandTop=top;
  if(image&&image.data){
   try{doc.addImage(image.data,"JPEG",m,bandTop,photoW,heroH,undefined,"FAST");}
   catch(e){doc.setFillColor(239,242,245);doc.rect(m,bandTop,photoW,heroH,"F");}
  }else{doc.setFillColor(239,242,245);doc.rect(m,bandTop,photoW,heroH,"F");}
  line(infoX-2,bandTop,infoX-2,bandTop+heroH,navy,.45);
  font("bold",5.8,red);doc.text(isBriefing?"EVOFORD BRIEFING":isOpinion?(en?"THE ARGUMENT":"EL ANÁLISIS"):(en?"THE STORY":"EL REPORTAJE"),infoX,bandTop+3);
  var deckSize=isBriefing?(a3?9.5:8):(a3?10.5:8.8),deckLines=wrapped(summary||title,deckSize,infoW,"normal");
  font("normal",deckSize,ink);
  var deckY=bandTop+9,deckLineH=deckSize*.43;
  deckLines.slice(0,a3?15:12).forEach(function(value){doc.text(value,infoX,deckY+2);deckY+=deckLineH;});
  deckY+=2;
  line(infoX,deckY,infoX+infoW,deckY,rule,.3);deckY+=3;
  font("italic",5.8,grey);doc.text(wrapped((en?"BY ":"POR ")+author,5.8,infoW,"italic").slice(0,2),infoX,deckY+1.8);
  font("italic",4.8,grey);doc.text(en?"EVOFORD NEWS · EDITORIAL PHOTOGRAPH":"EVOFORD NEWS · FOTOGRAFÍA EDITORIAL",m,bandTop+heroH+2);
  top=bandTop+heroH+7;
  line(m,top,W-m,top,navy,.65);top+=5;
  var firstBodyTop=top-1,firstCapacity=bottom-firstBodyTop;
  /* Reservar el cuarto folio al reportaje y ajustar el texto para que no
     desborde a una quinta página. Se conserva el comienzo y la lectura
     en dos columnas del artículo. */
  /* Conservar el artículo completo y continuar en páginas adicionales si hace falta. */
  var remainingRecords=records.slice(),pageIndex=0;
  while(remainingRecords.length){
   var pageTop=pageIndex===0?firstBodyTop:0;
   if(pageIndex>0){
    drawFooter();doc.addPage();currentPage++;top=m;drawMasthead(true);
    font("bold",a3?13:11,ink);
    wrapped(title,a3?13:11,U,"bold").slice(0,2).forEach(function(value){doc.text(value,m,top+3.2);top+=a3?5.7:4.8;});
    top+=2;line(m,top,W-m,top,navy,.55);top+=5;
    font("bold",5.5,red);doc.text(en?"CONTINUED":"CONTINUACIÓN",m,top-1.5);
    pageTop=top+1;
   }
   var capacity=bottom-pageTop,capacityAll=capacity*cols,chunk=[],used=0;
   while(remainingRecords.length&&used+remainingRecords[0].height<=capacityAll){
    var next=remainingRecords.shift();chunk.push(next);used+=next.height;
   }
   if(!chunk.length&&remainingRecords.length){chunk.push(remainingRecords.shift());}
   makeColumns(chunk,pageTop,capacity);
   pageIndex++;
  }
  drawFooter();
 }
 function drawCompactEditorialPage(articles,images,pageNumber){
  doc.addPage();doc.setFillColor(255,255,255);doc.rect(0,0,W,H,"F");
  var top=m;
  sans("bold",5.5,grey);
  doc.text(new Date().toLocaleDateString(en?"en-GB":"es-ES",{day:"numeric",month:"long",year:"numeric"}).toUpperCase(),m,top+2.2);
  doc.text(en?"EVOFORD NEWS · EDITORIAL":"EVOFORD NEWS · EDICIÓN EDITORIAL",W-m,top+2.2,{align:"right"});
  top+=4;line(m,top,W-m,top,navy,.8);top+=4;
  font("bold",a3?28:23,navy);doc.text("EVOFORD NEWS",W/2,top+7,{align:"center"});top+=10;
  sans("normal",5.2,grey);doc.text(en?"INTERNATIONAL · ECONOMY · SOCIETY · TECHNOLOGY · OPINION":"INTERNACIONAL · ECONOMÍA · SOCIEDAD · TECNOLOGÍA · OPINIÓN",W/2,top+1,{align:"center"});
  top+=4;line(m,top,W-m,top,navy,.8);top+=5;
  sans("bold",5.5,red);doc.text(en?"THE EDITION":"REPORTAJES Y ANÁLISIS",m,top+1.5);top+=5;
  var gap=a3?8:5.5,cols=3,colW=(U-gap*2)/3;
  var footerTop=H-m-12,bodyBottom=footerTop-5;
  articles.slice(0,3).forEach(function(article,index){
   var x=m+index*(colW+gap),cy=top;
   if(index>0)line(x-gap/2,top,x-gap/2,bodyBottom,[205,210,214],.3);
   sans("bold",5.1,red);doc.text(clean(article.category||"ACTUALIDAD").toUpperCase().slice(0,32),x,cy+1.5);cy+=4;
   var img=images[index],imageH=Math.min(a3?37:27,Math.max(18,(bodyBottom-cy)*.17));
   if(img&&img.data){try{doc.addImage(img.data,"JPEG",x,cy,colW,imageH,undefined,"FAST");}catch(e){}}
   cy+=imageH+3;
   var title=clean(en?(article.title_en||article.title_es||article.title):(article.title_es||article.title||article.title_en));
   var titleSize=a3?15:11.8,titleLines=wrapped(title,titleSize,colW,"bold");
   while(titleLines.length>4&&titleSize>(a3?11:8.5)){titleSize-=.5;titleLines=wrapped(title,titleSize,colW,"bold");}
   var titleMax=4,titleLH=titleSize*.43;
   font("bold",titleSize,navy);
   titleLines.slice(0,titleMax).forEach(function(t){doc.text(t,x,cy+titleLH*.8);cy+=titleLH;});
   if(titleLines.length>titleMax){doc.text("…",x,cy+titleLH*.8);cy+=titleLH;}
   cy+=1.5;line(x,cy,x+colW,cy,navy,.45);cy+=3;
   var summary=clean(en?(article.summary_en||article.summary_es||article.summary):(article.summary_es||article.summary||article.summary_en));
   var deckSize=a3?8.8:7.2,deckLines=wrapped(summary,deckSize,colW,"italic"),deckMax=4;
   font("italic",deckSize,grey);
   deckLines.slice(0,deckMax).forEach(function(t){doc.text(t,x,cy+deckSize*.38);cy+=deckSize*.43;});
   if(deckLines.length>deckMax){doc.text("…",x,cy+deckSize*.38);cy+=deckSize*.43;}
   cy+=1.5;
   var author=clean(article.author||"Evoford News").replace(/^POR\s+/i,"").replace(/^BY\s+/i,"");
   sans("italic",4.8,grey);doc.text((en?"BY ":"POR ")+wrapped(author,4.8,colW,"italic")[0],x,cy+1);cy+=4;
   line(x,cy,x+colW,cy,rule,.25);cy+=3;
   var blocks=articleBlocks(article),bodySize=a3?8.6:7.1,lineH=a3?3.65:3.0;
   var maxLines=Math.max(0,Math.floor((bodyBottom-cy-1)/lineH)),rendered=0,wasCut=false;
   for(var bi=0;bi<blocks.length&&rendered<maxLines;bi++){
    var block=blocks[bi],isHeading=block.type==="heading",isQuote=block.type==="quote",isList=block.type==="list";
    var size=isHeading?bodySize+.5:bodySize,style=isHeading?"bold":isQuote?"italic":"normal";
    var value=(isList?"• ":"")+block.text,lines=wrapped(value,size,colW-(isQuote?1.5:0),style);
    var available=maxLines-rendered;
    if(lines.length>available){lines=lines.slice(0,available);wasCut=true;}
    font(style,size,isHeading?navy:ink);
    if(isHeading&&cy>top+imageH+12)line(x,cy-1,x+colW,cy-1,rule,.2);
    if(wasCut&&lines.length)lines[lines.length-1]=lines[lines.length-1].replace(/[.,;:!?]?$/,"")+"…";
    // Justify body paragraphs across the full column width; headings and quotations keep their editorial alignment.
    doc.text(lines,x+(isQuote?1.5:0),cy+lineH*.76,{
     align:(isHeading||isQuote||isList)?"left":"justify",
     maxWidth:colW-(isQuote?1.5:0),
     lineHeightFactor:lineH/(size*25.4/72)
    });
    cy+=lines.length*lineH;rendered+=lines.length;
    if(lines.length<wrapped(value,size,colW-(isQuote?1.5:0),style).length)break;
    if(rendered<maxLines){cy+=isHeading?1.2:1;rendered+=isHeading?0:0;}
   }
   // Fixed baseline: nothing is allowed to enter the footer reserve.
   line(x,bodyBottom+1,x+colW,bodyBottom+1,rule,.25);
  });
  line(m,footerTop,W-m,footerTop,navy,.65);
  sans("normal",5.5,grey);doc.text(en?"EVOFORD NEWS · PRINT EDITION":"EVOFORD NEWS · EDICIÓN IMPRESA",m,footerTop+4);
  doc.text(String(pageNumber).padStart(2,"0"),W-m,footerTop+4,{align:"right"});
 }

 function footer(){
  var fy=H-m-3;
  line(m,fy-3,W-m,fy-3,navy,.65);
  font("normal",5.5,grey);doc.text(en?"EVOFORD NEWS · PRINT EDITION":"EVOFORD NEWS · EDICIÓN IMPRESA",m,fy);
  doc.text(String(doc.internal.getNumberOfPages()).padStart(2,"0"),W-m,fy,{align:"right"});
 }
 var selectedFeature=featureArticle();
 var allArticles=Array.isArray(window.EvofordEditionArticles)?window.EvofordEditionArticles:[];
 var issueArticles=allArticles.slice(0,12);
 /* El titular principal procede siempre de articles[0], igual que el render del lector.
    No depender de comparar textos traducidos: entidades HTML, signos o traducciones
    pueden hacer que falle la coincidencia y dejar la portada solo con la entradilla. */
 var leadFullArticle=allArticles[0]||issueArticles.find(function(article){
  var candidate=clean(en?(article.title_en||article.title_es||article.title):(article.title_es||article.title||article.title_en));
  return candidate&&candidate.toLocaleLowerCase()===leadTitle.toLocaleLowerCase();
 })||null;
 var leadFullImageIndex=2+storyNodes.length;
 var coverExtraArticles=issueArticles.filter(function(article){var title=clean(en?(article.title_en||article.title_es||article.title):(article.title_es||article.title||article.title_en));return title&&title.toLocaleLowerCase()!==leadTitle.toLocaleLowerCase()&&!side.some(function(item){return clean(item.title).toLocaleLowerCase()===title.toLocaleLowerCase();});}).slice(0,3);
 var fullStories=issueArticles.filter(function(article){
  var original=String(article.language||"es").toLowerCase().startsWith(en?"en":"es");
  var body=en?(original?article.content:(article.content_en||"")):(original?article.content:(article.content_es||""));
  var title=clean(en?(original?article.title:(article.title_en||"")):(original?article.title:(article.title_es||"")));
  return article!==leadFullArticle&&title&&title.toLocaleLowerCase()!==leadTitle.toLocaleLowerCase()&&String(body||"").replace(/\\n/g," ").trim().length>0;
 });
 function articleTitle(article){var original=String(article.language||"es").toLowerCase().startsWith(en?"en":"es");return clean(en?(original?article.title:(article.title_en||"")):(original?article.title:(article.title_es||"")));}
 function articleCategory(article){return clean(article.category||"").toLocaleUpperCase();}
 function isOpinionArticle(article){return /OPINI[ÓO]N|OPINION|ANÁLISIS|ANALISIS/.test(articleCategory(article));}
 function isBriefingArticle(article){return /BRIEFING/.test(articleCategory(article))||/EVOFORD BRIEFING/i.test(articleTitle(article));}
 function isNewsArticle(article){return !isOpinionArticle(article)&&!isBriefingArticle(article);}
 var editorialStories=[];
 function addEditorialStory(article){
  if(!article)return;
  var title=articleTitle(article).toLocaleLowerCase();
  if(title&&editorialStories.every(function(existing){return articleTitle(existing).toLocaleLowerCase()!==title;}))editorialStories.push(article);
 }
 /* Orden editorial fijo: noticia desarrollada, opinión y Evoford Briefing.
    Si no existe un Briefing publicado, se completa con el siguiente artículo íntegro. */
 addEditorialStory(fullStories.find(isNewsArticle));
 addEditorialStory(fullStories.find(isOpinionArticle));
 addEditorialStory(fullStories.find(isBriefingArticle));
 fullStories.forEach(addEditorialStory);
 /* La portada queda en la página 1. Las páginas siguientes priorizan lectura
    completa: tres artículos editoriales, uno por página, antes del panorama. */
 if(selectedFeature){
  var selectedTitle=clean(en?(selectedFeature.title_en||selectedFeature.title_es||selectedFeature.title):(selectedFeature.title_es||selectedFeature.title||selectedFeature.title_en));
  if(selectedTitle.toLocaleLowerCase()!==leadTitle.toLocaleLowerCase()){
   var selectedIndex=fullStories.findIndex(function(article){
    return (article.id&&article.id===selectedFeature.id)||(article.slug&&article.slug===selectedFeature.slug);
   });
   if(selectedIndex>0){fullStories.unshift(fullStories.splice(selectedIndex,1)[0]);}
   else if(selectedIndex<0){fullStories.unshift(selectedFeature);}
  }
 }
 fullStories=editorialStories.slice(0,3);
 var leadAspect=(U*.69)/(a3?135:99);
 var cardImageJobs=storyNodes.map(function(node){
  var img=$("img",node),cw=(U-(a3?8:6))/2;
  return cropImage(img&&(img.currentSrc||img.src),cw/(a3?66:47));
 });
 var fullStoryImageJobs=fullStories.map(function(article){
  var compactColW=(U-(a3?16:11))/3;
  return cropImage(article.image_url,compactColW/(a3?37:27));
 });
 var coverExtraImageJobs=coverExtraArticles.map(function(article){return cropImage(article.image_url,((U-10)/3)/(a3?20:15));});
 var brandFaviconJob=cropCircularImage("https://www.evoford.com/img/favicon-32.png");
 var selectedPrintAd=window.EvofordSelectedPrintAd||null;
 var printAdImageJob=selectedPrintAd?loadPrintAdImage(selectedPrintAd.creative_url):Promise.resolve(null);
 var imageJobs=[cropImage(leadImg&&(leadImg.currentSrc||leadImg.src),16/9),cropImage(leadImg&&(leadImg.currentSrc||leadImg.src),leadAspect)].concat(cardImageJobs,fullStoryImageJobs,coverExtraImageJobs,[leadFullArticle?cropImage(leadFullArticle.image_url,leadAspect):Promise.resolve(null),brandFaviconJob,printAdImageJob]);
 return Promise.all(imageJobs).then(function(images){
  window.EvofordPrintAdCreative=images[images.length-1]||null;
  var coverImageStart=2+storyNodes.length+fullStoryImageJobs.length;
  drawMagazineCover(images[0],images.slice(coverImageStart,coverImageStart+coverExtraImageJobs.length));
  var storyImageStartFeature=2+storyNodes.length;
  if(fullStories.length)drawCompactEditorialPage(fullStories,images.slice(storyImageStartFeature,storyImageStartFeature+fullStories.length),doc.internal.getNumberOfPages()+1);
  var featuredTitles=fullStories.map(function(article){return clean(en?(article.title_en||article.title_es||article.title):(article.title_es||article.title||article.title_en)).toLocaleLowerCase();});
  var secondaryStories=storyNodes.map(function(node,index){return{node:node,index:index,title:clean(plain($('h2',node)))};}).filter(function(entry){
   return entry.title&&entry.title.toLocaleLowerCase()!==leadTitle.toLocaleLowerCase()&&featuredTitles.indexOf(entry.title.toLocaleLowerCase())<0;
  });
  var sectionPage=doc.internal.getNumberOfPages()+1,storyImageStart=2;
  if(secondaryStories.length){
   drawNewsSectionPage(secondaryStories.slice(0,9),images.slice(storyImageStart,storyImageStart+storyNodes.length),sectionPage,en?'News & current affairs':'Noticias y actualidad');
  }
  doc.addPage();
  drawDirectoryPage(doc.internal.getNumberOfPages(),images[images.length-2],images[images.length-1]);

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
function readyGenerate(returnDocument,includeFeature){var ready=window.EvofordPrintAdvertisersReady||Promise.resolve([]);return Promise.resolve(ready).then(function(){return generate(returnDocument,includeFeature);});}

function previewCover(){
 var panel=document.getElementById("coverPreviewPanel"),status=document.getElementById("coverPreviewStatus"),pagesHost=document.getElementById("coverPreviewPages");
 if(!panel||!pagesHost)return Promise.resolve(null);
 panel.hidden=false;
 pagesHost.innerHTML="";
 status.textContent="Generando el PDF completo de la edición…";
 return readyGenerate(true,false).then(function(doc){
  if(!doc)throw new Error("No se pudo crear el documento PDF.");
  var pdfjs=window.pdfjsLib||window["pdfjs-dist/build/pdf"];
  if(!pdfjs||!pdfjs.getDocument)throw new Error("El visor PDF no está disponible.");
  return pdfjs.getDocument({data:doc.output("arraybuffer"),disableWorker:true}).promise.then(function(pdf){
   var pageNumbers=Array.from({length:pdf.numPages},function(_,i){return i+1;});
   status.textContent="Renderizando "+pdf.numPages+" páginas del PDF…";
   return pageNumbers.reduce(function(chain,pageNumber){
    return chain.then(function(){
     return pdf.getPage(pageNumber).then(function(page){
      var base=page.getViewport({scale:1}),scale=Math.min(1.7,1050/base.width),viewport=page.getViewport({scale:scale});
      var canvas=document.createElement("canvas");
      canvas.width=Math.round(viewport.width);canvas.height=Math.round(viewport.height);
      canvas.style.cssText="display:block;width:100%;height:auto;max-width:900px;background:#fff;box-shadow:0 3px 14px #18283a33";
      canvas.setAttribute("aria-label","Página "+pageNumber+" de "+pdf.numPages);
      var wrapper=document.createElement("div");
      wrapper.style.cssText="width:100%;display:grid;justify-items:center;gap:6px";
      var label=document.createElement("div");
      label.textContent="PÁGINA "+pageNumber+" / "+pdf.numPages;
      label.style.cssText="font:600 11px Arial,sans-serif;letter-spacing:.08em;color:#65717d";
      wrapper.appendChild(label);wrapper.appendChild(canvas);pagesHost.appendChild(wrapper);
      return page.render({canvasContext:canvas.getContext("2d"),viewport:viewport}).promise;
     });
    });
   },Promise.resolve()).then(function(){
    status.textContent="Edición completa lista · "+pdf.numPages+" páginas · "+(paper()==="a3"?"A3":"A4")+" · PDF generado con el mismo motor de exportación.";
    panel.scrollIntoView({behavior:"smooth",block:"start"});
    return true;
   });
  });
 }).catch(function(error){
  console.error("Evoford full edition preview:",error);
  status.textContent="Error en la vista previa: "+String(error.message||error);
  return null;
 });
}
var previewButton=document.getElementById("previewCoverBtn");
if(previewButton)previewButton.addEventListener("click",previewCover);
var refreshPreviewButton=document.getElementById("refreshCoverPreviewBtn");
if(refreshPreviewButton)refreshPreviewButton.addEventListener("click",previewCover);
var closePreviewButton=document.getElementById("closeCoverPreviewBtn");
if(closePreviewButton)closePreviewButton.addEventListener("click",function(){var panel=document.getElementById("coverPreviewPanel");if(panel)panel.hidden=true;});
window.EvoPrintController={setSize:function(){return paper();},print:function(){return readyGenerate(false,false);},createDocument:function(){return readyGenerate(true,false);},createSocialDocument:function(){return readyGenerate(true,false);},createCampaignDocument:function(){return readyGenerate(true,true);}};
})();