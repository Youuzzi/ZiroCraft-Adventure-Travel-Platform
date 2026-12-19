import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';

type ErrorEnvelope = {
  error: {
    code: string;
    message: string;
    details: string[];
    requestId: string;
  };
};

const STATUS_CODES = new Map<number, string>([
  [HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED'],
  [HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED'],
  [HttpStatus.FORBIDDEN, 'FORBIDDEN'],
  [HttpStatus.NOT_FOUND, 'RESOURCE_NOT_FOUND'],
  [HttpStatus.CONFLICT, 'STATE_CONFLICT'],
  [HttpStatus.PAYLOAD_TOO_LARGE, 'PAYLOAD_TOO_LARGE'],
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE, 'UNSUPPORTED_MEDIA_TYPE'],
  [HttpStatus.UNPROCESSABLE_ENTITY, 'BUSINESS_RULE_VIOLATION'],
  [HttpStatus.TOO_MANY_REQUESTS, 'RATE_LIMITED'],
]);

const SAFE_MESSAGES = new Map<number, string>([
  [HttpStatus.BAD_REQUEST, 'Request tidak valid.'],
  [HttpStatus.UNAUTHORIZED, 'Autentikasi diperlukan.'],
  [HttpStatus.FORBIDDEN, 'Akses tidak diizinkan.'],
  [HttpStatus.NOT_FOUND, 'Resource tidak ditemukan.'],
  [HttpStatus.CONFLICT, 'Permintaan bertentangan dengan kondisi resource saat ini.'],
  [HttpStatus.PAYLOAD_TOO_LARGE, 'Ukuran request terlalu besar.'],
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE, 'Tipe konten tidak didukung.'],
  [HttpStatus.UNPROCESSABLE_ENTITY, 'Permintaan melanggar aturan bisnis.'],
  [HttpStatus.TOO_MANY_REQUESTS, 'Batas permintaan tercapai.'],
]);

function safeDetails(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .map(item => item.slice(0, 240))
    .slice(0, 30);
}

@Catch()
@Injectable()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request & { requestId?: string }>();
    const response = http.getResponse<Response>();
    const isHttpException = exception instanceof HttpException;
    const status = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;
    const raw = isHttpException ? exception.getResponse() : undefined;
    const body = typeof raw === 'object' && raw !== null
      ? raw as Record<string, unknown>
      : {};
    const explicitCode = typeof body.code === 'string' && /^[A-Z][A-Z0-9_]{1,95}$/.test(body.code)
      ? body.code
      : undefined;
    const code = status >= 500
      ? 'INTERNAL_ERROR'
      : explicitCode ?? STATUS_CODES.get(status) ?? 'HTTP_ERROR';
    const explicitMessage = typeof body.message === 'string'
      ? body.message
      : typeof raw === 'string'
        ? raw
        : undefined;
    const message = status >= 500
      ? 'Terjadi kesalahan internal.'
      : explicitMessage && explicitCode
        ? explicitMessage
        : SAFE_MESSAGES.get(status) ?? 'Permintaan tidak dapat diproses.';
    const details = status >= 500
      ? []
      : safeDetails(body.details ?? (Array.isArray(body.message) ? body.message : undefined));

    const envelope: ErrorEnvelope = {
      error: {
        code,
        message: message.slice(0, 500),
        details,
        requestId: request.requestId ?? 'unknown',
      },
    };
    response.status(status).json(envelope);
  }
}
