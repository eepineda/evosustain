(() => {
  "use strict";
  const hub = document.getElementById("socialHub");
  const cover = document.getElementById("socialGraphicPanel");
  const toolbarButton = document.getElementById("campaignBtn");
  if (!hub || !cover) return;

  function showCover(scroll = false) {
    cover.hidden = false;
    if (scroll) hub.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  if (toolbarButton) toolbarButton.addEventListener("click", event => {
    event.preventDefault();
    showCover(true);
  });

  showCover();
})();