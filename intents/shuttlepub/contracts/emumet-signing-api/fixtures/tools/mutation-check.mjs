// Mutation check: proves that the verifier notices changes. Each mutation is applied to a temporary
// copy of spec.md + fixtures/ (never to the real files) and verify.mjs must then fail in the stated group.
//   node mutation-check.mjs --unit <dir> --aws-lc-check <bin>
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createPublicKey } from 'node:crypto';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const UNIT = resolve(opt('--unit'));
const AWS = opt('--aws-lc-check');
const here = join(UNIT, 'fixtures', 'tools');

const rd = (d, p) => readFileSync(join(d, p), 'utf8');
const wr = (d, p, s) => writeFileSync(join(d, p), s);
const json = (d, p, f) => { const o = JSON.parse(rd(d, p)); f(o); wr(d, p, JSON.stringify(o, null, 2) + '\n'); };
const cases = (d, file, id, f) => json(d, `fixtures/cases/${file}`, (o) => { const c = o.cases.find((x) => x.id === id); if (!c) throw new Error(`no case ${id}`); f(c); });
const sub = (d, p, from, to) => { const s = rd(d, p); if (!s.includes(from)) throw new Error(`pattern not found in ${p}: ${from}`); wr(d, p, s.replace(from, to)); };
const flip = (b64) => { const i = 20; return b64.slice(0, i) + (b64[i] === 'A' ? 'B' : 'A') + b64.slice(i + 1); };

const M = [
  // signature vectors
  ['vectors', 'signature value changed', (d) => json(d, 'fixtures/vectors/signature-vectors.json', (o) => { o.vectors[0].expected.signature_b64 = flip(o.vectors[0].expected.signature_b64); }), 'stored signature verifies'],
  ['vectors', 'Date input changed', (d) => json(d, 'fixtures/vectors/signature-vectors.json', (o) => { o.vectors[1].input.date = 'Wed, 02 Dec 2026 12:34:57 GMT'; }), 'signing string'],
  ['vectors', 'body bytes changed in the outer text', (d) => json(d, 'fixtures/vectors/signature-vectors.json', (o) => { o.vectors[1].input.outer_variants[0] = o.vectors[1].input.outer_variants[0].replace('l-1', 'l-2'); }), 'Digest'],
  ['vectors', 'query of the inbox reordered', (d) => json(d, 'fixtures/vectors/signature-vectors.json', (o) => { o.vectors[1].input.inbox = o.vectors[1].input.inbox.replace('b=2&a=1%2Fz', 'a=1%2Fz&b=2'); o.vectors[1].expected.result.inbox = o.vectors[1].input.inbox; }), 'request-target'],
  ['vectors', 'explicit :443 in the inbox', (d) => json(d, 'fixtures/vectors/signature-vectors.json', (o) => { o.vectors[0].input.inbox = 'https://remote.example:443/inbox'; }), 'group completed'],
  ['vectors', 'expected Digest changed', (d) => json(d, 'fixtures/vectors/signature-vectors.json', (o) => { o.vectors[0].expected.digest = o.vectors[0].expected.digest.replace('SHA-256=', 'SHA-256=A'); }), 'Digest'],
  ['vectors', 'Host header added to the returned headers', (d) => json(d, 'fixtures/vectors/signature-vectors.json', (o) => { o.vectors[0].expected.result.headers.Host = 'remote.example'; }), 'headers are exactly'],
  ['vectors', 'public key damaged', (d) => { const p = 'fixtures/keys/vector-key-1.pub.pem'; const s = rd(d, p).split('\n'); s[3] = s[3].replace(/[A-Za-z]/, (c) => (c === 'A' ? 'B' : 'A')); wr(d, p, s.join('\n')); }, 'vectors'],
  ['vectors', 'two outer spellings no longer agree', (d) => json(d, 'fixtures/vectors/signature-vectors.json', (o) => { o.vectors[0].input.outer_variants[1] = o.vectors[0].input.outer_variants[1].replace('\\u000a', '\\u0020'); }), 'decodes to the same bytes'],
  ['vectors', 'body-bytes digest changed', (d) => json(d, 'fixtures/vectors/body-bytes.json', (o) => { o.notation_differs.items[0].digest = o.notation_differs.items[1].digest; }), 'notation'],
  // JWT fixtures
  ['jwt', 'token signature damaged', (d) => json(d, 'fixtures/jwt/tokens.json', (o) => { const t = o.tokens[0]; t.token = t.token.slice(0, -4) + (t.token.endsWith('AAAA') ? 'BBBB' : 'AAAA'); }), 'valid-basic'],
  ['jwt', 'verdict of a token changed', (d) => json(d, 'fixtures/jwt/tokens.json', (o) => { o.tokens[3].verdict = 'valid'; }), 'expired'],
  ['jwt', 'private member added to the JWKS', (d) => json(d, 'fixtures/jwt/jwks.json', (o) => { o.keys[0].d = 'AAAA'; }), 'JWKS'],
  // cases
  ['api', 'jwt-expired expects another code', (d) => cases(d, 'authorization/jwt.json', 'jwt-expired', (c) => { c.expect.problem.code = 'insufficient_scope'; }), 'jwt-expired'],
  ['api', 'outer limit +1 becomes exactly the limit', (d) => cases(d, 'wire/sizes.json', 'size-outer-limit-plus-one', (c) => { c.request.recipe.outer_bytes = 8388608; }), 'size-outer-limit-plus-one'],
  ['api', 'limit-20 batch becomes 21 inboxes', (d) => cases(d, 'wire/batch.json', 'batch-limit-20', (c) => { c.request.outer.inboxes.$generate.count = 21; }), 'batch-limit-20'],
  ['api', 'explicit :443 inbox becomes canonical', (d) => cases(d, 'wire/inbox.json', 'inbox-explicit-default-port', (c) => { c.request.outer.inboxes = ['https://remote.example/inbox']; }), 'inbox-explicit-default-port'],
  ['api', 'unlinked Delete expects link_inactive', (d) => cases(d, 'authorization/state.json', 'state-unlinked-delete', (c) => { c.expect = { http: { status: 403 }, problem: { code: 'link_inactive' }, signatures_returned: 0 }; }), 'state-unlinked-delete'],
  ['api', 'gzip received limit case without gzip', (d) => cases(d, 'wire/sizes.json', 'size-gzip-received-limit-plus-one', (c) => { c.request.recipe.gzip.received_bytes = 8388608; }), 'size-gzip-received-limit-plus-one'],
  ['api', 'local-id percent case becomes valid input', (d) => cases(d, 'activities/local-id.json', 'local-id-percent-unreserved', (c) => { c.request.outer.body = { $activity: { type: 'Like', id: 'https://emumet.example/objects/lnk_7f3a/a-1', actor: 'https://emumet.example/profiles/alice', object: 'https://remote.example/notes/1' } }; }), 'local-id-percent-unreserved'],
  ['api', 'client mismatch case uses the right client', (d) => cases(d, 'authorization/origin.json', 'origin-client-mismatch', (c) => { c.request.http.authorization = 'token:valid-basic'; }), 'origin-client-mismatch'],
  ['api', 'two violations in one case', (d) => cases(d, 'wire/batch.json', 'batch-duplicate-exact', (c) => { c.request.http.authorization = 'token:expired'; }), 'at most one whole-request violation'],
  ['api', 'results order swapped', (d) => cases(d, 'wire/batch.json', 'batch-mixed-order', (c) => { c.expect.results.reverse(); }), 'batch-mixed-order'],
  ['api', 'ID sent in the outer request', (d) => cases(d, 'wire/request.json', 'wire-endpoint-ok', (c) => { c.request.outer.link_id = 'lnk_7f3a'; }), 'no link_id'],
  ['api', 'non-home link case uses a home link', (d) => cases(d, 'authorization/state.json', 'state-non-home-link-create', (c) => { c.preconditions.override.link.trust_mode = 3; }), 'state-non-home-link-create'],
  ['api', 'dot-segment Delete target becomes a plain member id', (d) => cases(d, 'activities/cleanup.json', 'cleanup-delete-dot-segment-escape', (c) => { c.request.outer.body.$activity.object = 'https://emumet.example/objects/lnk_7f3a/n-9'; }), 'cleanup-delete-dot-segment-escape'],
  ['api', 'an interpretation-dependent id (encoded dot-segment) is used as a case input', (d) => cases(d, 'activities/cleanup.json', 'cleanup-delete-dot-segment-escape', (c) => { c.request.outer.body.$activity.object = 'https://emumet.example/objects/lnk_7f3a/%2e%2e/lnk_c0de/n-9'; }), 'ambiguous id'],
  ['api', 'an id with % in the host part is used as a case input', (d) => cases(d, 'activities/cleanup.json', 'cleanup-delete-dot-segment-escape', (c) => { c.request.outer.body.$activity.object = 'https://emumet%2eexample/objects/lnk_7f3a/n-9'; }), 'ambiguous id'],
  ['api', 'an id with a backslash right after the host is used as a case input', (d) => cases(d, 'activities/cleanup.json', 'cleanup-delete-dot-segment-escape', (c) => { c.request.outer.body.$activity.object = 'https://emumet.example\\objects/lnk_7f3a/n-9'; }), 'ambiguous id'],
  ['api', 'Note id with a dot-segment becomes a plain member id', (d) => cases(d, 'activities/rejected.json', 'act-object-dot-segment-escape', (c) => { c.request.outer.body.$activity.object.id = 'https://emumet.example/objects/lnk_7f3a/n-1'; }), 'act-object-dot-segment-escape'],
  ['api', 'ext-missing token expects a code', (d) => cases(d, 'authorization/jwt.json', 'jwt-ext-missing', (c) => { c.expect = { http: { status: 401 }, problem: { code: 'invalid_token' }, signatures_returned: 0 }; }), 'jwt-ext-missing'],
  ['api', 'scp-string token is accepted', (d) => cases(d, 'authorization/jwt.json', 'jwt-scp-string', (c) => { c.request.http.authorization = 'token:valid-basic'; }), 'jwt-scp-string'],
  ['api', 'embedded Undo original of another actor', (d) => cases(d, 'activities/accepted.json', 'act-undo-embedded-undo', (c) => { c.request.outer.body.$activity.object.actor = 'https://emumet.example/profiles/bob'; }), 'act-undo-embedded-undo'],
  ['api', 'empty Retry-After on a 503', (d) => cases(d, 'authorization/snapshot.json', 'auth-state-unknown', (c) => { c.expect.http.headers['Retry-After'] = ''; }), 'Retry-After present and not empty'],
  ['api', 'vector case signs different body bytes', (d) => cases(d, 'wire/bytes.json', 'bytes-vector-basic', (c) => { c.request.outer_text = c.request.outer_text.replace('c-1', 'c-2'); }), 'signs the body bytes'],
  ['accounting', 'Delete with only problems gets a marker', (d) => cases(d, 'accounting/accounting.json', 'cleanup-delete-all-problems-no-marker', (c) => { c.expect.effects.delete_marker = 'written'; }), 'cleanup-delete-all-problems-no-marker'],
  ['accounting', 'both buckets short: Retry-After of the shorter wait', (d) => cases(d, 'accounting/accounting.json', 'charge-insufficient-both-link-longer', (c) => { c.expect.effects.retry_after = 1; c.expect.http.headers['Retry-After'] = '1'; }), 'charge-insufficient-both-link-longer'],
  ['accounting', 'both buckets short: global wait ignored', (d) => cases(d, 'accounting/accounting.json', 'charge-insufficient-both-global-longer', (c) => { c.expect.effects.retry_after = 1; c.expect.http.headers['Retry-After'] = '1'; }), 'charge-insufficient-both-global-longer'],
  ['jwt', 'JWKS lists the Profile public key', (d) => json(d, 'fixtures/jwt/jwks.json', (o) => { o.keys.push({ ...createPublicKey(rd(d, 'fixtures/keys/vector-key-1.pub.pem')).export({ format: 'jwk' }), kid: 'profile-key', alg: 'RS256', use: 'sig' }); }), 'JWT keys are not Profile keys'],
  ['accounting', 'ledger count changed', (d) => cases(d, 'accounting/accounting.json', 'charge-mixed', (c) => { c.expect.effects.ledger.signed_destinations_after = 3; }), 'charge-mixed'],
  ['accounting', 'Retry-After rounding changed', (d) => cases(d, 'accounting/accounting.json', 'charge-insufficient-global-rounds-up', (c) => { c.expect.effects.retry_after = 1; c.expect.http.headers['Retry-After'] = '1'; }), 'charge-insufficient-global-rounds-up'],
  ['accounting', 'Undo gets a marker', (d) => cases(d, 'accounting/accounting.json', 'cleanup-undo-no-marker', (c) => { c.expect.effects.delete_marker = 'written'; }), 'cleanup-undo-no-marker'],
  ['dispatch', 'valid_until boundary flipped', (d) => cases(d, 'wire/dispatch.json', 'dispatch-at-valid-until', (c) => { c.expect.dispatch = 'send'; }), 'dispatch-at-valid-until'],
  ['sender', 'sender action changed', (d) => cases(d, 'problems/whole.json', 'problem-too-many-inboxes', (c) => { c.expect.sender.action = 'abort'; }), 'problem-too-many-inboxes'],
  ['schedule', 'backoff cap changed', (d) => cases(d, 'problems/schedule.json', 'schedule-backoff-base', (c) => { c.expect.delays_s[7] = 7200; }), 'schedule-backoff-base'],
  ['problem-body', 'type URI changed', (d) => cases(d, 'problems/whole.json', 'problem-rate-limited', (c) => { c.expect.body.type = c.expect.body.type.replace('problem-rate_limited', 'rate_limited'); }), 'problem-rate-limited'],
  ['problem-body', 'destination status changed', (d) => cases(d, 'problems/destination.json', 'problem-destination-inbox-not-allowed', (c) => { c.expect.body.results[0].problem.status = 422; }), 'problem-destination-inbox-not-allowed'],
  ['cases-format', 'duplicate case id', (d) => cases(d, 'wire/scheme.json', 'scheme-omitted', (c) => { c.id = 'batch-one'; }), 'unique'],
  // schemas and spec
  ['schemas', 'maxItems added to the request schema', (d) => json(d, 'fixtures/schemas/request.schema.json', (o) => { o.properties.inboxes.maxItems = 20; }), 'maxItems'],
  ['schemas', 'scheme enum added to the request schema', (d) => json(d, 'fixtures/schemas/request.schema.json', (o) => { o.properties.scheme.enum = ['cavage-rsa-sha256']; }), 'enum'],
  ['api', 'quote pattern removed from the Activity schema', (d) => sub(d, 'fixtures/schemas/activity.schema.json', '"httpsUrl": { "type": "string", "pattern": "^https://[^\\\\s]+$" }', '"httpsUrl": { "type": "string" }'), 'act-shape-quote-relative'],
  ['contract', 'anchor removed from spec.md', (d) => sub(d, 'spec.md', '<a id="problem-rate_limited"></a>', ''), 'problem-rate_limited'],
  ['contract', 'status changed in the spec table', (d) => sub(d, 'spec.md', '| 422 | `duplicate_inbox` |', '| 400 | `duplicate_inbox` |'), 'table'],
  ['spec', 'Open item removed', (d) => sub(d, 'spec.md', '**O-05**', '**O-xx**'), 'Open item O-05 is listed'],
  ['spec', 'a decided open item is listed again', (d) => sub(d, 'spec.md', '- **O-05**', '- **O-01** Classification of a body that is not JSON.\n- **O-05**'), 'O-01 is decided and no longer listed'],
  // decisions Q27 to Q34
  ['api', 'Q27: a body that is not JSON is expected as 422', (d) => cases(d, 'wire/request.json', 'wire-body-not-json', (c) => { c.expect = { http: { status: 422 }, problem: { code: 'activity_invalid' }, signatures_returned: 0 }; }), 'wire-body-not-json'],
  ['api', 'Q27: a JSON null body is expected as 422', (d) => cases(d, 'wire/request.json', 'wire-body-json-null', (c) => { c.expect = { http: { status: 422 }, problem: { code: 'activity_invalid' }, signatures_returned: 0 }; }), 'wire-body-json-null'],
  ['api', 'Q27: a JSON array body is expected only as 4xx without a code', (d) => cases(d, 'wire/request.json', 'wire-body-not-object', (c) => { c.expect = { http: { status_class: '4xx' }, problem: {}, signatures_returned: 0 }; }), 'wire-body-not-object'],
  ['api', 'Q27: an empty JSON object body is expected as 400', (d) => cases(d, 'wire/request.json', 'wire-body-empty-object', (c) => { c.expect = { http: { status: 400 }, problem: { code: 'invalid_request' }, signatures_returned: 0 }; }), 'wire-body-empty-object'],
  ['api', 'Q28: a lone surrogate body is expected without a code', (d) => cases(d, 'wire/request.json', 'wire-body-not-encodable', (c) => { c.expect.problem = {}; }), 'wire-body-not-encodable'],
  ['api', 'Q28: a lone surrogate body is expected as 422', (d) => cases(d, 'wire/request.json', 'wire-body-not-encodable-low-surrogate', (c) => { c.expect = { http: { status: 422 }, problem: { code: 'activity_invalid' }, signatures_returned: 0 }; }), 'wire-body-not-encodable-low-surrogate'],
  ['dispatch', 'Q29: Emumet output is spelled +00:00', (d) => cases(d, 'wire/dispatch.json', 'dispatch-valid-until-spellings', (c) => { c.expect.valid_until = '2026-12-01T00:01:00+00:00'; }), 'is exactly'],
  ['dispatch', 'Q29: a received spelling reads as another instant', (d) => cases(d, 'wire/dispatch.json', 'dispatch-valid-until-spellings', (c) => { c.request.dispatch.received_valid_until[1] = '2026-12-01T00:01:01+00:00'; }), 'received'],
  ['vectors', 'Q29: a vector valid_until is spelled +00:00', (d) => json(d, 'fixtures/vectors/signature-vectors.json', (o) => { const e = o.vectors[0].expected; e.valid_until = e.valid_until.replace('Z', '+00:00'); e.result.valid_until = e.valid_until; }), 'valid_until'],
  ['vectors', 'Q29: only the result object of a vector is spelled +00:00', (d) => json(d, 'fixtures/vectors/signature-vectors.json', (o) => { o.vectors[0].expected.result.valid_until = o.vectors[0].expected.result.valid_until.replace('Z', '+00:00'); }), 'valid_until'],
  ['api', 'Q30: a Delete without a link row is expected signed', (d) => cases(d, 'authorization/state.json', 'state-link-missing-delete', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), 'state-link-missing-delete'],
  ['api', 'Q30: an Undo without a link row is expected as another code', (d) => cases(d, 'authorization/state.json', 'state-link-missing-undo', (c) => { c.expect.problem.code = 'profile_unavailable'; }), 'state-link-missing-undo'],
  ['api', 'Q30: the link row of the missing-row Delete case exists', (d) => cases(d, 'authorization/state.json', 'state-link-missing-delete', (c) => { delete c.preconditions.override.link.exists; }), 'state-link-missing-delete'],
  ['accounting', 'Q31: the ledger write failure refunds both buckets', (d) => cases(d, 'authorization/snapshot.json', 'fault-ledger-write-failure', (c) => { c.expect.effects = { link_bucket_delta: 0, global_bucket_delta: 0 }; }), 'buckets stay consumed'],
  ['accounting', 'Q31: the marker write failure refunds the link bucket only', (d) => cases(d, 'authorization/snapshot.json', 'fault-marker-write-failure-two-destinations', (c) => { c.expect.effects.link_bucket_delta = 0; }), 'fault-marker-write-failure-two-destinations'],
  ['api', 'Q32: the Activity schema inspects quote on the Activity', (d) => json(d, 'fixtures/schemas/activity.schema.json', (o) => { o.properties.quote = { $ref: '#/$defs/httpsUrl' }; }), 'act-quote-on-activity-not-inspected'],
  ['api', 'Q32: the quote on the Note is no longer inspected', (d) => json(d, 'fixtures/schemas/activity.schema.json', (o) => { delete o.$defs.note.properties.quoteUrl; }), 'act-shape-quote-http'],
  ['api', 'Q32: a valid quote on the Activity excuses an invalid one on the Note', (d) => cases(d, 'activities/rejected.json', 'act-shape-quote-on-note-with-valid-on-activity', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), 'act-shape-quote-on-note-with-valid-on-activity'],
  ['api', 'Q33: a non-home Create is expected with another code', (d) => cases(d, 'authorization/state.json', 'state-non-home-link-create', (c) => { c.expect.problem.code = 'profile_unavailable'; }), 'state-non-home-link-create'],
  ['api', 'Q33: a non-home Announce is expected only as 4xx without a code', (d) => cases(d, 'authorization/state.json', 'state-non-home-link-announce', (c) => { c.expect = { http: { status_class: '4xx' }, problem: {}, signatures_returned: 0 }; }), 'state-non-home-link-announce'],
  ['api', 'Q34: a non-home Delete is expected refused', (d) => cases(d, 'authorization/state.json', 'state-non-home-link-delete', (c) => { c.expect = { http: { status: 403 }, problem: { code: 'link_inactive' }, signatures_returned: 0 }; }), 'state-non-home-link-delete'],
  ['api', 'Q34: a non-home unlinked Undo is expected refused', (d) => cases(d, 'authorization/state.json', 'state-non-home-link-unlinked-undo', (c) => { c.expect = { http: { status: 403 }, problem: { code: 'link_inactive' }, signatures_returned: 0 }; }), 'state-non-home-link-unlinked-undo'],
  ['dispatch', 'Q29: the expected valid_until of the spellings case is deleted', (d) => cases(d, 'wire/dispatch.json', 'dispatch-valid-until-spellings', (c) => { delete c.expect.valid_until; }), 'expect.valid_until is present'],
  ['dispatch', 'Q29: the expected valid_until of a plain dispatch case is deleted', (d) => cases(d, 'wire/dispatch.json', 'dispatch-at-valid-until', (c) => { delete c.expect.valid_until; }), 'expect.valid_until is present'],
  ['dispatch', 'Q29: every +00:00 sample of the receiver is deleted', (d) => json(d, 'fixtures/cases/wire/dispatch.json', (o) => { for (const c of o.cases) if (c.request.dispatch.received_valid_until) c.request.dispatch.received_valid_until = c.request.dispatch.received_valid_until.filter((r) => !r.endsWith('+00:00')); }), 'include the +00:00 form'],
  ['dispatch', 'Q29: every Z sample of the receiver is deleted', (d) => json(d, 'fixtures/cases/wire/dispatch.json', (o) => { for (const c of o.cases) if (c.request.dispatch.received_valid_until) c.request.dispatch.received_valid_until = c.request.dispatch.received_valid_until.filter((r) => !r.endsWith('Z')); }), 'include the Z form'],
  ['dispatch', 'Q29: every received-spellings list is deleted', (d) => json(d, 'fixtures/cases/wire/dispatch.json', (o) => { for (const c of o.cases) delete c.request.dispatch.received_valid_until; }), 'at least one dispatch case lists both'],
  ...['state-non-home-link-delete', 'state-non-home-link-undo', 'state-non-home-link-unlinked-delete', 'state-non-home-link-unlinked-undo'].map((id) => ['api', `Q34: the results of ${id} are deleted`, (d) => cases(d, 'authorization/state.json', id, (c) => { delete c.expect.results; }), `${id}: a case without a whole problem states its results`]),
  ['api', 'Q34: the results of a signed case are emptied', (d) => cases(d, 'authorization/state.json', 'state-non-home-link-delete', (c) => { c.expect.results = []; }), 'state-non-home-link-delete: results.length'],
  ['api', 'Q34: the outcome of a signed destination is deleted', (d) => cases(d, 'authorization/state.json', 'state-non-home-link-undo', (c) => { c.expect.results = [{}]; }), 'state-non-home-link-undo: results[0] signed'],
  ['api', 'Q34: a non-home Delete outside the namespace is expected signed', (d) => cases(d, 'authorization/state.json', 'state-non-home-link-delete-other-namespace', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), 'state-non-home-link-delete-other-namespace'],
  ['spec', 'Q26-9 citation removed from spec.md', (d) => { const p = 'spec.md'; wr(d, p, rd(d, p).replaceAll('Q26-9', 'Q26-x')); }, 'Q26-9'],
  ['secrets', 'private key block added', (d) => wr(d, 'fixtures/keys/leak.pem', ['-----BEGIN ' + 'PRIV' + 'ATE KEY-----', 'AAAA', '-----END ' + 'PRIV' + 'ATE KEY-----', ''].join('\n')), 'private key'],
  ['secrets', 'gzip artefact added', (d) => writeFileSync(join(d, 'fixtures/vectors/big.gz'), Buffer.from([0x1f, 0x8b])), 'build or secret artefact'],
];

let bad = 0;
const t0 = Date.now();
for (const [group, name, apply, needle] of M) {
  const d = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'sigmut-'));
  try {
    cpSync(join(UNIT, 'spec.md'), join(d, 'spec.md'));
    cpSync(join(UNIT, 'fixtures'), join(d, 'fixtures'), { recursive: true, filter: (s) => !/\/target(\/|$)/.test(s) });
    apply(d);
    const r = spawnSync('node', [join(here, 'verify.mjs'), '--unit', d, '--aws-lc-check', AWS, '--only', group], { encoding: 'utf8', maxBuffer: 1 << 28 });
    const failLines = r.stdout.split('\n').filter((l) => l.startsWith('FAIL ['));
    const caught = r.status === 1 && failLines.some((l) => l.includes(needle));
    if (!caught) bad++;
    console.log(`${caught ? 'caught ' : 'MISSED '} [${group}] ${name}${caught ? '' : ` (exit ${r.status}; wanted "${needle}"; first FAIL: ${failLines[0] ?? 'none'})`}`);
  } catch (e) {
    bad++;
    console.log(`ERROR   [${group}] ${name}: ${e.message}`);
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}
console.log(`\n${bad ? 'FAILED' : 'PASSED'}: ${M.length - bad}/${M.length} mutations detected, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
process.exit(bad ? 1 : 0);
