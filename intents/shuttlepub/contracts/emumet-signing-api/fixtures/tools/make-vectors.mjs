// Issue-time tool (NOT part of the normal verification): signs the vectors that do not have a signature yet.
//   node make-vectors.mjs --key-name vector-key-1 [--aws-lc-check <path to the built aws-lc-check>]
// For every entry of vectors/signature-vectors.json without `expected.signature_b64` it
//   1. generates a fresh RSA-3072 key with the OpenSSL CLI inside a private temporary directory,
//   2. signs the signing string derived from the entry's input with OpenSSL AND with aws-lc-rs,
//   3. keeps the entry only if both signatures are byte-identical and verify under both implementations,
//   4. stores the public key (SPKI PEM) as keys/<key-name>.pub.pem and fills in `expected`,
//   5. removes the temporary directory (private key included), also on errors and signals.
// Existing signed entries are never touched: fixed signatures are verified, not regenerated.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { awsLc, awsSignLine, awsVerifyLine, decodeOuter, deriveSigning, hex, opensslPubToPkcs1Der, opensslVerify, run, signatureHeader, validUntil } from './lib.mjs';

const unit = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const keyName = opt('--key-name');
const awsBin = opt('--aws-lc-check');
if (!keyName || !/^[a-z0-9-]+$/.test(keyName) || !awsBin) { console.error('usage: node make-vectors.mjs --key-name <name> --aws-lc-check <path>'); process.exit(2); }
const pubPath = join(unit, 'keys', `${keyName}.pub.pem`);
if (existsSync(pubPath)) { console.error(`${pubPath} exists: use a new key name`); process.exit(2); }

const file = join(unit, 'vectors', 'signature-vectors.json');
const doc = JSON.parse(readFileSync(file, 'utf8'));
const pending = doc.vectors.filter((v) => !v.expected?.signature_b64);
if (!pending.length) { console.log('nothing to sign'); process.exit(0); }

const tmp = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'sigvec-'));
chmodSync(tmp, 0o700);
const cleanup = () => { try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ } };
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { cleanup(); process.exit(130); });
process.on('exit', cleanup);

try {
  const pem = join(tmp, 'k.pem');
  const sh = (cmd, a, o) => { const r = run(cmd, a, o); if (r.status !== 0) throw new Error(`${cmd} ${a.join(' ')}: ${r.stderr}`); return r; };
  sh('openssl', ['genpkey', '-algorithm', 'RSA', '-pkeyopt', 'rsa_keygen_bits:3072', '-out', pem]);
  chmodSync(pem, 0o600);
  const pub = sh('openssl', ['pkey', '-in', pem, '-pubout']).stdout;
  writeFileSync(pubPath, pub);
  const p8 = sh('openssl', ['pkcs8', '-topk8', '-nocrypt', '-in', pem, '-outform', 'DER'], { binary: true }).stdout;
  const p1 = opensslPubToPkcs1Der(pubPath);

  for (const v of pending) {
    const dec = decodeOuter(Buffer.from(v.input.outer_variants[0], 'utf8'));
    if (!dec.bodyBytes) throw new Error(`${v.id}: outer does not decode (${dec.error})`);
    const d = deriveSigning({ inbox: v.input.inbox, bodyBytes: dec.bodyBytes, date: v.input.date, keyId: v.input.key_id });
    const msg = Buffer.from(d.signingString, 'utf8');
    const mp = join(tmp, 'm');
    writeFileSync(mp, msg);
    const sigOpenssl = sh('openssl', ['dgst', '-sha256', '-sign', pem, mp], { binary: true }).stdout;
    const sigAws = Buffer.from(awsLc(awsBin, [awsSignLine(p8, msg)])[0], 'hex');
    if (!sigOpenssl.equals(sigAws)) throw new Error(`${v.id}: OpenSSL and aws-lc-rs signatures differ`);
    if (awsLc(awsBin, [awsVerifyLine(p1, msg, sigOpenssl)])[0] !== 'ok') throw new Error(`${v.id}: aws-lc-rs rejects the signature`);
    if (!opensslVerify(pubPath, msg, sigOpenssl, tmp)) throw new Error(`${v.id}: openssl rejects the signature`);
    const sigB64 = sigOpenssl.toString('base64');
    v.key_file = `keys/${keyName}.pub.pem`;
    v.expected = {
      digest: d.digest,
      host: d.host,
      request_target: d.requestTarget,
      signing_string: d.signingString,
      signature_b64: sigB64,
      valid_until: validUntil(v.input.date),
      result: {
        inbox: v.input.inbox,
        scheme: 'cavage-rsa-sha256',
        key_id: v.input.key_id,
        valid_until: validUntil(v.input.date),
        headers: {
          'Content-Type': 'application/activity+json',
          Date: v.input.date,
          Digest: d.digest,
          Signature: signatureHeader(v.input.key_id, sigB64),
        },
      },
    };
    console.log(`signed ${v.id}: ${hex(sigOpenssl).slice(0, 16)}...`);
  }
  writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
} finally {
  cleanup();
}
