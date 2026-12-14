// Issue-time tool (NOT part of the normal verification): creates the fixed test JWTs and their public JWKS.
// The RSA key pairs are generated in memory and never written to disk; running this tool again would
// replace every token, so it refuses to run when jwt/jwks.json already exists.
//   node make-jwts.mjs --create
import { generateKeyPairSync, sign } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeJwt, b64u } from './lib.mjs';

const unit = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(unit, 'jwt');
if (process.argv[2] !== '--create') { console.error('usage: node make-jwts.mjs --create'); process.exit(2); }
if (existsSync(join(out, 'jwks.json'))) { console.error('jwt/jwks.json exists: refusing to re-issue the fixed tokens'); process.exit(2); }

const ISS = 'https://hydra.example/';
const AUD = 'https://emumet.example/internal/emumet/sign';
const FAR_FUTURE = 4102444800; // 2100-01-01T00:00:00Z
const LONG_PAST = 946684800; //   2000-01-01T00:00:00Z
const IAT = 1700000000;
const GRANT = 'grn_7f3a'; // the consent that issued the token; the link row of the base preset stores the same value (D110)
const GRANT_OLD = 'grn_old1'; // a consent that a later one has replaced

const mk = () => generateKeyPairSync('rsa', { modulusLength: 2048 });
const main = mk();
const other = mk();
const jwk = (pub, kid) => ({ ...pub.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' });
const jwks = { keys: [jwk(main.publicKey, 'test-jwt-1')] };

const baseClaims = (n) => ({
  iss: ISS, sub: 'user-0001', aud: AUD, client_id: 'client-a', scp: ['emumet:sign'],
  ext: { link_id: 'lnk_7f3a', profile_actor: 'https://emumet.example/profiles/alice', grant_id: GRANT },
  exp: FAR_FUTURE, iat: IAT, jti: `jti-t${String(n).padStart(2, '0')}`,
});
const variants = [
  ['valid-basic', 'Valid token: aud is a string, sub is a user id that differs from the Profile actor.', {}, 'valid'],
  ['aud-array', 'Valid token: aud is an array that contains the signing audience.', { aud: ['https://other.example/x', AUD] }, 'valid'],
  ['extra-scope', 'Valid token: scp contains emumet:sign next to another scope.', { scp: ['profile', 'emumet:sign'] }, 'valid'],
  ['expired', 'exp is far in the past (2000-01-01).', { exp: LONG_PAST }, 'invalid_token'],
  ['iss-no-trailing-slash', 'iss differs only by the missing trailing slash.', { iss: 'https://hydra.example' }, 'invalid_token'],
  ['aud-wrong-path', 'aud is another Emumet endpoint (not the signing audience).', { aud: 'https://emumet.example/api/v1' }, 'invalid_token'],
  ['aud-array-without', 'aud is an array that does not contain the signing audience.', { aud: ['https://other.example/x', 'https://emumet.example/api/v1'] }, 'invalid_token'],
  ['aud-origin-only', 'aud is the Emumet origin without the signing path.', { aud: 'https://emumet.example' }, 'invalid_token'],
  ['scope-partial', 'scp holds a string that merely starts with emumet:sign.', { scp: ['emumet:signing'] }, 'insufficient_scope'],
  ['scope-empty', 'scp is an empty array.', { scp: [] }, 'insufficient_scope'],
  ['bad-signature', 'Claims of valid-basic with the last signature byte changed.', {}, 'invalid_token', 'flip-signature'],
  ['unknown-key', 'Signed by a key that is not in the JWKS.', {}, 'invalid_token', 'other-key'],
  ['client-b', 'Valid token of another client (client_id client-b).', { client_id: 'client-b' }, 'valid'],
  ['link-other', 'Valid token of another link (ext.link_id lnk_c0de).', { ext: { link_id: 'lnk_c0de', profile_actor: 'https://emumet.example/profiles/alice', grant_id: GRANT } }, 'valid'],
  ['actor-other', 'Valid token of another Profile (ext.profile_actor bob).', { ext: { link_id: 'lnk_7f3a', profile_actor: 'https://emumet.example/profiles/bob', grant_id: GRANT } }, 'valid'],
  ['ext-missing', 'Correctly signed, but there is no ext claim at all.', { ext: undefined }, 'invalid_token', undefined, 'ext-missing'],
  ['ext-link-id-not-string', 'Correctly signed, but ext.link_id is a number.', { ext: { link_id: 7, profile_actor: 'https://emumet.example/profiles/alice', grant_id: GRANT } }, 'invalid_token', undefined, 'ext-link-id-type'],
  ['scp-string', 'Correctly signed, but scp is the string "emumet:sign" instead of an array.', { scp: 'emumet:sign' }, 'invalid_token', undefined, 'scp-not-an-array'],
  ['scp-mixed-types', 'Correctly signed; scp is an array that holds emumet:sign and also a number (not an array of strings).', { scp: ['emumet:sign', 7] }, 'invalid_token', undefined, 'scp-element-type'],
  ['ext-grant-id-missing', 'Correctly signed, but ext has link_id and profile_actor and no grant_id (a token that does not name its consent).', { ext: { link_id: 'lnk_7f3a', profile_actor: 'https://emumet.example/profiles/alice' } }, 'invalid_token', undefined, 'ext-grant-id-missing'],
  ['grant-superseded', 'Valid token whose ext.grant_id names a consent that a later one has replaced (grn_old1; the link row now stores grn_7f3a).', { ext: { link_id: 'lnk_7f3a', profile_actor: 'https://emumet.example/profiles/alice', grant_id: GRANT_OLD } }, 'valid'],
  ['grant-superseded-refreshed', 'Valid token that was issued later (iat one day after the others) by refreshing the replaced pair: it still carries the old ext.grant_id (grn_old1).', { iat: IAT + 86400, ext: { link_id: 'lnk_7f3a', profile_actor: 'https://emumet.example/profiles/alice', grant_id: GRANT_OLD } }, 'valid'],
];

const tokens = variants.map(([name, description, patch, verdict, mode, reason], i) => {
  const claims = { ...baseClaims(i + 1), ...patch };
  const useOther = mode === 'other-key';
  const header = { alg: 'RS256', typ: 'JWT', kid: useOther ? 'test-jwt-other' : 'test-jwt-1' };
  const input = `${b64u(JSON.stringify(header))}.${b64u(JSON.stringify(claims))}`;
  let sig = sign('RSA-SHA256', Buffer.from(input), (useOther ? other : main).privateKey);
  if (mode === 'flip-signature') { sig = Buffer.from(sig); sig[sig.length - 1] ^= 1; }
  const token = `${input}.${b64u(sig)}`;
  const { header: h, claims: c } = decodeJwt(token);
  return { id: `T${String(i + 1).padStart(2, '0')}`, name, description, token, decoded: { header: h, claims: c }, verdict, ...(reason ? { reason } : {}) };
});

writeFileSync(join(out, 'jwks.json'), JSON.stringify(jwks, null, 2) + '\n');
writeFileSync(join(out, 'tokens.json'), JSON.stringify({
  note: 'Test-only RS256 tokens. exp is 2100-01-01 (valid) or 2000-01-01 (expired), so the verdict does not depend on the clock. `decoded` repeats the header and claims for readers; the verifier checks that it matches `token`. verdict is what a verifier configured as in cases/presets.json must answer.',
  issuer: ISS, audience: AUD, tokens,
}, null, 2) + '\n');
console.log(`issued ${tokens.length} tokens`);
