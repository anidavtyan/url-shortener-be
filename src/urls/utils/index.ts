import type { Request } from 'express';
import { isIP } from 'node:net';

const HEADERS = [
  'x-forwarded-for',
  'cf-connecting-ip',
  'true-client-ip',
  'x-real-ip',
  'fastly-client-ip',
  'forwarded', // RFC 7239
] as const;

export function getHeader(req: Request, name: string): string | null {
  const v = req.headers[name.toLowerCase()];
  if (!v) return null;
  return Array.isArray(v) ? (v[0] ?? null) : v;
}

export function getClientIp(req: Request): string | null {
  // prefer proxy headers first
  for (const h of HEADERS) {
    const v = getHeader(req, h);
    if (!v) continue;
    if (h === 'forwarded') {
      const ip = fromForwarded(v);
      if (ip) return ip;
      continue;
    }
    const ip = fromXffLike(v);
    if (ip) return ip;
  }

  // fallback
  return normalizeIp(req.ip || req.socket?.remoteAddress || null);
}

function fromXffLike(v: string): string | null {
  const first = v.split(',')[0]?.trim().replace(/^"|"$/g, '');
  return normalizeIp(first ?? null);
}

function fromForwarded(v: string): string | null {
  // e.g. Forwarded: for=203.0.113.43;proto=https;by=203.0.113.44, for="[2001:db8::1]"
  const m = v.match(/for=\s*("?)(\[?[A-Fa-f0-9:.]+]?(?::\d+)?)(\1)/);
  return normalizeIp(m?.[2] ?? null);
}

function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let ip = raw.trim();

  // strip brackets + optional port for IPv6: [::1]:443
  if (ip.startsWith('[')) ip = ip.replace(/^\[|](:\d+)?$/g, '');

  // IPv4 with port 1.2.3.4:443
  if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(ip)) ip = ip.replace(/:\d+$/, '');

  // IPv4-mapped IPv6 ::ffff:127.0.0.1
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) ip = mapped[1];

  return isIP(ip) ? ip : null;
}
