'use strict';

const API = 'https://kitsu.app/api/edge';
const PAGE_SIZE = 20; // the most Kitsu allows
const MAX_EPISODES = 2000;
const MIN_INTERVAL_MS = 300;

class KitsuError extends Error {
  constructor(message, { status, code, cause } = {}) {
    super(message, { cause });
    this.name = 'KitsuError';
    this.status = status;
    this.code = code;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let nextSlot = 0;
async function waitForSlot() {
  const now = Date.now();
  const slot = Math.max(now, nextSlot);
  nextSlot = slot + MIN_INTERVAL_MS;
  if (slot > now) await sleep(slot - now);
}

async function send(path, params, { timeout = 15000 } = {}) {
  await waitForSlot();
  const query = new URLSearchParams(params).toString();
  let res;
  let body;
  try {
    res = await fetch(`${API}${path}${query && `?${query}`}`, {
      headers: { accept: 'application/vnd.api+json', 'user-agent': 'kitsu-js/1.0' },
      signal: AbortSignal.timeout(timeout),
    });
    body = await res.text();
  } catch (cause) {
    const timedOut = cause.name === 'TimeoutError';
    throw new KitsuError(timedOut ? `Kitsu did not answer within ${timeout} ms` : 'Could not connect to Kitsu', { code: timedOut ? 'TIMEOUT' : 'NETWORK', cause });
  }
  let json;
  try { json = JSON.parse(body); } catch { /* handled below */ }
  if (res.status === 404) throw new KitsuError('Not found on Kitsu', { status: 404, code: 'NOT_FOUND' });
  if (res.status === 429) throw new KitsuError('Kitsu rate limit reached, try again later', { status: 429, code: 'RATE_LIMITED' });
  if (!res.ok) throw new KitsuError(json?.errors?.[0]?.detail || `Kitsu answered HTTP ${res.status}`, { status: res.status, code: 'HTTP' });
  if (json?.data === undefined) throw new KitsuError('Kitsu returned an unexpected answer', { status: res.status, code: 'BAD_RESPONSE' });
  return json;
}

/** GET from the Kitsu API. Reading is safe to repeat, so a brief failure is tried once more. */
async function get(path, params, options) {
  try {
    return await send(path, params, options);
  } catch (error) {
    if (!['NETWORK', 'TIMEOUT'].includes(error.code) && !(error.status >= 500)) throw error;
    await sleep(1000);
    return send(path, params, options);
  }
}

const number = (value) => (value === null || value === undefined || value === '' ? null : Number(value));

const anime = ({ id, attributes: a }) => ({
  id,
  slug: a.slug,
  title: a.titles?.en || a.titles?.en_us || a.canonicalTitle,
  titles: { english: a.titles?.en || a.titles?.en_us || null, romaji: a.titles?.en_jp || null, native: a.titles?.ja_jp || null },
  type: a.subtype,
  status: a.status,
  episodes: a.episodeCount,
  episodeMinutes: a.episodeLength,
  startDate: a.startDate,
  endDate: a.endDate,
  year: a.startDate ? Number(a.startDate.slice(0, 4)) : null,
  score: number(a.averageRating),
  ageRating: a.ageRating,
  description: a.synopsis || null,
  image: a.posterImage?.original || null,
  cover: a.coverImage?.original || null,
  trailer: a.youtubeVideoId ? `https://www.youtube.com/watch?v=${a.youtubeVideoId}` : null,
  url: `https://kitsu.app/anime/${a.slug || id}`,
});

const list = (json) => json.data.filter((item) => !item.attributes.nsfw).map(anime);

function checkLimit(limit) {
  if (!Number.isInteger(limit) || limit < 1 || limit > PAGE_SIZE) throw new KitsuError(`limit must be a whole number from 1 to ${PAGE_SIZE}`, { code: 'BAD_INPUT' });
  return limit;
}

/** Search anime by title. */
async function search(title, { page = 1, limit = 10, ...options } = {}) {
  const text = typeof title === 'string' ? title.trim() : '';
  if (!text) throw new KitsuError('Give a title to search for', { code: 'BAD_INPUT' });
  if (!Number.isInteger(page) || page < 1) throw new KitsuError('page must be a whole number from 1', { code: 'BAD_INPUT' });
  return list(await get('/anime', { 'filter[text]': text, 'page[limit]': checkLimit(limit), 'page[offset]': (page - 1) * limit }, options));
}

/** Anime that are popular right now. */
async function trending({ limit = 10, ...options } = {}) {
  return list(await get('/trending/anime', { limit: checkLimit(limit) }, options));
}

/** `1`, `'1'`, `'cowboy-bebop'` or a kitsu.app/anime link. */
function parseId(input) {
  const text = String(input ?? '').trim();
  const id = /^(?:https?:\/\/)?(?:www\.)?kitsu\.(?:app|io)\/anime\/([\w-]+)/i.exec(text)?.[1] ?? text;
  if (!/^[\w-]+$/.test(id) || /^-?0*$/.test(id) || /^-\d+$/.test(id)) throw new KitsuError('Give a Kitsu anime id, slug or link', { code: 'BAD_INPUT' });
  return id;
}

/** Details and categories by Kitsu id, slug or link. */
async function info(idOrUrl, options) {
  const id = parseId(idOrUrl);
  const params = { include: 'categories' };
  const json = /^\d+$/.test(id) ? await get(`/anime/${id}`, params, options) : await get('/anime', { 'filter[slug]': id, ...params }, options);
  const item = Array.isArray(json.data) ? json.data[0] : json.data;
  if (!item) throw new KitsuError('Not found on Kitsu', { status: 404, code: 'NOT_FOUND' });
  return { ...anime(item), categories: (json.included || []).filter((i) => i.type === 'categories').map((i) => i.attributes.title) };
}

async function numericId(idOrUrl, options) {
  const id = parseId(idOrUrl);
  return /^\d+$/.test(id) ? id : (await info(id, options)).id;
}

/** Episodes with titles and air dates. `total` is how many Kitsu has; `list` holds up to `max` of them. */
async function episodes(idOrUrl, { max = 100, ...options } = {}) {
  if (!Number.isInteger(max) || max < 1 || max > MAX_EPISODES) throw new KitsuError(`max must be a whole number from 1 to ${MAX_EPISODES}`, { code: 'BAD_INPUT' });
  const id = await numericId(idOrUrl, options);
  const found = [];
  let total = 0;
  do {
    const json = await get(`/anime/${id}/episodes`, { sort: 'number', 'page[limit]': PAGE_SIZE, 'page[offset]': found.length }, options);
    total = json.meta?.count ?? json.data.length;
    if (!json.data.length) break;
    found.push(...json.data);
  } while (found.length < Math.min(total, max));
  return {
    total,
    list: found.slice(0, max).map(({ attributes: a }) => ({
      number: a.number,
      season: a.seasonNumber,
      title: a.titles?.en_us || a.titles?.en || a.canonicalTitle || null,
      airDate: a.airdate || null,
      minutes: a.length,
      description: a.synopsis || null,
      image: a.thumbnail?.original || null,
    })),
  };
}

/** Official streaming links with their audio and subtitle languages. */
async function streaming(idOrUrl, options) {
  const { data } = await get(`/anime/${await numericId(idOrUrl, options)}/streaming-links`, {}, options);
  return data.map(({ attributes: a }) => ({ url: a.url, audio: a.dubs || [], subtitles: a.subs || [] }));
}

const EXTERNAL = { anilist: 'anilist/anime', mal: 'myanimelist/anime' };

/** Kitsu id for an AniList or MyAnimeList id, or null. */
async function findId(site, externalId, options) {
  if (!Object.hasOwn(EXTERNAL, site)) throw new KitsuError('site must be "anilist" or "mal"', { code: 'BAD_INPUT' });
  if (!/^[1-9]\d*$/.test(String(externalId))) throw new KitsuError('Give a numeric id', { code: 'BAD_INPUT' });
  const json = await get('/mappings', { 'filter[externalSite]': EXTERNAL[site], 'filter[externalId]': String(externalId), include: 'item' }, options);
  return json.data[0]?.relationships?.item?.data?.id ?? null;
}

module.exports = { search, trending, info, episodes, streaming, findId, parseId, KitsuError };
