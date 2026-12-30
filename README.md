# @vihangayt_npm/kitsu.js

Unofficial [Kitsu](https://kitsu.app) anime client for Node.js 18+. No API key, no login, zero dependencies.

```bash
npm i @vihangayt_npm/kitsu.js
```

```js
const kitsu = require('@vihangayt_npm/kitsu.js');

const results = await kitsu.search('cowboy bebop');
const anime = await kitsu.info(results[0].id);
const { total, list } = await kitsu.episodes(anime.id);
const links = await kitsu.streaming(anime.id);
```

## Functions

| Function | Returns |
| --- | --- |
| `search(title, options)` | matching anime: titles, dates, type, episodes, score, description, images |
| `trending(options)` | anime that are popular right now |
| `info(idOrUrl)` | the same for one anime, plus its categories |
| `episodes(idOrUrl, { max })` | `total`, and a `list` of numbers, titles, air dates and descriptions |
| `streaming(idOrUrl)` | official streaming links with audio and subtitle languages |
| `findId(site, id)` | the Kitsu id for an `anilist` or `mal` id, or `null` |
| `parseId(input)` | the id or slug from a Kitsu link |

`idOrUrl` can be an id, a slug such as `cowboy-bebop`, or a link. Options: `page` (`search` only), `limit` (1 to 20, default 10), `max` (default 100) and `timeout` (ms). Adult titles are left out of `search` and `trending`.

Errors are `KitsuError` with a `code`: `BAD_INPUT`, `NOT_FOUND`, `RATE_LIMITED`, `NETWORK`, `TIMEOUT`, `HTTP` or `BAD_RESPONSE`.

## Command line

```bash
npx @vihangayt_npm/kitsu.js search "cowboy bebop"
```

```bash
npx @vihangayt_npm/kitsu.js episodes 1
```

## Notes

- Not made or supported by Kitsu. It uses Kitsu's public API.
- Some episodes have no title or air date. Those are `null`, never guessed. Streaming links can be old or limited to some countries.

## Links

- GitHub: [vihangafr/kitsu-js](https://github.com/vihangafr/kitsu-js)
- Website: [vihangayt.com](https://vihangayt.com)

MIT licensed.
