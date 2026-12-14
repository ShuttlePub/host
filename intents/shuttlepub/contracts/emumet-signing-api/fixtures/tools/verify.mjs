// Fixture verifier. Usage (normally through run.sh):
//   node verify.mjs --unit <dir with spec.md and fixtures/> --aws-lc-check <bin> [--host-root <host repo>] [--only a,b] [--list]
// Standalone mode needs only spec.md and fixtures/. Host acceptance mode adds README.md and the interview record.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import zlib from 'node:zlib';
import { createPublicKey } from 'node:crypto';
import * as L from './lib.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const UNIT = resolve(opt('--unit', join(import.meta.dirname, '..', '..')));
const FX = join(UNIT, 'fixtures');
const AWS = opt('--aws-lc-check');
const HOST_ROOT = opt('--host-root');
const ONLY = opt('--only') ? new Set(opt('--only').split(',')) : null;
const t0 = Date.now();

// ------------------------------------------------------------------ reporting
const stats = new Map();
let failures = 0;
function T(group, label, cond, detail = '') {
  const s = stats.get(group) ?? { n: 0, bad: 0 };
  stats.set(group, s);
  s.n++;
  if (!cond) { s.bad++; failures++; console.log(`FAIL [${group}] ${label}${detail ? ': ' + detail : ''}`); }
  return !!cond;
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const want = (g) => !ONLY || ONLY.has(g);

// ------------------------------------------------------------------ temp dir
const TMP = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'sigfx-'));
const cleanup = () => { try { rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ } };
process.on('exit', cleanup);
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { cleanup(); process.exit(130); });

// ------------------------------------------------------------------ json schema batches (check-jsonschema)
let batchNo = 0;
/** items: [{key, value}] -> Map key -> true (valid) | string[] (errors). */
function schemaBatch(schemaFile, items) {
  const dir = join(TMP, `batch-${batchNo++}`);
  mkdirSync(dir);
  const files = items.map((it, i) => { const f = join(dir, `i${i}.json`); writeFileSync(f, typeof it.value === 'string' ? it.value : JSON.stringify(it.value)); return f; });
  const res = new Map();
  if (!items.length) return res;
  const r = L.run('check-jsonschema', ['--schemafile', join(FX, 'schemas', schemaFile), '--output-format', 'json', ...files]);
  let out;
  try { out = JSON.parse(r.stdout); } catch { throw new Error(`check-jsonschema gave no JSON: ${r.stdout}${r.stderr}`); }
  const errs = new Map();
  for (const e of out.errors ?? []) errs.set(e.filename, [...(errs.get(e.filename) ?? []), `${e.path}: ${e.message}`]);
  for (const e of out.parse_errors ?? []) errs.set(e.filename, [...(errs.get(e.filename) ?? []), `parse: ${e.message}`]);
  items.forEach((it, i) => res.set(it.key, errs.has(files[i]) ? errs.get(files[i]) : true));
  return res;
}

// ------------------------------------------------------------------ load
const CHECKS_KNOWN = new Set(['api', 'accounting', 'dispatch', 'sender', 'schedule', 'problem-body', 'contract']);
const presets = readJson(join(FX, 'cases', 'presets.json')).presets;
const tokensDoc = readJson(join(FX, 'jwt', 'tokens.json'));
const jwks = readJson(join(FX, 'jwt', 'jwks.json'));
const vectorsDoc = readJson(join(FX, 'vectors', 'signature-vectors.json'));
const bodyBytesDoc = readJson(join(FX, 'vectors', 'body-bytes.json'));
const specText = readFileSync(join(UNIT, 'spec.md'), 'utf8');

const caseFiles = [];
for (const g of readdirSync(join(FX, 'cases')).sort()) {
  const gp = join(FX, 'cases', g);
  if (!statSync(gp).isDirectory()) continue;
  for (const f of readdirSync(gp).sort()) if (f.endsWith('.json')) caseFiles.push({ group: g, file: join(gp, f), rel: `${g}/${f}` });
}
const cases = [];
for (const cf of caseFiles) for (const c of readJson(cf.file).cases) cases.push({ ...c, _group: cf.group, _file: cf.rel });
const byId = new Map(cases.map((c) => [c.id, c]));

function deepMerge(a, b) {
  if (b === undefined) return a;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) || Array.isArray(b)) return b;
  const o = { ...a };
  for (const k of Object.keys(b)) o[k] = deepMerge(a[k], b[k]);
  return o;
}
const resolvePre = (c) => { const p = c.preconditions ?? { preset: 'base' }; return deepMerge(presets[p.preset], p.override ?? {}); };
const tokenByName = new Map(tokensDoc.tokens.map((t) => [t.name, t]));

// ------------------------------------------------------------------ materialisation
function expandMarkers(v) {
  if (Array.isArray(v)) return v.map(expandMarkers);
  if (v && typeof v === 'object') {
    const keys = Object.keys(v);
    if (keys.length === 1 && keys[0] === '$activity') return JSON.stringify(v.$activity);
    if (keys.length === 1 && keys[0] === '$generate') {
      const g = v.$generate;
      return Array.from({ length: g.count }, (_, i) => g.template.replaceAll('{i}', String(i)));
    }
    return Object.fromEntries(keys.map((k) => [k, expandMarkers(v[k])]));
  }
  return v;
}
const NOTE_ACT = (fill, n) => ({ type: 'Create', id: 'https://emumet.example/objects/lnk_7f3a/c-big', actor: 'https://emumet.example/profiles/alice', object: { type: 'Note', id: 'https://emumet.example/objects/lnk_7f3a/n-big', attributedTo: 'https://emumet.example/profiles/alice', content: fill(n) } });
function buildInner(innerBytes, fill) {
  const mk = (k) => JSON.stringify(NOTE_ACT((n) => (fill === 'mixed' ? 'あ'.repeat(Math.floor(n / 3)) + 'a'.repeat(n % 3) : 'a'.repeat(n)), k));
  const base = Buffer.byteLength(mk(0));
  const text = mk(innerBytes - base);
  if (Buffer.byteLength(text) !== innerBytes) throw new Error('cannot size inner body');
  return text;
}
/** Returns { received, expanded, outerBytes (expanded), gzip } */
function materialize(c) {
  const rq = c.request ?? {};
  if (rq.recipe) {
    const r = rq.recipe;
    const inner = buildInner(r.inner_bytes, r.fill);
    const outerObj = JSON.stringify({ body: inner, inboxes: r.inboxes ?? ['https://remote.example/inbox'] });
    const core = Buffer.from(outerObj, 'utf8');
    if (!r.gzip) {
      const pad = (r.outer_bytes ?? core.length) - core.length;
      if (pad < 0) throw new Error('outer_bytes smaller than the JSON itself');
      const outer = Buffer.concat([core, Buffer.alloc(pad, 0x20)]);
      return { received: outer.length, expanded: outer.length, outer, gzip: false };
    }
    if (r.gzip.mode === 'run') {
      const pad = r.outer_bytes - core.length;
      const gz = L.gzipRun(core, 0x20, pad);
      return { received: gz.length, expanded: r.outer_bytes, outer: Buffer.concat([core, Buffer.alloc(pad, 0x20)]), gzip: true, gz };
    }
    const n = L.expandedForReceived(r.gzip.received_bytes);
    if (n === null) throw new Error('no expanded size gives that received size');
    const outer = Buffer.concat([core, Buffer.alloc(n - core.length, 0x20)]);
    const gz = L.gzipStored(outer);
    return { received: gz.length, expanded: n, outer, gzip: true, gz };
  }
  if (rq.outer_text !== undefined) { const b = Buffer.from(rq.outer_text, 'utf8'); return { received: b.length, expanded: b.length, outer: b, gzip: false }; }
  if (rq.outer !== undefined) {
    const b = Buffer.from(JSON.stringify(expandMarkers(rq.outer)), 'utf8');
    const enc = rq.http?.content_encoding;
    if (enc === 'deflate' || enc === 'br') { const z = enc === 'deflate' ? zlib.deflateSync(b) : zlib.brotliCompressSync(b); return { received: z.length, expanded: b.length, outer: b, gzip: false, other: z }; }
    if (enc === 'gzip' && rq.http.gzip_corruption) {
      const good = L.gzipStored(b);
      const bad = rq.http.gzip_corruption === 'truncated' ? good.subarray(0, good.length - 12) : rq.http.gzip_corruption === 'bad-crc' ? Buffer.concat([good.subarray(0, good.length - 8), Buffer.from(good.subarray(good.length - 8).map((v, i) => (i === 0 ? v ^ 0xff : v)))]) : rq.http.gzip_corruption === 'not-gzip' ? b : null;
      if (!bad) throw new Error('unknown gzip_corruption');
      let ok = true; try { zlib.gunzipSync(bad); } catch { ok = false; }
      if (ok) throw new Error('the corrupted gzip stream still decodes');
      return { received: bad.length, expanded: b.length, outer: b, gzip: true, gz: bad, corrupt: true };
    }
    if (enc === 'gzip') { const gz = L.gzipStored(b); return { received: gz.length, expanded: b.length, outer: b, gzip: true, gz }; }
    return { received: b.length, expanded: b.length, outer: b, gzip: false };
  }
  return null;
}

// ------------------------------------------------------------------ case preparation for the "api" check
const SCHEMA_INSTANCE_MAX = 2 * 1024 * 1024;
function prepare(c) {
  const pre = resolvePre(c);
  const m = materialize(c);
  const ctx = { c, pre, m, nowMs: Date.parse(pre.clock) };
  const auth = c.request?.http?.authorization ?? 'none';
  ctx.auth = auth;
  ctx.tokenName = auth.startsWith('token:') ? auth.slice(6) : null;
  ctx.token = ctx.tokenName ? tokenByName.get(ctx.tokenName) : null;
  const hh = c.request?.http ?? {};
  if (hh.content_type !== undefined && hh.content_type !== 'application/json') ctx.headerViolation = 'content-type';
  else if (hh.content_encoding !== undefined && hh.content_encoding !== 'gzip') ctx.headerViolation = 'content-encoding';
  else if (m?.corrupt) ctx.headerViolation = 'gzip-corrupt';
  if (m && !ctx.headerViolation) {
    const dec = L.decodeOuter(m.outer);
    ctx.dec = dec;
    ctx.outerJson = dec.json;
    ctx.outerParsed = dec.json !== undefined;
    ctx.inboxes = Array.isArray(dec.json?.inboxes) ? dec.json.inboxes : null;
    ctx.scheme = dec.json?.scheme;
    if (dec.bodyBytes) {
      ctx.innerBytes = dec.bodyBytes.length;
      try { ctx.activity = JSON.parse(dec.bodyBytes.toString('utf8')); ctx.activityParsed = true; } catch { ctx.activityParsed = false; }
    }
  }
  return ctx;
}

// slices: return a prediction. Whole: { code, status, retryAfter?, note } | { code: '*', status|cls }
const whole = (code, extra = {}) => ({ code, status: L.problemRow('request', code)?.[2], ...extra });
function sliceOuter(x, schemaRes) {
  if (!x.m) return null;
  if (x.headerViolation) return whole('invalid_request', { reason: x.headerViolation }); // Q41: an unreadable request is 400 invalid_request
  if (x.dec.error === 'outer-not-json') return whole('invalid_request');
  if (x.dec.error === 'outer-not-utf8') return whole('invalid_request');
  if (x.outerJson && typeof x.outerJson === 'object' && !Array.isArray(x.outerJson) && ('link_id' in x.outerJson || 'profile_actor' in x.outerJson)) return whole('invalid_request', { reason: 'identifier-in-request' }); // Q46; other unknown members are ignored
  if (x.dec.error === 'body-not-encodable-as-utf8') return whole('invalid_request', { reason: 'body-not-utf8' }); // Q28
  if (schemaRes === undefined) return null;
  return schemaRes === true ? null : whole('invalid_request', { schemaErrors: schemaRes });
}
function sliceJwt(x) {
  if (x.auth === 'none') return whole('invalid_token');
  if (x.auth.startsWith('raw:')) return whole('invalid_token');
  if (!x.token) throw new Error(`unknown token ${x.tokenName}`);
  const v = L.verifyJwt(x.token.token, jwks, { nowMs: x.nowMs, issuer: x.pre.issuer, audience: x.pre.audience });
  return v.verdict === 'valid' ? null : whole(v.verdict, { reason: v.reason });
}
const claimsOf = (x) => {
  const c = x.token ? x.token.decoded.claims : null;
  const e = c?.ext;
  return e && typeof e.link_id === 'string' && typeof e.profile_actor === 'string' && typeof e.grant_id === 'string' ? c : null; // a token without usable ext claims is refused earlier
};
function sliceActivity(x, actSchema) {
  if (!x.dec?.bodyBytes) return null;
  if (!x.activityParsed || x.activity === null || typeof x.activity !== 'object' || Array.isArray(x.activity)) return whole('invalid_request', { reason: 'body-not-json-object' }); // Q27: not JSON or not an object is 400, never 422
  if (L.duplicateMemberName(x.dec.bodyBytes.toString('utf8')) !== undefined) return whole('invalid_request', { reason: 'duplicate-member-name' }); // Q42: at any depth
  const a = x.activity;
  if (typeof a.type === 'string' && !L.ALLOWED_TYPES.includes(a.type)) return whole('type_not_allowed', { violation: 'type' });
  if (actSchema !== undefined && actSchema !== true) return whole('activity_invalid', { violation: 'shape', schemaErrors: actSchema });
  const cl = claimsOf(x);
  const ctxA = { emumet: x.pre.emumet_origin, linkId: cl?.ext?.link_id ?? x.pre.link.link_id, profileActor: cl?.ext?.profile_actor ?? x.pre.link.profile_actor };
  const r = L.checkActivity(a, ctxA);
  return r.ok ? null : whole(r.code, { violation: r.violation });
}
function sliceBatch(x) {
  if (!x.inboxes || x.inboxes.length === 0) return null; // structure problems belong to the outer slice
  if (x.inboxes.length > x.pre.config.max_inboxes) return whole('too_many_inboxes');
  if (new Set(x.inboxes).size !== x.inboxes.length) return whole('duplicate_inbox');
  return null;
}
function sliceSize(x) {
  if (!x.m) return null;
  const lim = { outer: x.pre.config.outer_max_bytes, inner: x.pre.config.inner_max_bytes };
  const v = L.sizeVerdict({ received: x.m.received, expanded: x.m.expanded, inner: x.innerBytes ?? 0 }, lim);
  return v === 'ok' ? null : whole(v);
}
const activityType = (x) => (x.activityParsed && x.activity && typeof x.activity.type === 'string' ? x.activity.type : null);
function sliceAuthz(x) {
  const type = activityType(x);
  if (!type) return null;
  const cl = claimsOf(x);
  const link = x.pre.link;
  if (cl && (link.exists === false || cl.ext.link_id !== link.link_id)) return whole('link_inactive', { reason: 'link-row-missing' }); // every type, Delete and Undo included (Q30)
  if (cl && cl.ext.grant_id !== link.grant_id) return whole('invalid_token', { reason: 'grant-superseded' }); // every type, Delete and Undo included (spec 3.1 step 2, D110)
  const o = L.authzOutcome({ linkState: link.state, profileState: x.pre.profile.state, ownerState: x.pre.owner.state, permSign: link.permissions?.sign }, type);
  return o === 'sign' ? null : whole(o);
}
function sliceOrigin(x) {
  const cl = claimsOf(x);
  if (!cl || x.pre.link.exists === false || cl.ext.link_id !== x.pre.link.link_id) return null;
  if (x.pre.link.stored_origin_info !== 'ok') return whole('signing_unavailable', { reason: 'stored-origin-unusable', retryAfterRequired: true });
  return cl.client_id === x.pre.link.client_id ? null : whole('origin_mismatch');
}
function sliceFault(x) {
  const faults = [...(x.pre.faults ?? [])];
  if (x.pre.authz_snapshot !== 'consistent') faults.push('authz-snapshot-' + x.pre.authz_snapshot);
  if (!faults.length) return null;
  if (faults.includes('marker_write_failure') && activityType(x) !== 'Delete') throw new Error('marker_write_failure needs a Delete');
  return whole('signing_unavailable', { reason: faults.join(','), retryAfterRequired: true });
}
function sliceBucket(x) {
  if (!x.inboxes) return null;
  const b = x.pre.buckets;
  const r = L.admission({ linkTokens: b.link.tokens, globalTokens: b.global.tokens, linkRate: b.link.rate_per_s, globalRate: b.global.rate_per_s, n: x.inboxes.length });
  return r.admitted ? null : whole('rate_limited', { retryAfter: r.retryAfter, retryAfterRequired: true });
}
const hostOf = (h) => h.replace(/:\d+$/, '');
function destPredict(x, i, inbox) {
  const hits = [];
  const p = L.parseInbox(inbox);
  if (!p.ok) hits.push({ code: 'inbox_invalid', reason: p.reason });
  else {
    const type = activityType(x);
    const hn = hostOf(p.host);
    if (x.pre.domain_blocks.some((b) => hn === b || hn.endsWith(`.${b}`)) && type !== 'Delete' && type !== 'Undo') hits.push({ code: 'inbox_not_allowed' }); // Q39: the domain and its subdomains, never a mere suffix
  }
  if (x.scheme !== undefined && x.scheme !== 'cavage-rsa-sha256') hits.push({ code: 'scheme_not_supported' });
  const want = x.scheme ?? 'cavage-rsa-sha256';
  const usable = (x.pre.keys ?? []).filter((k) => k.scheme === want && k.state === 'active');
  if (want === 'cavage-rsa-sha256') {
    if (usable.length > 1) throw new Error('more than one active key for the scheme');
    if (usable.length === 0 || usable[0].decryptable === false) hits.push({ code: 'signing_unavailable', reason: 'no-usable-key' });
  }
  if (hits.length > 1) throw new Error(`destination ${i} has several violations: ${hits.map((h) => h.code)}`);
  return hits[0] ?? { code: null, host: p.host, target: p.target, keyId: usable[0]?.key_id };
}

// ------------------------------------------------------------------ the "api" check
function matchWhole(pred, ex, where) {
  const p = ex.problem;
  if (pred.code === '*') {
    if (pred.status !== undefined) return T('api', `${where} status ${pred.status} (code unspecified)`, ex.http?.status === pred.status && p !== undefined && p.code === undefined);
    return T('api', `${where} 4xx (code unspecified)`, ex.http?.status_class === pred.cls && p !== undefined && p.code === undefined);
  }
  const ok = T('api', `${where} whole code`, p?.code === pred.code, `expected ${p?.code}, derived ${pred.code} ${pred.reason ?? ''}`);
  T('api', `${where} http status`, ex.http?.status === pred.status, `expected ${ex.http?.status}, derived ${pred.status}`);
  if (pred.violation && p?.violation !== undefined) T('api', `${where} violation`, p?.violation === pred.violation, `expected ${p?.violation}, derived ${pred.violation}`);
  const h = ex.http?.headers ?? {};
  if (pred.code === 'invalid_token') T('api', `${where} WWW-Authenticate`, h['WWW-Authenticate'] === 'Bearer error="invalid_token"');
  if (pred.code === 'signing_unavailable') T('api', `${where} Retry-After is a positive decimal integer (Q38)`, h['Retry-After'] === 'positive-integer');
  else if (pred.retryAfterRequired) T('api', `${where} Retry-After present and not empty`, typeof h['Retry-After'] === 'string' && h['Retry-After'].trim() !== '');
  if (h['Retry-After'] !== undefined && h['Retry-After'] !== 'positive-integer') T('api', `${where} a literal Retry-After is a positive decimal integer`, /^[1-9][0-9]*$/.test(h['Retry-After']), h['Retry-After']);
  if (pred.retryAfter !== undefined) T('api', `${where} Retry-After value`, h['Retry-After'] === String(pred.retryAfter), `expected ${h['Retry-After']}, derived ${pred.retryAfter}`);
  return ok;
}

function runApi(x, outerSchema, actSchema) {
  const c = x.c;
  const w = c.id;
  const ex = c.expect;
  const slices = [
    ['outer', sliceOuter(x, outerSchema)], ['jwt', sliceJwt(x)], ['activity', sliceActivity(x, actSchema)], ['batch', sliceBatch(x)],
    ['size', sliceSize(x)], ['authz', sliceAuthz(x)], ['origin', sliceOrigin(x)], ['fault', sliceFault(x)], ['bucket', sliceBucket(x)],
  ];
  const hits = slices.filter(([, p]) => p);
  T('api', `${w}: at most one whole-request violation`, hits.length <= 1, hits.map(([n, p]) => `${n}:${p.code}`).join(' '));
  const lint = c.request?.http;
  if (lint) {
    T('api', `${w}: endpoint`, lint.method === 'POST' && lint.path === '/internal/emumet/sign');
    T('api', `${w}: Content-Type is application/json unless the case tests another one`, lint.content_type === 'application/json' || x.headerViolation === 'content-type');
    T('api', `${w}: Content-Encoding is absent or gzip unless the case tests another one`, lint.content_encoding === undefined || lint.content_encoding === 'gzip' || x.headerViolation === 'content-encoding');
  }
  if (hits.length) {
    const pred = hits[0][1];
    matchWhole(pred, ex, w);
    T('api', `${w}: no results with a whole-request problem`, ex.results === undefined && (ex.signatures_returned ?? 0) === 0);
    return;
  }
  T('api', `${w}: no whole problem expected`, ex.problem === undefined);
  T('api', `${w}: a case without a whole problem states its results`, Array.isArray(ex.results));
  if (!ex.results) return;
  T('api', `${w}: http 200 is stated`, ex.http?.status === 200);
  const n = x.inboxes?.length ?? 0;
  T('api', `${w}: results.length == inboxes.length`, ex.results.length === n, `${ex.results.length} vs ${n}`);
  ex.results.forEach((er, i) => {
    const inbox = x.inboxes[i];
    const d = destPredict(x, i, inbox);
    const tag = `${w}: results[${i}]`;
    if (er.inbox !== undefined) T('api', `${tag} inbox echo`, er.inbox === inbox);
    if (d.code === null) {
      T('api', `${tag} signed`, er.outcome === 'signed', `expected ${er.outcome}${er.problem ? ' ' + er.problem.code : ''}`);
      if (er.host !== undefined) T('api', `${tag} Host`, er.host === d.host, `${er.host} vs ${d.host}`);
      if (er.request_target !== undefined) T('api', `${tag} request-target`, er.request_target === d.target, `${er.request_target} vs ${d.target}`);
      if (er.key_id !== undefined) T('api', `${tag} key_id`, er.key_id === d.keyId, `${er.key_id} vs ${d.keyId}`);
      if (er.scheme !== undefined) T('api', `${tag} scheme`, er.scheme === (x.scheme ?? 'cavage-rsa-sha256'));
      if (er.vector) {
        const v = vectorsDoc.vectors.find((q) => q.id === er.vector);
        T('api', `${tag} vector ${er.vector}`, !!v && v.input.inbox === inbox && v.expected.host === d.host && v.expected.request_target === d.target && v.input.key_id === d.keyId, 'vector/inbox/key mismatch');
        const vb = v ? L.decodeOuter(Buffer.from(v.input.outer_variants[0], 'utf8')).bodyBytes : null;
        T('api', `${tag} vector ${er.vector} signs the body bytes of this request`, !!vb && !!x.dec?.bodyBytes && vb.equals(x.dec.bodyBytes) && v.expected.digest === `SHA-256=${L.sha256b64(x.dec.bodyBytes)}`);
      }
    } else {
      T('api', `${tag} problem`, er.outcome === 'problem' && er.problem?.code === d.code, `expected ${er.problem?.code ?? er.outcome}, derived ${d.code} ${d.reason ?? ''}`);
      T('api', `${tag} problem status`, er.problem?.status === L.problemRow('destination', d.code)[2]);
    }
  });
}

// ------------------------------------------------------------------ groups
function groupSchemas() {
  const g = 'schemas';
  const files = readdirSync(join(FX, 'schemas')).sort();
  for (const f of files) {
    const r = L.run('check-jsonschema', ['--check-metaschema', join(FX, 'schemas', f)]);
    T(g, `${f} is a valid Draft 2020-12 schema`, r.status === 0, r.stdout + r.stderr);
    const txt = readFileSync(join(FX, 'schemas', f), 'utf8');
    for (const m of txt.matchAll(/"\$ref"\s*:\s*"([^"]*)"/g)) T(g, `${f} $ref ${m[1]} is local`, m[1].startsWith('#'));
  }
  const req = readJson(join(FX, 'schemas', 'request.schema.json'));
  const forbidden = new Set(['enum', 'const', 'format', 'uniqueItems', 'maxItems', 'maxLength', 'minLength', 'pattern', 'additionalProperties', 'propertyNames', 'maxProperties']);
  const walk = (o, path) => {
    if (Array.isArray(o)) return o.forEach((v, i) => walk(v, `${path}[${i}]`));
    if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (path !== '' && path.split('.').pop() !== 'properties' && forbidden.has(k)) T(g, `request.schema.json has no "${k}" at ${path}`, false); walk(v, `${path}.${k}`); }
  };
  walk(req, '');
  T(g, 'request.schema.json: inboxes only requires minItems', eq(Object.keys(req.properties.inboxes).sort(), ['items', 'minItems', 'type']));
  for (const f of ['response.schema.json', 'problem.schema.json']) T(g, `${f} does not close objects`, !readFileSync(join(FX, 'schemas', f), 'utf8').includes('"additionalProperties": false'));
  const resp = readJson(join(FX, 'schemas', 'response.schema.json'));
  const prob = readJson(join(FX, 'schemas', 'problem.schema.json'));
  T(g, 'response.$defs.problem equals problem.schema.json', eq({ ...resp.$defs.problem }, { type: prob.type, required: prob.required, properties: prob.properties }));
  T(g, 'problem.schema.json requires title and detail (Q36)', ['title', 'detail', 'type', 'status', 'code'].every((k) => prob.required.includes(k)));
  T(g, 'response.schema.json requires the four header names exactly spelled (Q37)', eq(resp.$defs.signed.properties.headers.required, ['Content-Type', 'Date', 'Digest', 'Signature']));
  T(g, 'response.schema.json fixes valid_until to the Z spelling (Q29)', /Z\$$/.test(resp.$defs.signed.properties.valid_until.pattern) && !resp.$defs.signed.properties.valid_until.pattern.includes('+00:00'));
  const act = readFileSync(join(FX, 'schemas', 'activity.schema.json'), 'utf8');
  T(g, 'no version member in any schema', !/"version"/.test(readFileSync(join(FX, 'schemas', 'request.schema.json'), 'utf8')));
  T(g, 'activity.schema.json lists all seven types', L.ALLOWED_TYPES.every((t) => act.includes(`"${t}"`)));
}

function groupCaseFormat() {
  const g = 'cases-format';
  const res = schemaBatch('case.schema.json', caseFiles.map((cf) => ({ key: cf.rel, value: readFileSync(cf.file, 'utf8') })));
  for (const cf of caseFiles) T(g, `${cf.rel} matches case.schema.json`, res.get(cf.rel) === true, String(res.get(cf.rel)));
  const seen = new Set();
  for (const c of cases) {
    T(g, `${c.id}: id is unique`, !seen.has(c.id)); seen.add(c.id);
    T(g, `${c.id}: preset exists`, !c.preconditions || !!presets[c.preconditions.preset]);
    for (const k of c.checks) T(g, `${c.id}: check ${k} is known`, CHECKS_KNOWN.has(k));
    T(g, `${c.id}: has request, response or operation`, !!(c.request || c.response));
    if (c.checks.includes('api')) T(g, `${c.id}: api case has an outer request`, !!(c.request?.outer || c.request?.outer_text !== undefined || c.request?.recipe));
    const json = JSON.stringify(c.request ?? {});
    T(g, `${c.id}: test inputs carry no secret`, !/PRIV(?:ATE) KEY/.test(json));
  }
  T(g, 'at least one case per group', ['wire', 'activities', 'authorization', 'problems', 'accounting', 'contract'].every((x) => cases.some((c) => c._group === x)));
}

function groupApi() {
  const g = 'api';
  const apiCases = cases.filter((c) => c.checks.includes('api'));
  const xs = apiCases.map((c) => { try { return prepare(c); } catch (e) { T(g, `${c.id}: prepare`, false, e.message); return null; } }).filter(Boolean);
  const outerItems = [];
  const actItems = [];
  for (const x of xs) {
    if (x.m && x.outerParsed && x.m.expanded <= SCHEMA_INSTANCE_MAX) outerItems.push({ key: x.c.id, value: Buffer.from(x.m.outer).toString('utf8') });
    if (x.dec?.bodyBytes && x.activityParsed && x.activity && typeof x.activity === 'object' && !Array.isArray(x.activity) && x.dec.bodyBytes.length <= SCHEMA_INSTANCE_MAX) actItems.push({ key: x.c.id, value: x.dec.bodyBytes.toString('utf8') });
  }
  const oRes = schemaBatch('request.schema.json', outerItems);
  const aRes = schemaBatch('activity.schema.json', actItems);
  for (const x of xs) {
    try { runApi(x, oRes.get(x.c.id), aRes.get(x.c.id)); } catch (e) { T(g, `${x.c.id}: evaluation`, false, e.message); }
  }
  // measure assertions of size cases
  for (const x of xs) {
    const m = x.c.expect.measure;
    if (!m) continue;
    const lim = { inner: x.pre.config.inner_max_bytes, outer: x.pre.config.outer_max_bytes };
    const rel = (v, l, spec) => (spec === 'limit' ? v === l : spec === 'limit+1' ? v === l + 1 : spec === 'below' ? v < l : spec === 'above' ? v > l : false);
    if (m.inner_bytes) T(g, `${x.c.id}: measured inner ${x.innerBytes} is ${m.inner_bytes}`, rel(x.innerBytes, lim.inner, m.inner_bytes));
    if (m.received_bytes) T(g, `${x.c.id}: measured received ${x.m.received} is ${m.received_bytes}`, rel(x.m.received, lim.outer, m.received_bytes));
    if (m.expanded_bytes) T(g, `${x.c.id}: measured expanded ${x.m.expanded} is ${m.expanded_bytes}`, rel(x.m.expanded, lim.outer, m.expanded_bytes));
    if (m.gzip !== undefined) T(g, `${x.c.id}: gzip is ${m.gzip}`, x.m.gzip === m.gzip && (!x.m.gzip || zlib.gunzipSync(x.m.gz).equals(x.m.outer)));
  }
}

function groupAccounting() {
  const g = 'accounting';
  for (const c of cases.filter((k) => k.checks.includes('accounting'))) {
    const x = prepare(c);
    const e = c.expect.effects;
    if (!e) { T(g, `${c.id}: effects declared`, false); continue; }
    const n = x.inboxes.length;
    const b = x.pre.buckets;
    const adm = L.admission({ linkTokens: b.link.tokens, globalTokens: b.global.tokens, linkRate: b.link.rate_per_s, globalRate: b.global.rate_per_s, n });
    const signed = adm.admitted ? (c.expect.results ?? []).filter((r) => r.outcome === 'signed').length : 0;
    if (e.link_bucket_delta !== undefined) T(g, `${c.id}: link bucket delta`, e.link_bucket_delta === adm.linkDelta, `${e.link_bucket_delta} vs ${adm.linkDelta}`);
    if (e.global_bucket_delta !== undefined) T(g, `${c.id}: global bucket delta`, e.global_bucket_delta === adm.globalDelta, `${e.global_bucket_delta} vs ${adm.globalDelta}`);
    if (e.ledger) {
      const id = x.activity?.id;
      const row = (x.pre.ledger ?? []).find((r) => r.activity_id === id);
      const state = signed === 0 ? 'none' : row ? 'updated' : 'created';
      T(g, `${c.id}: ledger row ${e.ledger.row}`, e.ledger.row === state, `derived ${state}`);
      if (e.ledger.signed_destinations_after !== undefined) T(g, `${c.id}: ledger count`, e.ledger.signed_destinations_after === (row?.signed_destinations ?? 0) + signed, `derived ${(row?.signed_destinations ?? 0) + signed}`);
    }
    if (e.delete_marker !== undefined) {
      const type = x.activity?.type;
      const state = signed > 0 && type === 'Delete' ? 'written' : 'none'; // a marker is persisted only together with a signed Delete (spec 8.3)
      T(g, `${c.id}: Delete marker ${e.delete_marker}`, e.delete_marker === state, `derived ${state}`);
    }
    // Q31: a request that consumed the buckets and then fails with 503 because the ledger or the marker write failed gets nothing back
    if ((x.pre.faults ?? []).some((f) => f === 'ledger_write_failure' || f === 'marker_write_failure')) {
      T(g, `${c.id}: buckets stay consumed after a ledger or marker write failure`, adm.admitted && e.link_bucket_delta === -n && e.global_bucket_delta === -n, `link ${e.link_bucket_delta}, global ${e.global_bucket_delta}, n ${n}`);
    }
    if (e.retry_after !== undefined) T(g, `${c.id}: retry-after rounding`, adm.retryAfter === e.retry_after, `derived ${adm.retryAfter}`);
    if (e.signed_results !== undefined) T(g, `${c.id}: signed results`, e.signed_results === signed);
  }
}

function groupDispatch() {
  const g = 'dispatch';
  for (const c of cases.filter((k) => k.checks.includes('dispatch'))) {
    const d = c.request.dispatch;
    const date = L.parseImf(d.date);
    T(g, `${c.id}: Date is a valid IMF-fixdate`, date !== null);
    const vu = L.validUntil(d.date);
    // Q29: every dispatch case states Emumet's output; it must be exactly Date + 60 s with the UTC suffix Z (compared as a string)
    T(g, `${c.id}: expect.valid_until is present`, typeof c.expect.valid_until === 'string');
    T(g, `${c.id}: Emumet's valid_until is exactly ${vu}`, c.expect.valid_until === vu && /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$/.test(c.expect.valid_until ?? ''), `${c.expect.valid_until} vs ${vu}`);
    // the receiver reads both spellings as the same instant; a case that lists spellings must list both
    const rv = d.received_valid_until;
    if (rv !== undefined) {
      T(g, `${c.id}: received spellings include the Z form`, Array.isArray(rv) && rv.some((r) => /Z$/.test(r)));
      T(g, `${c.id}: received spellings include the +00:00 form`, Array.isArray(rv) && rv.some((r) => /\+00:00$/.test(r)));
      for (const r of Array.isArray(rv) ? rv : []) T(g, `${c.id}: received ${r} is read as ${vu}`, L.parseUtcSeconds(r) === L.parseUtcSeconds(vu), String(L.parseUtcSeconds(r)));
    }
    // Q37: Emumet writes exactly these header names; a receiver finds them whatever the case
    if (d.received_headers !== undefined) {
      const CANON = ['Content-Type', 'Date', 'Digest', 'Signature'];
      T(g, `${c.id}: Emumet's header names are exactly ${CANON.join(', ')}`, eq(c.expect.header_names, CANON));
      const lower = new Map(Object.entries(d.received_headers).map(([k, v]) => [k.toLowerCase(), v]));
      T(g, `${c.id}: a case-insensitive lookup finds all four headers once`, Object.keys(d.received_headers).length === 4 && CANON.every((n) => lower.has(n.toLowerCase())));
      T(g, `${c.id}: the received spelling differs from Emumet's`, !eq(Object.keys(d.received_headers).sort(), [...CANON].sort()));
    }
    const now = date + d.start_offset_s * 1000;
    const action = now >= L.parseUtcSeconds(vu) ? 're-request' : 'send';
    T(g, `${c.id}: action ${c.expect.dispatch}`, action === c.expect.dispatch, `derived ${action}`);
  }
  T(g, 'a dispatch case reads headers whose names differ in case from Emumet\'s', cases.some((k) => k.checks.includes('dispatch') && k.request.dispatch.received_headers !== undefined));
  T(g, 'at least one dispatch case lists both received spellings of valid_until', cases.some((k) => k.checks.includes('dispatch') && Array.isArray(k.request.dispatch.received_valid_until) && k.request.dispatch.received_valid_until.some((r) => /Z$/.test(r)) && k.request.dispatch.received_valid_until.some((r) => /\+00:00$/.test(r))));
}

function groupSender() {
  const g = 'sender';
  for (const c of cases.filter((k) => k.checks.includes('sender'))) {
    let r = c.response;
    if (!r && c.expect.body) {
      const b = c.expect.body;
      r = b.results ? { status: b.results[0].problem.status, code: b.results[0].problem.code, layer: 'destination' } : { status: b.status, code: b.code, layer: 'request' };
    }
    if (r?.problem) {
      // Q36: the receiver acts on status and code only; title and detail may be absent and their text never matters
      const p = r.problem;
      if (r.without_title_detail) T(g, `${c.id}: the problem has neither title nor detail`, !('title' in p) && !('detail' in p));
      r = { status: p.status, code: p.code, layer: r.layer ?? 'request' };
    }
    if (!r) r = { status: c.expect.http?.status, code: c.expect.problem?.code, layer: 'request' };
    const a = r.timeout ? 'retry' : L.senderAction({ status: r.status, code: r.code, layer: r.layer ?? 'request' });
    T(g, `${c.id}: sender action ${c.expect.sender.action}`, a === c.expect.sender.action, `derived ${a}`);
  }
}

function groupSchedule() {
  const g = 'schedule';
  for (const c of cases.filter((k) => k.checks.includes('schedule'))) {
    const s = c.request.schedule;
    const delays = Array.from({ length: s.retries }, (_, i) => L.backoffSeconds(i + 1, { retryAfter: s.retry_after_s ?? 0, capRetryAfter: !!s.cap_retry_after }));
    T(g, `${c.id}: delays`, eq(delays, c.expect.delays_s), JSON.stringify(delays));
    if (c.expect.give_up_after_s !== undefined) T(g, `${c.id}: give up after 72 h`, c.expect.give_up_after_s === 72 * 3600);
  }
}

function groupProblemBody() {
  const g = 'problem-body';
  const items = [];
  const list = cases.filter((k) => k.checks.includes('problem-body'));
  for (const c of list) {
    const b = c.expect.body;
    items.push({ key: c.id, value: b });
  }
  const wholeRes = schemaBatch('problem.schema.json', items.filter((i) => !i.value.results));
  const destRes = schemaBatch('response.schema.json', items.filter((i) => i.value.results));
  for (const c of list) {
    const b = c.expect.body;
    const layer = b.results ? 'destination' : 'request';
    const p = b.results ? b.results[0].problem : b;
    T(g, `${c.id}: body matches its schema`, (b.results ? destRes : wholeRes).get(c.id) === true);
    const trig = byId.get(c.request.trigger_case);
    T(g, `${c.id}: trigger case ${c.request.trigger_case} exists`, !!trig);
    if (trig) {
      const tc = layer === 'request' ? trig.expect.problem?.code : (trig.expect.results ?? []).find((r) => r.problem?.code === p.code)?.problem?.code;
      T(g, `${c.id}: trigger case produces ${p.code}`, tc === p.code, String(tc));
      if (layer === 'destination') T(g, `${c.id}: trigger case uses the same inbox`, Array.isArray(trig.request.outer?.inboxes) && trig.request.outer.inboxes.includes(c.request.outer.inboxes[0]));
    }
    const row = L.problemRow(layer, p.code);
    T(g, `${c.id}: (${layer}, ${p.code}) is in the table`, !!row);
    T(g, `${c.id}: status ${p.status}`, row?.[2] === p.status);
    T(g, `${c.id}: type URI`, p.type === `${L.PROBLEM_TYPE_BASE}${p.code}`);
    if (!b.results && (p.status === 429 || p.status === 503)) T(g, `${c.id}: a ${p.status} example carries Retry-After as a positive decimal integer (Q38)`, /^[1-9][0-9]*$/.test(c.expect.http.headers?.['Retry-After'] ?? '') || c.expect.http.headers?.['Retry-After'] === 'positive-integer');
    T(g, `${c.id}: title and detail are present (Q36)`, typeof p.title === 'string' && p.title !== '' && typeof p.detail === 'string' && p.detail !== '');
    T(g, `${c.id}: body.status == http status (whole problems)`, b.results ? true : c.expect.http.status === p.status);
    T(g, `${c.id}: content type`, b.results ? c.expect.http.content_type === 'application/json' : c.expect.http.content_type === 'application/problem+json');
    if (b.results) {
      T(g, `${c.id}: destination problem is inside HTTP 200`, c.expect.http.status === 200);
      T(g, `${c.id}: result echoes the inbox`, b.results[0].inbox === c.request.outer.inboxes[0]);
    }
  }
}

function groupContract() {
  const g = 'contract';
  const ops = cases.filter((k) => k.checks.includes('contract'));
  for (const c of ops) {
    const op = c.request.operation;
    if (op === 'anchor') {
      const code = c.request.code;
      T(g, `${c.id}: spec.md has anchor problem-${code}`, specText.includes(`<a id="problem-${code}"></a>`));
      T(g, `${c.id}: anchor is unique`, specText.split(`<a id="problem-${code}"></a>`).length === 2);
      T(g, `${c.id}: type URI is built from the anchor`, `${L.PROBLEM_TYPE_BASE}${code}`.endsWith(`#problem-${code}`));
    }
  }
  // spec problem tables == PROBLEMS
  const sec = (name) => { const i = specText.indexOf(name); return i < 0 ? '' : specText.slice(i, specText.indexOf('\n### ', i + 5) < 0 ? undefined : specText.indexOf('\n### ', i + 5)); };
  for (const [layer, head] of [['request', '### 7.1 '], ['destination', '### 7.2 ']]) {
    const body = sec(head);
    const rows = [...body.matchAll(/^\| (\d{3}) \| `([a-z_]+)` \|/gm)].map((m) => [layer, m[2], +m[1]]);
    const exp = L.PROBLEMS.filter((r) => r[0] === layer).map((r) => [r[0], r[1], r[2]]);
    T(g, `spec section ${head.trim()} table equals the verifier table`, eq(rows.sort(), exp.sort()), JSON.stringify(rows));
  }
  const anchors = [...specText.matchAll(/<a id="problem-([a-z_]+)"><\/a>/g)].map((m) => m[1]).sort();
  T(g, 'spec.md anchors are exactly the 17 distinct codes', eq(anchors, [...new Set(L.PROBLEMS.map((r) => r[1]))].sort()), anchors.join(','));
  T(g, 'spec.md uses the Q26-4 type URI base', specText.includes(L.PROBLEM_TYPE_BASE.replace('#problem-', '')));
  // every layer/code has a case
  for (const [layer, code] of L.PROBLEMS.map((r) => [r[0], r[1]])) {
    const hit = cases.some((c) => (layer === 'request' ? c.expect.problem?.code === code : (c.expect.results ?? []).some((r) => r.problem?.code === code)));
    T(g, `fixture covers (${layer}, ${code})`, hit);
  }
  // no versions in names or paths
  const all = walkFiles(UNIT);
  T(g, 'no file or directory name carries a version', all.every((f) => !/(^|[/_.-])v[0-9]+([/_.-]|$)/.test(relative(UNIT, f))));
  T(g, 'spec.md has no versioned endpoint path', !/\/internal\/(v[0-9]|emumet\/v[0-9])/.test(specText));
}

function walkFiles(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walkFiles(p)); else out.push(p);
  }
  return out;
}

function groupSecrets() {
  const g = 'secrets';
  const files = walkFiles(UNIT);
  for (const f of files) {
    const rel = relative(UNIT, f);
    T(g, `${rel}: not a build or secret artefact`, !/(^|\/)target(\/|$)/.test(rel) && !/\.(gz|gzip|der|p8|p12|pfx|key)$/.test(rel) && !/node_modules/.test(rel));
    const buf = readFileSync(f);
    const txt = buf.toString('latin1');
    T(g, `${rel}: no private key material`, !/PRIV(?:ATE) KEY-----/.test(txt));
    if (rel.endsWith('.json')) {
      const walk = (o) => { if (Array.isArray(o)) return o.every(walk); if (o && typeof o === 'object') return Object.entries(o).every(([k, v]) => !['d', 'p', 'q', 'dp', 'dq', 'qi', 'oth', 'k'].includes(k) || typeof v !== 'string' || (rel.includes('/cases/') || rel.includes('vectors/') ? true : false)) && Object.values(o).every(walk); return true; };
      if (rel.startsWith('fixtures/jwt/') || rel.startsWith('fixtures/keys/')) T(g, `${rel}: no secret JWK members`, walk(JSON.parse(txt)));
    }
    if (rel.startsWith('fixtures/keys/')) T(g, `${rel}: public key only`, /^-----BEGIN PUBLIC KEY-----/.test(txt));
  }
  T(g, 'no target/ directory next to the tools', !existsSync(join(FX, 'tools', 'aws-lc-check', 'target')));
}

function groupJwt() {
  const g = 'jwt';
  const clock = Date.parse(presets.base.clock);
  T(g, 'JWKS holds public members only', jwks.keys.every((k) => k.kty === 'RSA' && !['d', 'p', 'q', 'dp', 'dq', 'qi'].some((m) => m in k)));
  if (!jwks.keys.every((k) => k.kty === 'RSA' && !('d' in k))) return;
  const ids = new Set();
  for (const t of tokensDoc.tokens) {
    T(g, `${t.id} ${t.name}: unique id`, !ids.has(t.id)); ids.add(t.id);
    const d = L.decodeJwt(t.token);
    T(g, `${t.name}: decoded matches the token`, eq(d.header, t.decoded.header) && eq(d.claims, t.decoded.claims));
    const v = L.verifyJwt(t.token, jwks, { nowMs: clock, issuer: tokensDoc.issuer, audience: tokensDoc.audience });
    T(g, `${t.name}: verdict ${t.verdict}`, v.verdict === t.verdict, `${v.verdict} ${v.reason ?? ''}`);
    const real = L.verifyJwt(t.token, jwks, { nowMs: Date.now(), issuer: tokensDoc.issuer, audience: tokensDoc.audience });
    T(g, `${t.name}: same verdict with the real clock`, real.verdict === t.verdict, real.verdict);
    T(g, `${t.name}: exp is far from any clock`, d.claims.exp > 4000000000 || d.claims.exp < 1000000000);
    T(g, `${t.name}: no origin claim anywhere`, !('origin' in d.claims) && !('origin' in (d.claims.ext ?? {})));
    if (t.reason && t.verdict === 'invalid_token' && /^(ext-|scp-)/.test(t.reason)) {
      T(g, `${t.name}: malformed claims are really malformed (${t.reason})`, !!t.reason && (!(d.claims.ext && typeof d.claims.ext === 'object') || typeof d.claims.ext.link_id !== 'string' || typeof d.claims.ext.grant_id !== 'string' || !Array.isArray(d.claims.scp) || d.claims.scp.some((x) => typeof x !== 'string')));
      continue;
    }
    T(g, `${t.name}: ext carries exactly link_id, profile_actor and grant_id`, eq(Object.keys(d.claims.ext).sort(), ['grant_id', 'link_id', 'profile_actor']));
    T(g, `${t.name}: sub is not the actor URL`, d.claims.sub !== d.claims.ext.profile_actor);
  }
  { // D110: a replaced consent is told apart by ext.grant_id only; the refreshed token is newer than the replacement yet still refused
    const byName = (n) => tokensDoc.tokens.find((t) => t.name === n)?.decoded.claims;
    const base = presets.base.link;
    const sup = byName('grant-superseded'), ref = byName('grant-superseded-refreshed'), ok = byName('valid-basic');
    T(g, 'valid-basic carries the grant stored in the base link row', ok?.ext.grant_id === base.grant_id);
    T(g, 'grant-superseded carries another grant than the base link row', !!sup && sup.ext.grant_id !== base.grant_id);
    T(g, 'grant-superseded-refreshed is newer than the grant switch and still carries the old grant', !!ref && ref.iat * 1000 > Date.parse(base.grant_switched_at) && ref.ext.grant_id !== base.grant_id && ref.iat > ok.iat);
  }
  const jwtKeys = jwks.keys.map((k) => createPublicKey({ key: k, format: 'jwk' }).export({ type: 'spki', format: 'der' }));
  const profileKeys = readdirSync(join(FX, 'keys')).filter((f) => f.endsWith('.pem')).map((f) => createPublicKey(readFileSync(join(FX, 'keys', f))).export({ type: 'spki', format: 'der' }));
  T(g, 'JWT keys are not Profile keys (compared as public key values)', profileKeys.length > 0 && jwtKeys.every((a) => !profileKeys.some((b) => a.equals(b))));
  const cc = cases.find((c) => c.id === 'consent-claims');
  if (cc) {
    const i = cc.request.issue;
    const out = { iss: i.issuer, sub: i.subject, aud: i.grant.audience[0], client_id: i.client.client_id, scp: i.grant.scope, ext: i.session_access_token };
    T(g, 'consent-claims: session_access_token carries link_id, profile_actor and grant_id', eq(Object.keys(i.session_access_token).sort(), ['grant_id', 'link_id', 'profile_actor']));
    T(g, 'consent-claims: derived claims equal the expected claims', eq(out, cc.expect.claims));
    const t1 = tokensDoc.tokens.find((t) => t.name === 'valid-basic').decoded.claims;
    const strip = ({ exp, iat, jti, ...rest }) => rest;
    T(g, 'consent-claims: same shape as the fixed valid token', eq(strip(t1), { ...cc.expect.claims, sub: t1.sub }));
    T(g, 'consent-claims: ext is not wrapped twice', !('ext' in cc.expect.claims.ext));
  }
}

// ------------------------------------------------------------------ vectors and interoperability
function pubPath(rel) { return join(UNIT, 'fixtures', rel); }
function messageOf(v, variantIdx = 0) {
  const dec = L.decodeOuter(Buffer.from(v.input.outer_variants[variantIdx], 'utf8'));
  return { dec, d: L.deriveSigning({ inbox: v.input.inbox, bodyBytes: dec.bodyBytes, date: v.input.date, keyId: v.input.key_id }) };
}
function dualVerify(keyRel, message, sig) {
  const pub = pubPath(keyRel);
  const o = L.opensslVerify(pub, message, sig, TMP);
  const a = L.awsLc(AWS, [L.awsVerifyLine(L.opensslPubToPkcs1Der(pub), message, sig)])[0] === 'ok';
  return { openssl: o, aws: a };
}
function groupVectors() {
  const g = 'vectors';
  const schemaItems = [];
  for (const v of vectorsDoc.vectors) {
    const id = v.id;
    const key = pubPath(v.key_file);
    const spki = L.run('openssl', ['pkey', '-pubin', '-in', key, '-text', '-noout']);
    T(g, `${id}: key is an RSA-3072 public key`, spki.status === 0 && /Public-Key: \(3072 bit\)/.test(spki.stdout), spki.stderr);
    const e = v.expected;
    const base = messageOf(v, 0);
    for (let i = 1; i < v.input.outer_variants.length; i++) {
      const o = messageOf(v, i);
      T(g, `${id}: outer variant ${i} decodes to the same bytes`, base.dec.bodyBytes.equals(o.dec.bodyBytes));
    }
    T(g, `${id}: Digest`, base.d.digest === e.digest);
    const sh = L.run('sh', ['-c', 'openssl dgst -sha256 -binary | openssl base64 -A'], { input: base.dec.bodyBytes, encoding: 'buffer' });
    T(g, `${id}: Digest agrees with the OpenSSL CLI`, `SHA-256=${sh.stdout.toString()}` === e.digest);
    T(g, `${id}: Host`, base.d.host === e.host);
    T(g, `${id}: request-target`, base.d.requestTarget === e.request_target);
    T(g, `${id}: signing string (derived from the inputs)`, base.d.signingString === e.signing_string);
    T(g, `${id}: signing string has 3 LF and no trailing LF`, (e.signing_string.match(/\n/g) ?? []).length === 3 && !e.signing_string.endsWith('\n') && !e.signing_string.includes('\r'));
    T(g, `${id}: valid_until == Date + 60 s`, e.valid_until === L.validUntil(v.input.date) && e.result.valid_until === e.valid_until);
    T(g, `${id}: headers are exactly Content-Type, Date, Digest, Signature (spelled so, Q37)`, eq(Object.keys(e.result.headers).sort(), ['Content-Type', 'Date', 'Digest', 'Signature']));
    T(g, `${id}: header values`, e.result.headers['Content-Type'] === 'application/activity+json' && e.result.headers.Date === v.input.date && e.result.headers.Digest === e.digest);
    T(g, `${id}: Signature header`, e.result.headers.Signature === L.signatureHeader(v.input.key_id, e.signature_b64));
    T(g, `${id}: scheme`, e.result.scheme === 'cavage-rsa-sha256' && e.result.key_id === v.input.key_id && e.result.inbox === v.input.inbox);
    const sig = Buffer.from(e.signature_b64, 'base64');
    T(g, `${id}: signature length is the RSA-3072 modulus length`, sig.length === 384);
    const msg = Buffer.from(base.d.signingString, 'utf8');
    const ok = dualVerify(v.key_file, msg, sig);
    T(g, `${id}: stored signature verifies with OpenSSL`, ok.openssl);
    T(g, `${id}: stored signature verifies with aws-lc-rs`, ok.aws);
    schemaItems.push({ key: id, value: { results: [e.result] } });
    // mutations: each changes the signing string or the signature, and must be rejected by both
    const t = base.d.requestTarget; const hst = base.d.host;
    const body = Buffer.from(base.dec.bodyBytes); body[Math.floor(body.length / 2)] ^= 0x01;
    const ss = e.signing_string;
    const lines = ss.split('\n');
    const muts = {
      'body byte flipped': L.deriveSigning({ inbox: v.input.inbox, bodyBytes: body, date: v.input.date, keyId: '' }).signingString,
      'target changed': ss.replace(`post ${t}`, `post ${t}x`),
      'query reordered': t.includes('?') ? ss.replace(t, t.replace(/\?(.*?)&(.*)$/, '?$2&$1')) : ss.replace(t, `${t}?a=1&b=2`),
      'host port changed': hst.includes(':') ? ss.replace(`host: ${hst}`, `host: ${hst.replace(/:\d+/, '')}`) : ss.replace(`host: ${hst}`, `host: ${hst}:8443`),
      'date changed': ss.replace(v.input.date.slice(-12, -4), '00:00:01'),
      'CRLF line ends': lines.join('\r\n'),
      'trailing LF': `${ss}\n`,
      'method upper case': ss.replace('post ', 'POST '),
      'digest label lower case': ss.replace('digest: SHA-256=', 'digest: sha-256='),
      'digest in hex': ss.replace(/digest: .*/, `digest: SHA-256=${Buffer.from(e.digest.slice(8), 'base64').toString('hex')}`),
      'header names reordered': [lines[1], lines[0], lines[2], lines[3]].join('\n'),
    };
    for (const [name, m] of Object.entries(muts)) {
      T(g, `${id}: mutation "${name}" changes the signing string`, m !== ss);
      const r = dualVerify(v.key_file, Buffer.from(m, 'utf8'), sig);
      T(g, `${id}: mutation "${name}" rejected by OpenSSL`, !r.openssl);
      T(g, `${id}: mutation "${name}" rejected by aws-lc-rs`, !r.aws);
    }
    const bad = Buffer.from(sig); bad[100] ^= 0x01;
    const rb = dualVerify(v.key_file, msg, bad);
    T(g, `${id}: signature byte flipped is rejected by both`, !rb.openssl && !rb.aws);
  }
  const res = schemaBatch('response.schema.json', schemaItems);
  for (const it of schemaItems) T(g, `${it.key}: result object matches response.schema.json`, res.get(it.key) === true, String(res.get(it.key)));
  // body-bytes
  const ee = bodyBytesDoc.escape_equivalent;
  const digests = ee.outer_variants.map((o) => { const d = L.decodeOuter(Buffer.from(o, 'utf8')); return d.bodyBytes ? `SHA-256=${L.sha256b64(d.bodyBytes)}` : d.error; });
  T(g, 'escape-equivalent outer spellings give one Digest', digests.every((x) => x === ee.digest), digests.join(' '));
  const nd = bodyBytesDoc.notation_differs.items;
  for (const it of nd) T(g, `notation ${it.id}: Digest of the exact text`, it.digest === `SHA-256=${L.sha256b64(Buffer.from(it.text, 'utf8'))}`);
  T(g, 'JSON-equivalent notations have distinct Digests', new Set(nd.map((i) => i.digest)).size === nd.length);
  const canon = (x) => Array.isArray(x) ? x.map(canon) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, canon(x[k])])) : x;
  const jeq = (a, b) => eq(canon(JSON.parse(a)), canon(JSON.parse(b)));
  T(g, 'the notation variants are equal as JSON values (the escaped/literal pair carries its own extra member)', jeq(nd[0].text, nd[1].text) && jeq(nd[0].text, nd[2].text) && jeq(nd[3].text, nd[4].text));
  for (const o of bodyBytesDoc.not_encodable.outer_variants) T(g, 'lone surrogate body is not encodable', L.decodeOuter(Buffer.from(o, 'utf8')).error === 'body-not-encodable-as-utf8');
}

function groupInterop() {
  const g = 'interop';
  const dir = join(TMP, 'interop');
  mkdirSync(dir, { mode: 0o700 });
  const pem = join(dir, 'k.pem');
  const sh = (a) => { const r = L.run('openssl', a, { binary: true }); if (r.status !== 0) throw new Error(`openssl ${a.join(' ')} failed`); return r.stdout; };
  sh(['genpkey', '-algorithm', 'RSA', '-pkeyopt', 'rsa_keygen_bits:3072', '-out', pem]);
  const pubFile = join(dir, 'k.pub');
  writeFileSync(pubFile, sh(['pkey', '-in', pem, '-pubout']));
  const p8 = sh(['pkcs8', '-topk8', '-nocrypt', '-in', pem, '-outform', 'DER']);
  const p1 = L.opensslPubToPkcs1Der(pubFile);
  const msgs = vectorsDoc.vectors.map((v) => Buffer.from(messageOf(v, 0).d.signingString, 'utf8'));
  msgs.forEach((m, i) => {
    const mf = join(dir, `m${i}`);
    writeFileSync(mf, m);
    const so = sh(['dgst', '-sha256', '-sign', pem, mf]);
    const sa = Buffer.from(L.awsLc(AWS, [L.awsSignLine(p8, m)])[0], 'hex');
    T(g, `ephemeral key, message ${i}: OpenSSL and aws-lc-rs signatures are byte-identical`, so.equals(sa));
    T(g, `ephemeral key, message ${i}: aws-lc-rs verifies the OpenSSL signature`, L.awsLc(AWS, [L.awsVerifyLine(p1, m, so)])[0] === 'ok');
    T(g, `ephemeral key, message ${i}: OpenSSL verifies the aws-lc-rs signature`, L.opensslVerify(pubFile, m, sa, dir));
    const tampered = Buffer.concat([m, Buffer.from(' ')]);
    T(g, `ephemeral key, message ${i}: tampered message is rejected by both`, !L.opensslVerify(pubFile, tampered, so, dir) && L.awsLc(AWS, [L.awsVerifyLine(p1, tampered, so)])[0] === 'bad');
  });
  rmSync(dir, { recursive: true, force: true });
  T(g, 'ephemeral key directory removed', !existsSync(dir));
}

// ------------------------------------------------------------------ host acceptance mode
function groupHost() {
  const g = 'host';
  const readme = readFileSync(join(UNIT, 'README.md'), 'utf8');
  const itv = readJson(join(HOST_ROOT, 'intents', 'emumet', 'interviews', 'signing-api.json'));
  const ids = itv.questions.map((q) => q.id);
  T(g, `interview record has 55 answer ids`, ids.length === 55, String(ids.length));
  const expected = new Set(ids.filter((i) => i !== 'Q26'));
  for (let n = 1; n <= 18; n++) expected.add(`Q26-${n}`);
  const rows = new Map();
  for (const line of readme.split('\n')) {
    const cells = line.split('|').map((s) => s.trim());
    if (cells.length >= 5 && /^(P0-backcompat|P1-prerelease|Q\d+[abc]?(-\d+)?)$/.test(cells[1])) rows.set(cells[1], cells);
  }
  const missing = [...expected].filter((i) => !rows.has(i));
  const extra = [...rows.keys()].filter((i) => !expected.has(i));
  T(g, `README maps every answer id (missing: ${missing.join(',') || 'none'})`, missing.length === 0);
  T(g, `README has no unknown ids (extra: ${extra.join(',') || 'none'})`, extra.length === 0);
  const sections = new Set([...specText.matchAll(/^## (\d+)\./gm)].map((m) => m[1]));
  let nCase = 0, nDoc = 0, nLater = 0, nExcl = 0;
  for (const [id, cells] of rows) {
    const sec = cells[3];
    const ver = cells[4];
    const toks = ver.split(',').map((s) => s.trim()).filter(Boolean);
    T(g, `${id}: has a verification entry`, toks.length > 0);
    for (const tk of toks) {
      if (tk.startsWith('case:')) { nCase++; T(g, `${id}: case ${tk.slice(5)} exists`, byId.has(tk.slice(5))); }
      else if (tk === 'doc') { nDoc++; T(g, `${id}: doc entry names a spec section`, /§\d+/.test(sec)); }
      else if (tk.startsWith('later:')) nLater++;
      else if (tk.startsWith('excluded:')) nExcl++;
      else T(g, `${id}: token ${tk} is recognised`, false);
    }
    for (const m of sec.matchAll(/§(\d+)/g)) T(g, `${id}: spec section ${m[1]} exists`, sections.has(m[1]));
    if (/^Q26-/.test(id)) T(g, `${id}: Q26 item has a fixture case`, toks.some((t) => t.startsWith('case:')));
  }
  T(g, 'Q2 and Q6b are excluded with a reason', ['Q2', 'Q6b'].every((i) => rows.get(i)?.[4].includes('excluded:')));
  T(g, 'only Q2 and Q6b are excluded', [...rows].filter(([, c]) => c[4].includes('excluded:')).map(([i]) => i).sort().join() === 'Q2,Q6b');
  // case sources only name ids that exist
  const known = new Set([...expected, 'D77', 'ADR0003']);
  for (const c of cases) for (const s of c.sources) T(g, `${c.id}: source ${s} is a known id`, known.has(s) || /^D\d+$/.test(s) || /^K2-Q\d+$/.test(s));
  const nm = cases.find((c) => c.id === 'normative-language');
  T(g, 'README is Japanese and spec.md is English', /[\u3040-\u30ff\u4e00-\u9fff]/.test(readme) && !/[\u3040-\u30ff\u4e00-\u9fff]/.test(specText));
  T(g, 'README says spec.md is the only normative text', /規範/.test(readme) && readme.includes('spec.md'));
  T(g, 'normative-language case exists', !!nm);
  const rel = (p) => relative(HOST_ROOT, p);
  T(g, `unit lives under ${'intents/shuttlepub/contracts/emumet-signing-api'}`, rel(UNIT) === 'intents/shuttlepub/contracts/emumet-signing-api', rel(UNIT));
  console.log(`  host: ${rows.size} README rows (${nCase} case refs, ${nDoc} doc, ${nLater} later, ${nExcl} excluded); ${ids.length} interview ids; Q26 items 1-18 mapped`);
}

function groupSpecLint() {
  const g = 'spec';
  T(g, 'spec.md has no CJK characters (English is the only normative text)', !/[\u3040-\u30ff\u4e00-\u9fff]/.test(specText));
  const heads = [...specText.matchAll(/^## (\d+)\. (.+)$/gm)].map((m) => +m[1]);
  T(g, 'spec.md has numbered sections 1..N in order', heads.length >= 10 && heads.every((n, i) => n === i + 1), heads.join(','));
  T(g, 'spec.md has an Open items section', /^## \d+\. Open items/m.test(specText));
  const sec11 = specText.slice(specText.search(/^## 11\. Open items/m));
  T(g, 'section 11 states that there is no open item', /There are no open items/.test(sec11));
  T(g, 'no section other than 11 refers to an open item', !/\(O-\d\d[,)]|is open\b|are open\b|open \(O-/.test(specText.slice(0, specText.length - sec11.length)));
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]) T(g, `O-${String(n).padStart(2, '0')} is decided and no longer listed`, !new RegExp(`^- \\*\\*O-${String(n).padStart(2, '0')}\\*\\*`, 'm').test(specText));
  for (let n = 1; n <= 18; n++) T(g, `spec.md cites Q26-${n}`, specText.includes(`Q26-${n}`));
  for (const k of ['1,048,576', '8,388,608', '60 seconds', 'cavage-rsa-sha256']) T(g, `spec.md states ${k}`, specText.includes(k));
  // relative links stay inside the unit
  for (const f of [join(UNIT, 'spec.md'), ...(existsSync(join(FX, 'README.md')) ? [join(FX, 'README.md')] : [])]) {
    const txt = readFileSync(f, 'utf8');
    for (const m of txt.matchAll(/\]\(([^)#]+)(#[^)]*)?\)/g)) {
      if (/^[a-z]+:/.test(m[1])) continue;
      const target = resolve(join(f, '..'), m[1]);
      T(g, `${relative(UNIT, f)} link ${m[1]} stays inside the unit and exists`, target.startsWith(UNIT) && existsSync(target));
    }
  }
}

// ------------------------------------------------------------------ main
const GROUPS = [
  ['schemas', groupSchemas], ['spec', groupSpecLint], ['cases-format', groupCaseFormat], ['jwt', groupJwt], ['api', groupApi],
  ['accounting', groupAccounting], ['dispatch', groupDispatch], ['sender', groupSender], ['schedule', groupSchedule],
  ['problem-body', groupProblemBody], ['vectors', groupVectors], ['interop', groupInterop], ['contract', groupContract], ['secrets', groupSecrets],
];
if (args.includes('--list')) { console.log(GROUPS.map((x) => x[0]).join('\n')); process.exit(0); }
if ((want('vectors') || want('interop')) && (!AWS || !existsSync(AWS))) { console.error('MISSING: --aws-lc-check <built helper>'); process.exit(2); }
const hostMode = !!HOST_ROOT && existsSync(join(UNIT, 'README.md'));
console.log(`mode: ${hostMode ? 'host acceptance' : 'standalone'}; unit: ${UNIT}; ${cases.length} cases in ${caseFiles.length} files`);
for (const [name, fn] of GROUPS) if (want(name)) { try { fn(); } catch (e) { T(name, 'group completed', false, e.stack); } }
if (hostMode && want('host')) { try { groupHost(); } catch (e) { T('host', 'group completed', false, e.stack); } }
// the cases/contract entries that only index group checks must see those groups pass
const indexed = { 'signature-vectors': 'vectors', 'body-bytes': 'vectors', 'ephemeral-interoperability': 'interop', 'fixed-public-only': 'secrets', 'copy-unit': 'spec', 'consent-claims': 'jwt', 'schema-open-world': 'schemas', 'no-version': 'contract' };
for (const c of cases.filter((k) => k.checks.includes('contract') && indexed[k.request.operation])) {
  const gs = stats.get(indexed[c.request.operation]);
  if (want(indexed[c.request.operation])) T('contract', `${c.id}: indexed group ${indexed[c.request.operation]} passed`, !!gs && gs.bad === 0);
}
for (const c of cases.filter((k) => k.host_only)) if (!hostMode) console.log(`skipped (host acceptance mode only): ${c.id}`);
const secs = ((Date.now() - t0) / 1000).toFixed(1);
console.log('');
for (const [k, s] of stats) console.log(`${s.bad ? 'FAIL' : 'ok  '} ${k.padEnd(14)} ${s.n} checks${s.bad ? `, ${s.bad} failed` : ''}`);
const total = [...stats.values()].reduce((a, s) => a + s.n, 0);
console.log(`\n${failures ? 'FAILED' : 'PASSED'}: ${total} checks, ${failures} failures, ${secs}s`);
process.exit(failures ? 1 : 0);
