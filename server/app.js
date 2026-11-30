import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import { getConfig } from './config.js';
import { verifyPassword, safeEqualStr, signSession, verifySession } from './auth.js';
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
  app.use(express.json({ limit: '10kb' }));
  app.use(checkOrigin);

  // Arquivos públicos (manifest, icon, robots.txt)
  app.use(express.static(PUBLIC_DIR, { index: false, dotfiles: 'deny' }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true });
  });

  function readSession(req) {
    if (!effectiveSecret || effectiveSecret.length < 32) {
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

  app.post('/api/auth/login', loginLimiter, (req, res) => {
    if (!effectiveSecret || effectiveSecret.length < 32) {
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

    const userOk = safeEqualStr(username, config.username);
    const passOk = verifyPassword(password, config.passwordHash);
    if (!userOk || !passOk) {
      return res.status(401).json({ error: 'Usuário ou senha inválidos.' });
    }

    const now = Date.now();
    const token = signSession(
      { u: config.username, iat: now, exp: now + config.sessionTtlMs },
      effectiveSecret
    );

    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'strict',
      path: '/',
      secure: Boolean(config.isProduction),
      maxAge: config.sessionTtlMs
    });

    return res.json({ ok: true, user: config.username });
  });

  app.post('/api/auth/logout', (req, res) => {
    res.clearCookie(SESSION_COOKIE, {
      httpOnly: true,
      sameSite: 'strict',
      path: '/',
      secure: Boolean(config.isProduction)
    });
    return res.json({ ok: true });
  });

  app.get('/api/auth/session', (req, res) => {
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
    const wantsHtml =
      req.method === 'GET' &&
      (req.path === '/' || req.path === '/index.html' || req.accepts(['html', 'json']) === 'html');
    if (wantsHtml && !req.path.startsWith('/app/') && !req.path.startsWith('/vendor/') && !req.path.startsWith('/api/')) {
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

  app.use('/app', express.static(path.join(CLIENT_DIR, 'app'), { index: false, dotfiles: 'deny' }));
  app.use('/vendor', express.static(path.join(CLIENT_DIR, 'vendor'), { index: false, dotfiles: 'deny' }));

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
