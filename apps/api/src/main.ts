import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import 'dotenv/config';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module.js';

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
    const method = request.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      next();
      return;
    }

    const suppliedOrigin = request.headers.origin;
    let requestOrigin: string | undefined;

    if (typeof suppliedOrigin === 'string') {
      requestOrigin = suppliedOrigin;
    } else {
      const referer = request.headers.referer;
      if (typeof referer === 'string') {
        try {
          requestOrigin = new URL(referer).origin;
        } catch {
          requestOrigin = undefined;
        }
      }
    }

    if (!requestOrigin || !origins.includes(requestOrigin)) {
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
