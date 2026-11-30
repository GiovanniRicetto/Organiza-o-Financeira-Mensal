import crypto from 'node:crypto';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;
const MAX_SCRYPT_N = 65536;
const MAX_SCRYPT_R = 16;
const MAX_SCRYPT_P = 4;
const MAX_SCRYPT_MEM = 64 * 1024 * 1024;

function parseScryptStored(stored) {
  if (typeof stored !== 'string') {
    return null;
  }
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    return null;
  }
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const isPow2 = Number.isInteger(N) && N >= SCRYPT_N && N <= MAX_SCRYPT_N && (N & (N - 1)) === 0;
  if (!isPow2 || !Number.isInteger(r) || !Number.isInteger(p) || r < 1 || r > MAX_SCRYPT_R || p < 1 || p > MAX_SCRYPT_P) {
    return null;
  }
  let salt;
  let expected;
  try {
    salt = Buffer.from(parts[4], 'base64');
    expected = Buffer.from(parts[5], 'base64');
  } catch {
    return null;
  }
  if (salt.length === 0 || expected.length === 0 || expected.length > 128) {
    return null;
  }
  return { N, r, p, salt, expected };
}

/**
 * Gera um hash scrypt seguro com salt aleatório de 16 bytes.
 * Formato: scrypt$16384$8$1$<saltB64>$<hashB64>
 */
export function hashPassword(password) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error('Senha inválida');
  }
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, KEY_LEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64')}$${derived.toString('base64')}`;
}

/**
 * Verifica uma senha em texto puro contra um hash armazenado usando timingSafeEqual (síncrono).
 */
export function verifyPassword(password, stored) {
  if (typeof password !== 'string') {
    return false;
  }
  const parsed = parseScryptStored(stored);
  if (!parsed) {
    return false;
  }
  try {
    const derived = crypto.scryptSync(password, parsed.salt, parsed.expected.length, {
      N: parsed.N,
      r: parsed.r,
      p: parsed.p,
      maxmem: MAX_SCRYPT_MEM
    });
    if (derived.length !== parsed.expected.length) {
      return false;
    }
    return crypto.timingSafeEqual(derived, parsed.expected);
  } catch {
    return false;
  }
}

/**
 * Verifica uma senha em texto puro de forma assíncrona (não bloqueia o Event Loop).
 */
export function verifyPasswordAsync(password, stored) {
  if (typeof password !== 'string') {
    return Promise.resolve(false);
  }
  const parsed = parseScryptStored(stored);
  if (!parsed) {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    crypto.scrypt(
      password,
      parsed.salt,
      parsed.expected.length,
      { N: parsed.N, r: parsed.r, p: parsed.p, maxmem: MAX_SCRYPT_MEM },
      (err, derived) => {
        if (err || !derived || derived.length !== parsed.expected.length) {
          resolve(false);
          return;
        }
        resolve(crypto.timingSafeEqual(derived, parsed.expected));
      }
    );
  });
}

/**
 * Comparação em tempo constante entre duas strings (case-sensitive).
 */
export function safeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false;
  }
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Assina o payload de sessão com HMAC-SHA256.
 * Retorna: base64url(json).base64url(hmac)
 */
export function signSession(payload, secret) {
  if (typeof secret !== 'string' || secret.length === 0) {
    throw new Error('SESSION_SECRET ausente');
  }
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

/**
 * Verifica e decodifica um token de sessão assinado.
 * Retorna o payload se válido e não expirado, ou null.
 */
export function verifySession(token, secret, now = Date.now()) {
  if (typeof token !== 'string' || typeof secret !== 'string' || secret.length === 0) {
    return null;
  }
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1 || token.indexOf('.', dotIdx + 1) !== -1) {
    return null;
  }
  const data = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);

  let sigBuf;
  try {
    sigBuf = Buffer.from(sig, 'base64url');
  } catch {
    return null;
  }
  const expectedBuf = crypto.createHmac('sha256', secret).update(data).digest();
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  if (typeof payload.u !== 'string' || typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    return null;
  }
  if (now >= payload.exp) {
    return null;
  }
  return payload;
}
