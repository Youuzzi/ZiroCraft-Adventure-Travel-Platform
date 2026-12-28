import './env.js';
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { RuntimeMaintenanceService } from './modules/system-backup/runtime-maintenance.service.js';
import { ApiExceptionFilter } from './common/api-exception.filter.js';
import { createOriginPolicyMiddleware, parseCorsOrigins } from './security/origin-policy.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    rawBody: true,
  });

  app.use((request: Request & { requestId?: string }, response: Response, next: NextFunction) => {
    const requestId = randomUUID();
    request.requestId = requestId;
    response.setHeader('X-Request-Id', requestId);
    next();
  });

  const maintenance = app.get(RuntimeMaintenanceService);
  app.use((request: Request, response: Response, next: NextFunction) => {
    maintenance.handleRequest(request, response, next);
  });

  app.use(helmet());
  app.useGlobalFilters(new ApiExceptionFilter());

  const trustProxy = process.env.TRUST_PROXY?.trim();
  if (trustProxy && trustProxy !== '0' && trustProxy !== 'false') {
    app
      .getHttpAdapter()
      .getInstance()
      .set(
        'trust proxy',
        /^\d+$/.test(trustProxy)
          ? Number(trustProxy)
          : trustProxy
              .split(',')
              .map((entry) => entry.trim())
              .filter(Boolean),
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

  const origins = parseCorsOrigins(process.env.CORS_ORIGINS);

  if (process.env.NODE_ENV === 'production' && origins.length === 0) {
    throw new Error('CORS_ORIGINS must be configured in production');
  }

  if (origins.length > 0) {
    app.enableCors({
      origin: origins,
      credentials: true,
    });
  }

  app.use(createOriginPolicyMiddleware(origins));

  app.enableShutdownHooks();
  const port = Number(process.env.PORT ?? 8080);
  const host = process.env.HOST ?? '0.0.0.0';

  await app.listen(port, host);
}

void bootstrap();
