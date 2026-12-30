export interface Anime {
  id: string; slug: string; title: string;
  titles: { english: string | null; romaji: string | null; native: string | null };
  type: string | null; status: string | null; episodes: number | null; episodeMinutes: number | null;
  startDate: string | null; endDate: string | null; year: number | null;
  score: number | null; ageRating: string | null; description: string | null;
  image: string | null; cover: string | null; trailer: string | null; url: string;
}
export interface AnimeInfo extends Anime { categories: string[] }
export interface Episode {
  number: number; season: number | null; title: string | null; airDate: string | null;
  minutes: number | null; description: string | null; image: string | null;
}
export interface StreamingLink { url: string; audio: string[]; subtitles: string[] }
export interface Options { timeout?: number }

export class KitsuError extends Error {
  status?: number;
  code: 'BAD_INPUT' | 'NOT_FOUND' | 'RATE_LIMITED' | 'NETWORK' | 'TIMEOUT' | 'HTTP' | 'BAD_RESPONSE';
}
export function search(title: string, options?: Options & { page?: number; limit?: number }): Promise<Anime[]>;
export function trending(options?: Options & { limit?: number }): Promise<Anime[]>;
export function info(idOrUrl: number | string, options?: Options): Promise<AnimeInfo>;
export function episodes(idOrUrl: number | string, options?: Options & { max?: number }): Promise<{ total: number; list: Episode[] }>;
export function streaming(idOrUrl: number | string, options?: Options): Promise<StreamingLink[]>;
export function findId(site: 'anilist' | 'mal', externalId: number | string, options?: Options): Promise<string | null>;
export function parseId(input: number | string): string;
