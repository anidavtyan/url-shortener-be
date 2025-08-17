// Friendly slug config
export const FRIENDLY_ALPHABET =
  'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; // no 0 O o I l 1
export const SLUG_LEN = 4;
export const MAX_GENERATE_RETRIES = 8;

// Reserved 4-char slugs only (avoid clobbering system routes)
const RESERVED_RAW = [
  'api',
  'docs',
  'auth',
  'help',
  'info',
  'home',
  'root',
  'ping',
  'test',
  'demo',
  'news',
  'blog',
  'feed',
  'tags',
  'user',
  'signup',
  'login',
  'logout',
  'admin',
  'health',
  'metrics',
];
export const RESERVED_4 = new Set(
  RESERVED_RAW.filter((s) => s.length === SLUG_LEN),
);

// Cache keys
export const CACHE_KEY = {
  data: (slug: string) => `url:slug:${slug}:data`,
  miss: (slug: string) => `url:slug:${slug}:miss`,
};
