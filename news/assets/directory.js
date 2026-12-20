(()=>{const URL="https://poywsdigujbarvnzbfnz.supabase.co",KEY="sb_publishable_1t7gv1Y9-6HHwMqW5E343A_51GH_L7f";const client=window.supabase?.createClient?window.supabase.createClient(URL,KEY):null;const list=document.getElementById("directoryList"),search=document.getElementById("directorySearch"),filter=document.getElementById("directoryCategory"),countryFilter=document.getElementById("directoryCountry"),cityFilter=document.getElementById("directoryCity"),mapPanel=document.getElementById("directoryMapPanel"),mapNote=document.getElementById("directoryMapNote"),cardsBtn=document.getElementById("directoryCardsView"),mapBtn=document.getElementById("directoryMapView"),form=document.getElementById("directoryForm"),message=document.getElementById("directoryMessage");let rows=[],map=null,cluster=null,currentView="cards",mapRenderToken=0;const geocodeCache=new Map();let geocodeQueue=Promise.resolve();
const esc=v=>String(v||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const cityCoords={"Madrid, España":[40.4168,-3.7038],"Barcelona, España":[41.3874,2.1686],"Valencia, España":[39.4699,-0.3763],"Sevilla, España":[37.3891,-5.9845],"Santa Cruz de Tenerife, España":[28.4636,-16.2518],"Londres, Reino Unido":[51.5072,-0.1276],"Amberes, Bélgica":[51.2194,4.4025],"Bruselas, Bélgica":[50.8503,4.3517],"Amstelveen, Países Bajos":[52.3008,4.8632],"La Haya, Países Bajos":[52.0705,4.3007],"Atenas, Grecia":[37.9838,23.7275],"Berlín, Alemania":[52.52,13.405],"Frankfurt, Alemania":[50.1109,8.6821],"Hamburgo, Alemania":[53.5511,9.9937],"Berna, Suiza":[46.948,7.4474],"Zúrich, Suiza":[47.3769,8.5417],"Estocolmo, Suecia":[59.3293,18.0686],"Florencia, Italia":[43.7696,11.2558],"Génova, Italia":[44.4056,8.9463],"Milán, Italia":[45.4642,9.19],"Roma, Italia":[41.9028,12.4964],"Lyon, Francia":[45.764,4.8357],"Marsella, Francia":[43.2965,5.3698],"París, Francia":[48.8566,2.3522],"Praga, República Checa":[50.0755,14.4378],"Viena, Austria":[48.2082,16.3738],"San Petersburgo, Rusia":[59.9311,30.3609]};
const countryNames={GB:"Reino Unido",DE:"Alemania",IT:"Italia",BE:"Bélgica",ES:"España",FR:"Francia",NL:"Países Bajos",PT:"Portugal",CH:"Suiza",GR:"Grecia",DO:"República Dominicana",IE:"Irlanda",AT:"Austria",US:"Estados Unidos",CA:"Canadá",MX:"México",SE:"Suecia",NO:"Noruega",CZ:"República Checa",RU:"Rusia",OTHER:"Otro país"};
const countryCodes=Object.fromEntries(Object.entries(countryNames).flatMap(([code,name])=>[[code,code],[name.toLocaleLowerCase("es"),code]]));
Object.assign(cityCoords,{"Viena, Austria":[48.2082,16.3738],"Ginebra, Suiza":[46.2044,6.1432],"Ámsterdam, Países Bajos":[52.3676,4.9041],"Santo Domingo, República Dominicana":[18.4861,-69.9312],"En línea · República Dominicana":[18.4861,-69.9312],"Servicios en el exterior, República Dominicana":[18.4861,-69.9312],"Servicios nacionales y en línea, República Dominicana":[18.4861,-69.9312],"Inglaterra, Reino Unido":[52.3555,-1.1743]});
Object.assign(cityCoords,{
"Viena, Austria":[48.2082,16.3738],
"Ginebra, Suiza":[46.2044,6.1432],
"Berna, Suiza":[46.948,7.4474],
"Zúrich, Suiza":[47.3769,8.5417],
"Praga, República Checa":[50.0755,14.4378],
"Frankfurt, Alemania":[50.1109,8.6821],
"Hamburgo, Alemania":[53.5511,9.9937],
"Berlín, Alemania":[52.52,13.405],
"Barcelona, España":[41.3874,2.1686],
"Madrid, España":[40.4168,-3.7038],
"Valencia, España":[39.4699,-0.3763],
"París, Francia":[48.8566,2.3522],
"Lyon, Francia":[45.764,4.8357],
"Marsella, Francia":[43.2965,5.3698],
"Londres, Reino Unido":[51.5072,-0.1276],
"Atenas, Grecia":[37.9838,23.7275],
"Roma, Italia":[41.9028,12.4964],
"Milán, Italia":[45.4642,9.19],
"Génova, Italia":[44.4056,8.9463],
"Florencia, Italia":[43.7696,11.2558],
"Bolonia, Italia":[44.4949,11.3426],
"Amstelveen, Países Bajos":[52.3008,4.8632],
"La Haya, Países Bajos":[52.0705,4.3007],
"Amberes, Bélgica":[51.2194,4.4025],
"Berchem, Bélgica":[51.1911,4.4333],
"Bruselas, Bélgica":[50.8503,4.3517],
"Estocolmo, Suecia":[59.3293,18.0686],
"Västra Frölunda, Suecia":[57.6467,11.9297],
"Torre del Mar, España":[36.7425,-4.0928],
"Santo Domingo, República Dominicana":[18.4861,-69.9312]
});
const countryCoords={AT:[47.5162,14.5501],BE:[50.5039,4.4699],CH:[46.8182,8.2275],CZ:[49.8175,15.473],DE:[51.1657,10.4515],DO:[18.7357,-70.1627],ES:[40.4637,-3.7492],FR:[46.2276,2.2137],GB:[55.3781,-3.436],GR:[39.0742,21.8243],IT:[41.8719,12.5674],NL:[52.1326,5.2913],NO:[60.472,8.4689],RU:[61.524,105.3188],SE:[60.1282,18.6435]};

const countryLabel=value=>countryNames[value]||value||"";
Object.assign(cityCoords,{
"Ávila, España":[40.6565,-4.6818],"Guadalajara, España":[40.6333,-3.1667],"Torre del Mar, España":[36.7425,-4.0928],
"Saint-Denis, Francia":[48.9362,2.3574],"Lille, Francia":[50.6292,3.0573],
"Bolonia, Italia":[44.4949,11.3426],"Nápoles, Italia":[40.8518,14.2681],"Venecia, Italia":[45.4408,12.3155],
"Amstelveen, Países Bajos":[52.3008,4.8632],"Oslo, Noruega":[59.9139,10.7522],
"Västra Frölunda, Suecia":[57.6467,11.9297],"Gossau, Zúrich, Suiza":[47.3055,8.7581]
});
const countryOf=(country,city)=>{const raw=String(country||"").trim();if(raw)return countryLabel(raw);const legacy=String(city||"");return legacy.includes(",")?legacy.split(",").slice(1).join(",").trim():"";};
const cityName=city=>String(city||"").split(",")[0].trim();
const mapCityKey=(city,country)=>cityName(city)+", "+countryOf(country,city);
const cityCoordsByName={"Viena":[48.2082,16.3738],"Amberes":[51.2194,4.4025],"Berchem":[51.1911,4.4333],"Bruselas":[50.8503,4.3517],"Zúrich":[47.3769,8.5417],"Berna":[46.948,7.4474],"Praga":[50.0755,14.4378],"Frankfurt":[50.1109,8.6821],"Hamburgo":[53.5511,9.9937],"Berlín":[52.52,13.405],"Barcelona":[41.3874,2.1686],"Madrid":[40.4168,-3.7038],"Valencia":[39.4699,-0.3763],"Marsella":[43.2965,5.3698],"Lyon":[45.764,4.8357],"París":[48.8566,2.3522],"Londres":[51.5072,-0.1276],"Atenas":[37.9838,23.7275],"Florencia":[43.7696,11.2558],"Génova":[44.4056,8.9463],"Milán":[45.4642,9.19],"Roma":[41.9028,12.4964],"Amstelveen":[52.3008,4.8632],"La Haya":[52.0705,4.3007],"Västra Frölunda":[57.6467,11.9297],"Estocolmo":[59.3293,18.0686]};
const coordsOf=(city,country)=>cityCoordsByName[String(city||"").trim()]||cityCoords[mapCityKey(city,country)]||cityCoords[String(city||"").trim()+", "+countryOf(country,city)]||cityCoords[String(city||"").trim()]||countryCoords[String(country||"").toUpperCase()]||null;
const localize=x=>{if(window.EvoDirectoryLanguage?.lang!=="en"||x.slug!=="evosustain-ltd-asesoria-privada-reino-unido")return x;return {...x,name:"EvoSustain Ltd | Private Advisory",description:"Independent, practical and personal guidance for individuals and entrepreneurs dealing with residence, education, finance, company formation and essential services in the United Kingdom. This is an independent service and is separate from the EvoSustain digital platform. Areas of support include residence and administrative procedures (settled or pre-settled status, National Insurance number and HMRC); banking, accounts and credit reports; DVLA, PCO, insurance, fines and NHS/GP registration; university and course choices, UCAS, personal statements and Student Finance preparation; UK Ltd company formation, UKIPO/EUIPO trade mark preparation and initial Amazon UK and Europe setup. Initial 45–60 minute consultation, action plan, written summary, document checklist and ongoing support are available. General guidance on UK debt options includes IVA, DRO, bankruptcy, DMP and Breathing Space. This service is not a law firm, regulated immigration adviser, regulated financial or debt adviser, insolvency practitioner or trade mark agent. It does not provide regulated legal, financial, insolvency, trade mark or immigration advice, and does not submit applications on behalf of clients. For individual regulated advice, clients should consult an authorised professional.",services:["UK residence and administrative procedures","National Insurance number and HMRC support","Bank accounts and credit report guidance","DVLA, PCO, NHS and GP registration","Education, UCAS and Student Finance preparation","UK Ltd company formation guidance","UKIPO and EUIPO trade mark preparation","Amazon UK and Europe initial setup","General guidance on debt options","Consultations and action plans"]};};
const countryEnglish={"Reino Unido":"United Kingdom","España":"Spain","Bélgica":"Belgium","Países Bajos":"Netherlands","Grecia":"Greece","Alemania":"Germany","Suiza":"Switzerland","Suecia":"Sweden","Italia":"Italy","Francia":"France","República Checa":"Czechia","Austria":"Austria","Rusia":"Russia"};const cityEnglish={"Londres":"London","Madrid":"Madrid","Barcelona":"Barcelona","Valencia":"Valencia","Sevilla":"Seville","Santa Cruz de Tenerife":"Santa Cruz de Tenerife","Amberes":"Antwerp","Bruselas":"Brussels","La Haya":"The Hague","Atenas":"Athens","Berlín":"Berlin","Berna":"Bern","Zúrich":"Zurich","Estocolmo":"Stockholm","Florencia":"Florence","Génova":"Genoa","Milán":"Milan","Roma":"Rome","París":"Paris","Praga":"Prague","San Petersburgo":"Saint Petersburg"};const localCountry=x=>window.EvoDirectoryLanguage?.lang==="en"?(countryEnglish[x]||x):x;const localCity=x=>{if(window.EvoDirectoryLanguage?.lang!=="en")return x;const p=String(x||"").split(",");return (cityEnglish[p[0]]||p[0])+(p.length>1?", "+localCountry(p.slice(1).join(",").trim()):"");};function populateFilters(){
 const en=window.EvoDirectoryLanguage?.lang==="en",selectedCountry=countryFilter.value;
 const countries=[...new Set(rows.map(x=>countryOf(x.country,x.city)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es"));
 const cities=[...new Set(rows.filter(x=>!selectedCountry||countryOf(x.country,x.city)===selectedCountry).map(x=>x.city).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es"));
 countryFilter.innerHTML='<option value="">'+(en?"All countries":"Todos los países")+'</option>'+countries.map(x=>'<option value="'+esc(x)+'">'+esc(localCountry(x))+'</option>').join("");
 countryFilter.value=selectedCountry;
 const selectedCity=cityFilter.value;
 cityFilter.innerHTML='<option value="">'+(en?"All cities":"Todas las ciudades")+'</option>'+cities.map(x=>'<option value="'+esc(x)+'">'+esc(localCity(x))+'</option>').join("");
 cityFilter.value=cities.includes(selectedCity)?selectedCity:"";
}
function renderCountryShortcuts(){
 const box=document.getElementById("directoryCountryShortcuts");if(!box)return;
 const en=window.EvoDirectoryLanguage?.lang==="en";
 const names=[...new Set(rows.map(x=>countryOf(x.country,x.city)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es"));
 if(!names.length){box.innerHTML='<span>'+(en?"No published locations yet":"Todavía no hay ubicaciones publicadas")+'</span>';return;}
 const flags={"Reino Unido":"🇬🇧","United Kingdom":"🇬🇧","España":"🇪🇸","Spain":"🇪🇸","Francia":"🇫🇷","France":"🇫🇷","Alemania":"🇩🇪","Germany":"🇩🇪","Italia":"🇮🇹","Italy":"🇮🇹","Portugal":"🇵🇹","Países Bajos":"🇳🇱","Netherlands":"🇳🇱","Bélgica":"🇧🇪","Belgium":"🇧🇪","Suiza":"🇨🇭","Switzerland":"🇨🇭"};
 box.innerHTML=names.map(n=>'<button type="button" data-country="'+esc(n)+'"><span aria-hidden="true">'+(flags[n]||"🌎")+'</span>'+esc(window.EvoDirectoryLanguage?.lang==="en"?(countryEnglish[n]||n):n)+'</button>').join("");
 box.querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>{countryFilter.value=b.dataset.country;cityFilter.value="";populateFilters();render();if(window.innerWidth<760)document.querySelector(".directory-map-layout")?.scrollIntoView({behavior:"smooth",block:"start"});}));
}
function renderCategoryShortcuts(){
 const box=document.getElementById("directoryCategoryShortcuts"),select=document.getElementById("directoryCategory");if(!box||!select)return;
 const icons=["🏛️","🤝","🎓","🏠","⚖️","🩺","💼","🏢","🌐"];
 const opts=[...select.options].filter(o=>o.value);
 box.innerHTML=opts.slice(0,8).map((o,i)=>'<button type="button" data-category="'+esc(o.value||o.textContent)+'"><span class="category-icon" aria-hidden="true">'+icons[i%icons.length]+'</span><span>'+esc(window.EvoDirectoryLanguage?.category(o.dataset.originalText||o.textContent)||o.textContent)+'</span></button>').join("");
 box.querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>{select.value=b.dataset.category;render();}));
}
function normalizeCategory(value){return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("es").replace(/\s+/g," ").trim();}
function categoryMatches(actual,selected){if(!selected)return true;const a=normalizeCategory(actual),s=normalizeCategory(selected);if(a===s)return true;const groups={
"asociaciones":/asocia|redes de la diaspora|centros culturales y comunitarios|cultura y asociaciones|deporte y asociaciones/,
"instituciones dominicanas":/instituciones.*dominicanas/,
"embajadas y consulados":/embajada|consulado/,
"educacion y formacion":/educacion|formacion/,
"vivienda y apoyo publico":/vivienda|apoyo publico/,
"vivienda e hipotecas":/vivienda|hipoteca/,
"banca y finanzas":/banca|finanzas/,
"asesoria legal y migratoria":/legal|migracion|inmigracion/,
"salud y bienestar":/salud|bienestar/,
"empleo y formacion":/empleo|laboral|formacion/,
"negocios dominicanos":/negocio|comercio|restaurantes y gastronomia/,
"servicios profesionales":/servicios profesionales|asesoria privada|orientacion legal/,
"comunidad y eventos":/comunidad|eventos|cultural|asocia|deporte|redes de la diaspora/
};return groups[s]?groups[s].test(a):false;}
function filteredRows(){const en=window.EvoDirectoryLanguage?.lang==="en",q=search.value.trim().toLocaleLowerCase(en?"en":"es"),cat=filter.value,country=countryFilter.value,city=cityFilter.value;return rows.filter(x=>{const v=localize(x);return categoryMatches(x.category,cat)&&(!country||countryOf(x.country,x.city)===country)&&(!city||x.city===city)&&(!q||[v.name,v.description,v.address,v.postcode,x.city,countryOf(x.country,x.city),window.EvoDirectoryLanguage?.category(x.category)||x.category,...(v.services||[])].join(" ").toLocaleLowerCase(en?"en":"es").includes(q));});}
function renderCards(found){
 const en=window.EvoDirectoryLanguage?.lang==="en",t=window.EvoDirectoryLanguage?.t||{};
 const visualFor=x=>{
  const c=String(x.category||"").toLowerCase();
  if(/embajada|consulado|instituci/.test(c))return ["🏛️","Representación e instituciones","institution"];
  if(/asocia|comunidad|cultur/.test(c))return ["🤝","Comunidad y organizaciones","community"];
  if(/educa|formaci/.test(c))return ["🎓","Educación y formación","education"];
  if(/salud|bienestar/.test(c))return ["✚","Salud y bienestar","health"];
  if(/empresa|negocio|comerc/.test(c))return ["▦","Empresas y negocios","business"];
  if(/legal|profesional|asesor/.test(c))return ["⚖","Servicios profesionales","professional"];
  return ["⌖","Organizaciones y servicios","general"];
 };
 list.innerHTML=found.length?found.map(original=>{
  const x=localize(original),desc=esc(x.description||""),short=desc.length>145?desc.slice(0,142).replace(/\\s+\\S*$/,"")+"…":desc;
  const [symbol,visualLabel,visualClass]=visualFor(x);
  const imageUrl=/^https?:\\/\\//i.test(String(x.image_url||"").trim())?String(x.image_url).trim():"";
  const media=imageUrl?'<div class="directory-card-media"><img src="'+esc(imageUrl)+'" alt="" loading="lazy" decoding="async"><span class="directory-card-media-label">'+esc(visualLabel)+'</span></div>':'<div class="directory-card-media directory-card-media--'+visualClass+'"><span class="directory-card-symbol" aria-hidden="true">'+symbol+'</span><span class="directory-card-media-label">'+esc(visualLabel)+'</span><span class="directory-card-media-orbit" aria-hidden="true"></span></div>';
  const details='<div class="directory-details">'+(x.description?'<p>'+desc+'</p>':'')+(x.city?'<p>⌖ '+esc(cityName(x.city))+(x.country?', '+esc(countryLabel(x.country)):'')+'</p>':'')+(x.address?'<p>'+esc(x.address)+(x.postcode?', '+esc(x.postcode):'')+'</p>':'')+(x.contact_name?'<p>'+(en?'Contact: ':'Contacto: ')+esc(x.contact_name)+'</p>':'')+(x.phone?'<p>'+(en?'Phone: ':'Tel. ')+'<a href="tel:'+esc(x.phone)+'">'+esc(x.phone)+'</a></p>':'')+(x.email?'<p><a href="mailto:'+esc(x.email)+'">'+esc(x.email)+'</a></p>':'')+(x.website?'<p><a href="'+esc(x.website)+'" target="_blank" rel="noopener noreferrer">'+(en?'Visit website ↗':'Visitar sitio web ↗')+'</a></p>':'')+(x.opening_hours?'<p>'+(en?'Opening hours: ':'Horario: ')+esc(x.opening_hours)+'</p>':'')+((x.services||[]).length?'<p>'+(en?'Services: ':'Servicios: ')+(x.services||[]).map(esc).join(' · ')+'</p>':'')+'</div>';
  const locationLine=[cityName(x.city||""),countryLabel(x.country)].filter(Boolean).join(", ");
  return '<article class="directory-card directory-card--visual">'+media+'<div class="directory-card-content"><span class="directory-tag">'+esc(window.EvoDirectoryLanguage?.category(x.category)||x.category)+(x.sponsored?(en?' · Sponsored':' · Patrocinado'):'')+'</span><h3>'+esc(x.name)+'</h3>'+(locationLine?'<p class="directory-card-location"><span aria-hidden="true">⌖</span> '+esc(localCity(locationLine))+'</p>':'')+'<p class="directory-summary">'+short+'</p><details><summary>'+(en?'View listing and contact':'Ver ficha y contacto')+'</summary>'+details+'</details></div></article>';
 }).join(""):'<p class="directory-empty">'+(t.empty||"Todavía no hay fichas publicadas en esta categoría.")+'</p>';
}
function ensureMap(){if(map)return true;if(!window.L){mapNote.textContent="No se pudo cargar el motor del mapa. Comprueba la conexión e inténtalo de nuevo.";return false;}try{map=L.map("directoryMap",{scrollWheelZoom:false}).setView([24,-25],2.5);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(map);cluster=typeof L.markerClusterGroup==="function"?L.markerClusterGroup({showCoverageOnHover:false,spiderfyOnMaxZoom:true,maxClusterRadius:42,disableClusteringAtZoom:18,zoomToBoundsOnClick:false}):L.layerGroup();map.addLayer(cluster);if(typeof cluster.on==="function"&&typeof cluster.spiderfy==="function"){cluster.on("clusterclick",e=>{if(e&&e.layer&&typeof e.layer.spiderfy==="function"){L.DomEvent.stop(e.originalEvent);e.layer.spiderfy();}});}return true;}catch(error){console.error("Evoford directory map:",error);mapNote.textContent="No se pudo iniciar el mapa. Vuelve a intentarlo en unos segundos.";return false;}}
const listingCoordinates={"Consulado General dominicano en Madrid":[40.45407,-3.69308]};
function coordsForListing(x){const lat=Number(x.latitude),lng=Number(x.longitude);if(Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180&&(lat!==0||lng!==0))return [lat,lng];return listingCoordinates[String(x.name||"").trim()]||coordsOf(x.city,x.country);}
function renderMap(found){
 if(!ensureMap())return;
 mapRenderToken++;cluster.clearLayers();const bounds=[];let mapped=0,unmapped=[];
 const en=window.EvoDirectoryLanguage?.lang==="en";
 found.forEach(x=>{
  const coords=coordsForListing(x);
  if(!coords){unmapped.push(x.name);return;}
  mapped++;
  const address=[x.address,x.postcode,cityName(x.city||""),countryOf(x.country,x.city)].filter(Boolean).join(", ");
  const mapsUrl="https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(address);
  const popup='<div class="directory-map-popup"><strong>'+esc(x.name)+'</strong><p>'+esc(address)+'</p><a href="'+mapsUrl+'" target="_blank" rel="noopener noreferrer">'+(en?"Open exact address in Google Maps ↗":"Abrir dirección en Google Maps ↗")+'</a>'+(x.phone?'<p>'+esc(x.phone)+'</p>':"")+(x.email?'<p><a href="mailto:'+esc(x.email)+'">'+esc(x.email)+'</a></p>':"")+'</div>';
  const marker=L.marker(coords).bindPopup(popup);
  marker.directoryCountry=countryOf(x.country,x.city);marker.directoryCity=x.city;
  cluster.addLayer(marker);bounds.push(coords);
 });
 const grouped=typeof L.markerClusterGroup==="function";
 mapNote.textContent=en?mapped+" of "+found.length+" locations shown. Pins use verified address coordinates when available; otherwise they show the city. Open a pin for the postal address and directions." : mapped+" de "+found.length+" ubicaciones visibles. Los marcadores usan coordenadas verificadas de la dirección cuando están disponibles; si no, señalan la ciudad. Abre uno para consultar la dirección y cómo llegar.";
 if(unmapped.length)mapNote.textContent+=(en?" · Not located: ":" · Sin ubicación: ")+unmapped.length;
 if(bounds.length){
   const b=L.latLngBounds(bounds);
   if(countryFilter.value){map.fitBounds(b,{padding:[55,55],maxZoom:9});}
   else{map.fitBounds(b,{padding:[65,65],maxZoom:7});}
 }else map.setView([24,-25],2.5);
 requestAnimationFrame(()=>map.invalidateSize());
}
function render(){const found=filteredRows();renderCards(found);const count=document.getElementById("directoryResultsCount");if(count){const en=window.EvoDirectoryLanguage?.lang==="en";count.textContent=en?found.length+" listings found":found.length+" fichas encontradas";}if(!mapPanel.hidden||currentView==="map")renderMap(found);renderCountryShortcuts();}
function setView(view){currentView=view;const showMap=view==="map";list.hidden=showMap;mapPanel.hidden=false;cardsBtn.classList.toggle("is-active",!showMap);mapBtn.classList.toggle("is-active",showMap);cardsBtn.setAttribute("aria-pressed",String(!showMap));mapBtn.setAttribute("aria-pressed",String(showMap));renderMap(filteredRows());}
window.EvoDirectorySetView=setView;
const europeBtn=document.getElementById("directoryMapEurope"),allBtn=document.getElementById("directoryMapAll");
if(europeBtn)europeBtn.addEventListener("click",()=>{if(!ensureMap())return;const pts=filteredRows().map(x=>coordsOf(x.city,x.country)).filter(Boolean).filter(p=>p[0]>30&&p[0]<72&&p[1]>-15&&p[1]<35);if(pts.length)map.fitBounds(L.latLngBounds(pts),{padding:[35,35],maxZoom:6});});
if(allBtn)allBtn.addEventListener("click",()=>renderMap(filteredRows()));

if(cardsBtn&&mapBtn){cardsBtn.addEventListener("click",()=>setView("cards"));mapBtn.addEventListener("click",()=>setView("map"));}const searchButton=document.getElementById("directorySearchButton");if(searchButton)searchButton.addEventListener("click",render);const showAllCountries=document.getElementById("directoryShowAllCountries");if(showAllCountries)showAllCountries.addEventListener("click",()=>{countryFilter.value="";cityFilter.value="";populateFilters();render();});if(search)search.addEventListener("input",render);if(filter)filter.addEventListener("change",render);if(countryFilter)countryFilter.addEventListener("change",()=>{cityFilter.value="";populateFilters();render();});if(cityFilter)cityFilter.addEventListener("change",render);
window.addEventListener("evo-directory-language-change",()=>{renderCategoryShortcuts();renderCountryShortcuts();render();});
async function load(){try{let data,error;if(client){({data,error}=await client.from("directory_listings").select("id,name,slug,category,description,address,postcode,city,country,latitude,longitude,geocode_status,phone,email,website,opening_hours,services,sponsored,image_url").eq("status","published").order("category").order("name"));}else{const response=await fetch(URL+"/rest/v1/directory_listings?select=id,name,slug,category,description,address,postcode,city,country,latitude,longitude,geocode_status,phone,email,website,opening_hours,services,sponsored,image_url&status=eq.published&order=category.asc,name.asc",{headers:{apikey:KEY,Authorization:"Bearer "+KEY}});if(!response.ok)throw new Error("Supabase HTTP "+response.status);data=await response.json();}if(error)throw error;rows=(data||[]).filter(x=>/embajada|consulado/i.test(String(x.category||"")+" "+String(x.name||"")));populateFilters();renderCategoryShortcuts();renderCountryShortcuts();render();}catch(error){list.innerHTML='<p class="directory-empty">'+(window.EvoDirectoryLanguage?.t?.error||"No se pudo cargar el directorio.")+' ('+esc(error.message||"Error de conexión")+')</p>';console.error("Evoford directory load:",error);}}
form.addEventListener("submit",async e=>{e.preventDefault();const b=form.querySelector("button");b.disabled=true;message.textContent=window.EvoDirectoryLanguage?.t?.sending||"Enviando solicitud…";const d=Object.fromEntries(new FormData(form).entries());let error=null;try{if(client){({error}=await client.from("directory_submissions").insert(d));}else{const response=await fetch(URL+"/rest/v1/directory_submissions",{method:"POST",headers:{apikey:KEY,Authorization:"Bearer "+KEY,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify(d)});if(!response.ok)throw new Error("HTTP "+response.status);}}catch(e){error=e;}if(error){message.textContent=(window.EvoDirectoryLanguage?.t?.submitError||"No se pudo enviar la solicitud: ")+(error.message||error);console.error(error);}else{form.reset();message.textContent=window.EvoDirectoryLanguage?.t?.sent||"Solicitud recibida. La redacción revisará los datos antes de publicar la ficha.";}b.disabled=false;});load();window.addEventListener("evo-directory-language-change",()=>{populateFilters();render();});
})();