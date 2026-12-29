// Client-side mirror of docs/api-contract.md §6 (ADD-2). The daemon in
// daemon/links.blood is authoritative; both sides run fixtures/links.json.
import type { DownloadKind, LinkRejectReason, RejectedLink } from './api/types';

export interface ParsedLink {
  kind: DownloadKind;
  source: string;
  host: string | null;
  name: string;
  total_bytes: number | null;
}

export type LinkValidation =
  ({ valid: true } & ParsedLink) | { valid: false; reason: LinkRejectReason };

export interface ParsedBatch {
  valid: ParsedLink[];
  rejected: RejectedLink[];
  tooMany: boolean;
}

const textEncoder = new TextEncoder();
const utf8FatalDecoder = new TextDecoder('utf-8', { fatal: true });

function trimAsciiWhitespace(s: string): string {
  return s.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '');
}

function startsWithCaseInsensitive(value: string, prefix: string): boolean {
  if (value.length < prefix.length) return false;
  return value.slice(0, prefix.length).toLowerCase() === prefix.toLowerCase();
}

function hasBadControlOrSpace(s: string): boolean {
  for (let i = 0; i < s.length; i += 1) {
    const code = s.charCodeAt(i);
    if (code <= 32 || code === 127) return true;
  }
  return false;
}

function isAsciiLetter(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isAsciiDigit(code: number): boolean {
  return code >= 48 && code <= 57;
}

function isAsciiAlnum(code: number): boolean {
  return isAsciiLetter(code) || isAsciiDigit(code);
}

function isValidScheme(s: string): boolean {
  if (s.length === 0) return false;
  if (!isAsciiLetter(s.charCodeAt(0))) return false;
  for (let i = 1; i < s.length; i += 1) {
    const code = s.charCodeAt(i);
    if (!isAsciiAlnum(code) && code !== 43 && code !== 45 && code !== 46) return false;
  }
  return true;
}

function hexValue(code: number): number {
  if (code >= 48 && code <= 57) return code - 48;
  if (code >= 65 && code <= 70) return code - 55;
  if (code >= 97 && code <= 102) return code - 87;
  return -1;
}

function isHexByte(code: number): boolean {
  return isAsciiDigit(code) || (code >= 65 && code <= 70) || (code >= 97 && code <= 102);
}

function isBase32Byte(code: number): boolean {
  return isAsciiLetter(code) || (code >= 50 && code <= 55);
}

export function percentDecode(raw: string, plusAsSpace = false): string {
  const input = textEncoder.encode(raw);
  const out: number[] = [];
  for (let i = 0; i < input.length; i += 1) {
    const b = input[i];
    if (plusAsSpace && b === 43) {
      out.push(32);
    } else if (b === 37 && input.length - i >= 3) {
      const hi = hexValue(input[i + 1]);
      const lo = hexValue(input[i + 2]);
      if (hi >= 0 && lo >= 0) {
        out.push(hi * 16 + lo);
        i += 2;
      } else {
        out.push(37);
      }
    } else {
      out.push(b);
    }
  }
  try {
    return utf8FatalDecoder.decode(new Uint8Array(out));
  } catch {
    return raw;
  }
}

function isValidInfoHash(hash: string): boolean {
  if (hash.length === 40) {
    for (let i = 0; i < hash.length; i += 1) {
      if (!isHexByte(hash.charCodeAt(i))) return false;
    }
    return true;
  }
  if (hash.length === 32) {
    for (let i = 0; i < hash.length; i += 1) {
      if (!isBase32Byte(hash.charCodeAt(i))) return false;
    }
    return true;
  }
  return false;
}

function parseXlValue(raw: string): number | null {
  if (!/^[0-9]+$/.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n < 0) return null;
  return n;
}

function invalid(reason: LinkRejectReason): LinkValidation {
  return { valid: false, reason };
}

function parseMagnet(trimmed: string): LinkValidation {
  if (hasBadControlOrSpace(trimmed)) return invalid('bad_magnet');
  const query = trimmed.slice(8);
  const parts = query.split('&');
  let hash: string | null = null;
  let dn: string | null = null;
  let xlRaw: string | null = null;

  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    const key = part.slice(0, eq);
    const value = part.slice(eq + 1);
    if (key === 'xt' && hash === null) {
      if (startsWithCaseInsensitive(value, 'urn:btih:')) {
        const candidate = value.slice(9);
        if (isValidInfoHash(candidate)) hash = candidate;
      }
    } else if (key === 'dn' && dn === null) {
      const decoded = percentDecode(value, true);
      if (decoded.length > 0) dn = decoded;
    } else if (key === 'xl' && xlRaw === null) {
      xlRaw = value;
    }
  }

  if (hash === null) return invalid('bad_magnet');

  const infoHash: string = hash;
  const name = dn ?? `Magnet ${infoHash.slice(0, 8)}`;
  const totalBytes = xlRaw === null ? null : parseXlValue(xlRaw);

  return {
    valid: true,
    kind: 'magnet',
    source: trimmed,
    host: null,
    name,
    total_bytes: totalBytes,
  };
}

function isValidPort(port: string): boolean {
  if (!/^[0-9]+$/.test(port)) return false;
  const n = Number(port);
  return Number.isSafeInteger(n) && n >= 1 && n <= 65535;
}

function isValidHostname(host: string): boolean {
  if (host.length === 0) return false;
  for (let i = 0; i < host.length; i += 1) {
    const code = host.charCodeAt(i);
    if (!isAsciiAlnum(code) && code !== 45 && code !== 46) return false;
  }
  return true;
}

function isValidIpv6Inner(inner: string): boolean {
  if (inner.length === 0) return false;
  for (let i = 0; i < inner.length; i += 1) {
    const code = inner.charCodeAt(i);
    if (!isHexByte(code) && code !== 58 && code !== 46) return false;
  }
  return true;
}

function findAuthorityEnd(rest: string): number {
  for (let i = 0; i < rest.length; i += 1) {
    const code = rest.charCodeAt(i);
    if (code === 47 || code === 63 || code === 35) return i;
  }
  return rest.length;
}

function deriveUrlName(rest: string, authEnd: number, fallback: string): string {
  if (authEnd >= rest.length) return fallback;
  if (rest.charCodeAt(authEnd) !== 47) return fallback;
  let pathEnd = authEnd;
  while (
    pathEnd < rest.length &&
    rest.charCodeAt(pathEnd) !== 63 &&
    rest.charCodeAt(pathEnd) !== 35
  ) {
    pathEnd += 1;
  }
  const path = rest.slice(authEnd, pathEnd);
  const lastSlash = path.lastIndexOf('/');
  if (lastSlash < 0) return fallback;
  const segment = path.slice(lastSlash + 1);
  if (segment.length === 0) return fallback;
  const decoded = percentDecode(segment, false);
  if (decoded.length === 0) return fallback;
  return decoded;
}

function parseUrl(trimmed: string): LinkValidation {
  const sep = trimmed.indexOf('://');
  if (sep < 0) return invalid('not_a_link');
  const schemeRaw = trimmed.slice(0, sep);
  if (!isValidScheme(schemeRaw)) return invalid('not_a_link');
  const scheme = schemeRaw.toLowerCase();
  const isHttp = scheme === 'http' || scheme === 'https';
  const isFtp = scheme === 'ftp' || scheme === 'sftp';
  if (!isHttp && !isFtp) return invalid('unsupported_scheme');

  const rest = trimmed.slice(sep + 3);
  const authEnd = findAuthorityEnd(rest);
  const authority = rest.slice(0, authEnd);
  const at = authority.lastIndexOf('@');
  const hostport = at >= 0 ? authority.slice(at + 1) : authority;
  if (hostport.length === 0) return invalid('not_a_link');

  let host: string;
  if (hostport.startsWith('[')) {
    const close = hostport.indexOf(']', 1);
    if (close < 0) return invalid('not_a_link');
    const inner = hostport.slice(1, close);
    if (!isValidIpv6Inner(inner)) return invalid('not_a_link');
    if (close + 1 < hostport.length) {
      if (hostport.charCodeAt(close + 1) !== 58) return invalid('not_a_link');
      const port = hostport.slice(close + 2);
      if (!isValidPort(port)) return invalid('not_a_link');
    }
    host = hostport.slice(0, close + 1);
  } else {
    const colon = hostport.indexOf(':');
    let hostPart = hostport;
    if (colon >= 0) {
      hostPart = hostport.slice(0, colon);
      const port = hostport.slice(colon + 1);
      if (!isValidPort(port)) return invalid('not_a_link');
    }
    if (!isValidHostname(hostPart)) return invalid('not_a_link');
    host = hostPart;
  }

  const lowerHost = host.toLowerCase();
  const name = deriveUrlName(rest, authEnd, lowerHost);
  const kind: DownloadKind = isHttp ? 'http' : 'ftp';
  return {
    valid: true,
    kind,
    source: trimmed,
    host: lowerHost,
    name,
    total_bytes: null,
  };
}

export function validateLink(raw: string): LinkValidation {
  const trimmed = trimAsciiWhitespace(raw);
  if (trimmed.length === 0 || textEncoder.encode(trimmed).length > 8192) {
    return invalid('not_a_link');
  }
  const magnetScheme = startsWithCaseInsensitive(trimmed, 'magnet:?');
  if (hasBadControlOrSpace(trimmed)) {
    return magnetScheme ? invalid('bad_magnet') : invalid('not_a_link');
  }
  if (magnetScheme) return parseMagnet(trimmed);
  return parseUrl(trimmed);
}

export function parseLinkBatch(text: string): ParsedBatch {
  const valid: ParsedLink[] = [];
  const rejected: RejectedLink[] = [];
  const seenSources = new Set<string>();
  const lines = text.split('\n');
  let nonBlank = 0;
  let tooMany = false;

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = trimAsciiWhitespace(lines[i]);
    if (trimmed.length === 0) continue;
    nonBlank += 1;
    if (nonBlank > 50) {
      tooMany = true;
      break;
    }
    const result = validateLink(trimmed);
    if (result.valid) {
      if (!seenSources.has(result.source)) {
        seenSources.add(result.source);
        valid.push({
          kind: result.kind,
          source: result.source,
          host: result.host,
          name: result.name,
          total_bytes: result.total_bytes,
        });
      }
    } else {
      rejected.push({ line: i + 1, text: trimmed, reason: result.reason });
    }
  }

  return { valid, rejected, tooMany };
}

export function parseClipboardLinks(text: string): string | null {
  const lines = text.split('\n');
  let nonBlank = 0;
  for (const rawLine of lines) {
    const trimmed = trimAsciiWhitespace(rawLine);
    if (trimmed.length === 0) continue;
    nonBlank += 1;
    if (nonBlank > 50) return null;
    if (!validateLink(trimmed).valid) return null;
  }
  if (nonBlank === 0) return null;
  return trimAsciiWhitespace(text);
}
