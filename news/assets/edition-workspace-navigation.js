/* EVOFORD NEWS · Navegación por etapas para publicación y exportación.
   Reorganiza elementos existentes sin duplicar controles ni cambiar sus identificadores,
   eventos, almacenamiento o lógica editorial. */
(function () {
  "use strict";
  function init() {
    var root = document.getElementById("printAdvertiserManager");
    var oldNav = document.getElementById("editorialSectionNav");
    var oldBars = document.getElementById("editorialActionBars");
    if (!root || root.dataset.workspaceNavigationReady === "1") return;
    root.dataset.workspaceNavigationReady = "1";

    var heading = root.querySelector(".print-workspace-heading");
    var metadata = root.querySelector(':scope > div[style*="grid-template-columns"]');
    var workflow = root.querySelector(".print-workflow-steps");
    var guidance = root.querySelector(".print-workspace-guidance");
    var previewLink = root.querySelector('a[href="#newspaper"]');
    var saveWrap = document.getElementById("prepareSaveDraftBtn")?.parentElement;
    var choices = document.getElementById("printAdvertiserChoices");
    var status = document.getElementById("printAdvertiserStatus");
    var reload = document.getElementById("reloadPrintAdvertisers");
    var refreshContent = document.getElementById("refreshBtn");
    var previewCover = document.getElementById("previewCoverBtn");
    var downloadPdf = document.getElementById("printBtn");
    var downloadPng = document.getElementById("pngBtn");

    var prep = document.createElement("section");
    prep.className = "edition-stage-panel";
    prep.dataset.stage = "prepare";
    prep.setAttribute("aria-label", "Preparar edición");
    var prepActions = document.createElement("div");
    prepActions.className = "edition-stage-actions";
    if (refreshContent) prepActions.appendChild(refreshContent);
    [metadata, workflow, guidance, previewLink, saveWrap, prepActions].forEach(function (node) {
      if (node && (node.parentNode || node === prepActions)) prep.appendChild(node);
    });

    var directory = document.createElement("section");
    directory.className = "edition-stage-panel";
    directory.dataset.stage = "directory";
    directory.setAttribute("aria-label", "Directorio y anuncios");
    var directoryHead = document.createElement("div");
    directoryHead.className = "edition-stage-intro";
    directoryHead.innerHTML = '<p class="print-workspace-kicker">COMPOSICIÓN COMERCIAL</p><h3>Directorio y anuncios</h3><p>Selecciona las fichas destacadas y organiza los espacios publicitarios de esta edición.</p>';
    directory.appendChild(directoryHead);
    if (reload) directory.appendChild(reload);
    if (choices) directory.appendChild(choices);
    if (status) directory.appendChild(status);

    if (heading && heading.parentNode) heading.insertAdjacentElement("afterend", prep);
    prep.insertAdjacentElement("afterend", directory);

    var exportActions = document.createElement("div");
    exportActions.className = "edition-stage-actions edition-stage-actions--export";
    [previewCover, downloadPdf, downloadPng].forEach(function (button) { if (button) exportActions.appendChild(button); });
    var coverPanel = document.getElementById("coverPreviewPanel");
    if (coverPanel) coverPanel.insertAdjacentElement("beforebegin", exportActions);

    var nav = document.createElement("nav");
    nav.className = "edition-workspace-nav";
    nav.setAttribute("aria-label", "Etapas de publicación y exportación");
    nav.innerHTML = [
      ["prepare", "01", "Preparar edición", "Datos y borrador"],
      ["directory", "02", "Directorio y anuncios", "Fichas y espacios"],
      ["review", "03", "Revisar y aprobar", "Ediciones pendientes"],
      ["export", "04", "Exportar PDF", "Vista completa y descarga"]
    ].map(function (item) {
      return '<button type="button" class="edition-workspace-nav__item" data-workspace-step="' + item[0] + '" aria-pressed="false"><span class="edition-workspace-nav__number">' + item[1] + '</span><span class="edition-workspace-nav__copy"><strong>' + item[2] + '</strong><small>' + item[3] + '</small></span></button>';
    }).join("");

    var host = document.getElementById("editorialActionBars");
    if (oldNav) oldNav.hidden = true;
    if (oldBars) oldBars.hidden = true;
    if (host && host.parentNode) host.insertAdjacentElement("afterend", nav);
    else root.insertAdjacentElement("beforebegin", nav);
    // Evita que el antiguo controlador de pestañas vuelva a mover estos botones
    // a barras ocultas cuando se dispare DOMContentLoaded.
    if (oldNav) oldNav.remove();
    if (oldBars) oldBars.remove();

    var stages = {
      prepare: [prep, directory],
      directory: [prep, directory],
      review: [document.getElementById("editionReviewPanel")],
      export: [exportActions, document.getElementById("coverPreviewPanel"), document.getElementById("newspaper")],
    };
    function show(key) {
      Object.keys(stages).forEach(function (name) {
        stages[name].forEach(function (node) {
          if (!node) return;
          var visible = name === key;
          node.hidden = !visible;
        });
      });
      if (prep) prep.hidden = key !== "prepare";
      if (directory) directory.hidden = key !== "directory";
      nav.querySelectorAll("[data-workspace-step]").forEach(function (button) {
        var active = button.dataset.workspaceStep === key;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", active ? "true" : "false");
      });
      try { sessionStorage.setItem("evoford-editorial-section", key); } catch (error) {}
      var headingText = {
        prepare: "Prepara los datos generales y guarda el borrador.",
        directory: "Organiza las fichas destacadas y los anuncios.",
        review: "Comprueba los archivos originales antes de aprobar la edición.",
        export: "Revisa todas las páginas y genera los archivos de salida.",
      };
      var statusLine = document.getElementById("editionPublishWorkspaceStatus");
      if (statusLine) statusLine.textContent = headingText[key] || "";
      if (key === "review") {
        var reloadReviews = document.getElementById("reloadEditionReviews");
        if (reloadReviews && !reloadReviews.dataset.workspacePlaced) {
          var list = document.getElementById("editionReviewList");
          if (list && list.parentNode) list.insertAdjacentElement("afterend", reloadReviews);
          reloadReviews.dataset.workspacePlaced = "1";
        }
      }
    }
    nav.addEventListener("click", function (event) {
      var button = event.target.closest("[data-workspace-step]");
      if (button) show(button.dataset.workspaceStep);
    });
    var initial = "prepare";
    try {
      var saved = sessionStorage.getItem("evoford-editorial-section");
      if (stages[saved]) initial = saved;
    } catch (error) {}
    show(initial);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
