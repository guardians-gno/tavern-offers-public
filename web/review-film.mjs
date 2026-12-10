const film = document.querySelector("#review-video");
document.querySelector(".transcript").addEventListener("click", event => {
  const link = event.target.closest("a");
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (!link.hasAttribute("data-film-seconds")) {
    if (link.getAttribute("href").startsWith("#step-")) {
      document.getElementById(link.hash.slice(1)).open = true;
    }
    return;
  }
  event.preventDefault();
  film.currentTime = Number(link.dataset.filmSeconds);
  film.focus();
  film.scrollIntoView({block:"nearest"});
});
