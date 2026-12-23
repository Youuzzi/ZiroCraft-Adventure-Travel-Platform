import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateDestinationDto, UpdateDestinationDto } from './catalog-source.dto.js';

describe('Destination registered-address policy DTO', () => {
  it('allows the UNVERIFIED default and the two explicit policy values', () => {
    const base = { slug: 'rinjani', name: 'Rinjani' };
    expect(validateSync(plainToInstance(CreateDestinationDto, base))).toEqual([]);
    for (const registeredAddressPolicy of ['UNVERIFIED', 'REQUIRED', 'NOT_REQUIRED']) {
      expect(validateSync(plainToInstance(CreateDestinationDto, { ...base, registeredAddressPolicy }))).toEqual([]);
    }
  });

  it('rejects policy values outside the allowlist', () => {
    const dto = plainToInstance(CreateDestinationDto, {
      slug: 'rinjani', name: 'Rinjani', registeredAddressPolicy: 'OPTIONAL',
    });
    expect(validateSync(dto).some(error => error.property === 'registeredAddressPolicy')).toBe(true);
  });

  it('validates the same allowlist on destination updates', () => {
    const dto = plainToInstance(UpdateDestinationDto, {
      expectedUpdatedAt: '2026-12-24T10:00:00.000Z', registeredAddressPolicy: 'REQUIRED',
    });
    expect(validateSync(dto)).toEqual([]);
  });
});
