'use strict';

(() => {
  const desktop = document.getElementById('video-entry-desktop');
  const mobile = document.getElementById('video-entry-mobile');
  const storageKey = 'dy-video-entry-guide-seen';
  let guide;

  desktop.addEventListener('click', () => {
    const portfolio = window.DYPortfolio;
    portfolio.openArchive(portfolio.categories[0].id);
  });

  function currentEntry() {
    return window.DYMobileLayout.portrait ? mobile : desktop;
  }

  function dismiss(restoreFocus = false) {
    if (!guide?.isConnected) return;
    const entry = currentEntry();
    guide.remove();
    entry.removeAttribute('aria-describedby');
    window.removeEventListener('scroll', hideAfterScroll);
    if (restoreFocus) entry.focus({preventScroll:true});
  }

  function hideAfterScroll() {
    if (!window.DYMobileLayout.portrait && window.scrollY > 96) dismiss();
  }

  function placeGuide() {
    const entry = currentEntry();
    (entry === mobile ? desktop : mobile).removeAttribute('aria-describedby');
    entry.after(guide);
    entry.setAttribute('aria-describedby', 'video-entry-guide-copy');
  }

  for (const entry of [desktop, mobile]) entry.addEventListener('click', () => dismiss());
  window.addEventListener('dy-mobile-flow-change', () => {
    if (guide?.isConnected) placeGuide();
  });

  requestAnimationFrame(() => {
    if (location.hash || new URLSearchParams(location.search).has('view') ||
        window.scrollY > 96 || document.body.dataset.overlay) return;
    try {
      if (localStorage.getItem(storageKey)) return;
      localStorage.setItem(storageKey, '1');
    } catch (_) { /* The guide still works when the browser blocks storage. */ }

    guide = document.getElementById('video-entry-guide-template').content.firstElementChild.cloneNode(true);
    guide.querySelector('button').addEventListener('click', () => dismiss(true));
    placeGuide();
    window.addEventListener('scroll', hideAfterScroll, {passive:true});
  });
})();
