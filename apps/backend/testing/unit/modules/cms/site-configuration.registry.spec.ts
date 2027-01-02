import { describe, expect, it } from 'vitest';
import { SiteConfigurationRegistry } from '../../../../src/modules/cms/site-configuration.registry.js';

function snapshot() {
  return {
    schemaVersion: 1,
    header: { brandName: 'NUN ADVENTURE' },
    footer: {
      brandName: 'NUN ADVENTURE',
      description: 'Petualangan aman dan berkesan.',
      physicalAddress: null,
      policyLinks: {
        privacy: { label: 'Privasi', pageSlug: 'privacy' },
        terms: { label: 'Syarat dan Ketentuan', pageSlug: 'terms' },
        refund: { label: 'Kebijakan Refund', pageSlug: 'refund' },
      },
    },
    headerCta: { label: 'Hubungi Kami', targetType: 'PAGE', target: 'contact' },
    headerNavigation: [
      { label: 'Beranda', targetType: 'PAGE', target: 'home' },
      { label: 'Paket Trip', targetType: 'SYSTEM_ROUTE', target: 'TRIP_CATALOG' },
    ],
    footerNavigation: [
      { label: 'Instagram', targetType: 'URL', target: 'https://instagram.com/nunadventure' },
    ],
    faqs: [
      { question: 'Berapa DP?', answer: 'DP tepat 50% atau FULL 100%.', category: 'Pembayaran' },
    ],
    seo: { title: 'NUN ADVENTURE', description: null, canonicalPath: '/', robots: 'index,follow' },
    contact: { whatsappNumber: '+6281234567890', email: 'hello@nunadventure.com' },
    social: { instagramUrl: 'https://www.instagram.com/nunadventure', tiktokUrl: null },
  };
}

describe('SiteConfigurationRegistry', () => {
  const registry = new SiteConfigurationRegistry();

  it('accepts a valid fixed schemaVersion 1 snapshot', () => {
    expect(registry.validate(snapshot()).schemaVersion).toBe(1);
  });

  it('rejects unknown fields at the root and nested levels', () => {
    expect(() => registry.validate({ ...snapshot(), injected: true })).toThrow(
      'CMS_SITE_CONFIGURATION_FIELD_INVALID',
    );
    const value = snapshot();
    Reflect.set(value.header, 'extra', 'not allowed');
    expect(() => registry.validate(value)).toThrow('CMS_SITE_CONFIGURATION_HEADER_INVALID');
  });

  it('rejects unsupported schema versions and system routes', () => {
    expect(() => registry.validate({ ...snapshot(), schemaVersion: 2 })).toThrow(
      'CMS_SITE_CONFIGURATION_SCHEMA_VERSION_INVALID',
    );
    const value = snapshot();
    value.headerNavigation[1]!.target = 'ADMIN_DATABASE';
    expect(() => registry.validate(value)).toThrow(
      'CMS_SITE_CONFIGURATION_HEADER_NAVIGATION_INVALID',
    );
  });

  it('rejects unsafe navigation URLs and invalid CTA target types', () => {
    const unsafe = snapshot();
    unsafe.footerNavigation[0]!.target = 'javascript:alert(1)';
    expect(() => registry.validate(unsafe)).toThrow(
      'CMS_SITE_CONFIGURATION_FOOTER_NAVIGATION_INVALID',
    );
    const cta = snapshot();
    cta.headerCta = {
      label: 'Checkout',
      targetType: 'URL' as never,
      target: 'https://example.com',
    };
    expect(() => registry.validate(cta)).not.toThrow();
  });

  it('rejects invalid contact and non-official social hosts', () => {
    const value = snapshot();
    value.contact.whatsappNumber = '081234567890';
    expect(() => registry.validate(value)).toThrow('CMS_SITE_CONFIGURATION_WHATSAPP_INVALID');
    const social = snapshot();
    social.social.instagramUrl = 'https://instagram.example.com/nunadventure';
    expect(() => registry.validate(social)).toThrow('CMS_SITE_CONFIGURATION_INSTAGRAM_INVALID');
  });

  it('rejects markup and malformed policy page slugs', () => {
    const markup = snapshot();
    markup.footer.description = '<script>alert(1)</script>';
    expect(() => registry.validate(markup)).toThrow(
      'CMS_SITE_CONFIGURATION_FOOTER_DESCRIPTION_INVALID',
    );
    const slug = snapshot();
    slug.footer.policyLinks.privacy.pageSlug = '../privacy';
    expect(() => registry.validate(slug)).toThrow('CMS_SITE_CONFIGURATION_POLICY_LINK_INVALID');
  });
});
