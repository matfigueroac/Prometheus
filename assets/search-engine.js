/* Shared by the static page and the dependency-free search tests. */
const ArchiveSearch = (() => {
  function words(value) {
    return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .match(/[\p{L}\p{N}]+/gu) || [];
  }

  function prepare(item, id) {
    const topic = item.group === 'Other' ? 'Methods & media' : item.group;
    return {
      ...item, id, topic,
      fields: [
        [words(item.title), 16], [words(item.tags.join(' ')), 10],
        [words(item.kind), 7], [words(item.group + ' ' + topic), 6], [words(item.summary), 4],
      ],
    };
  }

  // Find a prefix range without scanning every word in the archive.
  function createLookup(postings) {
    const keys = Object.keys(postings).sort();
    return (term) => {
      let low = 0;
      let high = keys.length;
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (keys[mid] < term) low = mid + 1;
        else high = mid;
      }
      const ids = new Set();
      for (let i = low; i < keys.length && keys[i].startsWith(term); i++) {
        for (const id of postings[keys[i]]) ids.add(id);
      }
      return ids;
    };
  }

  function rank(items, terms, lookup) {
    if (!terms.length) return items;
    const hits = terms.map(term => lookup?.(term));
    const results = [];
    for (const item of items) {
      let score = 0;
      const bodyTerms = [];
      for (const [index, term] of terms.entries()) {
        const field = item.fields.find(([tokens]) => tokens.some(token => token.startsWith(term)));
        if (field) {
          score += field[1] + Number(field[0].includes(term));
        } else if (hits[index]?.has(item.id)) {
          score += 2;
          bodyTerms.push(term);
        } else {
          score = 0;
          break;
        }
      }
      if (!score) continue;
      const title = item.fields[0][0].join(' ');
      const phrase = terms.join(' ');
      if (title === phrase) score += 32;
      else if (title.startsWith(phrase)) score += 8;
      results.push({ ...item, score, bodyTerms });
    }
    return results.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'en'));
  }

  return { words, prepare, createLookup, rank };
})();
