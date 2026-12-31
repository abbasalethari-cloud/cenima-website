import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { createAuthMiddleware, verifyCsrf } from './security.js';
import { createPublicRouter } from './routes/public.js';
import { createBookingsRouter } from './routes/bookings.js';
import { createAdminRouter } from './routes/admin.js';

export function createApp(db) {
  const app = express();
  const auth = createAuthMiddleware(db);

  app.disable('x-powered-by');
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:', 'http:'],
          frameAncestors: ["'none'"],
        },
      },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    })
  );

  app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  function isAllowedOrigin(origin) {
    if (!origin) return true;
    if (config.allowedOrigins.includes(origin)) return true;
    try {
      const { hostname } = new URL(origin);
      return (
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        /^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
        /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
        /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(hostname)
      );
    } catch {
      return false;
    }
  }

  app.use(
    cors({
      origin(origin, callback) {
        if (isAllowedOrigin(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(cookieParser());

  // Webhooks require raw body for HMAC / Stripe signature verification
  app.use('/api/webhooks/stripe', express.raw({ type: 'application/json', limit: '256kb' }));
  app.use('/api/webhooks/payment', express.text({ type: 'application/json', limit: '256kb' }));
  app.use(express.json({ limit: '512kb' }));

  app.use((req, res, next) => {
    if (req.path === '/api/webhooks/payment' || req.path === '/api/webhooks/stripe') return next();
    return verifyCsrf(req, res, next);
  });

  app.use('/uploads', express.static(config.uploadsDir));
  app.use('/api', createPublicRouter(db, auth));
  app.use('/api', createBookingsRouter(db, auth));
  app.use('/api/admin', createAdminRouter(db, auth));

  app.use((err, _req, res, _next) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Uploaded file is too large (max 5 MB)' });
    }
    const status = err.status || 500;
    const message = status >= 500 ? 'Internal server error' : err.message;
    if (status >= 500) {
      console.error('[ServerError]', err.message);
    }
    res.status(status).json({ error: message });
  });

  return app;
}
