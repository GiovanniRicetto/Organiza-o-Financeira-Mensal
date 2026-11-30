import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../../server/app.js';
import { hashPassword } from '../../server/auth.js';
import { createDbStore } from '../../server/db.js';
import { createSeed } from '../../client/app/seed.js';

const TEST_SECRET = 'teste-segredo-hmac-com-quarenta-e-oito-caracteres-123456';
const TEST_HASH = hashPassword('26062026');

function makeTestApp(extra = {}) {
  return createApp({
    username: 'ZappaRicetto',
    sessionSecret: TEST_SECRET,
    passwordHash: TEST_HASH,
    isProduction: false,
    silentSecretWarning: true,
    ...extra
  });
}

describe('app.js integration & security', () => {
  it('redireciona GET / sem auth para /login e bloqueia /build/app.js com 401', async () => {
    const app = makeTestApp();

    const r1 = await request(app).get('/').set('Accept', 'text/html');
    assert.equal(r1.status, 302);
    assert.equal(r1.headers.location, '/login');

    const r2 = await request(app).get('/build/app.js');
    assert.equal(r2.status, 401);

    const r3 = await request(app).get('/app/main.js');
    assert.ok(r3.status === 401 || r3.status === 404);
    assert.notEqual(r3.status, 200);
  });

  it('serve /login, /assets/build/login.js e /api/health com headers de segurança', async () => {
    const app = makeTestApp();

    const rLogin = await request(app).get('/login');
    assert.equal(rLogin.status, 200);
    const csp = rLogin.headers['content-security-policy'] || '';
    assert.ok(csp);
    assert.match(csp, /script-src 'self'/);
    assert.match(csp, /style-src-elem 'self'/);
    assert.match(csp, /style-src-attr 'unsafe-inline'/);
    assert.doesNotMatch(csp, /unsafe-eval/);
    assert.equal(rLogin.headers['x-frame-options'], 'DENY');
    assert.equal(rLogin.headers['x-content-type-options'], 'nosniff');
    assert.ok(rLogin.headers['strict-transport-security']);
    assert.equal(rLogin.headers['x-powered-by'], undefined);

    const rLoginJs = await request(app).get('/assets/build/login.js');
    assert.equal(rLoginJs.status, 200);

    const rHealth = await request(app).get('/api/health');
    assert.equal(rHealth.status, 200);
    assert.deepEqual(rHealth.body, { ok: true });

    // Arquivos públicos não sensíveis acessíveis sem autenticação
    for (const pubPath of ['/robots.txt', '/manifest.webmanifest', '/icon.svg']) {
      const rPub = await request(app).get(pubPath);
      assert.equal(rPub.status, 200, `${pubPath} deveria retornar 200`);
    }

    // Sessão sem cookie retorna 401
    const rUnauthSession = await request(app).get('/api/auth/session');
    assert.equal(rUnauthSession.status, 401);
  });

  it('valida credenciais case-sensitive, seta cookie seguro e suporta logout', async () => {
    const app = makeTestApp();

    const wrongPass = await request(app)
      .post('/api/auth/login')
      .send({ username: 'ZappaRicetto', password: 'errada' });
    assert.equal(wrongPass.status, 401);

    const wrongUser = await request(app)
      .post('/api/auth/login')
      .send({ username: 'Outro', password: '26062026' });
    assert.equal(wrongUser.status, 401);

    const lowerUser = await request(app)
      .post('/api/auth/login')
      .send({ username: 'zapparicetto', password: '26062026' });
    assert.equal(lowerUser.status, 401);

    const agent = request.agent(app);
    const okLogin = await agent
      .post('/api/auth/login')
      .send({ username: 'ZappaRicetto', password: '26062026' });
    assert.equal(okLogin.status, 200);

    const setCookie = okLogin.headers['set-cookie']?.[0] || '';
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Strict/i);

    const home = await agent.get('/').set('Accept', 'text/html');
    assert.equal(home.status, 200);
    assert.match(home.text, /ORGANIZAÇÃO FINANCEIRA MENSAL/);

    const bundle = await agent.get('/build/app.js');
    assert.equal(bundle.status, 200);
    assert.equal(bundle.headers['cache-control'], 'private, no-cache');
    assert.doesNotMatch(bundle.text, /Salário Principal \(Empresa\)/);
    assert.doesNotMatch(bundle.text, /Tesouro Selic 2029/);
    assert.doesNotMatch(bundle.text, /Smartphone Samsung S23/);

    const leakedTestBundle = await agent.get('/build/app.test.js');
    assert.equal(leakedTestBundle.status, 404);

    // Rotas autenticadas adicionais
    const rSession = await agent.get('/api/auth/session');
    assert.equal(rSession.status, 200);
    assert.equal(rSession.headers['cache-control'], 'no-store');
    assert.deepEqual(rSession.body, { authenticated: true, user: 'ZappaRicetto' });

    const rLoginRedirect = await agent.get('/login');
    assert.equal(rLoginRedirect.status, 302);
    assert.equal(rLoginRedirect.headers.location, '/');

    const rIndexHtml = await agent.get('/index.html');
    assert.equal(rIndexHtml.status, 302);
    assert.equal(rIndexHtml.headers.location, '/');

    const rLoginHtml = await agent.get('/login.html');
    assert.equal(rLoginHtml.status, 404);

    const rNotFound = await agent.get('/rota-inexistente');
    assert.equal(rNotFound.status, 404);

    const logout = await agent.post('/api/auth/logout');
    assert.equal(logout.status, 200);

    const afterLogout = await agent.get('/').set('Accept', 'text/html');
    assert.equal(afterLogout.status, 302);
    assert.equal(afterLogout.headers.location, '/login');
  });

  it('rejeita cookie adulterado, body > 10kb, Origin inválido e path traversal', async () => {
    const app = makeTestApp();

    const tampered = await request(app)
      .get('/')
      .set('Accept', 'text/html')
      .set('Cookie', 'ofm_session=eyJ1IjoiWmFwcGFSaWNldHRvIn0.invalido');
    assert.equal(tampered.status, 302);

    const bigPayload = 'x'.repeat(12 * 1024);
    const tooLarge = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send(`{"username":"ZappaRicetto","password":"${bigPayload}"}`);
    assert.equal(tooLarge.status, 413);

    const csrf = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'https://evil.com')
      .send({ username: 'ZappaRicetto', password: '26062026' });
    assert.equal(csrf.status, 403);

    const badOrigin = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'not-a-url')
      .send({ username: 'ZappaRicetto', password: '26062026' });
    assert.equal(badOrigin.status, 403);

    const badReferer = await request(app)
      .post('/api/auth/login')
      .set('Referer', 'https://evil.com/phish')
      .send({ username: 'ZappaRicetto', password: '26062026' });
    assert.equal(badReferer.status, 403);

    const crossSite = await request(app)
      .post('/api/auth/login')
      .set('Sec-Fetch-Site', 'cross-site')
      .send({ username: 'ZappaRicetto', password: '26062026' });
    assert.equal(crossSite.status, 403);

    const missingFields = await request(app)
      .post('/api/auth/login')
      .send({ username: '', password: '' });
    assert.equal(missingFields.status, 400);

    const tooLongUser = await request(app)
      .post('/api/auth/login')
      .send({ username: 'a'.repeat(129), password: '26062026' });
    assert.equal(tooLongUser.status, 400);

    const badJson = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{json_invalido');
    assert.equal(badJson.status, 400);

    const traversal = await request(app).get('/build/..%2f..%2fpackage.json');
    assert.notEqual(traversal.status, 200);
  });

  it('aplica rate limit após 5 tentativas falhas de login', async () => {
    const app = makeTestApp();
    for (let i = 0; i < 5; i++) {
      const r = await request(app)
        .post('/api/auth/login')
        .send({ username: 'ZappaRicetto', password: 'wrong' });
      assert.equal(r.status, 401);
    }
    const r6 = await request(app)
      .post('/api/auth/login')
      .send({ username: 'ZappaRicetto', password: 'wrong' });
    assert.equal(r6.status, 429);
  });

  it('retorna 503 quando credenciais ou SESSION_SECRET em produção não estão configurados', async () => {
    const missingCreds = createApp({
      username: '',
      passwordHash: '',
      sessionSecret: TEST_SECRET,
      isProduction: false
    });
    const rMissingCreds = await request(missingCreds)
      .post('/api/auth/login')
      .send({ username: 'ZappaRicetto', password: '26062026' });
    assert.equal(rMissingCreds.status, 503);

    const unconfigured = createApp({
      username: 'ZappaRicetto',
      isProduction: true,
      sessionSecret: undefined,
      passwordHash: TEST_HASH
    });
    const r503 = await request(unconfigured)
      .post('/api/auth/login')
      .send({ username: 'ZappaRicetto', password: '26062026' });
    assert.equal(r503.status, 503);

    const prodApp = makeTestApp({ isProduction: true });
    const okProd = await request(prodApp)
      .post('/api/auth/login')
      .send({ username: 'ZappaRicetto', password: '26062026' });
    assert.equal(okProd.status, 200);
    assert.match(okProd.headers['set-cookie'][0], /Secure/i);
  });

  it('serve o bundle com dados fictícios somente quando appMode === "test"', async () => {
    const testModeApp = makeTestApp({ appMode: 'test' });
    const agent = request.agent(testModeApp);

    const loginRes = await agent
      .post('/api/auth/login')
      .send({ username: 'ZappaRicetto', password: '26062026' });
    assert.equal(loginRes.status, 200);

    const bundle = await agent.get('/build/app.js');
    assert.equal(bundle.status, 200);
    assert.match(bundle.text, /Salário Principal \(Empresa\)/);
  });

  it('expõe GET/PUT /api/state autenticados com fallback local e persistência Postgres validada', async () => {
    // 1. Sem banco configurado
    const noDbApp = makeTestApp();
    const unauth = await request(noDbApp).get('/api/state');
    assert.equal(unauth.status, 401);

    const agentNoDb = request.agent(noDbApp);
    await agentNoDb.post('/api/auth/login').send({ username: 'ZappaRicetto', password: '26062026' });

    const rGetNoDb = await agentNoDb.get('/api/state');
    assert.equal(rGetNoDb.status, 200);
    assert.deepEqual(rGetNoDb.body, { configured: false, storage: 'local', state: null });

    const rPutNoDb = await agentNoDb.put('/api/state').send(createSeed());
    assert.equal(rPutNoDb.status, 503);

    // 2. Com banco configurado (mock SQL)
    const rows = new Map();
    const mockSql = async (strings, ...values) => {
      const q = strings.join('?');
      if (q.includes('CREATE TABLE')) return [];
      if (q.includes('SELECT state_json')) {
        const rec = rows.get(values[0]);
        return rec ? [rec] : [];
      }
      if (q.includes('INSERT INTO ofm_app_state') && q.includes('DO NOTHING')) {
        const [mode, jsonStr] = values;
        if (rows.has(mode)) return [];
        const updatedAt = new Date('2026-11-29T23:10:00Z');
        rows.set(mode, { state_json: JSON.parse(jsonStr), version: 1, updated_at: updatedAt });
        return [{ version: 1, updated_at: updatedAt }];
      }
      if (q.includes('UPDATE ofm_app_state')) {
        const [jsonStr, mode, expectedVersion] = values;
        const prev = rows.get(mode);
        if (!prev || prev.version !== expectedVersion) return [];
        const nextVer = prev.version + 1;
        const updatedAt = new Date('2026-11-29T23:10:00Z');
        rows.set(mode, { state_json: JSON.parse(jsonStr), version: nextVer, updated_at: updatedAt });
        return [{ version: nextVer, updated_at: updatedAt }];
      }
      if (q.includes('INSERT INTO ofm_app_state')) {
        const [mode, jsonStr] = values;
        const nextVer = (rows.get(mode)?.version || 0) + 1;
        const updatedAt = new Date('2026-11-29T23:10:00Z');
        rows.set(mode, { state_json: JSON.parse(jsonStr), version: nextVer, updated_at: updatedAt });
        return [{ version: nextVer, updated_at: updatedAt }];
      }
      return [];
    };

    const dbApp = makeTestApp({ dbStore: createDbStore({ sqlClient: mockSql }) });
    const agent = request.agent(dbApp);
    await agent.post('/api/auth/login').send({ username: 'ZappaRicetto', password: '26062026' });

    const rBad = await agent.put('/api/state').send({ receitas: 'invalido' });
    assert.equal(rBad.status, 400);

    const rCsrf = await agent.put('/api/state').set('Origin', 'https://evil.com').send(createSeed());
    assert.equal(rCsrf.status, 403);

    const seed = createSeed();
    // Garante que payloads > 10kb funcionam em /api/state (enquanto /api/auth continua limitado a 10kb)
    for (let i = 0; i < 80; i++) {
      seed.despesas.push({
        ...seed.despesas[0],
        id: `extra-${i}`,
        descricao: `Despesa longa de teste ${i} - ${'x'.repeat(120)}`
      });
    }
    const rPut = await agent.put('/api/state').send(seed);
    assert.equal(rPut.status, 200);
    assert.equal(rPut.body.ok, true);
    assert.equal(rPut.body.storage, 'postgres');
    assert.equal(rPut.body.version, 1);

    const rGet = await agent.get('/api/state');
    assert.equal(rGet.status, 200);
    assert.equal(rGet.body.configured, true);
    assert.equal(rGet.body.storage, 'postgres');
    assert.equal(rGet.body.state.despesas.length, 92);

    // Optimistic locking via HTTP PUT /api/state
    const rConflict = await agent.put('/api/state').send({ state: seed, expectedVersion: 999 });
    assert.equal(rConflict.status, 409);
    assert.equal(rConflict.body.conflict, true);

    const rOkLock = await agent.put('/api/state').send({ state: seed, expectedVersion: 1 });
    assert.equal(rOkLock.status, 200);
    assert.equal(rOkLock.body.version, 2);
  });
});
