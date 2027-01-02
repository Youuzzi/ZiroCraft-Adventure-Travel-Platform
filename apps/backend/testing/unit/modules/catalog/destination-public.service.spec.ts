import { describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { DestinationPublicService } from '../../../../src/modules/catalog/destination-public.service.js';

function invoke<T>(service: DestinationPublicService, name: string, ...args: unknown[]): T {
  const method = Reflect.get(service, name) as (...values: unknown[]) => T;
  return method.apply(service, args);
}

describe('DestinationPublicService public input and projection boundaries', () => {
  const service = new DestinationPublicService({} as never, {} as never, {} as never);

  it('rejects invalid slugs and accepts canonical lowercase slug values', () => {
    expect(() => invoke(service, 'validateSlug', 'Rinjani')).toThrow(BadRequestException);
    expect(() => invoke(service, 'validateSlug', '../rinjani')).toThrow(BadRequestException);
    expect(() => invoke(service, 'validateSlug', 'a'.repeat(181))).toThrow(BadRequestException);
    expect(() => invoke(service, 'validateSlug', 'gunung-rinjani')).not.toThrow();
  });

  it('validates bounded pagination and uses stable defaults', () => {
    expect(invoke(service, 'integer', undefined, 20, 1, 100)).toBe(20);
    expect(invoke(service, 'integer', '100', 20, 1, 100)).toBe(100);
    expect(() => invoke(service, 'integer', '0', 20, 1, 100)).toThrow(BadRequestException);
    expect(() => invoke(service, 'integer', '101', 20, 1, 100)).toThrow(BadRequestException);
    expect(() => invoke(service, 'integer', '1.5', 20, 1, 100)).toThrow(BadRequestException);
  });

  it('uses immutable published revision destination snapshots rather than mutable draft associations', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([{ total: 0n }])
      .mockResolvedValueOnce([]);
    const repository = new DestinationPublicService(
      { $queryRaw: query } as never,
      {} as never,
      {} as never,
    );
    await repository.list({});
    const sql = String(query.mock.calls[0]?.[0]);
    expect(sql).toContain("content_snapshot->'destinations'");
    expect(sql).not.toContain('product_destinations');
  });

  it('calculates the minimum whole-Rupiah package tier price without floating-point arithmetic', () => {
    expect(invoke(service, 'minimumAmount', ['1750000.00', '400000', '1050000.00'])).toBe('400000');
    expect(invoke(service, 'minimumAmount', ['1750000.00', '1050000.00'])).toBe('1050000');
    expect(invoke(service, 'minimumAmount', ['invalid', null, 123, '400000.50'])).toBeNull();
    expect(invoke(service, 'minimumAmount', [])).toBeNull();
  });
});
