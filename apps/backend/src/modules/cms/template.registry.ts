export type CmsTemplateKey = 'HOME' | 'ABOUT' | 'CONTACT' | 'FAQ' | 'POLICY' | 'TEAM_DIRECTORY';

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

const TEMPLATE_KEYS = new Set<CmsTemplateKey>([
  'HOME',
  'ABOUT',
  'CONTACT',
  'FAQ',
  'POLICY',
  'TEAM_DIRECTORY',
]);
type RecordValue = Record<string, unknown>;

export class CmsTemplateRegistry {
  supports(templateKey: string): templateKey is CmsTemplateKey {
    return TEMPLATE_KEYS.has(templateKey as CmsTemplateKey);
  }

  validate(templateKey: string, value: unknown): CmsPageContentSnapshot {
    if (!this.supports(templateKey)) throw new Error('CMS_TEMPLATE_UNSUPPORTED');
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new Error('CMS_PAGE_SNAPSHOT_INVALID');
    const snapshot = value as RecordValue;
    if (
      snapshot.schemaVersion !== 1 ||
      snapshot.templateVersion !== 1 ||
      !snapshot.content ||
      typeof snapshot.content !== 'object' ||
      Array.isArray(snapshot.content) ||
      !snapshot.mediaSlots ||
      typeof snapshot.mediaSlots !== 'object' ||
      Array.isArray(snapshot.mediaSlots)
    ) {
      throw new Error('CMS_PAGE_SNAPSHOT_INVALID');
    }

    const content = snapshot.content as RecordValue;
    this.validateContent(templateKey, content);
    this.validateMediaSlots(templateKey, snapshot.mediaSlots as RecordValue);
    this.validateSeo(snapshot.seo);
    return snapshot as unknown as CmsPageContentSnapshot;
  }

  private validateMediaSlots(templateKey: CmsTemplateKey, value: RecordValue): void {
    if (templateKey === 'TEAM_DIRECTORY' && Object.keys(value).length > 0) {
      throw new Error('CMS_PAGE_MEDIA_SLOT_UNSUPPORTED');
    }
    const allowed: Record<string, string> = {
      heroImage: 'HERO',
      sectionImage: 'SECTION_IMAGE',
      gallery: 'GALLERY_IMAGE',
      ogImage: 'OG_IMAGE',
    };
    for (const [slot, role] of Object.entries(value)) {
      if (allowed[slot] !== role) throw new Error('CMS_PAGE_MEDIA_SLOT_INVALID');
    }
  }

  private validateContent(templateKey: CmsTemplateKey, content: RecordValue): void {
    switch (templateKey) {
      case 'HOME':
        this.onlyKeys(content, ['hero', 'story', 'highlights']);
        this.validateHero(content.hero, 'CMS_PAGE_HOME_HERO_INVALID', true);
        if (content.story !== undefined)
          this.validateStory(content.story, 'CMS_PAGE_HOME_STORY_INVALID');
        if (content.highlights !== undefined) this.validateHighlights(content.highlights);
        return;
      case 'ABOUT':
        this.onlyKeys(content, ['hero', 'story', 'highlights']);
        this.validateHero(content.hero, 'CMS_PAGE_ABOUT_HERO_INVALID', true);
        this.validateStory(content.story, 'CMS_PAGE_ABOUT_STORY_INVALID');
        if (content.highlights !== undefined) this.validateHighlights(content.highlights);
        return;
      case 'CONTACT':
      case 'FAQ':
        this.onlyKeys(content, ['title', 'intro']);
        this.text(content.title, 180, 'CMS_PAGE_TITLE_INVALID', true);
        if (content.intro !== undefined) this.text(content.intro, 5000, 'CMS_PAGE_INTRO_INVALID');
        return;
      case 'POLICY':
        this.onlyKeys(content, ['title', 'intro', 'lastUpdated', 'sections']);
        this.text(content.title, 180, 'CMS_PAGE_TITLE_INVALID', true);
        if (content.intro !== undefined) this.text(content.intro, 5000, 'CMS_PAGE_INTRO_INVALID');
        if (content.lastUpdated !== undefined)
          this.text(content.lastUpdated, 80, 'CMS_PAGE_LAST_UPDATED_INVALID', true);
        if (
          !Array.isArray(content.sections) ||
          content.sections.length < 1 ||
          content.sections.length > 30
        ) {
          throw new Error('CMS_PAGE_POLICY_SECTIONS_INVALID');
        }
        for (const section of content.sections)
          this.validateStory(section, 'CMS_PAGE_POLICY_SECTION_INVALID');
        return;
      case 'TEAM_DIRECTORY':
        this.onlyKeys(content, ['title', 'intro', 'teamSummary']);
        this.text(content.title, 180, 'CMS_PAGE_TITLE_INVALID', true);
        if (content.intro !== undefined && content.intro !== null)
          this.text(content.intro, 10000, 'CMS_PAGE_INTRO_INVALID');
        if (content.teamSummary !== undefined && content.teamSummary !== null) {
          if (!this.isRecord(content.teamSummary)) throw new Error('CMS_PAGE_TEAM_SUMMARY_INVALID');
          const summary = content.teamSummary;
          this.onlyKeys(
            summary,
            ['totalMembers', 'totalTrips', 'averageRating'],
            'CMS_PAGE_TEAM_SUMMARY_INVALID',
          );
          if (
            (summary.totalMembers !== undefined &&
              (!Number.isSafeInteger(summary.totalMembers) || Number(summary.totalMembers) < 0)) ||
            (summary.totalTrips !== undefined &&
              (!Number.isSafeInteger(summary.totalTrips) || Number(summary.totalTrips) < 0)) ||
            (summary.averageRating !== undefined &&
              (typeof summary.averageRating !== 'number' ||
                !Number.isFinite(summary.averageRating) ||
                summary.averageRating < 0 ||
                summary.averageRating > 5))
          ) {
            throw new Error('CMS_PAGE_TEAM_SUMMARY_INVALID');
          }
        }
    }
  }

  private validateHero(value: unknown, code: string, required: boolean): void {
    if (value === undefined && !required) return;
    if (!this.isRecord(value)) throw new Error(code);
    this.onlyKeys(value, ['title', 'subtitle', 'body'], code);
    this.text(value.title, 180, code, true);
    if (value.subtitle !== undefined) this.text(value.subtitle, 300, code);
    if (value.body !== undefined) this.text(value.body, 5000, code);
  }

  private validateStory(value: unknown, code: string): void {
    if (!this.isRecord(value)) throw new Error(code);
    this.onlyKeys(value, ['heading', 'body'], code);
    this.text(value.heading, 180, code, true);
    this.text(value.body, 10000, code, true);
  }

  private validateHighlights(value: unknown): void {
    if (!Array.isArray(value) || value.length < 1 || value.length > 8)
      throw new Error('CMS_PAGE_HIGHLIGHTS_INVALID');
    for (const item of value) {
      if (!this.isRecord(item)) throw new Error('CMS_PAGE_HIGHLIGHT_INVALID');
      this.onlyKeys(item, ['title', 'description'], 'CMS_PAGE_HIGHLIGHT_INVALID');
      this.text(item.title, 120, 'CMS_PAGE_HIGHLIGHT_INVALID', true);
      this.text(item.description, 500, 'CMS_PAGE_HIGHLIGHT_INVALID', true);
    }
  }

  private validateSeo(value: unknown): void {
    if (value === undefined) return;
    if (!this.isRecord(value)) throw new Error('CMS_PAGE_SEO_INVALID');
    this.onlyKeys(
      value,
      ['title', 'description', 'canonicalPath', 'robots'],
      'CMS_PAGE_SEO_INVALID',
    );
    if (
      (value.title !== undefined &&
        (typeof value.title !== 'string' ||
          value.title.length > 180 ||
          this.containsMarkup(value.title))) ||
      (value.description !== undefined &&
        (typeof value.description !== 'string' ||
          value.description.length > 320 ||
          this.containsMarkup(value.description))) ||
      (value.canonicalPath !== undefined &&
        (typeof value.canonicalPath !== 'string' ||
          !/^\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?$/.test(
            value.canonicalPath,
          ))) ||
      (value.robots !== undefined &&
        !['index,follow', 'noindex,follow', 'noindex,nofollow'].includes(String(value.robots)))
    ) {
      throw new Error('CMS_PAGE_SEO_INVALID');
    }
  }

  private text(value: unknown, max: number, code: string, required = false): void {
    if (
      typeof value !== 'string' ||
      (required && !value.trim()) ||
      value.length > max ||
      this.containsMarkup(value)
    ) {
      throw new Error(code);
    }
  }

  private onlyKeys(
    value: RecordValue,
    allowed: string[],
    code = 'CMS_PAGE_CONTENT_FIELD_INVALID',
  ): void {
    if (Object.keys(value).some((key) => !allowed.includes(key))) throw new Error(code);
  }

  private isRecord(value: unknown): value is RecordValue {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  private containsMarkup(value: string): boolean {
    return /<\/?[a-z][^>]*>/i.test(value);
  }
}
