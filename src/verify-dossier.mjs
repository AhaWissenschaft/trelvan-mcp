import { createHash, createPublicKey, verify } from 'node:crypto';

const P256_P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn;
const P256_B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604bn;
const P256_SQRT_EXP = (P256_P + 1n) >> 2n; // p ≡ 3 (mod 4)
const SPKI_P256_PREFIX = Buffer.from('3059301306072a8648ce3d020106082a8648ce3d030107034200', 'hex');

export const DOSSIER_SCHEMA = 'trelvan-proof-dossier-v1';
export const DOSSIER_DOMAIN_PREFIX = 'TRELVAN-PROOF-DOSSIER-V1:';

function modPow(base, exp, mod) {
  let result = 1n;
  let b = ((base % mod) + mod) % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % mod;
    b = (b * b) % mod;
    e >>= 1n;
  }
  return result;
}

function sha256UpperHex(input) {
  return createHash('sha256').update(input, 'utf8').digest('hex').toUpperCase();
}

/**
 * Decompresses a 33-byte SEC1 compressed NIST P-256 public key hex string
 * into an uncompressed 65-byte point (04 || X || Y).
 */
function decompressP256Hex(hex) {
  const clean = hex.trim().toUpperCase();
  if (!/^(02|03)[0-9A-F]{64}$/.test(clean)) {
    throw new Error('Invalid compressed SEC1 P-256 public key');
  }
  const prefix = clean.slice(0, 2);
  const x = BigInt('0x' + clean.slice(2));
  if (x >= P256_P) throw new Error('Public key x coordinate out of range');
  // y^2 = x^3 - 3x + b (mod p)
  const rhs = (modPow(x, 3n, P256_P) - 3n * x + P256_B + 3n * P256_P) % P256_P;
  let y = modPow(rhs, P256_SQRT_EXP, P256_P);
  if ((y * y) % P256_P !== rhs) throw new Error('Public key point is not on NIST P-256 curve');
  const isOdd = (y & 1n) === 1n;
  if ((prefix === '03') !== isOdd) y = P256_P - y;
  return Buffer.from(
    '04' + x.toString(16).padStart(64, '0') + y.toString(16).padStart(64, '0'),
    'hex',
  );
}

function verifyP256Signature(message, signature, expectedPublicKeyHex) {
  try {
    if (
      !signature ||
      signature.algorithm !== 'ECDSA-P256-SHA256-DET' ||
      typeof signature.rHex !== 'string' ||
      typeof signature.sHex !== 'string' ||
      !/^[0-9A-Fa-f]{64}$/.test(signature.rHex) ||
      !/^[0-9A-Fa-f]{64}$/.test(signature.sHex) ||
      typeof signature.messageSha256 !== 'string' ||
      typeof signature.publicKeyHex !== 'string'
    ) {
      return false;
    }
    const targetKeyHex = expectedPublicKeyHex.trim().toUpperCase();
    if (signature.publicKeyHex.trim().toUpperCase() !== targetKeyHex) return false;
    if (signature.messageSha256.trim().toUpperCase() !== sha256UpperHex(message)) return false;

    const uncompressed = decompressP256Hex(targetKeyHex);
    const spkiDer = Buffer.concat([SPKI_P256_PREFIX, uncompressed]);
    const keyObject = createPublicKey({ key: spkiDer, format: 'der', type: 'spki' });
    const sigBytes = Buffer.from(signature.rHex + signature.sHex, 'hex');
    return verify('sha256', Buffer.from(message, 'utf8'), { key: keyObject, dsaEncoding: 'ieee-p1363' }, sigBytes);
  } catch {
    return false;
  }
}

/**
 * Pure standalone offline verifier for a TRELVAN SignedProofDossier JSON document.
 * Uses only Node.js built-in `node:crypto` (zero proprietary core code).
 */
export function verifyDossierOffline(jsonText, expectedPublicKeyHex) {
  try {
    const parsed = JSON.parse(jsonText);
    const payload = parsed?.payload;
    const signature = parsed?.signature;
    const declaredHash = parsed?.payloadSha256;

    const schemaValid =
      Boolean(payload) &&
      typeof payload === 'object' &&
      payload.schema === DOSSIER_SCHEMA &&
      typeof payload.dossierId === 'string' &&
      typeof declaredHash === 'string' &&
      Boolean(signature) &&
      typeof signature === 'object';

    if (!schemaValid) {
      return {
        valid: false,
        schemaValid: false,
        payloadHashMatches: false,
        signatureValid: false,
        issuerPinned: Boolean(expectedPublicKeyHex),
        allLocalChecksPassed: false,
        recomputedPayloadSha256: '',
        publicKeyHex: '',
        dossierId: payload?.dossierId ?? 'UNKNOWN',
        error: 'Invalid Proof Dossier schema',
      };
    }

    const recomputedPayloadSha256 = sha256UpperHex(JSON.stringify(payload));
    const payloadHashMatches = recomputedPayloadSha256 === declaredHash.trim().toUpperCase();

    const pinned = expectedPublicKeyHex?.trim().toUpperCase() || '';
    const keyToVerify = pinned || String(signature.publicKeyHex ?? '');
    const signatureValid =
      payloadHashMatches &&
      verifyP256Signature(DOSSIER_DOMAIN_PREFIX + recomputedPayloadSha256, signature, keyToVerify);

    const eq = payload.locallyProven?.equivalence;
    const sat = payload.locallyProven?.satSmtTraces;
    const satOk =
      Array.isArray(sat) &&
      sat.length > 0 &&
      sat.every((s) => s?.status === 'UNSAT' && s?.propertyHolds === true && s?.rupEndsWithEmptyClause === true);
    const allLocalChecksPassed =
      payload.locallyProven?.allChecksPassed === true &&
      eq?.wasmValid === true &&
      eq?.deterministicReplayVerified === true &&
      eq?.mismatches === 0 &&
      satOk;

    const valid = schemaValid && payloadHashMatches && signatureValid && allLocalChecksPassed;
    return {
      valid,
      schemaValid,
      payloadHashMatches,
      signatureValid,
      issuerPinned: Boolean(pinned),
      allLocalChecksPassed,
      recomputedPayloadSha256,
      publicKeyHex: String(signature.publicKeyHex ?? ''),
      dossierId: payload.dossierId,
      ...(valid
        ? {}
        : {
            error: !payloadHashMatches
              ? 'Payload SHA-256 mismatch (tampering detected)'
              : !signatureValid
                ? 'NIST P-256 ECDSA signature invalid or unexpected issuer key'
                : 'Embedded verification checks incomplete or failed',
          }),
    };
  } catch (err) {
    return {
      valid: false,
      schemaValid: false,
      payloadHashMatches: false,
      signatureValid: false,
      issuerPinned: Boolean(expectedPublicKeyHex),
      allLocalChecksPassed: false,
      recomputedPayloadSha256: '',
      publicKeyHex: '',
      dossierId: 'PARSE_ERROR',
      error: err instanceof Error ? err.message : 'JSON parse error',
    };
  }
}
