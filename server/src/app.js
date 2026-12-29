import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { getConfig } from './config.js';
import { attachUserIfPresent } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRoutes from './modules/auth/routes.js';
import orgRoutes from './modules/organizations/routes.js';
import needsRoutes from './modules/needs/routes.js';
import donationsRoutes from './modules/donations/routes.js';
import pickupsRoutes from './modules/pickups/routes.js';
import adminRoutes from './modules/admin/routes.js';

export function createApp() {
  const cfg = getConfig();
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-site' },
    })
  );

  // In production Vercel rewrites /api/* to Render so requests are same-origin.
  // In local dev allow CLIENT_ORIGIN with credentials.
  if (!cfg.isProd) {
    app.use(
      cors({
        origin: cfg.clientOrigin,
        credentials: true,
      })
    );
  }

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(attachUserIfPresent);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'rewear-connect-api', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/organizations', orgRoutes);
  app.use('/api/needs', needsRoutes);
  app.use('/api/donations', donationsRoutes);
  app.use('/api/pickups', pickupsRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
