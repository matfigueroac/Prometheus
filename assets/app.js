const root = document.documentElement;
const themeToggles = [...document.querySelectorAll('#theme-toggle, [data-drawer-theme]')];

initLegacyRoutes();
initTheme();
initShortcuts();

function initLegacyRoutes() {
  if (document.body.dataset.view !== 'home') return;
  const url = new URL(window.location.href);
  if (url.searchParams.has('q')) {
    window.location.replace('search.html' + url.search);
    return;
  }
  const target = document.getElementById(url.hash.slice(1));
  if (target?.hasAttribute('data-legacy-topic')) window.location.replace(target.href);
  if (target?.hasAttribute('data-legacy-map')) window.location.replace('x-files.html' + url.hash);
}

function readPreference(key) {
  try { return localStorage.getItem(key); }
  catch { return null; }
}

function savePreference(key, value) {
  try { localStorage.setItem(key, value); }
  catch { /* Private storage may be unavailable. Keep the current page usable. */ }
}

function initTheme() {
  const stored = readPreference('xfiles-theme');
  const preferred = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  applyTheme(['dark', 'light'].includes(stored) ? stored : preferred);

  themeToggles.forEach((button) => {
    button.addEventListener('click', () => {
      const next = root.dataset.theme === 'light' ? 'dark' : 'light';
      applyTheme(next);
      savePreference('xfiles-theme', next);
    });
  });
}

function applyTheme(theme) {
  root.dataset.theme = theme;
  const next = theme === 'light' ? 'dark' : 'light';
  const label = next === 'dark' ? 'Dark' : 'Light';
  themeToggles.forEach((button) => {
    button.setAttribute('aria-label', 'Switch to ' + next + ' theme');
    button.textContent = button.hasAttribute('data-drawer-theme') ? label + ' theme' : label;
  });
}

function initShortcuts() {
  const activeSearch = document.getElementById('search-input');
  if (document.body.dataset.view === 'search' && new URLSearchParams(location.search).has('focus')) activeSearch?.focus();

  document.addEventListener('keydown', (event) => {
    if (document.querySelector('dialog[open]')) return;
    const activeElement = document.activeElement;
    const isTyping = activeElement?.matches?.('input, textarea, select, [contenteditable="true"]');
    if (event.key === '/' && !isTyping && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      if (!activeSearch) {
        window.location.href = 'search.html?focus=1';
        return;
      }
      activeSearch.focus();
      activeSearch.select();
    }

    if (event.key === 'Escape' && activeSearch && activeElement === activeSearch) {
      activeSearch.value = '';
      activeSearch.dispatchEvent(new Event('input'));
      activeSearch.blur();
    }
  });
}

function initMobileNavigation() {
  const drawer = document.getElementById('mobile-drawer');
  const toggle = document.getElementById('mobile-menu-toggle');
  const close = document.getElementById('mobile-drawer-close');
  const bottomItems = [...document.querySelectorAll('.mobile-bottom-nav a, .mobile-bottom-nav button')];
  if (!drawer || !toggle) return;

  const setOpen = (open) => {
    if (drawer.open === open) return;
    if (open) {
      drawer.showModal();
      close.focus();
    } else drawer.close();
    toggle.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('drawer-open', open);
  };

  toggle.addEventListener('click', () => setOpen(!drawer.open));
  if (close) close.addEventListener('click', () => setOpen(false));
  drawer.addEventListener('click', (event) => {
    if (event.target === drawer || event.target.closest('a')) setOpen(false);
  });
  drawer.addEventListener('close', () => {
    toggle.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('drawer-open');
  });
  window.matchMedia('(min-width: 761px)').addEventListener('change', (event) => {
    if (event.matches) setOpen(false);
  });

  const markCurrent = () => {
    const current = `${window.location.pathname.split('/').pop() || 'index.html'}${window.location.hash}`;
    bottomItems.filter((item) => item.tagName === 'A').forEach((item) => {
      const url = new URL(item.href, window.location.href);
      const itemKey = `${url.pathname.split('/').pop() || 'index.html'}${url.hash}`;
      const topicView = document.body.dataset.view === 'topic' && url.hash === '#topic-hubs';
      const active = current === itemKey || topicView;
      item.classList.toggle('mobile-active', active);
      if (active) item.setAttribute('aria-current', url.hash ? 'location' : 'page');
      else item.removeAttribute('aria-current');
    });
  };
  markCurrent();
  window.addEventListener('hashchange', markCurrent);
}

function initReadingMode() {
  const button = document.getElementById('reading-mode-toggle');
  if (!button) return;
  const key = 'xfiles-reading-mode';
  const apply = (enabled) => {
    document.body.classList.toggle('reading-mode', enabled);
    button.textContent = enabled ? 'Exit reading mode' : 'Reading mode';
    button.setAttribute('aria-pressed', enabled ? 'true' : 'false');
  };
  apply(readPreference(key) === '1');
  button.addEventListener('click', () => {
    const next = !document.body.classList.contains('reading-mode');
    savePreference(key, next ? '1' : '0');
    apply(next);
  });
}

function initCommandPalette() {
  const palette = document.getElementById('command-palette');
  if (!palette) return;
  const open = () => {
    if (document.querySelector('dialog[open]')) return;
    palette.showModal();
    palette.querySelector('.command-item')?.focus();
  };
  const close = () => {
    palette.close();
  };
  document.addEventListener('keydown', (event) => {
    const commandKey = event.metaKey || event.ctrlKey;
    if (commandKey && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      palette.open ? close() : open();
    }
  });
  document.querySelector('[data-open-commands]')?.addEventListener('click', open);
  palette.querySelectorAll('[data-command-close]').forEach((node) => node.addEventListener('click', close));
  palette.addEventListener('click', (event) => {
    if (event.target.closest('a[href]') && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) close();
  });
  palette.querySelector('[data-command-theme]')?.addEventListener('click', () => {
    document.getElementById('theme-toggle')?.click();
    close();
  });
  palette.querySelector('[data-command-reading]')?.addEventListener('click', () => {
    document.getElementById('reading-mode-toggle')?.click();
    close();
  });
}

function initHeadingAnchors() {
  document.querySelectorAll('.note-body h2[id], .note-body h3[id], .note-body h4[id]').forEach((heading) => {
    if (heading.querySelector('.heading-anchor')) return;
    const link = document.createElement('a');
    link.className = 'heading-anchor';
    link.href = `#${heading.id}`;
    link.textContent = '#';
    link.setAttribute('aria-label', `Link to ${heading.textContent}`);
    heading.appendChild(link);
  });
}

function initDossierNavigation() {
  const outline = document.querySelector('.dossier-outline');
  if (!outline) return;
  const mobileOutline = document.querySelector('.dossier-mobile-outline');
  const mobileLinks = new Map([...mobileOutline?.querySelectorAll('a') ?? []].map((link) => [link.hash, link]));
  const sections = [...outline.querySelectorAll('a')].map((link) => ({
    heading: document.getElementById(link.hash.slice(1)),
    link,
    mobileLink: mobileLinks.get(link.hash),
  })).filter(({ heading }) => heading);
  const outlineTitle = outline.querySelector('h2');
  const bar = document.getElementById('reading-progress-bar');
  if (bar) {
    bar.style.transformOrigin = 'left';
    bar.style.transform = 'scaleX(0)';
    bar.style.width = '100%';
  }
  let current;
  let anchorOffset;
  let scrollable;
  let needsMeasure = true;
  let frame = 0;

  const setCurrent = (section) => {
    if (current === section) return;
    current?.link.removeAttribute('aria-current');
    current?.mobileLink?.removeAttribute('aria-current');
    current = section;
    if (!current) return;
    current.link.setAttribute('aria-current', 'location');
    current.mobileLink?.setAttribute('aria-current', 'location');

    if (outline.scrollHeight <= outline.clientHeight || !outline.clientHeight) return;
    const top = outlineTitle.getBoundingClientRect().bottom;
    const bottom = outline.getBoundingClientRect().bottom;
    const linkBounds = current.link.getBoundingClientRect();
    if (linkBounds.top < top) outline.scrollTop += linkBounds.top - top;
    else if (linkBounds.bottom > bottom) outline.scrollTop += linkBounds.bottom - bottom;
  };

  const updateCurrent = () => {
    frame = 0;
    const y = window.scrollY;
    // Read layout only after the document changes, not on each scroll event.
    if (needsMeasure) {
      needsMeasure = false;
      anchorOffset = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
      scrollable = Math.max(1, root.scrollHeight - root.clientHeight);
      for (const section of sections) section.top = section.heading.getBoundingClientRect().top + y;
    }
    const section = y >= scrollable - 2 ? sections.at(-1)
      : sections.findLast(({ top }) => top <= y + anchorOffset + 4);
    if (bar) bar.style.transform = `scaleX(${Math.min(1, Math.max(0, y / scrollable))})`;
    setCurrent(section ?? sections[0]);
  };
  const scheduleUpdate = () => {
    if (!frame) frame = requestAnimationFrame(updateCurrent);
  };
  const invalidateLayout = () => {
    needsMeasure = true;
    scheduleUpdate();
  };
  const revealFragment = () => {
    const target = document.getElementById(window.location.hash.slice(1));
    if (!target) return;
    for (let details = target.closest('details'); details; details = details.parentElement?.closest('details')) {
      details.open = true;
    }
    invalidateLayout();
  };

  mobileOutline?.addEventListener('click', (event) => {
    if (event.target.closest('a')) mobileOutline.open = false;
  });
  document.querySelector('.dossier-toolbar a[href="#dossier-sources"]')?.addEventListener('click', () => {
    document.getElementById('dossier-sources').open = true;
  });

  revealFragment();
  scheduleUpdate();
  window.addEventListener('hashchange', revealFragment);
  window.addEventListener('resize', invalidateLayout);
  document.addEventListener('toggle', invalidateLayout, true);
  document.getElementById('reading-mode-toggle')?.addEventListener('click', invalidateLayout);
  if ('ResizeObserver' in window) new ResizeObserver(invalidateLayout).observe(document.body);
  document.addEventListener('scroll', scheduleUpdate, { passive: true });
}

initMobileNavigation();
initReadingMode();
initCommandPalette();
initHeadingAnchors();
initDossierNavigation();

function initTrailHistory() {
  const key = 'xfiles-last-stop';
  const resume = document.querySelector('.trail-resume');
  const renderResume = () => {
    resume.hidden = true;
    resume.replaceChildren();
    let last;
    try { last = JSON.parse(readPreference(key)); } catch { return; }
    if (!last || typeof last.href !== 'string' || typeof last.label !== 'string' ||
        !/^[a-z0-9-]+(?:\.html)?#[a-z0-9-]+$/.test(last.href)) return;
    const link = document.createElement('a');
    link.href = last.href;
    link.textContent = 'Resume trail · ' + last.label + ' →';
    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.textContent = 'Dismiss';
    dismiss.addEventListener('click', () => {
      savePreference(key, 'null');
      resume.hidden = true;
      document.querySelector('.masthead-map').focus();
    });
    resume.append(link, dismiss);
    resume.hidden = false;
  };
  if (resume) {
    renderResume();
    window.addEventListener('pageshow', event => { if (event.persisted) renderResume(); });
    return;
  }
  if (!document.querySelector('.trail-stop')) return;
  const remember = () => {
    const stop = document.getElementById(location.hash.slice(1))?.nextElementSibling;
    if (!stop?.matches('.trail-stop')) return;
    const href = location.pathname.split('/').pop() + location.hash;
    savePreference(key, JSON.stringify({ href, label: stop.dataset.stop }));
  };
  remember();
  window.addEventListener('pageshow', event => { if (event.persisted) remember(); });
  window.addEventListener('hashchange', remember);
}

function initAtlas() {
  const atlas = document.getElementById('evidence-trails');
  if (!atlas) return;
  const routes = [...atlas.querySelectorAll('.atlas-route')];
  const filters = document.createElement('div');
  filters.className = 'atlas-filters';
  filters.setAttribute('role', 'group');
  filters.setAttribute('aria-label', 'Filter evidence trails');
  const show = id => {
    const selected = routes.find(route => route.id === id);
    for (const route of routes) route.hidden = !!selected && route !== selected;
    for (const button of filters.children) {
      button.setAttribute('aria-pressed', String(button.dataset.route === (selected?.id || atlas.id)));
    }
  };
  for (const entry of [atlas, ...routes]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = entry.dataset.label || 'All trails';
    button.dataset.route = entry.id;
    button.addEventListener('click', () => {
      show(entry.id);
      // Keep the filters in place, including when opened from the local archive.
      try { history.replaceState(null, '', '#' + entry.id); } catch { /* Local file restrictions. */ }
      if (filters.getBoundingClientRect().top < 0) filters.scrollIntoView({ block: 'start' });
    });
    filters.append(button);
  }
  routes[0].before(filters);
  const followHash = () => show(location.hash.slice(1));
  followHash();
  window.addEventListener('hashchange', followHash);
}

function initImageViewer() {
  const links = document.querySelectorAll('.inspect-image, [data-plate]');
  if (!links.length || !window.HTMLDialogElement) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'image-viewer';
  dialog.setAttribute('aria-labelledby', 'viewer-title');
  dialog.innerHTML = `
    <header><strong id="viewer-title"></strong>
      <button type="button" data-zoom aria-pressed="false">Zoom in</button>
      <button type="button" data-close autofocus>Close ×</button>
    </header>
    <div class="viewer-stage" tabindex="0" role="region" aria-label="Image preview">
      <div class="viewer-frame"><img alt=""></div>
    </div>
    <div class="viewer-tools" role="group" aria-label="Choose a panel"></div>
    <footer><span aria-live="polite"></span><a target="_blank" rel="noopener">Original ↗</a></footer>`;
  document.body.append(dialog);
  const stage = dialog.querySelector('.viewer-stage');
  const img = stage.querySelector('img');
  const tools = dialog.querySelector('.viewer-tools');
  const caption = dialog.querySelector('footer span');
  const zoom = dialog.querySelector('[data-zoom]');
  // The three crops refer to the same unmodified NASA comparison plate.
  const panels = [
    ['All panels', 'Two observations of one mesa. The last two panels use the same exposure.'],
    ['Viking', '1976 · Follow the shadow below the brow. Where does the dark patch end?'],
    ['Surveyor', '1998 · Look for the broken ridge along the apparent mouth.'],
    ['Inverted', '1998 · The tones are reversed. Use the small crater at lower left to check the orientation.'],
  ];
  const frame = stage.querySelector('.viewer-frame');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let motion;
  const setZoom = (enabled, animate = false) => {
    motion?.cancel();
    const before = animate && !reduced.matches && frame.getBoundingClientRect();
    dialog.classList.toggle('zoomed', enabled);
    zoom.setAttribute('aria-pressed', String(enabled));
    zoom.textContent = enabled ? 'Fit image' : 'Zoom in';
    stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
    stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2;
    if (before) {
      const after = frame.getBoundingClientRect();
      const dx = before.x - after.x + (before.width - after.width) / 2;
      const dy = before.y - after.y + (before.height - after.height) / 2;
      motion = frame.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${before.width / after.width})` },
        { transform: 'none' }
      ], { duration: 220, easing: 'cubic-bezier(.2,.75,.25,1)' });
    }
  };
  const select = index => {
    dialog.dataset.panel = index;
    for (const [i, button] of [...tools.children].entries()) {
      button.setAttribute('aria-pressed', String(i === index));
    }
    caption.textContent = panels[index][1];
    img.alt = index ? panels[index][0] + ' view of the Cydonia mesa' : 'NASA comparison of Viking and Surveyor images of Cydonia';
    setZoom(false);
  };
  panels.forEach(([name], index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.addEventListener('click', () => select(index));
    tools.append(button);
  });
  links.forEach(link => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      const plate = link.hasAttribute('data-plate') || !!link.closest('.source-comparison');
      const source = link.hasAttribute('data-plate') ? document.querySelector('.field-plate img').src : link.href;
      dialog.querySelector('footer a').href = source;
      dialog.querySelector('strong').textContent = plate ? 'Cydonia · NASA / JPL / MSSS · PIA01442' : document.querySelector('h1').textContent;
      // Reuse the full-size cover when cached, keeping Original linked to the JPEG.
      img.src = plate ? source : link.querySelector('img').src;
      tools.hidden = !plate;
      dialog.showModal();
      if (plate) select(0);
      else {
        delete dialog.dataset.panel;
        img.alt = link.querySelector('img').alt || 'Editorial illustration';
        caption.textContent = link.closest('figure')?.querySelector('figcaption')?.textContent || img.alt;
        setZoom(false);
      }
    });
  });
  const toggleZoom = () => setZoom(!dialog.classList.contains('zoomed'), true);
  zoom.addEventListener('click', toggleZoom);
  frame.addEventListener('click', () => {
    if (!dialog.classList.contains('zoomed')) toggleZoom();
  });
  img.draggable = false;
  let drag;
  stage.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || !dialog.classList.contains('zoomed')) return;
    stage.setPointerCapture(event.pointerId);
    drag = { x: stage.scrollLeft + event.clientX, y: stage.scrollTop + event.clientY };
  });
  stage.addEventListener('pointermove', event => {
    if (!drag || !stage.hasPointerCapture(event.pointerId)) return;
    stage.scrollTo(drag.x - event.clientX, drag.y - event.clientY);
  });
  stage.addEventListener('lostpointercapture', () => { drag = null; });
  stage.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.repeat) return;
    event.preventDefault();
    toggleZoom();
  });
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('keydown', event => {
    if (tools.hidden || dialog.classList.contains('zoomed') || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const index = (Number(dialog.dataset.panel) + step + panels.length) % panels.length;
    select(index);
    tools.children[index].focus();
  });
}

initTrailHistory();
initAtlas();
initImageViewer();

// Store only relative dossier filenames. A failed write must never look like a successful save.
const readingList = (() => {
  const key = 'xfiles-saved';
  const icon = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>';
  function read() {
    try {
      const data = JSON.parse(readPreference(key));
      if (Array.isArray(data)) return new Set(data.filter(url => typeof url === 'string' && /^[a-z0-9-]+\.html$/.test(url)));
    } catch { /* Ignore damaged local preferences. */ }
    return new Set();
  }
  function toggle(url) {
    const saved = read();
    if (saved.has(url)) saved.delete(url);
    else saved.add(url);
    try { localStorage.setItem(key, JSON.stringify([...saved])); }
    catch {
      const message = document.createElement('div');
      message.className = 'save-error';
      message.setAttribute('role', 'alert');
      message.textContent = 'Could not update your list. Check browser storage permissions.';
      document.querySelector('.save-error')?.remove();
      document.body.append(message);
      setTimeout(() => message.remove(), 6000);
      return;
    }
    document.dispatchEvent(new Event('readinglistchange'));
  }
  function subscribe(refresh) {
    document.addEventListener('readinglistchange', refresh);
    window.addEventListener('storage', event => { if (!event.key || event.key === key) refresh(); });
    window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  }
  return { read, toggle, subscribe, icon };
})();

function initReadingList() {
  const toolbar = document.querySelector('.dossier-toolbar');
  const filename = location.pathname.split('/').pop().replace(/\.html$/, '') + '.html';
  const links = [];
  function addLink(parent, className) {
    if (!parent) return;
    const link = document.createElement('a');
    link.href = 'search.html?saved=1';
    link.className = className;
    parent.append(link);
    links.push(link);
  }
  addLink(document.querySelector('.command-items'), 'command-item');
  addLink(document.querySelector('.mobile-drawer nav'), '');
  addLink(document.querySelector('.archive-intro'), 'masthead-map saved-link');
  let button;
  if (toolbar && !document.querySelector('.evidence-atlas')) {
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'save-dossier';
    button.addEventListener('click', () => readingList.toggle(filename));
    toolbar.prepend(button);
    addLink(toolbar, 'saved-link');
  }
  const refresh = () => {
    const saved = readingList.read();
    if (button) {
      button.setAttribute('aria-pressed', String(saved.has(filename)));
      button.innerHTML = readingList.icon + (saved.has(filename) ? 'Saved' : 'Save');
    }
    links.forEach(link => {
      link.hidden = !saved.size;
      link.innerHTML = readingList.icon + '<span>Reading list (' + saved.size + ')</span>';
    });
  };
  readingList.subscribe(refresh);
  refresh();
}

initReadingList();

function initBackToResults() {
  const toolbar = document.querySelector('.dossier-toolbar');
  if (!toolbar) return;
  const current = window.navigation?.currentEntry;
  const previous = current && navigation.entries()[current.index - 1];
  if (current) {
    if (previous?.getState()?.searchReturn?.href !== location.href) return;
  } else {
    if (!document.referrer || history.length < 2) return;
    const source = new URL(document.referrer);
    if (source.origin !== location.origin || source.pathname !== new URL('search.html', location.href).pathname) return;
  }
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.backResults = '';
  button.textContent = 'Back to results';
  button.addEventListener('click', () => {
    // Jump past any in-page anchors opened while reading the dossier.
    if (previous) navigation.traverseTo(previous.key);
    else history.back();
  });
  toolbar.prepend(button);
}

initBackToResults();
