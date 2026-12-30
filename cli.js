#!/usr/bin/env node
'use strict';
const kitsu = require('./index');

const HELP = `Usage:
  kitsujs search <title> [--json]
  kitsujs trending [--json]
  kitsujs info <id|slug|link> [--json]
  kitsujs episodes <id|slug|link> [--json]
  kitsujs streaming <id|slug|link> [--json]`;

const json = process.argv.includes('--json');
const [cmd, ...rest] = process.argv.slice(2).filter((a) => a !== '--json');
const text = rest.join(' ');
const line = (a) => `${a.id}  ${a.title}  (${[a.year, a.type, a.episodes && `${a.episodes} ep`].filter(Boolean).join(', ')})`;
const print = (data, format) => console.log(json ? JSON.stringify(data, null, 2) : format(data));

(async () => {
  if (cmd === 'search' && text) print(await kitsu.search(text), (l) => l.map(line).join('\n') || 'Nothing found.');
  else if (cmd === 'trending') print(await kitsu.trending(), (l) => l.map(line).join('\n'));
  else if (cmd === 'info' && text) print(await kitsu.info(text), (a) => [line(a), a.url, `Score: ${a.score ?? 'none'}  Categories: ${a.categories.join(', ')}`, '', a.description ?? ''].join('\n').trim());
  else if (cmd === 'episodes' && text) print(await kitsu.episodes(text), (e) => [`${e.total} episodes`, ...e.list.map((i) => `${i.number}. ${i.title ?? '(no title)'}${i.airDate ? `  ${i.airDate}` : ''}`)].join('\n'));
  else if (cmd === 'streaming' && text) print(await kitsu.streaming(text), (l) => l.map((s) => `${s.url}  audio: ${s.audio.join(', ') || 'unknown'}  subtitles: ${s.subtitles.join(', ') || 'unknown'}`).join('\n') || 'No links.');
  else {
    console.log(HELP);
    process.exitCode = cmd && cmd !== '--help' ? 1 : 0;
  }
})().catch((e) => { console.error(`Error: ${e.message}`); process.exitCode = 1; });
