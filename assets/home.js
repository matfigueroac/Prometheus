// Lightweight title, tag and collection matches. Enter still searches the full archive.
function initQuickSearch() {
  const input = document.getElementById('search-input');
  const list = document.getElementById('quick-results');
  const data = document.getElementById('quick-data');
  if (!input || !list || !data || typeof ArchiveSearch === 'undefined') return;
  const catalog = JSON.parse(data.textContent).map((item, id) => ArchiveSearch.prepare({ ...item, summary: '' }, id));
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', list.id);
  let current = -1;

  function close() {
    current = -1;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    list.hidden = true;
  }

  function suggest() {
    const query = input.value.trim();
    const terms = [...new Set(ArchiveSearch.words(query))];
    if (!terms.length) return close();
    current = -1;
    input.removeAttribute('aria-activedescendant');
    const hits = ArchiveSearch.rank(catalog, terms).slice(0, 4);
    const rows = [];
    const more = { title: 'Search the full archive for “' + query + '”', url: 'search.html?q=' + encodeURIComponent(query) };
    for (const item of [...hits, more]) {
      const row = document.createElement('a');
      row.id = 'quick-' + rows.length;
      row.href = item.url;
      row.tabIndex = -1;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', 'false');
      const title = document.createElement('strong');
      title.textContent = item.title;
      if (item.thumbnail) {
        const image = document.createElement('img');
        image.src = item.thumbnail;
        image.alt = '';
        const topic = document.createElement('small');
        topic.textContent = item.topic;
        row.append(image, topic);
      }
      row.append(title);
      rows.push(row);
    }
    list.replaceChildren(...rows);
    list.hidden = false;
    list.scrollTop = 0;
    input.setAttribute('aria-expanded', 'true');
  }

  close();
  input.addEventListener('input', suggest);
  input.addEventListener('focus', suggest);
  input.addEventListener('click', () => { if (list.hidden) suggest(); });
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape' && !list.hidden) {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Enter' && current >= 0) {
      event.preventDefault();
      list.children[current].click();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (list.hidden) suggest();
      if (list.hidden) return;
      event.preventDefault();
      const count = list.childElementCount;
      list.children[current]?.setAttribute('aria-selected', 'false');
      current = event.key === 'ArrowDown' ? (current + 1) % count : (current <= 0 ? count : current) - 1;
      const row = list.children[current];
      row.setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', row.id);
      row.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  });
  // Keep mouse selection from blurring the input before the link activates.
  list.addEventListener('mousedown', event => event.preventDefault());
  input.form.addEventListener('focusout', event => {
    if (!list.contains(event.relatedTarget)) close();
  });
  document.addEventListener('pointerdown', event => {
    if (!input.form.contains(event.target)) close();
  });
  window.addEventListener('pagehide', close);
}

initQuickSearch();
