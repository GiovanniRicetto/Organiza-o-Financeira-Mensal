import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import { getConfig } from './config.js';
import { verifyPasswordAsync, safeEqualStr, signSession, verifySession } from './auth.js';
import { createDbStore } from './db.js';
import { validateImport } from '../client/app/storage.js';
import {
  securityHeaders,
  createGlobalLimiter,
  createLoginLimiter,
  checkOrigin
} from './security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIR = path.resolve(__dirname, '..', 'client');
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
const SESSION_COOKIE = 'ofm_session';

/**
 * Cria e configura a instância Express com autenticação e regras de segurança.
 */
export function createApp(overrides = {}) {
  const baseConfig = getConfig();
  const config = { ...baseConfig, ...overrides };
  const db = overrides.dbStore || createDbStore({ connectionString: config.databaseUrl });

  let effectiveSecret = config.sessionSecret;
  if (!config.isProduction && (!effectiveSecret || effectiveSecret.length < 32)) {
    effectiveSecret = crypto.randomBytes(48).toString('base64url');
    if (!overrides.silentSecretWarning) {
      console.warn('[AVISO] SESSION_SECRET ausente ou curto em desenvolvimento; usando segredo temporário em memória.');
    }
  }

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(securityHeaders());
  app.use(createGlobalLimiter());
  app.use(cookieParser());
  app.use('/api/auth', express.json({ limit: '10kb' }));
  app.use('/api/state', express.json({ limit: '1mb' }));
  app.use(checkOrigin);

  // Arquivos públicos (manifest, icon, robots.txt)
  app.use(express.static(PUBLIC_DIR, { index: false, dotfiles: 'deny' }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true });
  });

  function readSession(req) {
    if (!config.username || !effectiveSecret || effectiveSecret.length < 32) {
      return null;
    }
    const token = req.cookies?.[SESSION_COOKIE];
    if (!token) {
      return null;
    }
    const payload = verifySession(token, effectiveSecret);
    if (!payload || !safeEqualStr(payload.u, config.username)) {
      return null;
    }
    return payload;
  }

  app.get('/login', (req, res) => {
    if (readSession(req)) {
      return res.redirect(302, '/');
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.sendFile(path.join(CLIENT_DIR, 'login.html'));
  });

  // Assets públicos necessários na tela de login
  app.use('/assets', express.static(path.join(CLIENT_DIR, 'assets'), { index: false, dotfiles: 'deny' }));

  const loginLimiter = createLoginLimiter(config.loginRateLimit || {});

  app.post('/api/auth/login', loginLimiter, async (req, res, next) => {
    try {
      if (!config.username || !config.passwordHash || !effectiveSecret || effectiveSecret.length < 32) {
        return res.status(503).json({ error: 'Servidor não configurado' });
      }

      const { username, password } = req.body || {};
      if (
        typeof username !== 'string' ||
        typeof password !== 'string' ||
        username.length === 0 ||
        password.length === 0 ||
        username.length > 128 ||
        password.length > 128
      ) {
        return res.status(400).json({ error: 'Dados de acesso inválidos.' });
      }

      const [userOk, passOk] = await Promise.all([
        Promise.resolve(safeEqualStr(username, config.username)),
        verifyPasswordAsync(password, config.passwordHash)
      ]);
      if (!userOk || !passOk) {
        return res.status(401).json({ error: 'Usuário ou senha inválidos.' });
      }

      const now = Date.now();
      const token = signSession(
        { u: config.username, iat: now, exp: now + config.sessionTtlMs },
        effectiveSecret
      );

      res.setHeader('Cache-Control', 'no-store');
      res.cookie(SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: 'strict',
        path: '/',
        secure: Boolean(config.isProduction),
        maxAge: config.sessionTtlMs
      });

      return res.json({ ok: true, user: config.username });
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.clearCookie(SESSION_COOKIE, {
      httpOnly: true,
      sameSite: 'strict',
      path: '/',
      secure: Boolean(config.isProduction)
    });
    return res.json({ ok: true });
  });

  app.get('/api/auth/session', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const session = readSession(req);
    if (!session) {
      return res.status(401).json({ authenticated: false });
    }
    return res.json({ authenticated: true, user: session.u });
  });

  // Middleware de autenticação para todas as rotas protegidas
  app.use((req, res, next) => {
    const session = readSession(req);
    if (session) {
      req.user = session.u;
      return next();
    }
    const acceptHeader = req.get('accept') || '';
    const wantsHtml =
      req.method === 'GET' &&
      (req.path === '/' || req.path === '/index.html' || acceptHeader.includes('text/html')) &&
      !req.path.startsWith('/build/') &&
      !req.path.startsWith('/api/') &&
      !req.path.startsWith('/app/');
    if (wantsHtml) {
      return res.redirect(302, '/login');
    }
    return res.status(401).json({ error: 'Não autenticado.' });
  });

  // Bloqueia acesso estático direto a arquivos HTML internos
  app.get(['/login.html', '/index.html'], (req, res) => {
    if (req.path === '/index.html') {
      return res.redirect(302, '/');
    }
    return res.status(404).json({ error: 'Não encontrado.' });
  });

  app.get('/', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.sendFile(path.join(CLIENT_DIR, 'index.html'));
  });

  app.get('/build/app.js', (req, res) => {
    res.setHeader('Cache-Control', 'private, no-cache');
    const bundleName = config.appMode === 'test' ? 'app.test.js' : 'app.prod.js';
    return res.sendFile(path.join(CLIENT_DIR, 'build', bundleName));
  });

  app.get('/api/state', async (req, res, next) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      if (!db.isConfigured()) {
        return res.json({ configured: false, storage: 'local', state: null });
      }
      const record = await db.getState(config.appMode);
      return res.json({
        configured: true,
        storage: 'postgres',
        state: record?.state || null,
        version: record?.version || 0,
        updatedAt: record?.updatedAt || null
      });
    } catch (err) {
      return next(err);
    }
  });

  app.put('/api/state', async (req, res, next) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      if (!db.isConfigured()) {
        return res.status(503).json({ error: 'Banco de dados não configurado.' });
      }
      const isWrapped =
        req.body &&
        typeof req.body === 'object' &&
        !Array.isArray(req.body) &&
        Object.prototype.hasOwnProperty.call(req.body, 'state') &&
        Object.prototype.hasOwnProperty.call(req.body, 'expectedVersion');
      const payloadState = isWrapped ? req.body.state : req.body;
      const expectedVersion = isWrapped ? req.body.expectedVersion : null;
      if (
        expectedVersion !== null &&
        expectedVersion !== undefined &&
        (!Number.isInteger(expectedVersion) || expectedVersion < 0)
      ) {
        return res.status(400).json({ error: 'Versão esperada inválida.' });
      }

      const validated = validateImport(payloadState);
      if (!validated.ok) {
        return res.status(400).json({
          error: validated.errors[0] || 'Dados inválidos.',
          errors: validated.errors
        });
      }
      const saved = await db.saveState(config.appMode, validated.state, { expectedVersion });
      if (saved.conflict) {
        return res.status(409).json({
          error: 'Conflito de versão: os dados foram atualizados em outro dispositivo.',
          conflict: true,
          current: saved.current
        });
      }
      return res.json({
        ok: true,
        storage: 'postgres',
        version: saved.version,
        updatedAt: saved.updatedAt
      });
    } catch (err) {
      return next(err);
    }
  });

  app.use((req, res) => {
    res.status(404).json({ error: 'Não encontrado.' });
  });

  // Handler de erro genérico (sem vazar stack trace)
  app.use((err, req, res, _next) => {
    if (err && (err.type === 'entity.too.large' || err.status === 413)) {
      return res.status(413).json({ error: 'Requisição muito grande.' });
    }
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'JSON inválido.' });
    }
    return res.status(500).json({ error: 'Erro interno' });
  });

  return app;
}
