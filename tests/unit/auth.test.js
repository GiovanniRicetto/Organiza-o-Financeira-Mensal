import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  verifyPassword,
  verifyPasswordAsync,
  safeEqualStr,
  signSession,
  verifySession
} from '../../server/auth.js';
import { getConfig } from '../../server/config.js';

describe('auth.js & config.js', () => {
  it('gera hash scrypt, valida senha e rejeita entradas/hashes malformados', async () => {
    assert.throws(() => hashPassword(''));
    assert.throws(() => hashPassword(null));

    const hash = hashPassword('26062026');
    assert.ok(hash.startsWith('scrypt$16384$8$1$'));
    assert.equal(verifyPassword('26062026', hash), true);
    assert.equal(await verifyPasswordAsync('26062026', hash), true);
    assert.equal(await verifyPasswordAsync('errada', hash), false);
    assert.equal(verifyPassword('errada', hash), false);
    assert.equal(verifyPassword(123, hash), false);
    assert.equal(verifyPassword('26062026', null), false);
    assert.equal(verifyPassword('26062026', 'formato-invalido'), false);
    assert.equal(verifyPassword('26062026', 'scrypt$0$8$1$abc$def'), false);
    assert.equal(verifyPassword('26062026', 'scrypt$16384$8$1$$def'), false);
    assert.equal(await verifyPasswordAsync('26062026', 'scrypt$1048576$8$1$YWJj$ZGVm'), false);
    assert.equal(await verifyPasswordAsync('26062026', 'scrypt$20000$8$1$YWJj$ZGVm'), false);
  });

  it('safeEqualStr compara em tempo constante com case-sensitivity', () => {
    assert.equal(safeEqualStr('ZappaRicetto', 'ZappaRicetto'), true);
    assert.equal(safeEqualStr('ZappaRicetto', 'zapparicetto'), false);
    assert.equal(safeEqualStr('ZappaRicetto', null), false);
    assert.equal(safeEqualStr(123, '123'), false);
  });

  it('assina e verifica token de sessão com detecção de adulteração, expiração e formato inválido', () => {
    const secret = 'segredo-super-forte-com-mais-de-32-caracteres-aqui';
    const now = Date.now();
    assert.throws(() => signSession({ u: 'ZappaRicetto' }, ''));

    const token = signSession({ u: 'ZappaRicetto', iat: now, exp: now + 60_000 }, secret);
    const payload = verifySession(token, secret, now + 1000);
    assert.equal(payload.u, 'ZappaRicetto');

    const tampered = `${token.slice(0, -2)}xx`;
    assert.equal(verifySession(tampered, secret, now + 1000), null);
    assert.equal(verifySession(token, secret, now + 61_000), null);
    assert.equal(verifySession(token, 'outro-segredo-diferente-com-32-caracteres', now + 1000), null);
    assert.equal(verifySession('semponto', secret, now + 1000), null);
    assert.equal(verifySession('a.b.c', secret, now + 1000), null);
    assert.equal(verifySession(null, secret, now + 1000), null);

    // Payload com JSON malformado ou sem campos obrigatórios devidamente assinado
    const missingFieldsToken = signSession({ foo: 'bar' }, secret);
    assert.equal(verifySession(missingFieldsToken, secret, now + 1000), null);
  });

  it('getConfig lê credenciais somente do ambiente (sem hardcoded) e resolve appMode/produção', () => {
    const def = getConfig({});
    assert.equal(def.username, '');
    assert.equal(def.passwordHash, '');
    assert.equal(def.sessionSecret, '');
    assert.equal(def.appMode, 'production');
    assert.equal(def.isProduction, false);

    const testEnv = getConfig({
      APP_MODE: 'test',
      AUTH_USERNAME: 'Custom',
      AUTH_PASSWORD_HASH: 'scrypt$hash'
    });
    assert.equal(testEnv.appMode, 'test');
    assert.equal(testEnv.username, 'Custom');
    assert.equal(testEnv.passwordHash, 'scrypt$hash');

    const vercelPreview = getConfig({ VERCEL: '1', VERCEL_ENV: 'preview' });
    assert.equal(vercelPreview.isProduction, true);
    assert.equal(vercelPreview.appMode, 'test');

    const vercelOverrideProd = getConfig({
      VERCEL: '1',
      VERCEL_ENV: 'preview',
      APP_MODE: 'production'
    });
    assert.equal(vercelOverrideProd.appMode, 'production');
  });
});
