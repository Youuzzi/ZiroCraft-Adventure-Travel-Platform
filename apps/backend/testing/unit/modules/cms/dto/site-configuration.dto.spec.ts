import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SiteConfigurationMediaAssociationDto } from '../../../../../src/modules/cms/dto/site-configuration.dto.js';

describe('SiteConfigurationMediaAssociationDto', () => {
  it('accepts one shared BRAND_LOGO association with required alt text', async () => {
    const dto = plainToInstance(SiteConfigurationMediaAssociationDto, {
      mediaAssetId: '00000000-0000-4000-8000-000000000001',
      usageRole: 'BRAND_LOGO',
      altText: 'Logo NUN ADVENTURE',
    });
    expect(await validate(dto)).toEqual([]);
  });

  it('rejects other media roles and missing alt text', async () => {
    const invalidRole = plainToInstance(SiteConfigurationMediaAssociationDto, {
      mediaAssetId: '00000000-0000-4000-8000-000000000001',
      usageRole: 'HERO',
      altText: 'Logo',
    });
    const missingAlt = plainToInstance(SiteConfigurationMediaAssociationDto, {
      mediaAssetId: '00000000-0000-4000-8000-000000000001',
      usageRole: 'BRAND_LOGO',
    });
    expect((await validate(invalidRole)).some((error) => error.property === 'usageRole')).toBe(
      true,
    );
    expect((await validate(missingAlt)).some((error) => error.property === 'altText')).toBe(true);
  });
});
