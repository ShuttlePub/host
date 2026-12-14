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
  ['api', 'ID sent in the outer request', (d) => cases(d, 'wire/request.json', 'wire-endpoint-ok', (c) => { c.request.outer.link_id = 'lnk_7f3a'; }), 'wire-endpoint-ok'],
  ['api', 'no-sign-permission link case holds the sign permission', (d) => cases(d, 'authorization/state.json', 'state-no-sign-permission-create', (c) => { c.preconditions.override.link.permissions.sign = true; }), 'state-no-sign-permission-create'],
  ['api', 'D110: a superseded-grant Create is expected signed', (d) => cases(d, 'authorization/state.json', 'state-superseded-grant-create', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), 'state-superseded-grant-create'],
  ['api', 'D110: a superseded-grant Delete is expected signed (the check covers Delete and Undo)', (d) => cases(d, 'authorization/state.json', 'state-superseded-grant-delete', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), 'state-superseded-grant-delete'],
  ['api', 'D110: the superseded-grant case uses the current token', (d) => cases(d, 'authorization/state.json', 'state-superseded-grant-create', (c) => { c.request.http.authorization = 'token:valid-basic'; }), 'state-superseded-grant-create'],
  ['api', 'D110: the link row stores the old grant', (d) => cases(d, 'authorization/state.json', 'state-superseded-grant-refreshed', (c) => { c.preconditions.override = { link: { grant_id: 'grn_old1' } }; }), 'state-superseded-grant-refreshed'],
  ['api', 'D110: the refreshed superseded token is expected with another code', (d) => cases(d, 'authorization/state.json', 'state-superseded-grant-refreshed', (c) => { c.expect.problem.code = 'link_inactive'; }), 'state-superseded-grant-refreshed'],
  ['api', 'D110: the grant-missing token is replaced by the current one', (d) => cases(d, 'authorization/jwt.json', 'jwt-ext-grant-missing', (c) => { c.request.http.authorization = 'token:valid-basic'; }), 'jwt-ext-grant-missing'],
  ['jwt', 'D110: the grant switch is later than the refreshed token', (d) => sub(d, 'fixtures/cases/presets.json', '"grant_switched_at": "2023-11-14T22:13:20Z"', '"grant_switched_at": "2030-01-01T00:00:00Z"'), 'grant-superseded-refreshed is newer'],
  ['jwt', 'D110: the consent claims lose grant_id', (d) => cases(d, 'authorization/jwt.json', 'consent-claims', (c) => { delete c.request.issue.session_access_token.grant_id; delete c.expect.claims.ext.grant_id; }), 'session_access_token carries link_id, profile_actor and grant_id'],
  ['api', 'dot-segment Delete target becomes a plain member id', (d) => cases(d, 'activities/cleanup.json', 'cleanup-delete-dot-segment-escape', (c) => { c.request.outer.body.$activity.object = 'https://emumet.example/objects/lnk_7f3a/n-9'; }), 'cleanup-delete-dot-segment-escape'],
  ['api', 'Note id with a dot-segment becomes a plain member id', (d) => cases(d, 'activities/rejected.json', 'act-object-dot-segment-escape', (c) => { c.request.outer.body.$activity.object.id = 'https://emumet.example/objects/lnk_7f3a/n-1'; }), 'act-object-dot-segment-escape'],
  ['api', 'Q43: ext-missing token expects another code', (d) => cases(d, 'authorization/jwt.json', 'jwt-ext-missing', (c) => { c.expect = { http: { status: 403 }, problem: { code: 'insufficient_scope' }, signatures_returned: 0 }; }), 'jwt-ext-missing'],
  ['api', 'scp-string token is accepted', (d) => cases(d, 'authorization/jwt.json', 'jwt-scp-string', (c) => { c.request.http.authorization = 'token:valid-basic'; }), 'jwt-scp-string'],
  ['api', 'embedded Undo original of another actor', (d) => cases(d, 'activities/accepted.json', 'act-undo-embedded-undo', (c) => { c.request.outer.body.$activity.object.actor = 'https://emumet.example/profiles/bob'; }), 'act-undo-embedded-undo'],
  ['api', 'empty Retry-After on a 503', (d) => cases(d, 'authorization/snapshot.json', 'auth-state-unknown', (c) => { c.expect.http.headers['Retry-After'] = ''; }), 'Retry-After is a positive decimal integer'],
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
  ['api', 'Q33: a Create without the sign permission is expected with another code', (d) => cases(d, 'authorization/state.json', 'state-no-sign-permission-create', (c) => { c.expect.problem.code = 'profile_unavailable'; }), 'state-no-sign-permission-create'],
  ['api', 'Q33: an Announce without the sign permission is expected only as 4xx without a code', (d) => cases(d, 'authorization/state.json', 'state-no-sign-permission-announce', (c) => { c.expect = { http: { status_class: '4xx' }, problem: {}, signatures_returned: 0 }; }), 'state-no-sign-permission-announce'],
  ['api', 'Q34: a Delete without the sign permission is expected refused', (d) => cases(d, 'authorization/state.json', 'state-no-sign-permission-delete', (c) => { c.expect = { http: { status: 403 }, problem: { code: 'link_inactive' }, signatures_returned: 0 }; }), 'state-no-sign-permission-delete'],
  ['api', 'Q34: an unlinked Undo without the sign permission is expected refused', (d) => cases(d, 'authorization/state.json', 'state-no-sign-permission-unlinked-undo', (c) => { c.expect = { http: { status: 403 }, problem: { code: 'link_inactive' }, signatures_returned: 0 }; }), 'state-no-sign-permission-unlinked-undo'],
  ['dispatch', 'Q29: the expected valid_until of the spellings case is deleted', (d) => cases(d, 'wire/dispatch.json', 'dispatch-valid-until-spellings', (c) => { delete c.expect.valid_until; }), 'expect.valid_until is present'],
  ['dispatch', 'Q29: the expected valid_until of a plain dispatch case is deleted', (d) => cases(d, 'wire/dispatch.json', 'dispatch-at-valid-until', (c) => { delete c.expect.valid_until; }), 'expect.valid_until is present'],
  ['dispatch', 'Q29: every +00:00 sample of the receiver is deleted', (d) => json(d, 'fixtures/cases/wire/dispatch.json', (o) => { for (const c of o.cases) if (c.request.dispatch.received_valid_until) c.request.dispatch.received_valid_until = c.request.dispatch.received_valid_until.filter((r) => !r.endsWith('+00:00')); }), 'include the +00:00 form'],
  ['dispatch', 'Q29: every Z sample of the receiver is deleted', (d) => json(d, 'fixtures/cases/wire/dispatch.json', (o) => { for (const c of o.cases) if (c.request.dispatch.received_valid_until) c.request.dispatch.received_valid_until = c.request.dispatch.received_valid_until.filter((r) => !r.endsWith('Z')); }), 'include the Z form'],
  ['dispatch', 'Q29: every received-spellings list is deleted', (d) => json(d, 'fixtures/cases/wire/dispatch.json', (o) => { for (const c of o.cases) delete c.request.dispatch.received_valid_until; }), 'at least one dispatch case lists both'],
  ...['state-no-sign-permission-delete', 'state-no-sign-permission-undo', 'state-no-sign-permission-unlinked-delete', 'state-no-sign-permission-unlinked-undo'].map((id) => ['api', `Q34: the results of ${id} are deleted`, (d) => cases(d, 'authorization/state.json', id, (c) => { delete c.expect.results; }), `${id}: a case without a whole problem states its results`]),
  ['api', 'Q34: the results of a signed case are emptied', (d) => cases(d, 'authorization/state.json', 'state-no-sign-permission-delete', (c) => { c.expect.results = []; }), 'state-no-sign-permission-delete: results.length'],
  ['api', 'Q34: the outcome of a signed destination is deleted', (d) => cases(d, 'authorization/state.json', 'state-no-sign-permission-undo', (c) => { c.expect.results = [{}]; }), 'state-no-sign-permission-undo: results[0] signed'],
  ['api', "Q35: a Delete target with %2F is expected signed", (d) => cases(d, 'activities/references.json', 'ref-delete-id-pct-slash', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), "ref-delete-id-pct-slash"],
  ['api', "Q35: a Note id with a percent-encoded dot-segment is expected signed", (d) => cases(d, 'activities/references.json', 'ref-create-object-pct-dotdot', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), "ref-create-object-pct-dotdot"],
  ['api', "Q35: an Undo original with a backslash is expected signed", (d) => cases(d, 'activities/references.json', 'ref-undo-embedded-backslash', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), "ref-undo-embedded-backslash"],
  ['api', "Q35: a non-ASCII Tombstone id is expected signed", (d) => cases(d, 'activities/references.json', 'ref-delete-tombstone-non-ascii', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), "ref-delete-tombstone-non-ascii"],
  ['api', "Q35: a Note id of an Update with a nested segment is expected signed", (d) => cases(d, 'activities/references.json', 'ref-update-object-nested', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), "ref-update-object-nested"],
  ['api', "Q35: the allowed-characters Undo original is expected refused", (d) => cases(d, 'activities/references.json', 'ref-undo-id-all-allowed-characters', (c) => { c.expect = { http: { status: 422 }, problem: { code: 'activity_invalid' }, signatures_returned: 0 }; }), "ref-undo-id-all-allowed-characters"],
  ['api', "Q35: the expected code of an Undo-by-id violation is deleted", (d) => cases(d, 'activities/references.json', 'ref-undo-id-dotdot', (c) => { delete c.expect.problem; }), "ref-undo-id-dotdot"],
  ['api', "Q35: the expected results of an accepted Delete are deleted", (d) => cases(d, 'activities/references.json', 'ref-delete-id-all-allowed-characters', (c) => { delete c.expect.results; }), "ref-delete-id-all-allowed-characters: a case without a whole problem states its results"],
  ['api', "Q35: the violation label of a bad local-id is changed", (d) => cases(d, 'activities/references.json', 'ref-create-object-backslash', (c) => { c.expect.problem.violation = 'object-namespace'; }), "violation"],
  ['api', "Q35: the encoded host Delete target is expected signed", (d) => cases(d, 'activities/references.json', 'ref-delete-id-encoded-host', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), "ref-delete-id-encoded-host"],
  ['problem-body', "Q36: the title of a problem example is deleted", (d) => cases(d, 'problems/whole.json', 'problem-rate-limited', (c) => { delete c.expect.body.title; }), "problem-rate-limited"],
  ['problem-body', "Q36: the detail of a destination problem example is deleted", (d) => cases(d, 'problems/destination.json', 'problem-destination-inbox-invalid', (c) => { delete c.expect.body.results[0].problem.detail; }), "problem-destination-inbox-invalid"],
  ['sender', "Q36: a problem without title and detail gains a title", (d) => cases(d, 'problems/receiver.json', 'receiver-problem-without-title-detail-429', (c) => { c.response.problem.title = 'Rate limited'; }), "has neither title nor detail"],
  ['sender', "Q36: the action of a 503 with a misleading detail is changed", (d) => cases(d, 'problems/receiver.json', 'receiver-detail-text-is-not-read', (c) => { c.expect.sender.action = 'abort'; }), "receiver-detail-text-is-not-read"],
  ['sender', "Q36: the action of a title-less 403 is changed", (d) => cases(d, 'problems/receiver.json', 'receiver-problem-without-title-detail-403', (c) => { c.expect.sender.action = 'abort'; }), "receiver-problem-without-title-detail-403"],
  ['schemas', 'Q36: the problem schema stops requiring detail', (d) => json(d, 'fixtures/schemas/problem.schema.json', (o) => { o.required = o.required.filter((k) => k !== 'detail'); }), 'requires title and detail'],
  ['vectors', 'Q37: a returned header name is written in lower case', (d) => json(d, 'fixtures/vectors/signature-vectors.json', (o) => { const h = o.vectors[0].expected.result.headers; h['content-type'] = h['Content-Type']; delete h['Content-Type']; }), 'headers are exactly'],
  ['dispatch', "Q37: the expected header names are written in lower case", (d) => cases(d, 'wire/dispatch.json', 'dispatch-header-names', (c) => { c.expect.header_names = ['content-type', 'date', 'digest', 'signature']; }), "header names are exactly"],
  ['dispatch', "Q37: the expected header names are deleted", (d) => cases(d, 'wire/dispatch.json', 'dispatch-header-names', (c) => { delete c.expect.header_names; }), "header names are exactly"],
  ['dispatch', "Q37: the received header names equal the exact spelling", (d) => cases(d, 'wire/dispatch.json', 'dispatch-header-names', (c) => { c.request.dispatch.received_headers = { 'Content-Type': 'a', Date: 'b', Digest: 'c', Signature: 'd' }; }), "differs from Emumet"],
  ['schemas', 'Q37: the response schema stops requiring Digest', (d) => json(d, 'fixtures/schemas/response.schema.json', (o) => { o.$defs.signed.properties.headers.required = ['Content-Type', 'Date', 'Signature']; }), 'requires the four header names'],
  ['api', "Q38: the Retry-After of a 503 is only \"present\"", (d) => cases(d, 'authorization/snapshot.json', 'fault-db-failure', (c) => { c.expect.http.headers['Retry-After'] = 'present'; }), "Retry-After"],
  ['api', "Q38: the Retry-After of a 503 is an HTTP-date", (d) => cases(d, 'authorization/snapshot.json', 'fault-keys-not-unlocked', (c) => { c.expect.http.headers['Retry-After'] = 'Wed, 21 Oct 2026 07:28:00 GMT'; }), "Retry-After"],
  ['api', "Q38: the Retry-After of a 503 is deleted", (d) => cases(d, 'authorization/snapshot.json', 'auth-state-unknown', (c) => { delete c.expect.http.headers['Retry-After']; }), "Retry-After"],
  ['api', "Q38: the Retry-After of a 503 is 0", (d) => cases(d, 'authorization/snapshot.json', 'auth-state-unknown-delete', (c) => { c.expect.http.headers['Retry-After'] = '0'; }), "Retry-After"],
  ['problem-body', "Q38: the 503 example loses Retry-After", (d) => cases(d, 'problems/whole.json', 'problem-signing-unavailable', (c) => { delete c.expect.http.headers['Retry-After']; }), "Retry-After"],
  ['problem-body', "Q38: the 503 example has an HTTP-date Retry-After", (d) => cases(d, 'problems/whole.json', 'problem-signing-unavailable', (c) => { c.expect.http.headers['Retry-After'] = 'Wed, 21 Oct 2026 07:28:00 GMT'; }), "Retry-After"],
  ['api', "Q39: a subdomain of a blocked domain is expected signed", (d) => cases(d, 'wire/inbox.json', 'inbox-domain-block-subdomain', (c) => { c.expect.results = [{ outcome: 'signed' }]; }), "inbox-domain-block-subdomain"],
  ['api', "Q39: a deep subdomain is expected signed", (d) => cases(d, 'wire/inbox.json', 'inbox-domain-block-deep-subdomain', (c) => { c.expect.results = [{ outcome: 'signed' }]; }), "inbox-domain-block-deep-subdomain"],
  ['api', "Q39: a suffix-only host is expected blocked", (d) => cases(d, 'wire/inbox.json', 'inbox-domain-block-suffix-only', (c) => { c.expect.results = [{ outcome: 'problem', problem: { code: 'inbox_not_allowed', status: 403 } }]; }), "inbox-domain-block-suffix-only"],
  ['api', "Q39: the mixed batch expects its middle destination blocked", (d) => cases(d, 'wire/inbox.json', 'inbox-domain-block-subdomain-mixed', (c) => { c.expect.results[1] = { outcome: 'problem', problem: { code: 'inbox_not_allowed', status: 403 } }; }), "inbox-domain-block-subdomain-mixed"],
  ['api', "Q39: a Delete to a subdomain of a blocked domain is expected blocked", (d) => cases(d, 'wire/inbox.json', 'inbox-domain-block-subdomain-delete-exempt', (c) => { c.expect.results = [{ outcome: 'problem', problem: { code: 'inbox_not_allowed', status: 403 } }]; }), "inbox-domain-block-subdomain-delete-exempt"],
  ['api', "Q39: blocked.example.net is expected blocked", (d) => cases(d, 'wire/inbox.json', 'inbox-domain-block-as-subdomain-of-other', (c) => { c.expect.results = [{ outcome: 'problem', problem: { code: 'inbox_not_allowed', status: 403 } }]; }), "inbox-domain-block-as-subdomain-of-other"],
  ['sender', "Q40: an unknown code with 401 is expected to abort", (d) => cases(d, 'problems/receiver.json', 'receiver-unknown-code-401', (c) => { c.expect.sender.action = 'abort'; }), "receiver-unknown-code-401"],
  ['sender', "Q40: an unknown code with 429 is expected to abort", (d) => cases(d, 'problems/receiver.json', 'receiver-unknown-code-429', (c) => { c.expect.sender.action = 'abort'; }), "receiver-unknown-code-429"],
  ['sender', "Q40: an unknown code with 401 gets another status (4xx rule)", (d) => cases(d, 'problems/receiver.json', 'receiver-unknown-code-401', (c) => { c.response.status = 409; }), "receiver-unknown-code-401"],
  ['api', "Q41: a text/plain request is expected as 415", (d) => cases(d, 'wire/transport.json', 'wire-content-type-text-plain', (c) => { c.expect = { http: { status: 415 }, problem: { code: 'unsupported_media_type' }, signatures_returned: 0 }; }), "wire-content-type-text-plain"],
  ['api', "Q41: a Brotli request is expected signed", (d) => cases(d, 'wire/transport.json', 'wire-content-encoding-br', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), "wire-content-encoding-br"],
  ['api', "Q41: a deflate request is expected as 422", (d) => cases(d, 'wire/transport.json', 'wire-content-encoding-deflate', (c) => { c.expect = { http: { status: 422 }, problem: { code: 'activity_invalid' }, signatures_returned: 0 }; }), "wire-content-encoding-deflate"],
  ['api', "Q41: a truncated gzip request is expected as 413", (d) => cases(d, 'wire/transport.json', 'wire-gzip-truncated', (c) => { c.expect = { http: { status: 413 }, problem: { code: 'request_too_large' }, signatures_returned: 0 }; }), "wire-gzip-truncated"],
  ['api', "Q41: a bad-CRC gzip request is expected signed", (d) => cases(d, 'wire/transport.json', 'wire-gzip-bad-crc', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), "wire-gzip-bad-crc"],
  ['api', "Q41: a non-gzip body under Content-Encoding gzip is expected signed", (d) => cases(d, 'wire/transport.json', 'wire-gzip-not-gzip', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), "wire-gzip-not-gzip"],
  ['api', "Q41: the activity+json request is sent as application/json", (d) => cases(d, 'wire/transport.json', 'wire-content-type-activity-json', (c) => { c.request.http.content_type = 'application/json'; }), "wire-content-type-activity-json"],
  ['api', "Q41: the unknown gzip corruption is named wrongly", (d) => cases(d, 'wire/transport.json', 'wire-gzip-bad-crc', (c) => { c.request.http.gzip_corruption = 'none'; }), "wire-gzip-bad-crc"],
  ['api', "Q42: a nested duplicate is removed from the body", (d) => cases(d, 'wire/request.json', 'wire-body-duplicate-member-nested', (c) => { c.request.outer.body = c.request.outer.body.replace(',"content":"y"', ''); }), "wire-body-duplicate-member-nested"],
  ['api', "Q42: an escaped duplicate is expected as 422", (d) => cases(d, 'wire/request.json', 'wire-body-duplicate-member-escaped', (c) => { c.expect = { http: { status: 422 }, problem: { code: 'activity_invalid' }, signatures_returned: 0 }; }), "wire-body-duplicate-member-escaped"],
  ['api', "Q42: the same name in different objects is expected as 400", (d) => cases(d, 'wire/request.json', 'wire-body-same-name-in-different-objects', (c) => { c.expect = { http: { status: 400 }, problem: { code: 'invalid_request' }, signatures_returned: 0 }; }), "wire-body-same-name-in-different-objects"],
  ['api', "Q42: a duplicate in an array element is expected signed", (d) => cases(d, 'wire/request.json', 'wire-body-duplicate-member-in-array', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), "wire-body-duplicate-member-in-array"],
  ['api', "Q42: a deep duplicate is expected signed", (d) => cases(d, 'wire/request.json', 'wire-body-duplicate-member-deep', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), "wire-body-duplicate-member-deep"],
  ['api', "Q42: a duplicated type is expected as type_not_allowed", (d) => cases(d, 'wire/request.json', 'wire-body-duplicate-member-type-hidden', (c) => { c.expect = { http: { status: 422 }, problem: { code: 'type_not_allowed' }, signatures_returned: 0 }; }), "wire-body-duplicate-member-type-hidden"],
  ['api', "Q43: the ext-link-id token loses its WWW-Authenticate expectation", (d) => cases(d, 'authorization/jwt.json', 'jwt-ext-link-id-not-string', (c) => { delete c.expect.http.headers; }), "WWW-Authenticate"],
  ['api', "Q43: the scp-mixed-types token expects 403", (d) => cases(d, 'authorization/jwt.json', 'jwt-scp-mixed-types', (c) => { c.expect = { http: { status: 403 }, problem: { code: 'insufficient_scope' }, signatures_returned: 0 }; }), "jwt-scp-mixed-types"],
  ['jwt', 'Q43: the verdict of scp-mixed-types is valid', (d) => json(d, 'fixtures/jwt/tokens.json', (o) => { o.tokens.find((t) => t.name === 'scp-mixed-types').verdict = 'valid'; }), 'scp-mixed-types'],
  ['jwt', 'Q43: the verdict of ext-missing is rejected again', (d) => json(d, 'fixtures/jwt/tokens.json', (o) => { o.tokens.find((t) => t.name === 'ext-missing').verdict = 'rejected'; }), 'ext-missing'],
  ['api', "Q44: an inbox of 2,048 bytes is expected invalid", (d) => cases(d, 'wire/inbox.json', 'inbox-length-limit', (c) => { c.expect.results = [{ outcome: 'problem', problem: { code: 'inbox_invalid', status: 422 } }]; }), "inbox-length-limit"],
  ['api', "Q44: an inbox of 2,049 bytes is expected signed", (d) => cases(d, 'wire/inbox.json', 'inbox-length-limit-plus-one', (c) => { c.expect.results = [{ outcome: 'signed' }]; }), "inbox-length-limit-plus-one"],
  ['api', "Q44: the query inbox is one byte shorter than the limit plus one", (d) => cases(d, 'wire/inbox.json', 'inbox-length-limit-query-plus-one', (c) => { c.request.outer.inboxes[0] = c.request.outer.inboxes[0].slice(0, -1); }), "inbox-length-limit-query-plus-one"],
  ['api', "Q44: the path inbox at the limit is one byte longer", (d) => cases(d, 'wire/inbox.json', 'inbox-length-limit', (c) => { c.request.outer.inboxes[0] += 'a'; }), "inbox-length-limit"],
  ['api', "Q44: the mixed batch swaps its results", (d) => cases(d, 'wire/inbox.json', 'inbox-length-limit-mixed', (c) => { c.expect.results.reverse(); }), "inbox-length-limit-mixed"],
  ['api', "Q45: port 65535 is expected invalid", (d) => cases(d, 'wire/inbox.json', 'inbox-port-65535', (c) => { c.expect.results = [{ outcome: 'problem', problem: { code: 'inbox_invalid', status: 422 } }]; }), "inbox-port-65535"],
  ['api', "Q45: port 0 is expected signed", (d) => cases(d, 'wire/inbox.json', 'inbox-port-0', (c) => { c.expect.results = [{ outcome: 'signed' }]; }), "inbox-port-0"],
  ['api', "Q45: port 65536 is expected signed", (d) => cases(d, 'wire/inbox.json', 'inbox-port-65536', (c) => { c.expect.results = [{ outcome: 'signed' }]; }), "inbox-port-65536"],
  ['api', "Q45: port 08443 is expected signed", (d) => cases(d, 'wire/inbox.json', 'inbox-port-leading-zero', (c) => { c.expect.results = [{ outcome: 'signed' }]; }), "inbox-port-leading-zero"],
  ['api', "Q45: the empty port is expected signed", (d) => cases(d, 'wire/inbox.json', 'inbox-port-empty', (c) => { c.expect.results = [{ outcome: 'signed' }]; }), "inbox-port-empty"],
  ['api', "Q45: the Host of port 1 is written without the port", (d) => cases(d, 'wire/inbox.json', 'inbox-port-1', (c) => { c.expect.results[0].host = 'remote.example'; }), "inbox-port-1"],
  ['api', "Q45: the port 0443 is expected as the default port, signed", (d) => cases(d, 'wire/inbox.json', 'inbox-port-leading-zero-default', (c) => { c.expect.results = [{ outcome: 'signed' }]; }), "inbox-port-leading-zero-default"],
  ['api', "Q46: link_id is removed from the outer request", (d) => cases(d, 'wire/request.json', 'wire-outer-link-id', (c) => { delete c.request.outer.link_id; }), "wire-outer-link-id"],
  ['api', "Q46: an unknown outer member is expected as 400", (d) => cases(d, 'wire/request.json', 'wire-outer-unknown-member', (c) => { c.expect = { http: { status: 400 }, problem: { code: 'invalid_request' }, signatures_returned: 0 }; }), "wire-outer-unknown-member"],
  ['api', "Q46: profile_actor is expected signed", (d) => cases(d, 'wire/request.json', 'wire-outer-profile-actor', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), "wire-outer-profile-actor"],
  ['api', "Q46: the unknown members link and profile are expected as 400", (d) => cases(d, 'wire/request.json', 'wire-outer-unknown-members-link-profile', (c) => { c.expect = { http: { status: 400 }, problem: { code: 'invalid_request' }, signatures_returned: 0 }; }), "wire-outer-unknown-members-link-profile"],
  ['api', "Q46: link_id and profile_actor together are expected signed", (d) => cases(d, 'wire/request.json', 'wire-outer-link-id-and-profile-actor', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), "wire-outer-link-id-and-profile-actor"],
  ["spec", "a reference to an open item is added to section 3", (d) => sub(d, 'spec.md', 'Delete and Undo are signed in every row if', 'Delete and Undo (O-05) are signed in every row if'), 'no section other than 11 refers to an open item'],
  ["spec", "section 11 no longer says that nothing is open", (d) => sub(d, 'spec.md', 'There are no open items.', 'There are open items.'), 'section 11 states that there is no open item'],
  ["spec", "a decided open item is listed again", (d) => wr(d, 'spec.md', rd(d, 'spec.md') + '\n- **O-05** Something that was decided.\n'), 'O-05 is decided and no longer listed'],
  ['api', 'the HTTP status of a signed case is deleted', (d) => cases(d, 'wire/inbox.json', 'inbox-port-65535', (c) => { delete c.expect.http.status; }), 'inbox-port-65535: http 200 is stated'],
  ['api', 'Q34: a Delete outside the namespace is expected signed', (d) => cases(d, 'authorization/state.json', 'state-no-sign-permission-delete-other-namespace', (c) => { c.expect = { http: { status: 200 }, results: [{ outcome: 'signed' }] }; }), 'state-no-sign-permission-delete-other-namespace'],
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
