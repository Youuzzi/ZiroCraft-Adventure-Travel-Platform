import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ApiExceptionFilter } from '../../../src/common/api-exception.filter.js';

function setup(requestId = 'request-123') {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const request = { requestId };
  const response = { status };
  const host = {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;
  return { filter: new ApiExceptionFilter(), host, status, json };
}

describe('ApiExceptionFilter', () => {
  it('maps validation exceptions to the standard envelope and request ID', () => {
    const { filter, host, status, json } = setup();
    filter.catch(
      new BadRequestException({ message: ['name must be a string'], error: 'Bad Request' }),
      host,
    );
    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      error: {
        code: 'VALIDATION_FAILED',
        message: 'Request tidak valid.',
        details: ['name must be a string'],
        requestId: 'request-123',
      },
    });
  });

  it('preserves safe domain error codes and messages', () => {
    const { filter, host, json } = setup();
    filter.catch(
      new BadRequestException({
        code: 'CATALOG_SLUG_CONFLICT',
        message: 'Slug sudah digunakan.',
        details: ['destination slug'],
      }),
      host,
    );
    expect(json).toHaveBeenCalledWith({
      error: {
        code: 'CATALOG_SLUG_CONFLICT',
        message: 'Slug sudah digunakan.',
        details: ['destination slug'],
        requestId: 'request-123',
      },
    });
  });

  it('does not expose internal exception messages or details', () => {
    const { filter, host, status, json } = setup();
    filter.catch(new InternalServerErrorException('database password leaked'), host);
    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Terjadi kesalahan internal.',
        details: [],
        requestId: 'request-123',
      },
    });
  });

  it('uses safe defaults for unknown errors', () => {
    const { filter, host, json } = setup();
    filter.catch(new Error('sensitive implementation detail'), host);
    expect(json).toHaveBeenCalledWith({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Terjadi kesalahan internal.',
        details: [],
        requestId: 'request-123',
      },
    });
  });
});
