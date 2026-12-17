/* Homepage-only expandable subscription prompt. Existing plans and checkout remain untouched. */
(()=> {
  "use strict";
  const mount=()=>{
    if(document.getElementById("homeSubscriptionBanner"))return;
    const banner=document.createElement("aside");
    banner.id="homeSubscriptionBanner";
    banner.className="home-subscription-banner";
    banner.setAttribute("aria-label","Evoford News subscriptions");
    banner.innerHTML=`
      <button class="home-subscription-banner__toggle" type="button" aria-expanded="false" aria-controls="homeSubscriptionPanel">
        <span class="home-subscription-banner__summary">
          <strong data-es="Disfruta de EVOFORD NEWS" data-en="Enjoy EVOFORD NEWS">Disfruta de EVOFORD NEWS</strong>
          <span data-es="Descubre nuestras suscripciones" data-en="Discover our subscriptions">Descubre nuestras suscripciones</span>
          <span aria-hidden="true">→</span>
          <span class="home-subscription-banner__inline-link" data-es="Ver planes" data-en="View plans">Ver planes</span>
        </span>
        <svg class="home-subscription-banner__chevron" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
      <section class="home-subscription-banner__panel" id="homeSubscriptionPanel" hidden>
        <div>
          <p class="home-subscription-banner__eyebrow" data-es="Suscripciones EVOFORD NEWS" data-en="EVOFORD NEWS subscriptions">Suscripciones EVOFORD NEWS</p>
          <h2 class="home-subscription-banner__title" data-es="Disfruta de una información que conecta contigo" data-en="Stay informed with stories that connect you">Disfruta de una información que conecta contigo</h2>
          <p class="home-subscription-banner__description" data-es="Accede a la edición digital y descubre las ventajas de nuestros planes para lectores." data-en="Access the digital edition and discover the benefits of our reader plans.">Accede a la edición digital y descubre las ventajas de nuestros planes para lectores.</p>
        </div>
        <div class="home-subscription-banner__action">
          <a class="home-subscription-banner__cta" href="/news/premium.html#plans" data-es="Ver planes y suscribirme" data-en="View plans and subscribe">Ver planes y suscribirme</a>
          <p class="home-subscription-banner__note" data-es="Consulta los planes y condiciones disponibles." data-en="See available plans and terms.">Consulta los planes y condiciones disponibles.</p>
        </div>
      </section>`;
    document.body.appendChild(banner);
    document.body.classList.add("has-home-subscription-banner");
    const toggle=banner.querySelector(".home-subscription-banner__toggle");
    const panel=banner.querySelector(".home-subscription-banner__panel");
    toggle.addEventListener("click",()=>{
      const open=toggle.getAttribute("aria-expanded")!=="true";
      toggle.setAttribute("aria-expanded",String(open));
      panel.hidden=!open;
      banner.classList.toggle("is-open",open);
    });
    const applyLanguage=()=>{
      const lang=(document.documentElement.lang||new URLSearchParams(location.search).get("lang")||"es").toLowerCase().startsWith("en")?"en":"es";
      banner.querySelectorAll("[data-es][data-en]").forEach(el=>{el.textContent=el.getAttribute("data-"+lang);});
    };
    applyLanguage();
    new MutationObserver(applyLanguage).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
    window.addEventListener("evoford:languagechange",applyLanguage);

    // The fixed subscription prompt must never cover the footer navigation.
    const footer=document.querySelector("body.evo-home-editorial footer");
    if(footer&&"IntersectionObserver" in window){
      const footerObserver=new IntersectionObserver(entries=>{
        for(const entry of entries){
          banner.classList.toggle("is-footer-visible",entry.isIntersecting);
        }
      },{threshold:0.01});
      footerObserver.observe(footer);
    }

  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})();
