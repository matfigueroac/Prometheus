const searchInput = document.querySelector('[data-view="search"] #search-input');
const resultsNode = document.getElementById('search-results');
const countNode = document.getElementById('search-count');
const clearButton = document.getElementById('search-clear');

function initSearch() {
  if (!searchInput || !resultsNode || !countNode || !clearButton) return;
  const form = document.getElementById('library-search-form');
  const pager = document.getElementById('search-pager');
  const previous = document.getElementById('previous-results');
  const next = document.getElementById('next-results');
  const pageCount = document.getElementById('search-page-count');
  const resultsTitle = document.getElementById('search-results-title');
  const collection = document.getElementById('collection-filter');
  const suggestions = document.querySelectorAll('.suggestion-chip');
  const resultsPerPage = 12;
  const params = new URLSearchParams(window.location.search);
  const savedFilter = document.getElementById('saved-filter');
  const savedInfo = document.querySelector('.saved-info');
  let savedOnly = params.get('saved') === '1';
  savedFilter.innerHTML = readingList.icon + '<span></span>';
  const savedCount = savedFilter.querySelector('span');
  savedFilter.hidden = false;
  const label = document.getElementById('search-title');
  let page = Math.max(1, Number.parseInt(params.get('page'), 10) || 1);
  searchInput.value = (params.get('q') || '').slice(0, searchInput.maxLength);
  const catalog = document.getElementById('search-data');
  const items = JSON.parse(catalog.textContent).map(ArchiveSearch.prepare)
    .sort((a, b) => a.title.localeCompare(b.title, 'en'));
  const byUrl = new Map(items.map(item => [item.url, item]));
  let saved;
  let savedItems;
  function readSaved() {
    saved = readingList.read();
    savedItems = [...saved].reverse().map(url => byUrl.get(url)).filter(Boolean);
    savedCount.textContent = 'Saved (' + savedItems.length + ')';
  }
  readSaved();
  const groups = [...new Set(items.map((item) => item.group))].sort();
  groups.forEach((group) => collection.add(new Option(group === 'Other' ? 'Methods & media' : group, group)));
  collection.value = groups.includes(params.get('collection')) ? params.get('collection') : '';
  collection.parentElement.hidden = false;

  const views = document.querySelector('.result-views');
  const viewButtons = views.querySelectorAll('button');
  const setLayout = (layout) => {
    resultsNode.dataset.layout = layout;
    viewButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.layout === layout)));
  };
  setLayout(params.get('view') === 'grid' ? 'grid' : 'list');
  views.hidden = false;
  viewButtons.forEach(button => button.addEventListener('click', () => {
    setLayout(button.dataset.layout);
    updateSearchUrl(searchInput.value.trim(), page, collection.value, savedOnly);
  }));

  let lookup;
  let textState = 'idle';
  let pendingReturn;
  // Scope the return point to this history entry, even with multiple searches open.
  resultsNode.addEventListener('click', event => {
    const link = event.target.closest('a.library-card');
    if (!link || event.defaultPrevented || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const searchReturn = { href: link.href, y: window.scrollY };
    const entry = window.navigation?.currentEntry;
    if (entry) navigation.updateCurrentEntry({ state: { ...entry.getState(), searchReturn } });
    else history.replaceState({ ...history.state, searchReturn }, '');
  });

  function restoreResult() {
    if (!pendingReturn || resultsNode.getAttribute('aria-busy') === 'true') return;
    const origin = pendingReturn;
    pendingReturn = null;
    // Wait for browser scroll restoration and any saved-list refresh on pageshow.
    requestAnimationFrame(() => {
      const link = [...resultsNode.querySelectorAll('a.library-card')].find(a => a.href === origin.href);
      if (document.activeElement !== document.body && document.activeElement !== link) return;
      const target = link || resultsTitle;
      target.focus({ preventScroll: true });
      if (link) window.scrollTo({ top: origin.y, behavior: 'instant' });
      else target.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    });
  }
  window.addEventListener('pageshow', event => {
    if (!event.persisted && performance.getEntriesByType('navigation')[0]?.type !== 'back_forward') return;
    pendingReturn = (window.navigation?.currentEntry?.getState() ?? history.state)?.searchReturn;
    restoreResult();
  });

  function loadText() {
    textState = 'loading';
    const script = document.createElement('script');
    script.src = catalog.dataset.textSrc;
    script.onload = () => {
      if (typeof archivePostings === 'undefined') textState = 'failed';
      else {
        lookup = ArchiveSearch.createLookup(archivePostings);
        textState = 'ready';
      }
      updateSearch();
    };
    script.onerror = () => {
      textState = 'failed';
      updateSearch();
    };
    document.head.append(script);
  }

  function updateSearch() {
    const query = searchInput.value.trim();
    const terms = [...new Set(ArchiveSearch.words(query))];
    if (terms.length && textState === 'idle') loadText();
    const loading = terms.length > 0 && textState === 'loading';
    resultsNode.setAttribute('aria-busy', String(loading));
    clearButton.disabled = !searchInput.value && !collection.value;
    suggestions.forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.query === query.toLowerCase()));
    });
    savedFilter.setAttribute('aria-pressed', String(savedOnly));
    const heading = savedOnly ? 'Reading list' : 'Search the archive';
    if (label.textContent !== heading) label.textContent = heading;
    savedInfo.hidden = !savedOnly;
    savedInfo.textContent = 'Saved in this browser' + (query ? '' : ' · Most recently saved first');
    searchInput.placeholder = savedOnly ? 'Search saved dossiers…' : 'Search all dossiers…';
    const pool = savedOnly ? savedItems : items;
    const candidates = collection.value ? pool.filter(item => item.group === collection.value) : pool;
    const matches = query && !terms.length ? [] : ArchiveSearch.rank(candidates, terms, lookup);
    const pages = Math.max(1, Math.ceil(matches.length / resultsPerPage));
    if (!loading) page = Math.min(page, pages);
    const start = (page - 1) * resultsPerPage;
    const visible = matches.slice(start, start + resultsPerPage);
    // The full index often adds results below the initial metadata matches.
    // Keep matching rows in place so their images, focus and feedback survive.
    const highlightKey = terms.join(' ');
    const card = item => renderSearchCard(item, terms, saved.has(item.url)).trim();
    if (!visible.length) {
      const resetLabel = savedOnly ? 'Browse all dossiers' : collection.value ? 'Search all collections' : 'Clear search';
      const message = savedOnly && !savedItems.length
        ? '<strong>Your reading list is empty.</strong> Select the bookmark on a dossier to save it here.'
        : 'No ' + (savedOnly ? 'saved ' : '') + 'dossiers match <strong>' + escapeHtml(query || collection.value) + '</strong>.';
      resultsNode.innerHTML = loading ? '' : '<div class="empty-state">' + message
        + '<button type="button" data-reset>' + resetLabel + '</button></div>';
    } else if (lastQuery !== highlightKey || !resultsNode.querySelector('.search-entry')) {
      resultsNode.innerHTML = visible.map(card).join('');
    } else {
      const existing = new Map([...resultsNode.children]
        .map(row => [row.querySelector('.save-result').dataset.url, row]));
      visible.forEach((item, index) => {
        const row = existing.get(item.url);
        const before = resultsNode.children[index];
        if (row) {
          if (row !== before) resultsNode.insertBefore(row, before || null);
          existing.delete(item.url);
        } else {
          if (before) before.insertAdjacentHTML('beforebegin', card(item));
          else resultsNode.insertAdjacentHTML('beforeend', card(item));
        }
      });
      existing.forEach(row => row.remove());
    }
    lastQuery = highlightKey;
    countNode.textContent = loading ? 'Searching…' : matches.length + (matches.length === 1 ? ' result' : ' results');
    if (terms.length && textState === 'failed') countNode.textContent += ' · Titles, summaries and tags only';
    pager.hidden = loading || pages === 1;
    previous.disabled = page === 1;
    next.disabled = page === pages;
    pageCount.textContent = 'Page ' + page + ' of ' + pages;
    updateSearchUrl(searchInput.value.trim(), page, collection.value, savedOnly);
    restoreResult();
  }

  let lastQuery;
  updateSearch();

  const startSearch = () => {
    page = 1;
    updateSearch();
  };
  savedFilter.addEventListener('click', () => {
    savedOnly = !savedOnly;
    startSearch();
  });
  readingList.subscribe(() => {
    readSaved();
    const buttons = [...resultsNode.querySelectorAll('.save-result')];
    for (const button of buttons) {
      const active = saved.has(button.dataset.url);
      if (button.getAttribute('aria-pressed') === String(active)) continue;
      button.setAttribute('aria-pressed', String(active));
      button.title = active ? 'Remove from reading list' : 'Save to reading list';
    }
    if (!savedOnly) return;
    const index = buttons.indexOf(document.activeElement);
    updateSearch();
    if (index >= 0) {
      const current = resultsNode.querySelectorAll('.save-result');
      (current[Math.min(index, current.length - 1)] || savedFilter).focus({ preventScroll: true });
    }
  });
  let frame;
  searchInput.addEventListener('input', event => {
    cancelAnimationFrame(frame);
    if (event.isComposing) return;
    frame = requestAnimationFrame(startSearch);
  });
  resultsNode.addEventListener('click', event => {
    const save = event.target.closest('.save-result');
    if (save) {
      readingList.toggle(save.dataset.url);
      return;
    }
    if (!event.target.closest('[data-reset]')) return;
    if (savedOnly || !collection.value) searchInput.value = '';
    savedOnly = false;
    collection.value = '';
    startSearch();
    searchInput.focus();
  });
  collection.addEventListener('change', startSearch);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    startSearch();
  });
  clearButton.addEventListener('click', () => {
    searchInput.value = '';
    collection.value = '';
    startSearch();
    searchInput.focus();
  });
  suggestions.forEach((button) => {
    button.addEventListener('click', event => {
      searchInput.value = button.getAttribute('aria-pressed') === 'true' ? '' : button.dataset.query;
      startSearch();
      // Let keyboard users refine a suggestion without opening the touch keyboard on tap.
      if (event.detail === 0) searchInput.focus();
    });
  });

  const changePage = (step) => {
    page += step;
    updateSearch();
    resultsTitle.focus();
  };
  previous.addEventListener('click', () => changePage(-1));
  next.addEventListener('click', () => changePage(1));
}

function renderSearchCard(item, terms, saved) {
  return `
    <div class="search-entry">
    <a class="library-card" href="${escapeHtml(item.url)}">
      <img class="library-card-image" src="${escapeHtml(item.thumbnail)}" width="480" height="320" loading="lazy" decoding="async" alt="">
      <div class="library-card-body">
        <div class="library-card-meta"><span>${escapeHtml(item.topic)}</span><span>${escapeHtml(item.updated)}</span></div>
        <h3>${highlightText(item.title, terms)}</h3>
        <p>${highlightText(item.summary, terms)}</p>
        ${item.bodyTerms?.length ? '<small>In research notes · ' + escapeHtml(item.bodyTerms.join(', ')) + '</small>' : ''}
      </div>
    </a>
    <button type="button" class="save-result" data-url="${escapeHtml(item.url)}" aria-pressed="${saved}"
      aria-label="Save ${escapeHtml(item.title)}" title="${saved ? 'Remove from reading list' : 'Save to reading list'}">${readingList.icon}</button>
    </div>
  `;
}

function updateSearchUrl(query, page, collection, savedOnly) {
  const url = new URL(window.location.href);
  if (savedOnly) url.searchParams.set('saved', '1');
  else url.searchParams.delete('saved');
  if (query) url.searchParams.set('q', query);
  else url.searchParams.delete('q');
  if (page > 1) url.searchParams.set('page', page);
  else url.searchParams.delete('page');
  if (collection) url.searchParams.set('collection', collection);
  else url.searchParams.delete('collection');
  url.searchParams.delete('focus');
  if (resultsNode.dataset.layout === 'grid') url.searchParams.set('view', 'grid');
  else url.searchParams.delete('view');
  if (url.href === location.href) return;
  try {
    history.replaceState({}, '', url);
  } catch (error) {
    // Some browsers restrict history changes when the wiki is opened from disk.
    if (location.protocol !== 'file:' || error.name !== 'SecurityError') throw error;
  }
}

function highlightText(value, terms) {
  if (!terms.length) return escapeHtml(value);
  return value.split(/([\p{L}\p{N}][\p{L}\p{M}\p{N}]*)/gu).map((part, index) => {
    const text = escapeHtml(part);
    if (!(index % 2)) return text;
    const token = ArchiveSearch.words(part)[0];
    return terms.some(term => token?.startsWith(term)) ? '<mark>' + text + '</mark>' : text;
  }).join('');
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

initSearch();
