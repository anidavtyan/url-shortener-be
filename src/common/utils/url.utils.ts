import {
  FRIENDLY_ALPHABET,
  SLUG_LEN,
  RESERVED_4,
} from '../constants/url.constants';
import { randomInt as cryptoRandomInt } from 'node:crypto';

export function isFriendlySlug(s: string): boolean {
  if (s.length !== SLUG_LEN) return false;
  for (const ch of s) if (!FRIENDLY_ALPHABET.includes(ch)) return false;
  return true;
}

export function isReservedSlug(s: string): boolean {
  return RESERVED_4.has(s);
}

export function randomSlug(len = SLUG_LEN): string {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += FRIENDLY_ALPHABET[cryptoRandomInt(FRIENDLY_ALPHABET.length)];
  }
  return out;
}

// Use the WHATWG URL parser for basic normalization + validation
export function normalizeHttpUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) throw new Error('Empty URL');

  // Add default scheme if missing
  const withScheme = /^[a-zA-Z][a-zA-Z0-9+\-.]*:\/\//.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    throw new Error('Invalid URL');
  }

  // Only http/https for this service
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    throw new Error('Only http(s) URLs are allowed');
  }

  // Require public-facing host (no localhost / IPs)
  if (
    u.hostname === 'localhost' ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(u.hostname)
  ) {
    throw new Error('Local addresses are not allowed');
  }

  // Normalize: drop default ports, lowercase host, keep pathname/query/hash
  u.host = u.host.toLowerCase();
  if (
    (u.protocol === 'http:' && u.port === '80') ||
    (u.protocol === 'https:' && u.port === '443')
  ) {
    u.port = '';
  }
  return u.toString();
}

// Convert seconds to cache-manager v5 TTL (milliseconds)
export function ttlMs(seconds: number): number {
  return Math.max(0, Math.floor(seconds * 1000));
}
