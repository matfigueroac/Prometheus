const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.resolve(__dirname, '..', name), 'utf8');
const source = read('assets/search-text.js');
const { engine, postings } = vm.runInNewContext(
  read('assets/search-engine.js') + '\n' + source + '\n({ engine: ArchiveSearch, postings: archivePostings })'
);
const catalog = JSON.parse(read('search.html').match(/<script id="search-data"[^>]*>(.*?)<\/script>/s)[1]);
const entries = JSON.parse(read('search-index.json'));
const items = catalog.map(engine.prepare).sort((a, b) => a.title.localeCompare(b.title, 'en'));
const lookup = engine.createLookup(postings);
const search = (value, index = lookup) => engine.rank(items, engine.words(value), index);

test('home suggestions match the catalog and rank direct dossier titles first', () => {
  const data = read('index.html').match(/<script id="quick-data"[^>]*>(.*?)<\/script>/s)[1];
  const quick = JSON.parse(data).map((item, id) => engine.prepare({ ...item, summary: '' }, id));
  assert.deepEqual(quick.map(item => item.url), catalog.map(item => item.url));
  assert.ok(Buffer.byteLength(data) < 20000);
  assert.equal(engine.rank(quick, engine.words('VIKING unseenwordzz')).length, 0);
  assert.equal(engine.rank(quick, engine.words('Water MÁRS'))[0].url, 'ancient-water-on-mars-and-climate-loss.html');
});

test('word index preserves all archive words and their document IDs', () => {
  const expected = new Map();
  for (const [id, entry] of entries.entries()) {
    assert.equal(catalog[id].url, entry.url);
    for (const word of new Set(engine.words(entry.search + ' ' + entry.summary_norm))) {
      if (!expected.has(word)) expected.set(word, []);
      expected.get(word).push(id);
    }
  }
  assert.equal(Object.keys(postings).length, expected.size);
  for (const [word, ids] of expected) assert.deepEqual([...postings[word]], ids, word);
});

test('title search works in any order, with punctuation, accents and prefixes', () => {
  for (const query of ['mars water', 'WÁTER / Mars', 'mars wat']) {
    assert.equal(search(query)[0].url, 'ancient-water-on-mars-and-climate-loss.html');
  }
  assert.equal(search('CIA Mars Exploration 1984')[0].url, 'cia-mars-exploration-1984.html');
  assert.equal(search('remote-viewing unseenwordzz').length, 0);
  assert.ok(!lookup('cia').has(catalog.findIndex(item => item.title.startsWith('Ancient Water'))));
});

test('metadata search remains usable without the optional word index', () => {
  assert.equal(search('mars water', null)[0].url, 'ancient-water-on-mars-and-climate-loss.html');
  assert.equal(search('', null).length, catalog.length);
  assert.ok(search('mars water').some(item => item.bodyTerms.length));
});

test('generated search data stays within half the original 278 KB budget', () => {
  assert.ok(Buffer.byteLength(source) < 139000);
});

test('recent dossiers match the catalog dates and link to distinct articles', () => {
  const cards = [...read('latest.html').matchAll(/<a class="library-card" href="([^"]+)">([\s\S]*?)<\/a>/g)];
  const dates = catalog.map(item => Date.parse(item.updated)).sort((a, b) => b - a);
  assert.equal(cards.length, Math.min(12, catalog.length));
  assert.equal(new Set(cards.map(card => card[1])).size, cards.length);
  for (const [i, [, url, card]] of cards.entries()) {
    const item = catalog.find(entry => entry.url === url);
    assert.ok(item, url);
    assert.equal(Date.parse(item.updated), dates[i], url);
    assert.ok(card.includes('<span>' + item.updated + '</span>'), url);
    assert.ok(read(url).includes('Updated: ' + item.updated + '</span>'), url);
  }
});

test('source-specific terms find the dossier that explains them', () => {
  for (const [term, url] of [
    ['sputtering', 'ancient-water-on-mars-and-climate-loss.html'],
    ['26-P-0344', 'aaro-uap-workshop-2025.html'],
    ['9780375703768', 'house-of-leaves-labyrinth-uncanny-architecture.html'],
  ]) {
    assert.equal(search(term)[0]?.url, url, term);
  }
});
