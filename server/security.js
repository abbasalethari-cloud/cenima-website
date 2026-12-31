import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { config } from './config.js';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function generateOpaqueToken(bytes = 24) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function signSessionToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      tv: user.token_version,
    },
    config.jwtSecret,
    { expiresIn: '2h', issuer: 'cinema-api' }
  );
}

export function setAuthCookies(res, token) {
  const csrfToken = generateOpaqueToken(16);
  res.cookie('cinema_session', token, {
    httpOnly: true,
    secure: config.isProd,
    sameSite: config.isProd ? 'none' : 'lax',
    maxAge: 2 * 60 * 60 * 1000,
    path: '/',
  });
  res.cookie('cinema_csrf', csrfToken, {
    httpOnly: false,
    secure: config.isProd,
    sameSite: config.isProd ? 'none' : 'lax',
    maxAge: 2 * 60 * 60 * 1000,
    path: '/',
  });
  return csrfToken;
}

export function clearAuthCookies(res) {
  res.clearCookie('cinema_session', { path: '/' });
  res.clearCookie('cinema_csrf', { path: '/' });
}

export function verifyCsrf(req, res, next) {
  const method = req.method.toUpperCase();
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return next();
  // If using Bearer header without cookie, CSRF does not apply
  if (!req.cookies?.cinema_session) return next();
  const cookieCsrf = req.cookies?.cinema_csrf;
  const headerCsrf = req.get('x-csrf-token');
  if (!cookieCsrf || !headerCsrf || cookieCsrf !== headerCsrf) {
    return res.status(403).json({ error: 'Invalid or missing CSRF token' });
  }
  next();
}

export function createAuthMiddleware(db) {
  function extractUser(req) {
    const bearer = req.get('authorization');
    let token = null;
    if (bearer && bearer.startsWith('Bearer ')) {
      token = bearer.slice(7).trim();
    } else if (req.cookies?.cinema_session) {
      token = req.cookies.cinema_session;
    }
    if (!token) return null;

    try {
      const payload = jwt.verify(token, config.jwtSecret, { issuer: 'cinema-api' });
      const user = db
        .prepare('SELECT id, email, name, role, token_version FROM users WHERE id = ?')
        .get(payload.sub);
      if (!user || user.token_version !== payload.tv) return null;
      return user;
    } catch {
      return null;
    }
  }

  function optionalAuth(req, _res, next) {
    req.user = extractUser(req);
    next();
  }

  function requireAuth(req, res, next) {
    const user = extractUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    req.user = user;
    next();
  }

  function requireAdmin(req, res, next) {
    const user = extractUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (user.role !== 'admin' && user.role !== 'owner') {
      return res.status(403).json({ error: 'Admin privileges required' });
    }
    req.user = user;
    next();
  }

  function requireOwner(req, res, next) {
    const user = extractUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (user.role !== 'owner') {
      return res.status(403).json({ error: 'Owner privileges required' });
    }
    req.user = user;
    next();
  }

  return { optionalAuth, requireAuth, requireAdmin, requireOwner };
}

export function signWebhookPayload(rawBody) {
  return crypto
    .createHmac('sha256', config.webhookSecret)
    .update(rawBody)
    .digest('hex');
}

export function verifyWebhookSignature(rawBody, signatureHeader) {
  if (!signatureHeader || typeof signatureHeader !== 'string') return false;
  const expected = signWebhookPayload(rawBody);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(signatureHeader.replace(/^sha256=/, ''), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

export const promoLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many promo code checks. Please wait a few minutes.' },
});

export const bookingLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many booking requests. Please slow down.' },
});
