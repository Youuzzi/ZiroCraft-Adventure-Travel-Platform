import { describe, expect, it } from 'vitest';
import { CmsTemplateRegistry } from '../../../../src/modules/cms/cms-template.registry.js';

const envelope = (content: Record<string, unknown>) => ({
  schemaVersion: 1,
  templateVersion: 1,
  content,
  mediaSlots: {},
});

describe('CmsTemplateRegistry', () => {
  const registry = new CmsTemplateRegistry();

  it('validates the fixed HOME template schema', () => {
    const snapshot = envelope({
      hero: { title: 'Jelajahi Indonesia', subtitle: 'Petualangan bersama NUN ADVENTURE.' },
      highlights: [{ title: 'Pemandu berpengalaman', description: 'Tim menemani perjalanan.' }],
    });
    expect(registry.validate('HOME', snapshot)).toEqual(snapshot);
  });

  it('validates the fixed ABOUT template schema', () => {
    const snapshot = envelope({
      hero: { title: 'Tentang NUN ADVENTURE' },
      story: { heading: 'Cerita Kami', body: 'Kami mengajak Anda menjelajah.' },
    });
    expect(registry.validate('ABOUT', snapshot)).toEqual(snapshot);
  });

  it('validates CONTACT without duplicating official channels owned by SiteConfiguration', () => {
    const snapshot = envelope({ title: 'Hubungi Kami', intro: 'Tim kami siap membantu.' });
    expect(registry.validate('CONTACT', snapshot)).toEqual(snapshot);
    expect(() =>
      registry.validate(
        'CONTACT',
        envelope({
          title: 'Hubungi Kami',
          whatsappNumber: '+6281234567890',
        }),
      ),
    ).toThrow('CMS_PAGE_CONTENT_FIELD_INVALID');
  });

  it('validates FAQ page metadata without duplicating FAQ entries', () => {
    const snapshot = envelope({
      title: 'Pertanyaan Umum',
      intro: 'Informasi sebelum merencanakan perjalanan.',
    });
    expect(registry.validate('FAQ', snapshot)).toEqual(snapshot);
    expect(() =>
      registry.validate(
        'FAQ',
        envelope({
          title: 'Pertanyaan Umum',
          faqs: [{ question: 'DP?', answer: '50%' }],
        }),
      ),
    ).toThrow('CMS_PAGE_CONTENT_FIELD_INVALID');
  });

  it('validates ordered fixed POLICY sections', () => {
    const snapshot = envelope({
      title: 'Kebijakan Privasi',
      sections: [
        { heading: 'Data yang Dikumpulkan', body: 'Informasi digunakan untuk operasional.' },
      ],
    });
    expect(registry.validate('POLICY', snapshot)).toEqual(snapshot);
  });

  it('validates optional policy publication date metadata', () => {
    const snapshot = envelope({
      title: 'Kebijakan Refund',
      lastUpdated: '[Tanggal publikasi]',
      sections: [{ heading: 'Ketentuan Umum', body: 'Ketentuan refund.' }],
    });
    expect(registry.validate('POLICY', snapshot)).toEqual(snapshot);
    expect(() =>
      registry.validate(
        'POLICY',
        envelope({
          title: 'Kebijakan Refund',
          lastUpdated: '<script>alert(1)</script>',
          sections: [{ heading: 'Ketentuan Umum', body: 'Ketentuan refund.' }],
        }),
      ),
    ).toThrow('CMS_PAGE_LAST_UPDATED_INVALID');
  });

  it('validates TEAM_DIRECTORY while keeping profile cards outside the page snapshot', () => {
    const snapshot = envelope({
      title: 'Tim NUN ADVENTURE',
      intro: 'Kenali tim kami.',
      teamSummary: { totalMembers: 8, totalTrips: 42, averageRating: 4.8 },
    });
    expect(registry.validate('TEAM_DIRECTORY', snapshot)).toEqual(snapshot);
  });

  it('rejects unknown templates and unknown fields', () => {
    expect(() => registry.validate('CUSTOM', envelope({ title: 'x' }))).toThrow(
      'CMS_TEMPLATE_UNSUPPORTED',
    );
    expect(() =>
      registry.validate('HOME', envelope({ hero: { title: 'Home' }, arbitraryBlock: {} })),
    ).toThrow('CMS_PAGE_CONTENT_FIELD_INVALID');
  });

  it('rejects malformed nested content, executable markup, and invalid list bounds', () => {
    expect(() =>
      registry.validate(
        'ABOUT',
        envelope({
          hero: { title: '<script>x</script>' },
          story: { heading: 'Cerita', body: 'Isi' },
        }),
      ),
    ).toThrow('CMS_PAGE_ABOUT_HERO_INVALID');
    expect(() => registry.validate('POLICY', envelope({ title: 'Policy', sections: [] }))).toThrow(
      'CMS_PAGE_POLICY_SECTIONS_INVALID',
    );
    expect(() =>
      registry.validate(
        'HOME',
        envelope({
          hero: { title: 'Home' },
          highlights: [{ title: 'x', description: '<b>unsafe</b>' }],
        }),
      ),
    ).toThrow('CMS_PAGE_HIGHLIGHT_INVALID');
  });

  it('accepts only fixed page media slots and role mappings', () => {
    const snapshot = {
      ...envelope({ hero: { title: 'Home' } }),
      mediaSlots: { heroImage: 'HERO', gallery: 'GALLERY_IMAGE' },
    };
    expect(registry.validate('HOME', snapshot)).toEqual(snapshot);
    expect(() =>
      registry.validate('HOME', { ...snapshot, mediaSlots: { arbitrary: 'HERO' } }),
    ).toThrow('CMS_PAGE_MEDIA_SLOT_INVALID');
    expect(() =>
      registry.validate('HOME', { ...snapshot, mediaSlots: { heroImage: 'PORTRAIT' } }),
    ).toThrow('CMS_PAGE_MEDIA_SLOT_INVALID');
    expect(() =>
      registry.validate('TEAM_DIRECTORY', {
        ...envelope({ title: 'Tim NUN' }),
        mediaSlots: { heroImage: 'HERO' },
      }),
    ).toThrow('CMS_PAGE_MEDIA_SLOT_UNSUPPORTED');
  });

  it('rejects invalid SEO paths', () => {
    expect(() =>
      registry.validate('ABOUT', {
        ...envelope({ hero: { title: 'About' }, story: { heading: 'Story', body: 'Body' } }),
        seo: { canonicalPath: 'https://example.com' },
      }),
    ).toThrow('CMS_PAGE_SEO_INVALID');
  });
});
