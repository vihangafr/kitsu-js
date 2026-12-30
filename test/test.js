'use strict';
const { test, mock, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const kitsu = require('..');

const item = (id, more) => ({ id, type: 'anime', attributes: { slug: `s-${id}`, titles: { en_jp: 'Romaji' }, canonicalTitle: 'Canon', averageRating: '82.27', startDate: '1998-04-03', ...more } });
const answer = (body, status = 200) => new Response(JSON.stringify(body), { status });
const stub = (handler) => mock.method(globalThis, 'fetch', async (url) => handler(new URL(url)));
afterEach(() => mock.restoreAll());

test('parseId reads ids, slugs and links, and rejects the rest', () => {
  assert.equal(kitsu.parseId(1), '1');
  assert.equal(kitsu.parseId('https://kitsu.app/anime/cowboy-bebop?x=1'), 'cowboy-bebop');
  assert.equal(kitsu.parseId('86'), '86');
  for (const bad of ['', null, 0, -1, 1.5, '../users', 'https://evil.example/anime/1']) assert.throws(() => kitsu.parseId(bad), { code: 'BAD_INPUT' }, String(bad));
});

test('search maps results and leaves out adult titles', async () => {
  stub((url) => {
    assert.equal(url.searchParams.get('page[offset]'), '5');
    return answer({ data: [item('1'), item('2', { nsfw: true })] });
  });
  const results = await kitsu.search('bebop', { page: 2, limit: 5 });
  assert.equal(results.length, 1);
  assert.equal(results[0].title, 'Canon');
  assert.equal(results[0].score, 82.27);
  assert.equal(results[0].year, 1998);
});

test('info looks a slug up and reports a missing one', async () => {
  stub((url) => answer({ data: url.searchParams.get('filter[slug]') === 's-1' ? [item('1')] : [], included: [{ type: 'categories', attributes: { title: 'Space' } }] }));
  assert.deepEqual((await kitsu.info('s-1')).categories, ['Space']);
  await assert.rejects(kitsu.info('nope'), { name: 'KitsuError', code: 'NOT_FOUND' });
});

test('episodes reads every page up to max', async () => {
  const calls = stub((url) => {
    const offset = Number(url.searchParams.get('page[offset]'));
    return answer({ meta: { count: 45 }, data: Array.from({ length: Math.min(20, 45 - offset) }, (_, i) => ({ attributes: { number: offset + i + 1 } })) });
  });
  const all = await kitsu.episodes(1);
  assert.deepEqual(all.list.map((e) => e.number), Array.from({ length: 45 }, (_, i) => i + 1));
  assert.equal(calls.mock.callCount(), 3);
  const some = await kitsu.episodes(1, { max: 5 });
  assert.deepEqual([some.total, some.list.length], [45, 5]);
});

test('errors say what happened, and only brief ones are tried again', async () => {
  let calls = stub(() => answer({ errors: [{ detail: 'gone' }] }, 404));
  await assert.rejects(kitsu.info(1), { code: 'NOT_FOUND', status: 404 });
  assert.equal(calls.mock.callCount(), 1);
  mock.restoreAll();
  let first = true;
  calls = stub(() => { if (first) { first = false; return answer({}, 503); } return answer({ data: [] }); });
  assert.equal(await kitsu.findId('mal', 1), null);
  assert.equal(calls.mock.callCount(), 2);
  await assert.rejects(kitsu.findId('other', 1), { code: 'BAD_INPUT' });
});
