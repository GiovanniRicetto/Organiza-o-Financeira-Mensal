import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

/**
 * Configura middlewares de segurança HTTP (CSP, HSTS, X-Frame-Options, etc.).
 */
export function securityHeaders() {
  return [
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'none'"],
          frameAncestors: ["'none'"],
          formAction: ["'self'"]
        }
      },
      referrerPolicy: { policy: 'no-referrer' },
      frameguard: { action: 'deny' },
      hsts: {
        maxAge: 63072000,
        includeSubDomains: true,
        preload: true
      }
    }),
    (req, res, next) => {
      res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      next();
    }
  ];
}

/**
 * Limitador global de requisições por IP (300 req/min).
 */
export function createGlobalLimiter() {
  return rateLimit({
    windowMs: 60 * 1000,
    limit: 300,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Limite de requisições excedido.' }
  });
}

/**
 * Limitador de tentativas de login (5 falhas a cada 15 min por IP).
 */
export function createLoginLimiter(customOptions = {}) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Muitas tentativas. Tente novamente em alguns minutos.' },
    ...customOptions
  });
}

/**
 * Verifica que requisições POST têm Origin compatível com Host (proteção CSRF).
 */
export function checkOrigin(req, res, next) {
  if (req.method === 'POST') {
    const origin = req.get('origin');
    const host = req.get('host');
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host) {
          return res.status(403).json({ error: 'Origem não autorizada.' });
        }
      } catch {
        return res.status(403).json({ error: 'Origem inválida.' });
      }
    }
  }
  return next();
}
