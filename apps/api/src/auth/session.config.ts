import { INestApplication, Logger } from '@nestjs/common';
import { RedisStore } from 'connect-redis';
import type { Application, RequestHandler } from 'express';
import session from 'express-session';
import passport from 'passport';
import { SessionRedis } from './session-redis';

export const SESSION_COOKIE_NAME = 'icare.sid';
export const SESSION_PREFIX = 'icare:sess:';

export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;

export function getSessionCookieOptions() {
  const isProduction = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax' as const,
    path: '/',
  };
}

export function configureSessionAndPassport(app: INestApplication): void {
  const isProduction = process.env.NODE_ENV === 'production';

  if (isProduction) {
    const expressApp = app.getHttpAdapter().getInstance() as Application;
    expressApp.set('trust proxy', 1);
  }

  const configuredSecret = process.env.SESSION_SECRET?.trim();
  if (isProduction && !configuredSecret) {
    throw new Error('SESSION_SECRET wajib diatur pada environment production.');
  }
  const secret = configuredSecret || 'icare-cookies-local-dev-secret-2026';

  const { client } = app.get(SessionRedis);
  // disableTouch: TTL Redis tidak digeser tiap request, sehingga berakhir
  // bersamaan dengan cookie browser (7 hari sejak login)
  const store = client
    ? new RedisStore({ client, prefix: SESSION_PREFIX, disableTouch: true })
    : undefined;

  app.use(
    handleStoreErrors(
      session({
        store,
        name: SESSION_COOKIE_NAME,
        secret,
        resave: false,
        saveUninitialized: false,
        cookie: {
          ...getSessionCookieOptions(),
          maxAge: SESSION_TTL_MS,
        },
      }),
    ),
  );

  app.use(passport.initialize());
  app.use(passport.session());
}

// Kegagalan penyimpanan sesi = 503, request tidak diteruskan ke controller
function handleStoreErrors(middleware: RequestHandler): RequestHandler {
  const logger = new Logger('Session');
  return (req, res, next) => {
    void middleware(req, res, (error?: unknown) => {
      if (!error) return next();
      logger.error(
        `Penyimpanan sesi gagal: ${error instanceof Error ? error.message : 'unknown'}`,
      );
      if (res.headersSent) return;
      res.status(503).json({
        statusCode: 503,
        message: 'Layanan sesi sedang tidak tersedia. Coba lagi sebentar.',
      });
    });
  };
}
