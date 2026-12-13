import { describe, expect, it } from 'vitest';
import { CmsTemplateRegistry } from './cms-template.registry.js';

const valid = {
  schemaVersion: 1,
  templateVersion: 1,
  content: {
    title: 'Tim NUN ADVENTURE',
    intro: 'Kenali tim yang menemani perjalanan Anda.',
    teamSummary: { totalMembers: 8, totalTrips: 42, averageRating: 4.8 },
  },
  mediaSlots: {},
  seo: { title: 'Our Team', canonicalPath: '/our-team', robots: 'index,follow' },
};

describe('CmsTemplateRegistry', () => {
  const registry = new CmsTemplateRegistry();

  it('validates the fixed TEAM_DIRECTORY snapshot envelope', () => {
    expect(registry.validate('TEAM_DIRECTORY', valid)).toEqual(valid);
  });

  it('rejects unknown templates and unsupported runtime templates', () => {
    expect(() => registry.validate('CUSTOM', valid)).toThrow('CMS_TEMPLATE_UNSUPPORTED');
    expect(() => registry.validate('HOME', valid)).toThrow('CMS_TEMPLATE_RUNTIME_NOT_IMPLEMENTED');
  });

  it('rejects arbitrary content fields and executable markup', () => {
    expect(() => registry.validate('TEAM_DIRECTORY', {
      ...valid, content: { ...valid.content, script: 'x' },
    })).toThrow('CMS_PAGE_CONTENT_FIELD_INVALID');
    expect(() => registry.validate('TEAM_DIRECTORY', {
      ...valid, content: { ...valid.content, title: '<script>alert(1)</script>' },
    })).toThrow('CMS_PAGE_TITLE_INVALID');
  });

  it('rejects invalid editorial statistics and arbitrary profile references', () => {
    expect(() => registry.validate('TEAM_DIRECTORY', {
      ...valid, content: { ...valid.content, teamSummary: { totalMembers: -1 } },
    })).toThrow('CMS_PAGE_TEAM_SUMMARY_INVALID');
    expect(() => registry.validate('TEAM_DIRECTORY', {
      ...valid, content: { ...valid.content, profileIds: ['id'] },
    })).toThrow('CMS_PAGE_CONTENT_FIELD_INVALID');
  });

  it('rejects media slots not declared by the fixed template', () => {
    expect(() => registry.validate('TEAM_DIRECTORY', {
      ...valid, mediaSlots: { hero: 'HERO' },
    })).toThrow('CMS_PAGE_MEDIA_SLOT_UNSUPPORTED');
  });

  it('rejects external and malformed canonical paths', () => {
    expect(() => registry.validate('TEAM_DIRECTORY', {
      ...valid, seo: { canonicalPath: 'https://example.com' },
    })).toThrow('CMS_PAGE_SEO_INVALID');
  });
});
