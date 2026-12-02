'use strict';
(() => {
  const layout = window.DYMobileLayout;
  if (!layout.matches) return;

  const page = document.getElementById('mobile-page');
  const timeline = window.DYGalleryTimeline;
  const portfolio = window.DYPortfolio;
  const films = window.DY_PORTFOLIO;
  const designs = window.DY_DESIGNS;
  const steps = window.DY_RESUME.steps;
  const chapters = Array.from(page.querySelectorAll('main > section'));
  const [intro, resume, archive, gallery, contact] = chapters;
  const sectionProgress = [0, .12, .50, .58, 1];
  let mounted = false;
  let mobileProgress = 0;

  function element(tag, className, copy) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (copy) node.textContent = copy;
    return node;
  }

  function artwork(src, width, height, alt = '', eager = false) {
    const img = element('img');
    img.width = width;
    img.height = height;
    img.style.aspectRatio = width + ' / ' + height;
    img.alt = alt;
    img.decoding = 'async';
    if (eager) img.fetchPriority = 'high';
    else img.loading = 'lazy';
    img.src = src;
    return img;
  }

  function storyBlocks(blocks) {
    const list = element('dl', 'mobile-details');
    for (const block of blocks) list.append(element('dt', '', block.title), element('dd', '', block.text));
    return list;
  }

  function renderResume() {
    intro.querySelector('figure').append(artwork(window.DYIntroPoster, 960, 540, '', true));
    intro.append(storyBlocks(steps[0].blocks));
    const cards = element('div', 'mobile-years');
    for (const step of steps.slice(1)) {
      const card = element('article', 'mobile-year');
      card.id = 'mobile-year-' + step.id;
      card.append(element('p', 'mobile-accent', step.date), element('h3', '', step.title));
      if (step.company && step.company !== step.title) card.append(element('p', 'mobile-muted', step.company));
      card.append(element('p', 'mobile-muted', step.role), storyBlocks(step.blocks));
      if (step.featuredAward) {
        const award = step.featuredAward;
        card.append(storyBlocks([{title:award.competition,text:'《' + award.work + '》 · ' + award.place}]));
      }
      if (step.side?.metric) card.append(element('p', 'mobile-metric', step.side.metric + ' ' + step.side.text));
      cards.append(card);
    }
    resume.append(cards);
  }

  function workCard(title, image, open) {
    const button = element('button', 'mobile-work');
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'dialog');
    const name = element('span', 'mobile-work-label');
    const arrow = element('span', 'mobile-accent', '↗');
    arrow.setAttribute('aria-hidden', 'true');
    name.append(element('span', '', title), arrow);
    button.append(image, name);
    button.addEventListener('click', open);
    return button;
  }

  function renderFilms() {
    for (const category of portfolio.categories) {
      const group = element('div', 'mobile-group');
      group.id = 'mobile-film-' + category.id;
      group.append(element('h3', '', category.name));
      if (category.id === 'vertical-drama') {
        const cover = artwork(films.seriesCover, 1280, 720, '《一夜变老》系列封面');
        cover.className = 'mobile-series-art';
        group.append(cover);
      }
      if (category.id === 'interactive') {
        const game = document.getElementById('game-link').cloneNode(true);
        game.removeAttribute('id');
        game.className = 'mobile-text-link';
        group.append(game);
      }
      const grid = element('div', 'mobile-film-grid');
      for (const film of films.items.filter(item => item.category === category.id)) {
        const tall = film.portrait;
        const image = artwork(film.poster, tall ? 9 : 16, tall ? 16 : 9);
        grid.append(workCard(film.title, image, () => window.DYFilmBoard.open(film)));
      }
      group.append(grid);
      archive.append(group);
    }
  }

  function renderDesigns() {
    for (const category of designs.categories) {
      const group = element('div', 'mobile-group mobile-designs');
      group.append(element('h3', '', category.zh));
      for (const [index, item] of designs.items.entries()) {
        if (item.category !== category.id) continue;
        const image = artwork(item.preview, Math.round(item.ratio * 720), 720);
        const card = workCard(item.title, image, () => window.DYDesignGallery.open(index));
        card.id = 'mobile-design-' + item.id;
        group.append(card);
      }
      gallery.append(group);
    }
  }

  function renderContact() {
    const artworkSource = document.getElementById('contact-mobile-art');
    const contactArt = artwork(artworkSource.dataset.poster, 960, 556);
    contactArt.className = 'mobile-contact-art';
    const role = element('p', 'mobile-muted', document.querySelector('.contact-description').textContent.trim());
    const original = document.querySelector('.contact-receipt');
    const info = element('div', 'mobile-contact-info');
    const email = original.querySelector('.contact-address');
    const emailLink = element('a', 'mobile-text-link', email.textContent.trim());
    emailLink.href = email.getAttribute('href');
    const place = element('p', 'mobile-muted', original.querySelector('.contact-location').textContent.trim());
    const links = original.querySelector('.contact-document').cloneNode(true);
    links.className = 'mobile-actions';
    const qrSource = original.querySelector('#contact-qr-image');
    const qr = element('figure', 'mobile-contact-code');
    qr.append(artwork(qrSource.dataset.src, 761, 754, qrSource.alt), element('figcaption', '', '微信扫一扫'));
    info.append(emailLink, place, links);
    const panel = element('div', 'mobile-contact-panel');
    panel.append(info, qr);
    contact.append(role, contactArt, panel);
  }

  function mount() {
    if (mounted) return;
    renderResume();
    renderFilms();
    renderDesigns();
    renderContact();
    page.querySelector('[data-mobile-cases]').addEventListener('click', () => window.DYCases.open('shen'));
    mounted = true;
  }

  function saveMobilePosition() {
    if (!layout.portrait || layout.orientation.matches || document.body.dataset.overlay) return;
    const readingLine = innerHeight * .35;
    const nearEnd = document.scrollingElement.scrollHeight - innerHeight - window.scrollY < 4;
    const index = nearEnd ? chapters.length - 1 : Math.max(0, chapters.findLastIndex(section =>
      section.getBoundingClientRect().top <= readingLine));
    const year = index === 1 && steps.slice(1).findLast(step =>
      document.getElementById('mobile-year-' + step.id).getBoundingClientRect().top <= readingLine);
    mobileProgress = year ? (year.start + year.end) / 2 : sectionProgress[index];
  }

  function show(target) {
    if (target) target.scrollIntoView({block:'start', behavior:'instant'});
    saveMobilePosition();
  }

  function sync() {
    const portrait = !layout.orientation.matches;
    if (page.hidden === !portrait || document.body.dataset.overlay) return;

    if (portrait) {
      const phase = document.body.dataset.siteChapter;
      const step = document.getElementById('resume-story').dataset.activeStep;
      mount();
      document.body.classList.add('is-mobile-flow');
      page.hidden = false;
      const chapter = chapters.find(section => section.id === 'mobile-' + phase);
      show((phase === 'resume' && document.getElementById('mobile-year-' + step)) || chapter || intro);
    } else {
      page.hidden = true;
      document.body.classList.remove('is-mobile-flow');
      timeline.measureRange();
      window.scrollTo({top:timeline.position(mobileProgress) + timeline.trackOffset(), behavior:'instant'});
    }
    window.dispatchEvent(new Event('dy-mobile-flow-change'));
  }

  window.DYMobilePage = {sync};
  window.addEventListener('scroll', saveMobilePosition, {passive:true});
  if (!layout.portrait) return;
  mount();
  page.hidden = false;

  const view = new URLSearchParams(location.search).get('view');
  const designId = location.hash.startsWith('#design/') ? location.hash.slice(8) : '';
  const desktopView = {folder:archive, gallery, contact, skills:resume,
    yiyebianlao:document.getElementById('mobile-film-vertical-drama')};
  show(document.getElementById('mobile-design-' + designId) ||
    (location.hash.startsWith('#mobile-') && document.getElementById(location.hash.slice(1))) ||
    document.getElementById('mobile-year-' + view) ||
    (Object.hasOwn(desktopView, view) && desktopView[view]));
})();
