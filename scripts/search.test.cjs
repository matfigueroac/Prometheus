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

test('temporary verification: failed tests block production deployment', () => {
  assert.fail('Intentional failure to verify that Cloudflare deploy is skipped');
});
