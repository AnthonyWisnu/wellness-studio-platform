import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import helmet from 'helmet';
import express, { NextFunction, Request, Response } from 'express';
import { Db } from './shared/db';
import { csrf } from './shared/csrf';
import { correlationIdMiddleware } from './shared/middleware/correlation-id.middleware';
import { GlobalExceptionFilter } from './shared/filters/global-exception.filter';
import { appLogger } from './shared/logging/app-logger';
import type { AppConfig } from './config/app-config';
import type { AuthRequest } from './shared/security';

/** Memasang seluruh middleware keamanan, sesi, CSRF, validasi, dan filter error global pada aplikasi NestJS. */
export function configureApp(app: INestApplication, config: AppConfig): void {
  app.enableShutdownHooks();

  const expressApp = app.getHttpAdapter().getInstance();
  expressApp.disable('x-powered-by');
  if (config.trustProxy !== false) {
    expressApp.set('trust proxy', config.trustProxy);
  }

  // Batas ukuran payload JSON dan urlencoded (upload media tetap lewat multer 5 MB).
  app.use(express.json({ limit: '256kb' }));
  app.use(express.urlencoded({ extended: false, limit: '256kb' }));

  const db = app.get(Db);
  const PgStore = connectPgSimple(session);
  app.use(correlationIdMiddleware);
  app.use(
    helmet({
      contentSecurityPolicy: config.enableSwagger
        ? false
        : {
            directives: {
              defaultSrc: ["'none'"],
              frameAncestors: ["'none'"],
            },
          },
      hsts: config.isHardenedEnv ? { maxAge: 31536000, includeSubDomains: true } : false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      frameguard: { action: 'deny' },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/v1/') && !req.path.startsWith('/api/v1/public/')) {
      res.setHeader('Cache-Control', 'private, no-store');
    }
    next();
  });

  app.use(
    session({
      name: 'wellness.sid',
      secret: config.sessionSecret,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      store: new PgStore({
        pool: db.pool,
        tableName: 'session',
        createTableIfMissing: false,
        pruneSessionInterval: config.nodeEnv === 'test' ? false : 60 * 15,
      }),
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.isHardenedEnv,
        maxAge: 1000 * 60 * 60 * 12,
      },
    }),
  );

  app.use((req: AuthRequest, res: Response, next: NextFunction) => {
    if (req.method === 'POST' && req.path === '/api/v1/webhooks/midtrans') {
      next();
      return;
    }
    csrf.csrfSynchronisedProtection(req, res, (error?: unknown) => {
      if (error) {
        const correlationId = req.correlationId ?? '';
        appLogger.warn('CsrfMiddleware', 'Token CSRF tidak valid', {
          correlationId,
          method: req.method,
          path: req.path,
        });
        res.status(403).json({
          statusCode: 403,
          errorCode: 'CSRF_INVALID',
          message: 'Token CSRF tidak valid',
          correlationId,
        });
        return;
      }
      next();
    });
  });

  app.enableCors({ origin: config.frontendOrigins, credentials: true });
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new GlobalExceptionFilter());

  if (config.enableSwagger) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Wellness API')
      .setDescription(
        'Satu studio. Ambil token dari GET /api/v1/auth/csrf, kirim x-csrf-token untuk POST/PUT/PATCH/DELETE, dan simpan cookie sesi.',
      )
      .setVersion('0.1.0')
      .addCookieAuth('wellness.sid')
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, swaggerConfig));
  }
}
