(function(){
  "use strict";
  function selected(el){return {a:el.selectionStart,b:el.selectionEnd,text:el.value.slice(el.selectionStart,el.selectionEnd)};}
  function esc(s){return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");}
  function apply(el,kind){
    var r=selected(el),raw=r.text||"Escribe aquí",safe=esc(raw),html="";
    if(kind==="bold")html="<strong>"+(r.text?safe:"texto en negrita")+"</strong>";
    else if(kind==="italic")html="<em>"+(r.text?safe:"texto en cursiva")+"</em>";
    else if(kind==="underline")html="<u>"+(r.text?safe:"texto subrayado")+"</u>";
    else if(kind==="h2"||kind==="h3")html="<"+kind+">"+safe+"</"+kind+">";
    else if(kind==="paragraph"||kind==="justify")html="<p>"+safe.replace(/\n/g," ")+"</p>";
    else if(kind==="ul"||kind==="ol"){var tag=kind==="ul"?"ul":"ol";html="<"+tag+">"+raw.split(/\n+/).filter(Boolean).map(function(x){return "<li>"+esc(x)+"</li>";}).join("")+"</"+tag+">";}
    else if(kind==="quote")html="<blockquote><p>"+safe.replace(/\n/g," ")+"</p></blockquote>";
    else if(kind==="link"){var url=window.prompt("Dirección del enlace (https://…):","https://");if(!url)return;if(!/^https?:\/\//i.test(url)){window.alert("Usa una dirección http:// o https://");return;}html='<a href="'+url.replace(/&/g,"&amp;").replace(/"/g,"&quot;")+'" target="_blank" rel="noopener">'+(r.text?safe:url)+'</a>';}
    else if(kind==="unlink")html=raw.replace(/<\/?a\b[^>]*>/gi,"");
    else if(kind==="hr")html="<hr>";
    else if(kind==="clear")html=raw.replace(/<[^>]*>/g,"");
    if(!html)return;
    el.setRangeText(html,r.a,r.b,"select");el.dispatchEvent(new Event("input",{bubbles:true}));el.focus();
  }
  document.addEventListener("click",function(e){var b=e.target.closest(".rich-toolbar [data-format]");if(!b)return;e.preventDefault();var t=b.closest(".rich-toolbar"),el=t&&document.getElementById(t.getAttribute("data-editor"));if(el)apply(el,b.getAttribute("data-format"));});
})();