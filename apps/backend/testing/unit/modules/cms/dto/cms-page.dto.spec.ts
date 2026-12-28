import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateCmsPageDto } from '../../../../../src/modules/cms/dto/cms-page.dto.js';

describe('CreateCmsPageDto', () => {
  it('accepts the fixed FAQ template', async () => {
    const dto = plainToInstance(CreateCmsPageDto, {
      slug: 'faq',
      templateKey: 'FAQ',
      contentSnapshot: {
        schemaVersion: 1,
        templateVersion: 1,
        content: { title: 'Pertanyaan Umum', intro: 'Informasi perjalanan.' },
        mediaSlots: {},
      },
    });

    expect(await validate(dto)).toEqual([]);
  });

  it('continues to reject templates outside the fixed registry', async () => {
    const dto = plainToInstance(CreateCmsPageDto, {
      slug: 'custom',
      templateKey: 'CUSTOM',
      contentSnapshot: {},
    });

    expect((await validate(dto)).some((error) => error.property === 'templateKey')).toBe(true);
  });
});
