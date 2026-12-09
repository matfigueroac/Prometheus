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
  const resultsPerPage = 12;
  const params = new URLSearchParams(window.location.search);
  let page = Math.max(1, Number.parseInt(params.get('page'), 10) || 1);
  searchInput.value = (params.get('q') || '').slice(0, searchInput.maxLength);
  const catalog = document.getElementById('search-data');
  const items = JSON.parse(catalog.textContent).map(ArchiveSearch.prepare)
    .sort((a, b) => a.title.localeCompare(b.title, 'en'));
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
    updateSearchUrl(searchInput.value.trim(), page, collection.value);
  }));

  let lookup;
  let textState = 'idle';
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
    const candidates = collection.value ? items.filter((item) => item.group === collection.value) : items;
    const matches = query && !terms.length ? [] : ArchiveSearch.rank(candidates, terms, lookup);
    const pages = Math.max(1, Math.ceil(matches.length / resultsPerPage));
    if (!loading) page = Math.min(page, pages);
    const start = (page - 1) * resultsPerPage;
    const cards = matches.slice(start, start + resultsPerPage)
      .map(item => renderSearchCard(item, terms)).join('');
    const resetLabel = collection.value ? 'Search all collections' : 'Browse all dossiers';
    const markup = cards || (loading ? '' : '<div class="empty-state">No dossiers match <strong>'
      + escapeHtml(query) + '</strong>. Try fewer words. <button type="button" data-reset>'
      + resetLabel + '</button></div>');
    if (markup !== lastMarkup) {
      resultsNode.innerHTML = markup;
      lastMarkup = markup;
    }
    countNode.textContent = loading ? 'Searching…' : matches.length + (matches.length === 1 ? ' result' : ' results');
    if (terms.length && textState === 'failed') countNode.textContent += ' · Titles, summaries and tags only';
    pager.hidden = loading || pages === 1;
    previous.disabled = page === 1;
    next.disabled = page === pages;
    pageCount.textContent = 'Page ' + page + ' of ' + pages;
    updateSearchUrl(searchInput.value.trim(), page, collection.value);
  }

  let lastMarkup;
  updateSearch();

  const startSearch = () => {
    page = 1;
    updateSearch();
  };
  let frame;
  searchInput.addEventListener('input', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(startSearch);
  });
  resultsNode.addEventListener('click', event => {
    if (!event.target.closest('[data-reset]')) return;
    if (!collection.value) searchInput.value = '';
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
  document.querySelectorAll('.suggestion-chip').forEach((button) => {
    button.addEventListener('click', () => {
      searchInput.value = button.dataset.query || '';
      startSearch();
      searchInput.focus();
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

function renderSearchCard(item, terms) {
  return `
    <a class="library-card" href="${escapeHtml(item.url)}">
      <img class="library-card-image" src="${escapeHtml(item.thumbnail)}" width="480" height="320" loading="lazy" decoding="async" alt="">
      <div class="library-card-body">
        <div class="library-card-meta"><span>${escapeHtml(item.topic)}</span><span>${escapeHtml(item.updated)}</span></div>
        <h3>${highlightText(item.title, terms)}</h3>
        <p>${highlightText(item.summary, terms)}</p>
        ${item.bodyTerms?.length ? '<small>In full text · ' + escapeHtml(item.bodyTerms.join(', ')) + '</small>' : ''}
      </div>
    </a>
  `;
}

function updateSearchUrl(query, page, collection) {
  const url = new URL(window.location.href);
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
