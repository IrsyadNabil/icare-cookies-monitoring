import type { INestApplication } from '@nestjs/common';
import type { Application } from 'express';
import session from 'express-session';
import passport from 'passport';

export const SESSION_COOKIE_NAME = 'icare.sid';

const ONE_WEEK_MS = 1000 * 60 * 60 * 24 * 7;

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
    throw new Error(
      'SESSION_SECRET wajib diatur pada environment production.',
    );
  }
  const secret = configuredSecret || 'icare-cookies-local-dev-secret-2026';

  app.use(
    session({
      name: SESSION_COOKIE_NAME,
      secret,
      resave: false,
      saveUninitialized: false,
      cookie: {
        ...getSessionCookieOptions(),
        maxAge: ONE_WEEK_MS,
      },
    }),
  );

  app.use(passport.initialize());
  app.use(passport.session());
}
