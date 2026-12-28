import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateDestinationDto } from '../../../../../src/modules/catalog/dto/catalog-source.dto.js';
describe('Destination DTO', () => {
  it('accepts destination content fields without participant or permit policy', () => {
    const dto = plainToInstance(CreateDestinationDto, {
      slug: 'rinjani',
      name: 'Rinjani',
      description: 'Gunung di Lombok',
      region: 'Lombok',
    });
    expect(validateSync(dto)).toEqual([]);
  });
});
