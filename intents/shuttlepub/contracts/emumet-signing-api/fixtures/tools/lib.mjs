// Shared helpers of the fixture tools. Node only (no npm dependencies).
// Everything here re-derives values from fixture INPUTS; it is a consistency checker for the
// fixtures and the signature vectors, not an implementation of the signing service.
import { createHash, createPublicKey, createVerify } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { domainToASCII, domainToUnicode } from 'node:url';
import zlib from 'node:zlib';

export const EMUMET = 'https://emumet.example';
export const PROBLEM_TYPE_BASE =
  'https://github.com/ShuttlePub/host/blob/main/intents/shuttlepub/contracts/emumet-signing-api/spec.md#problem-';
export const INBOX_MAX_BYTES = 2048;
export const ALLOWED_TYPES = ['Create', 'Update', 'Delete', 'Like', 'EmojiReact', 'Announce', 'Undo'];

// ---------------------------------------------------------------- problem tables (spec section 7)
// layer "request": returned as the whole HTTP response. layer "destination": inside HTTP 200 results[i].
export const PROBLEMS = [
  ['request', 'invalid_request', 400, 'abort'],
  ['request', 'invalid_token', 401, 'refresh-then-retry-once'],
  ['request', 'insufficient_scope', 403, 'abort'],
  ['request', 'origin_mismatch', 403, 'abort'],
  ['request', 'link_inactive', 403, 'abort-job-reconsent'],
  ['request', 'profile_unavailable', 403, 'abort-job'],
  ['request', 'body_too_large', 413, 'abort'],
  ['request', 'request_too_large', 413, 'abort'],
  ['request', 'activity_invalid', 422, 'abort'],
  ['request', 'type_not_allowed', 422, 'abort'],
  ['request', 'too_many_inboxes', 422, 'abort-split'],
  ['request', 'duplicate_inbox', 422, 'abort'],
  ['request', 'rate_limited', 429, 'retry'],
  ['request', 'signing_unavailable', 503, 'retry'],
  ['destination', 'inbox_invalid', 422, 'abort-destination'],
  ['destination', 'inbox_not_allowed', 403, 'abort-destination'],
  ['destination', 'scheme_not_supported', 422, 'abort-destination'],
  ['destination', 'signing_unavailable', 503, 'retry-destination'],
];
export const problemRow = (layer, code) => PROBLEMS.find((r) => r[0] === layer && r[1] === code);

/** What a sender does with an observed HTTP answer (spec section 7.3). */
export function senderAction({ status, code, layer = 'request' }) {
  const row = code ? problemRow(layer, code) : undefined;
  if (row && row[2] === status) return row[3];
  if (layer === 'request' && status === 401) return 'refresh-then-retry-once'; // unknown code: by status (Q40)
  if (layer === 'request' && status === 429) return 'retry'; // unknown code: by status (Q40)
  if (layer === 'destination') return status >= 500 ? 'retry-destination' : 'abort-destination';
  if (status >= 500) return 'retry';
  if (status >= 400) return 'abort';
  return 'unexpected';
}

// ---------------------------------------------------------------- bytes, hashes
export const sha256b64 = (buf) => createHash('sha256').update(buf).digest('base64');
export const sha256hex = (buf) => createHash('sha256').update(buf).digest('hex');
export const hex = (buf) => Buffer.from(buf).toString('hex');
export const b64u = (buf) => Buffer.from(buf).toString('base64url');

/** Decodes the outer request text. Returns { json, bodyBytes } or { error }. */
export function decodeOuter(outerBytes) {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(outerBytes);
  } catch {
    return { error: 'outer-not-utf8' };
  }
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    return { error: 'outer-not-json' };
  }
  if (json && typeof json === 'object' && typeof json.body === 'string') {
    if (!json.body.isWellFormed()) return { json, error: 'body-not-encodable-as-utf8' };
    return { json, bodyBytes: Buffer.from(json.body, 'utf8') };
  }
  return { json };
}

// ---------------------------------------------------------------- inbox syntax (spec section 6.1)
const bad = (reason) => ({ ok: false, reason });
export function parseInbox(s) {
  if (typeof s !== 'string') return bad('not-a-string');
  if (Buffer.byteLength(s, 'utf8') > INBOX_MAX_BYTES) return bad('too-long'); // Q44: 2,048 UTF-8 bytes are accepted, 2,049 are not
  if (!s.startsWith('https://')) return bad('scheme');
  if (/[^\x21-\x7e]/.test(s)) return bad('non-ascii-or-whitespace');
  const rest = s.slice('https://'.length);
  if (rest.includes('#')) return bad('fragment');
  const m = /^([^/?]*)(.*)$/s.exec(rest);
  const authority = m[1];
  const tail = m[2];
  if (authority.includes('@')) return bad('userinfo');
  if (authority.startsWith('[')) return bad('ip-literal');
  if (!tail.startsWith('/')) return bad('empty-path');
  const qi = tail.indexOf('?');
  const path = qi < 0 ? tail : tail.slice(0, qi);
  const query = qi < 0 ? null : tail.slice(qi + 1);
  if (query === '') return bad('empty-query');
  const pm = /^([^:]*)(?::(.*))?$/s.exec(authority);
  const host = pm[1];
  const port = pm[2];
  if (host === '') return bad('empty-host');
  if (port !== undefined) {
    if (!/^[0-9]+$/.test(port)) return bad('port-syntax'); // also the empty port
    if (port.length > 1 && port.startsWith('0')) return bad('port-leading-zero');
    if (Number(port) < 1 || Number(port) > 65535) return bad('port-range');
    if (Number(port) === 443) return bad('explicit-default-port');
  }
  if (host !== host.toLowerCase()) return bad('uppercase-host');
  if (host.endsWith('.')) return bad('trailing-dot');
  if (/^[0-9]+(\.[0-9]+){3}$/.test(host)) return bad('ip-literal');
  if (host === 'localhost' || host.endsWith('.localhost')) return bad('localhost');
  for (const label of host.split('.')) {
    if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) return bad('host-label');
    if (label.startsWith('xn--')) {
      const u = domainToUnicode(label);
      if (!u || domainToASCII(u) !== label) return bad('punycode');
    }
  }
  if (path.split('/').some((seg) => seg === '.' || seg === '..')) return bad('dot-segment');
  return { ok: true, host: port === undefined ? host : `${host}:${port}`, target: tail };
}

// ---------------------------------------------------------------- Date / valid_until (spec section 6.3)
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function parseImf(s) {
  const m = /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat), (\d{2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4}) (\d{2}):(\d{2}):(\d{2}) GMT$/.exec(s);
  if (!m) return null;
  const t = Date.UTC(+m[4], MONTHS.indexOf(m[3]), +m[2], +m[5], +m[6], +m[7]);
  const d = new Date(t);
  if (DAYS[d.getUTCDay()] !== m[1] || d.getUTCDate() !== +m[2] || d.getUTCHours() !== +m[5]) return null;
  return t;
}
export const VALID_FOR_SECONDS = 60;
export function validUntil(dateHeader) {
  const t = parseImf(dateHeader);
  if (t === null) throw new Error(`not an IMF-fixdate: ${dateHeader}`);
  return new Date(t + VALID_FOR_SECONDS * 1000).toISOString().replace('.000Z', 'Z');
}
/** Parses an RFC 3339 UTC timestamp with whole seconds ("Z" or "+00:00") to epoch ms; null otherwise. */
export function parseUtcSeconds(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(Z|\+00:00)$/.exec(s);
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
}

// ---------------------------------------------------------------- signing string (spec section 6.2)
export function deriveSigning({ inbox, bodyBytes, date, keyId }) {
  const ib = parseInbox(inbox);
  if (!ib.ok) throw new Error(`inbox rejected: ${ib.reason}`);
  const digest = `SHA-256=${sha256b64(bodyBytes)}`;
  const signingString = [
    `(request-target): post ${ib.target}`,
    `host: ${ib.host}`,
    `date: ${date}`,
    `digest: ${digest}`,
  ].join('\n');
  return { host: ib.host, requestTarget: ib.target, digest, signingString, keyId };
}
export const signatureHeader = (keyId, sigB64) =>
  `keyId="${keyId}",algorithm="rsa-sha256",headers="(request-target) host date digest",signature="${sigB64}"`;

// ---------------------------------------------------------------- local-id (Q26-10)
export const localIdOk = (s) => /^[A-Za-z0-9._~-]+$/.test(s) && s !== '.' && s !== '..';

// ---------------------------------------------------------------- Activities (spec section 5)
/** Membership of a referenced id in the link namespace (spec 5.3, 5.4, Q35): a plain string prefix match on the raw text; the id is never decoded,
 *  resolved or normalised. The rest after the prefix must be a local-id (same grammar as the Activity id). */
export function refViolation(id, ns, nsLabel, localLabel) {
  if (typeof id !== 'string' || !id.startsWith(ns)) return nsLabel;
  return localIdOk(id.slice(ns.length)) ? null : localLabel;
}
export function checkActivity(act, ctx) {
  const ns = `${ctx.emumet}/objects/${ctx.linkId}/`;
  const fail = (code, violation) => ({ ok: false, code, violation });
  if (!ALLOWED_TYPES.includes(act.type)) return fail('type_not_allowed', 'type');
  if (act.actor !== ctx.profileActor) return fail('activity_invalid', 'actor-mismatch');
  if (typeof act.id !== 'string' || !act.id.startsWith(ns)) return fail('activity_invalid', 'id-namespace');
  if (!localIdOk(act.id.slice(ns.length))) return fail('activity_invalid', 'local-id');
  const o = act.object;
  if (act.type === 'Create' || act.type === 'Update') {
    const v = refViolation(o?.id, ns, 'object-namespace', 'object-local-id');
    if (v) return fail('activity_invalid', v);
    if (o.attributedTo !== act.actor) return fail('activity_invalid', 'attributed-to');
  } else if (act.type === 'Delete') {
    const target = typeof o === 'string' ? o : o?.id;
    const v = refViolation(target, ns, 'cleanup-target', 'cleanup-target-local-id');
    if (v) return fail('activity_invalid', v);
  } else if (act.type === 'Undo') {
    const v = refViolation(typeof o === 'string' ? o : o?.id, ns, 'cleanup-target', 'cleanup-target-local-id');
    if (v) return fail('activity_invalid', v);
    if (typeof o !== 'string') {
      if (o.actor !== act.actor) return fail('activity_invalid', 'undo-embedded-actor');
    }
  }
  return { ok: true };
}

/** Authorization by link and Profile state (spec section 3.2). Delete and Undo are signed on a link with any permissions (Q34). */
export function authzOutcome({ linkState, profileState, ownerState, permSign = true }, type) {
  if (type === 'Delete' || type === 'Undo') return 'sign';
  if (linkState !== 'active') return 'link_inactive';
  if (!permSign) return 'link_inactive'; // normal type on a link without the sign permission: 403 link_inactive (spec 3.1 step 4, Q33)
  if (profileState !== 'active' || ownerState !== 'active') return 'profile_unavailable';
  return 'sign';
}

// ---------------------------------------------------------------- sizes (spec section 4)
export function sizeVerdict({ received, expanded, inner }, lim) {
  if (received > lim.outer || expanded > lim.outer) return 'request_too_large';
  if (inner > lim.inner) return 'body_too_large';
  return 'ok';
}

/** Admission arithmetic (spec section 8.1). Integers only. */
export function admission({ linkTokens, globalTokens, linkRate, globalRate, n }) {
  const short = [];
  if (linkTokens < n) short.push(Math.ceil((n - linkTokens) / linkRate));
  if (globalTokens < n) short.push(Math.ceil((n - globalTokens) / globalRate));
  if (short.length === 0) return { admitted: true, linkDelta: -n, globalDelta: -n };
  return { admitted: false, linkDelta: 0, globalDelta: 0, retryAfter: Math.max(1, ...short) };
}

/** Sender back-off (spec section 7.4): seconds before retry number k (1-based). */
export function backoffSeconds(k, { retryAfter = 0, capRetryAfter = false } = {}) {
  const base = Math.min(30 * 2 ** (k - 1), 3600);
  const withFloor = Math.max(base, retryAfter);
  return capRetryAfter ? Math.min(withFloor, 3600) : withFloor;
}

// ---------------------------------------------------------------- gzip built by hand (compressor independent)
class Bits {
  constructor() { this.out = []; this.cur = 0; this.n = 0; }
  bit(b) { this.cur |= b << this.n; if (++this.n === 8) { this.out.push(this.cur); this.cur = 0; this.n = 0; } }
  bits(v, count) { for (let i = 0; i < count; i++) this.bit((v >> i) & 1); }
  huff(code, len) { for (let i = len - 1; i >= 0; i--) this.bit((code >> i) & 1); }
  align() { if (this.n) { this.out.push(this.cur); this.cur = 0; this.n = 0; } }
  bytes(buf) { for (const b of buf) this.out.push(b); }
}
function fixedLiteral(w, v) {
  if (v < 144) w.huff(0x30 + v, 8);
  else w.huff(0x190 + (v - 144), 9);
}
function storedBlocks(w, buf, final) {
  let off = 0;
  do {
    const len = Math.min(65535, buf.length - off);
    const last = final && off + len >= buf.length;
    w.bits(last ? 1 : 0, 1); w.bits(0, 2); w.align();
    w.bits(len, 16); w.bits(~len & 0xffff, 16); w.align();
    w.bytes(buf.subarray(off, off + len));
    off += len;
  } while (off < buf.length);
}
/** Fixed-Huffman block with: one literal, then matches (length 258, distance 1). */
function runBlock(w, byte, count, final) {
  w.bits(final ? 1 : 0, 1); w.bits(1, 2);
  fixedLiteral(w, byte);
  let rest = count - 1;
  while (rest >= 258) { w.huff(0xc0 + (285 - 280), 8); w.huff(0, 5); rest -= 258; }
  while (rest > 0) { fixedLiteral(w, byte); rest--; }
  w.huff(0, 7); // end of block
}
function wrapGzip(deflate, plain) {
  const head = Buffer.from([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 0xff]);
  const tail = Buffer.alloc(8);
  tail.writeUInt32LE(zlib.crc32(plain) >>> 0, 0);
  tail.writeUInt32LE(plain.length >>> 0, 4);
  return Buffer.concat([head, deflate, tail]);
}
/** gzip of `plain` using stored blocks only: received size = 18 + n + 5 * ceil(n / 65535). */
export function gzipStored(plain) {
  const w = new Bits();
  storedBlocks(w, plain, true);
  w.align();
  return checkedGzip(wrapGzip(Buffer.from(w.out), plain), plain);
}
/** gzip of prefix + (byte x count): stored block for the prefix, one fixed-Huffman run block for the run. */
export function gzipRun(prefix, byte, count) {
  const w = new Bits();
  storedBlocks(w, prefix, false);
  runBlock(w, byte, count, true);
  w.align();
  const plain = Buffer.concat([prefix, Buffer.alloc(count, byte)]);
  return checkedGzip(wrapGzip(Buffer.from(w.out), plain), plain);
}
function checkedGzip(gz, plain) {
  if (!zlib.gunzipSync(gz).equals(plain)) throw new Error('hand-built gzip does not round-trip');
  return gz;
}
export const storedGzipSize = (n) => 18 + n + 5 * Math.max(1, Math.ceil(n / 65535));
/** Largest expanded length whose stored-block gzip is exactly `received` bytes (null if none). */
export function expandedForReceived(received) {
  for (let n = received; n > 0; n--) if (storedGzipSize(n) === received) return n;
  return null;
}

// ---------------------------------------------------------------- JWT (RS256, test keys only)
export function decodeJwt(token) {
  const p = token.split('.');
  if (p.length !== 3) throw new Error('not a compact JWS');
  return { header: JSON.parse(Buffer.from(p[0], 'base64url')), claims: JSON.parse(Buffer.from(p[1], 'base64url')), signingInput: `${p[0]}.${p[1]}`, signature: Buffer.from(p[2], 'base64url') };
}
export function verifyJwt(token, jwks, { nowMs, issuer, audience }) {
  let t;
  try { t = decodeJwt(token); } catch { return { verdict: 'invalid_token', reason: 'malformed' }; }
  if (t.header.alg !== 'RS256') return { verdict: 'invalid_token', reason: 'alg' };
  const jwk = jwks.keys.find((k) => k.kid === t.header.kid);
  if (!jwk) return { verdict: 'invalid_token', reason: 'unknown-key' };
  const v = createVerify('RSA-SHA256');
  v.update(t.signingInput);
  if (!v.verify(createPublicKey({ key: jwk, format: 'jwk' }), t.signature)) return { verdict: 'invalid_token', reason: 'signature' };
  const c = t.claims;
  if (typeof c.exp !== 'number' || c.exp * 1000 <= nowMs) return { verdict: 'invalid_token', reason: 'expired' };
  if (c.iss !== issuer) return { verdict: 'invalid_token', reason: 'iss' };
  const auds = typeof c.aud === 'string' ? [c.aud] : Array.isArray(c.aud) ? c.aud : [];
  if (!auds.includes(audience)) return { verdict: 'invalid_token', reason: 'aud' };
  if (!Array.isArray(c.scp) || c.scp.some((x) => typeof x !== 'string')) return { verdict: 'invalid_token', reason: 'scp-not-an-array-of-strings' }; // unusable token: 401 invalid_token (Q43)
  if (!c.scp.includes('emumet:sign')) return { verdict: 'insufficient_scope', reason: 'scope' };
  const e = c.ext;
  if (!e || typeof e !== 'object' || Array.isArray(e) || typeof e.link_id !== 'string' || e.link_id === '' || typeof e.profile_actor !== 'string' || e.profile_actor === '' || typeof e.grant_id !== 'string' || e.grant_id === '') return { verdict: 'invalid_token', reason: 'ext-claims' }; // Q43, D110 (grant_id is required)
  return { verdict: 'valid', claims: c };
}

// ---------------------------------------------------------------- external tools
export function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: opts.binary ? 'buffer' : 'utf8', maxBuffer: 1 << 28, ...opts });
  if (r.error) throw r.error;
  return r;
}
/** Verifies an RSASSA-PKCS1-v1_5/SHA-256 signature with the OpenSSL CLI. */
export function opensslVerify(pubPemPath, message, sig, tmpDir) {
  const mp = `${tmpDir}/ov-msg`;
  const sp = `${tmpDir}/ov-sig`;
  writeFileSync(mp, message);
  writeFileSync(sp, sig);
  const r = run('openssl', ['dgst', '-sha256', '-verify', pubPemPath, '-signature', sp, mp]);
  return r.status === 0;
}
export function opensslPubToPkcs1Der(pubPemPath) {
  const r = run('openssl', ['rsa', '-pubin', '-in', pubPemPath, '-RSAPublicKey_out', '-outform', 'DER'], { binary: true });
  if (r.status !== 0) throw new Error('openssl rsa -RSAPublicKey_out failed');
  return r.stdout;
}
/** Talks to the aws-lc-check helper: lines in, lines out. */
export function awsLc(bin, lines) {
  const r = run(bin, [], { input: lines.join('\n') + '\n' });
  if (r.status !== 0) throw new Error(`aws-lc-check failed: ${r.stderr}`);
  const out = r.stdout.split('\n').filter((l) => l.length);
  if (out.length !== lines.length) throw new Error('aws-lc-check: answer count mismatch');
  return out;
}
export const awsVerifyLine = (pkcs1Der, msg, sig) => `V\t${hex(pkcs1Der)}\t${hex(msg)}\t${hex(sig)}`;
export const awsSignLine = (pkcs8Der, msg) => `S\t${hex(pkcs8Der)}\t${hex(msg)}`;

// ---------------------------------------------------------------- duplicate member names (spec 4.2, Q42)
/** Returns the first member name that occurs twice in one JSON object (at any depth; names are compared after decoding escapes), or undefined.
 *  The text must already be valid JSON. */
export function duplicateMemberName(text) {
  let i = 0;
  const ws = () => { while (i < text.length && ' \t\n\r'.includes(text[i])) i++; };
  const str = () => { const st = i; i++; while (text[i] !== '"') i += text[i] === '\\' ? 2 : 1; i++; return JSON.parse(text.slice(st, i)); };
  const val = () => {
    ws();
    const c = text[i];
    if (c === '{') {
      i++; ws();
      if (text[i] === '}') { i++; return undefined; }
      const seen = new Set();
      for (;;) {
        ws(); const k = str();
        if (seen.has(k)) return k;
        seen.add(k); ws(); i++; // ':'
        const r = val(); if (r !== undefined) return r;
        ws(); if (text[i] === ',') { i++; continue; }
        i++; return undefined;
      }
    }
    if (c === '[') {
      i++; ws();
      if (text[i] === ']') { i++; return undefined; }
      for (;;) {
        const r = val(); if (r !== undefined) return r;
        ws(); if (text[i] === ',') { i++; continue; }
        i++; return undefined;
      }
    }
    if (c === '"') { str(); return undefined; }
    while (i < text.length && !',]} \t\n\r'.includes(text[i])) i++;
    return undefined;
  };
  return val();
}
