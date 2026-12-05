import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import 'dotenv/config';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { isAllowedMutationOrigin } from './security/origin-policy.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });

  app.use((request: Request & { requestId?: string }, response: Response, next: NextFunction) => {
    const requestId = randomUUID();
    request.requestId = requestId;
    response.setHeader('X-Request-Id', requestId);
    next();
  });

  app.use(helmet());

  const trustProxy = process.env.TRUST_PROXY?.trim();
  if (trustProxy && trustProxy !== '0' && trustProxy !== 'false') {
    app.getHttpAdapter().getInstance().set(
      'trust proxy',
      /^\\d+$/.test(trustProxy)
        ? Number(trustProxy)
        : trustProxy.split(',').map((entry) => entry.trim()).filter(Boolean),
    );
  }

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const origins = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (process.env.NODE_ENV === 'production' && origins.length === 0) {
    throw new Error('CORS_ORIGINS must be configured in production');
  }

  if (origins.length > 0) {
    app.enableCors({
      origin: origins,
      credentials: true,
    });
  }

  app.use((request: Request & { requestId?: string }, response: Response, next: NextFunction) => {
    if (!isAllowedMutationOrigin(
      request.method,
      request.headers.origin,
      request.headers.referer,
      origins,
    )) {
      response.status(403).json({
        statusCode: 403,
        code: 'ORIGIN_NOT_ALLOWED',
        requestId: request.requestId,
      });
      return;
    }
    next();
  });

  app.enableShutdownHooks();
  const port = Number(process.env.PORT ?? 8080);
  const host = process.env.HOST ?? '0.0.0.0';

  await app.listen(port, host);
}

void bootstrap();
