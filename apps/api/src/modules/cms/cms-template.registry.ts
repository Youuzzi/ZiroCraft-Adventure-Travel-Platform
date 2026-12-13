export type CmsTemplateKey = 'HOME' | 'ABOUT' | 'CONTACT' | 'POLICY' | 'TEAM_DIRECTORY';

export type CmsPageContentSnapshot = {
  schemaVersion: 1;
  templateVersion: 1;
  content: Record<string, unknown>;
  mediaSlots: Record<string, string>;
  seo?: {
    title?: string;
    description?: string;
    canonicalPath?: string;
    robots?: 'index,follow' | 'noindex,follow' | 'noindex,nofollow';
  };
};

const TEMPLATE_KEYS = new Set<CmsTemplateKey>(['HOME', 'ABOUT', 'CONTACT', 'POLICY', 'TEAM_DIRECTORY']);

export class CmsTemplateRegistry {
  supports(templateKey: string): templateKey is CmsTemplateKey {
    return TEMPLATE_KEYS.has(templateKey as CmsTemplateKey);
  }

  validate(templateKey: string, value: unknown): CmsPageContentSnapshot {
    if (!this.supports(templateKey)) throw new Error('CMS_TEMPLATE_UNSUPPORTED');
    if (templateKey !== 'TEAM_DIRECTORY') throw new Error('CMS_TEMPLATE_RUNTIME_NOT_IMPLEMENTED');
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('CMS_PAGE_SNAPSHOT_INVALID');

    const snapshot = value as Record<string, unknown>;
    if (snapshot.schemaVersion !== 1 || snapshot.templateVersion !== 1
      || !snapshot.content || typeof snapshot.content !== 'object' || Array.isArray(snapshot.content)
      || !snapshot.mediaSlots || typeof snapshot.mediaSlots !== 'object' || Array.isArray(snapshot.mediaSlots)) {
      throw new Error('CMS_PAGE_SNAPSHOT_INVALID');
    }

    const content = snapshot.content as Record<string, unknown>;
    const allowedContentKeys = new Set(['title', 'intro', 'teamSummary']);
    if (Object.keys(content).some(key => !allowedContentKeys.has(key))) throw new Error('CMS_PAGE_CONTENT_FIELD_INVALID');
    if (typeof content.title !== 'string' || !content.title.trim() || content.title.length > 180
      || this.containsMarkup(content.title)) throw new Error('CMS_PAGE_TITLE_INVALID');

    if (content.intro !== undefined && content.intro !== null
      && (typeof content.intro !== 'string' || content.intro.length > 10000 || this.containsMarkup(content.intro))) {
      throw new Error('CMS_PAGE_INTRO_INVALID');
    }

    if (content.teamSummary !== undefined && content.teamSummary !== null) {
      if (typeof content.teamSummary !== 'object' || Array.isArray(content.teamSummary)) {
        throw new Error('CMS_PAGE_TEAM_SUMMARY_INVALID');
      }
      const summary = content.teamSummary as Record<string, unknown>;
      const keys = new Set(['totalMembers', 'totalTrips', 'averageRating']);
      if (Object.keys(summary).some(key => !keys.has(key))
        || (summary.totalMembers !== undefined && (typeof summary.totalMembers !== 'number' || !Number.isSafeInteger(summary.totalMembers) || summary.totalMembers < 0))
        || (summary.totalTrips !== undefined && (typeof summary.totalTrips !== 'number' || !Number.isSafeInteger(summary.totalTrips) || summary.totalTrips < 0))
        || (summary.averageRating !== undefined && (typeof summary.averageRating !== 'number'
          || !Number.isFinite(summary.averageRating) || summary.averageRating < 0 || summary.averageRating > 5))) {
        throw new Error('CMS_PAGE_TEAM_SUMMARY_INVALID');
      }
    }

    if (Object.keys(snapshot.mediaSlots as object).length !== 0) throw new Error('CMS_PAGE_MEDIA_SLOT_UNSUPPORTED');

    if (snapshot.seo !== undefined) {
      if (!snapshot.seo || typeof snapshot.seo !== 'object' || Array.isArray(snapshot.seo)) {
        throw new Error('CMS_PAGE_SEO_INVALID');
      }
      const seo = snapshot.seo as Record<string, unknown>;
      const seoKeys = new Set(['title', 'description', 'canonicalPath', 'robots']);
      if (Object.keys(seo).some(key => !seoKeys.has(key))
        || (seo.title !== undefined && (typeof seo.title !== 'string' || seo.title.length > 180))
        || (seo.description !== undefined && (typeof seo.description !== 'string' || seo.description.length > 320))
        || (seo.canonicalPath !== undefined && (typeof seo.canonicalPath !== 'string'
          || !/^\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?$/.test(seo.canonicalPath)))
        || (seo.robots !== undefined && !['index,follow', 'noindex,follow', 'noindex,nofollow'].includes(String(seo.robots)))) {
        throw new Error('CMS_PAGE_SEO_INVALID');
      }
    }

    return snapshot as unknown as CmsPageContentSnapshot;
  }

  private containsMarkup(value: string): boolean {
    return /<\/?[a-z][^>]*>/i.test(value);
  }
}
