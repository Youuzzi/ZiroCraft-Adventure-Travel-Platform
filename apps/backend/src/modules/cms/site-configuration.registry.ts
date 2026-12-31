export type SiteNavigationTargetType = 'PAGE' | 'URL' | 'SYSTEM_ROUTE';

export type SiteConfigurationSnapshotV1 = {
  schemaVersion: 1;
  header: { brandName: string };
  footer: {
    brandName: string;
    description: string;
    physicalAddress: string | null;
    policyLinks: {
      privacy: { label: string; pageSlug: string };
      terms: { label: string; pageSlug: string };
      refund: { label: string; pageSlug: string };
    };
  };
  headerCta: null | { label: string; targetType: 'PAGE' | 'URL'; target: string };
  headerNavigation: Array<{ label: string; targetType: SiteNavigationTargetType; target: string }>;
  footerNavigation: Array<{ label: string; targetType: SiteNavigationTargetType; target: string }>;
  faqs: Array<{ question: string; answer: string; category: string | null }>;
  seo: {
    title: string;
    description: string | null;
    canonicalPath: string | null;
    robots: 'index,follow' | 'noindex,follow' | 'noindex,nofollow';
  };
  contact: { whatsappNumber: string | null; email: string | null };
  social: { instagramUrl: string | null; tiktokUrl: string | null };
};

type DataRecord = Record<string, unknown>;

export class SiteConfigurationRegistry {
  validate(value: unknown): SiteConfigurationSnapshotV1 {
    if (!this.isRecord(value)) throw new Error('CMS_SITE_CONFIGURATION_SNAPSHOT_INVALID');
    this.onlyKeys(value, [
      'schemaVersion',
      'header',
      'footer',
      'headerCta',
      'headerNavigation',
      'footerNavigation',
      'faqs',
      'seo',
      'contact',
      'social',
    ]);
    if (value.schemaVersion !== 1) throw new Error('CMS_SITE_CONFIGURATION_SCHEMA_VERSION_INVALID');

    const header = this.record(value.header, 'CMS_SITE_CONFIGURATION_HEADER_INVALID');
    this.onlyKeys(header, ['brandName'], 'CMS_SITE_CONFIGURATION_HEADER_INVALID');
    this.text(header.brandName, 120, 'CMS_SITE_CONFIGURATION_BRAND_NAME_INVALID', true);

    const footer = this.record(value.footer, 'CMS_SITE_CONFIGURATION_FOOTER_INVALID');
    this.onlyKeys(
      footer,
      ['brandName', 'description', 'physicalAddress', 'policyLinks'],
      'CMS_SITE_CONFIGURATION_FOOTER_INVALID',
    );
    this.text(footer.brandName, 120, 'CMS_SITE_CONFIGURATION_BRAND_NAME_INVALID', true);
    this.text(footer.description, 1000, 'CMS_SITE_CONFIGURATION_FOOTER_DESCRIPTION_INVALID', true);
    this.nullableText(footer.physicalAddress, 500, 'CMS_SITE_CONFIGURATION_ADDRESS_INVALID');
    const policyLinks = this.record(
      footer.policyLinks,
      'CMS_SITE_CONFIGURATION_POLICY_LINKS_INVALID',
    );
    this.onlyKeys(
      policyLinks,
      ['privacy', 'terms', 'refund'],
      'CMS_SITE_CONFIGURATION_POLICY_LINKS_INVALID',
    );
    for (const key of ['privacy', 'terms', 'refund'] as const) {
      const link = this.record(policyLinks[key], 'CMS_SITE_CONFIGURATION_POLICY_LINK_INVALID');
      this.onlyKeys(link, ['label', 'pageSlug'], 'CMS_SITE_CONFIGURATION_POLICY_LINK_INVALID');
      this.text(link.label, 80, 'CMS_SITE_CONFIGURATION_POLICY_LINK_INVALID', true);
      this.slug(link.pageSlug, 'CMS_SITE_CONFIGURATION_POLICY_LINK_INVALID');
    }

    if (value.headerCta !== null) {
      const cta = this.record(value.headerCta, 'CMS_SITE_CONFIGURATION_CTA_INVALID');
      this.onlyKeys(cta, ['label', 'targetType', 'target'], 'CMS_SITE_CONFIGURATION_CTA_INVALID');
      this.text(cta.label, 120, 'CMS_SITE_CONFIGURATION_CTA_INVALID', true);
      if (cta.targetType !== 'PAGE' && cta.targetType !== 'URL')
        throw new Error('CMS_SITE_CONFIGURATION_CTA_INVALID');
      this.navigationTarget(cta.targetType, cta.target, 'CMS_SITE_CONFIGURATION_CTA_INVALID');
    }

    this.navigation(value.headerNavigation, 'CMS_SITE_CONFIGURATION_HEADER_NAVIGATION_INVALID');
    this.navigation(value.footerNavigation, 'CMS_SITE_CONFIGURATION_FOOTER_NAVIGATION_INVALID');
    if (!Array.isArray(value.faqs)) throw new Error('CMS_SITE_CONFIGURATION_FAQS_INVALID');
    for (const faq of value.faqs) {
      const item = this.record(faq, 'CMS_SITE_CONFIGURATION_FAQ_INVALID');
      this.onlyKeys(item, ['question', 'answer', 'category'], 'CMS_SITE_CONFIGURATION_FAQ_INVALID');
      this.text(item.question, 500, 'CMS_SITE_CONFIGURATION_FAQ_INVALID', true);
      this.text(item.answer, 10000, 'CMS_SITE_CONFIGURATION_FAQ_INVALID', true);
      this.nullableText(item.category, 100, 'CMS_SITE_CONFIGURATION_FAQ_INVALID');
    }

    const seo = this.record(value.seo, 'CMS_SITE_CONFIGURATION_SEO_INVALID');
    this.onlyKeys(
      seo,
      ['title', 'description', 'canonicalPath', 'robots'],
      'CMS_SITE_CONFIGURATION_SEO_INVALID',
    );
    this.text(seo.title, 180, 'CMS_SITE_CONFIGURATION_SEO_INVALID', true);
    this.nullableText(seo.description, 320, 'CMS_SITE_CONFIGURATION_SEO_INVALID');
    if (
      seo.canonicalPath !== null &&
      (typeof seo.canonicalPath !== 'string' ||
        !/^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*)?$/.test(seo.canonicalPath))
    ) {
      throw new Error('CMS_SITE_CONFIGURATION_SEO_INVALID');
    }
    if (!['index,follow', 'noindex,follow', 'noindex,nofollow'].includes(String(seo.robots))) {
      throw new Error('CMS_SITE_CONFIGURATION_SEO_INVALID');
    }

    const contact = this.record(value.contact, 'CMS_SITE_CONFIGURATION_CONTACT_INVALID');
    this.onlyKeys(contact, ['whatsappNumber', 'email'], 'CMS_SITE_CONFIGURATION_CONTACT_INVALID');
    this.nullableText(contact.whatsappNumber, 16, 'CMS_SITE_CONFIGURATION_WHATSAPP_INVALID');
    if (
      contact.whatsappNumber !== null &&
      !/^\+[1-9]\d{7,14}$/.test(String(contact.whatsappNumber))
    ) {
      throw new Error('CMS_SITE_CONFIGURATION_WHATSAPP_INVALID');
    }
    this.nullableText(contact.email, 320, 'CMS_SITE_CONFIGURATION_EMAIL_INVALID');
    if (
      contact.email !== null &&
      (String(contact.email) !== String(contact.email).trim().toLowerCase() ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(contact.email)))
    ) {
      throw new Error('CMS_SITE_CONFIGURATION_EMAIL_INVALID');
    }

    const social = this.record(value.social, 'CMS_SITE_CONFIGURATION_SOCIAL_INVALID');
    this.onlyKeys(social, ['instagramUrl', 'tiktokUrl'], 'CMS_SITE_CONFIGURATION_SOCIAL_INVALID');
    this.socialUrl(
      social.instagramUrl,
      ['instagram.com'],
      'CMS_SITE_CONFIGURATION_INSTAGRAM_INVALID',
    );
    this.socialUrl(social.tiktokUrl, ['tiktok.com'], 'CMS_SITE_CONFIGURATION_TIKTOK_INVALID');

    return value as unknown as SiteConfigurationSnapshotV1;
  }

  private navigation(value: unknown, code: string): void {
    if (!Array.isArray(value) || value.length > 200) throw new Error(code);
    for (const entry of value) {
      const item = this.record(entry, code);
      this.onlyKeys(item, ['label', 'targetType', 'target'], code);
      this.text(item.label, 160, code, true);
      if (!['PAGE', 'URL', 'SYSTEM_ROUTE'].includes(String(item.targetType))) throw new Error(code);
      this.navigationTarget(item.targetType, item.target, code);
    }
  }

  private navigationTarget(type: unknown, target: unknown, code: string): void {
    if (type === 'PAGE') {
      this.slug(target, code);
      return;
    }
    if (type === 'SYSTEM_ROUTE') {
      if (target !== 'TRIP_CATALOG') throw new Error(code);
      return;
    }
    if (type !== 'URL' || typeof target !== 'string') throw new Error(code);
    let url: URL;
    try {
      url = new URL(target);
    } catch {
      throw new Error(code);
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
      throw new Error(code);
  }

  private socialUrl(value: unknown, hosts: string[], code: string): void {
    this.nullableText(value, 500, code);
    if (value === null) return;
    let url: URL;
    try {
      url = new URL(String(value));
    } catch {
      throw new Error(code);
    }
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      !hosts.some((host) => url.hostname === host || url.hostname === `www.${host}`)
    )
      throw new Error(code);
  }

  private slug(value: unknown, code: string): void {
    if (typeof value !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value))
      throw new Error(code);
  }

  private nullableText(value: unknown, max: number, code: string): void {
    if (value === null) return;
    this.text(value, max, code);
  }

  private text(value: unknown, max: number, code: string, required = false): void {
    if (
      typeof value !== 'string' ||
      (required && !value.trim()) ||
      value.length > max ||
      /<\/?[a-z][^>]*>/i.test(value)
    ) {
      throw new Error(code);
    }
  }

  private record(value: unknown, code: string): DataRecord {
    if (!this.isRecord(value)) throw new Error(code);
    return value;
  }

  private onlyKeys(
    value: DataRecord,
    allowed: string[],
    code = 'CMS_SITE_CONFIGURATION_FIELD_INVALID',
  ): void {
    if (Object.keys(value).some((key) => !allowed.includes(key))) throw new Error(code);
  }

  private isRecord(value: unknown): value is DataRecord {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }
}
