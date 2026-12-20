export type TravelProductDraftSnapshot = {
  schemaVersion: 1;
  templateVersion: 1;
  content: {
    title: string;
    shortDescription?: string | null;
    description: string;
    highlights?: Array<{ title: string; description?: string | null }>;
  };
  seo?: { title?: string | null; description?: string | null; canonicalPath?: string | null };
};

type RecordValue = Record<string, unknown>;
const DECIMAL = /^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class TravelProductSnapshotRegistry {
  validateDraft(value: unknown): TravelProductDraftSnapshot {
    if (!this.record(value)) throw new Error('TRAVEL_PRODUCT_SNAPSHOT_INVALID');
    this.onlyKeys(value, ['schemaVersion', 'templateVersion', 'content', 'seo']);
    if (value.schemaVersion !== 1 || value.templateVersion !== 1 || !this.record(value.content)) {
      throw new Error('TRAVEL_PRODUCT_SNAPSHOT_INVALID');
    }
    const content = value.content;
    this.onlyKeys(content, ['title', 'shortDescription', 'description', 'highlights', 'facilities', 'requirements', 'safetyNotices']);
    this.text(content.title, 180, 'TRAVEL_PRODUCT_TITLE_INVALID', true);
    this.text(content.description, 20000, 'TRAVEL_PRODUCT_DESCRIPTION_INVALID', true);
    if (content.shortDescription !== undefined && content.shortDescription !== null) {
      this.text(content.shortDescription, 500, 'TRAVEL_PRODUCT_SHORT_DESCRIPTION_INVALID');
    }
    if (content.highlights !== undefined) {
      if (!Array.isArray(content.highlights) || content.highlights.length > 12) {
        throw new Error('TRAVEL_PRODUCT_HIGHLIGHTS_INVALID');
      }
      for (const item of content.highlights) {
        if (!this.record(item)) throw new Error('TRAVEL_PRODUCT_HIGHLIGHT_INVALID');
        this.onlyKeys(item, ['title', 'description'], 'TRAVEL_PRODUCT_HIGHLIGHT_INVALID');
        this.text(item.title, 120, 'TRAVEL_PRODUCT_HIGHLIGHT_INVALID', true);
        if (item.description !== undefined && item.description !== null) {
          this.text(item.description, 500, 'TRAVEL_PRODUCT_HIGHLIGHT_INVALID');
        }
      }
    }
    if (content.facilities !== undefined) this.validateEditorialRows(content.facilities, 'facility');
    if (content.requirements !== undefined) this.validateEditorialRows(content.requirements, 'requirement');
    if (content.safetyNotices !== undefined) {
      if (!Array.isArray(content.safetyNotices) || content.safetyNotices.length > 50) throw new Error('TRAVEL_PRODUCT_SAFETY_NOTICES_INVALID');
      for (const item of content.safetyNotices) {
        if (!this.record(item)) throw new Error('TRAVEL_PRODUCT_SAFETY_NOTICE_INVALID');
        this.onlyKeys(item, ['title', 'content', 'severity'], 'TRAVEL_PRODUCT_SAFETY_NOTICE_INVALID');
        this.text(item.title, 180, 'TRAVEL_PRODUCT_SAFETY_NOTICE_INVALID', true);
        this.text(item.content, 5000, 'TRAVEL_PRODUCT_SAFETY_NOTICE_INVALID', true);
        if (!['INFO', 'WARNING', 'CRITICAL'].includes(String(item.severity))) throw new Error('TRAVEL_PRODUCT_SAFETY_NOTICE_INVALID');
      }
    }
    if (value.seo !== undefined) this.validateSeo(value.seo);
    return value as unknown as TravelProductDraftSnapshot;
  }

  validatePublished(value: unknown): RecordValue {
    if (!this.record(value)) throw new Error('TRAVEL_PRODUCT_PUBLISHED_SNAPSHOT_INVALID');
    this.onlyKeys(value, ['schemaVersion', 'templateVersion', 'content', 'seo', 'destinations', 'experienceCategories', 'packages']);
    const draft = {
      schemaVersion: value.schemaVersion,
      templateVersion: value.templateVersion,
      content: value.content,
      ...(value.seo !== undefined ? { seo: value.seo } : {}),
    };
    this.validateDraft(draft);
    if (!Array.isArray(value.destinations) || !Array.isArray(value.experienceCategories) || !Array.isArray(value.packages)) {
      throw new Error('TRAVEL_PRODUCT_PUBLISHED_SNAPSHOT_INVALID');
    }
    for (const item of value.destinations) this.validateDestination(item);
    for (const item of value.experienceCategories) this.validateCategory(item);
    if (value.packages.length > 3) throw new Error('TRAVEL_PRODUCT_PACKAGES_INVALID');
    const codes = new Set<string>();
    for (const item of value.packages) {
      if (!this.record(item)) throw new Error('TRAVEL_PRODUCT_PACKAGE_INVALID');
      this.onlyKeys(item, ['id', 'code', 'name', 'description', 'terms', 'pricingUnit', 'currency', 'tiers', 'inclusions', 'meetingPoints', 'addOns', 'itineraries'], 'TRAVEL_PRODUCT_PACKAGE_INVALID');
      if (!UUID.test(String(item.id)) || !['A', 'B', 'C'].includes(String(item.code)) || codes.has(String(item.code))) {
        throw new Error('TRAVEL_PRODUCT_PACKAGE_INVALID');
      }
      codes.add(String(item.code));
      this.text(item.name, 180, 'TRAVEL_PRODUCT_PACKAGE_INVALID', true);
      this.nullableText(item.description, 5000, 'TRAVEL_PRODUCT_PACKAGE_INVALID');
      this.nullableText(item.terms, 10000, 'TRAVEL_PRODUCT_PACKAGE_INVALID');
      if (item.pricingUnit !== 'PER_PARTICIPANT' || !/^[A-Z]{3}$/.test(String(item.currency))) {
        throw new Error('TRAVEL_PRODUCT_PACKAGE_INVALID');
      }
      if (!Array.isArray(item.tiers) || item.tiers.length < 1) throw new Error('TRAVEL_PRODUCT_TIERS_INVALID');
      for (const tier of item.tiers) {
        if (!this.record(tier)) throw new Error('TRAVEL_PRODUCT_TIER_INVALID');
        this.onlyKeys(tier, ['id', 'minParticipants', 'maxParticipants', 'unitAmount'], 'TRAVEL_PRODUCT_TIER_INVALID');
        if (!UUID.test(String(tier.id)) || !Number.isSafeInteger(tier.minParticipants) || Number(tier.minParticipants) < 1
          || tier.maxParticipants !== null && tier.maxParticipants !== undefined
            && (!Number.isSafeInteger(tier.maxParticipants) || Number(tier.maxParticipants) < Number(tier.minParticipants))
          || typeof tier.unitAmount !== 'string' || !DECIMAL.test(tier.unitAmount)) {
          throw new Error('TRAVEL_PRODUCT_TIER_INVALID');
        }
      }
      for (const key of ['inclusions', 'meetingPoints', 'addOns', 'itineraries']) {
        if (!Array.isArray(item[key])) throw new Error('TRAVEL_PRODUCT_PACKAGE_INVALID');
      }
    }
    return value;
  }

  private validateEditorialRows(value: unknown, kind: 'facility' | 'requirement') {
    const code = kind === 'facility' ? 'TRAVEL_PRODUCT_FACILITIES_INVALID' : 'TRAVEL_PRODUCT_REQUIREMENTS_INVALID';
    if (!Array.isArray(value) || value.length > 100) throw new Error(code);
    for (const item of value) {
      if (!this.record(item)) throw new Error(code);
      if (kind === 'facility') {
        this.onlyKeys(item, ['name', 'description', 'isIncluded'], code);
        this.text(item.name, 180, code, true);
        this.nullableText(item.description, 2000, code);
        if (typeof item.isIncluded !== 'boolean') throw new Error(code);
      } else {
        this.onlyKeys(item, ['title', 'description', 'isMandatory'], code);
        this.text(item.title, 180, code, true);
        this.nullableText(item.description, 2000, code);
        if (typeof item.isMandatory !== 'boolean') throw new Error(code);
      }
    }
  }

  private validateDestination(value: unknown) {
    if (!this.record(value)) throw new Error('TRAVEL_PRODUCT_DESTINATION_INVALID');
    this.onlyKeys(value, ['id', 'slug', 'name', 'region'], 'TRAVEL_PRODUCT_DESTINATION_INVALID');
    if (!UUID.test(String(value.id))) throw new Error('TRAVEL_PRODUCT_DESTINATION_INVALID');
    this.text(value.slug, 180, 'TRAVEL_PRODUCT_DESTINATION_INVALID', true);
    this.text(value.name, 180, 'TRAVEL_PRODUCT_DESTINATION_INVALID', true);
    this.nullableText(value.region, 160, 'TRAVEL_PRODUCT_DESTINATION_INVALID');
  }

  private validateCategory(value: unknown) {
    if (!this.record(value)) throw new Error('TRAVEL_PRODUCT_CATEGORY_INVALID');
    this.onlyKeys(value, ['id', 'slug', 'name'], 'TRAVEL_PRODUCT_CATEGORY_INVALID');
    if (!UUID.test(String(value.id))) throw new Error('TRAVEL_PRODUCT_CATEGORY_INVALID');
    this.text(value.slug, 120, 'TRAVEL_PRODUCT_CATEGORY_INVALID', true);
    this.text(value.name, 120, 'TRAVEL_PRODUCT_CATEGORY_INVALID', true);
  }

  private validateSeo(value: unknown) {
    if (!this.record(value)) throw new Error('TRAVEL_PRODUCT_SEO_INVALID');
    this.onlyKeys(value, ['title', 'description', 'canonicalPath'], 'TRAVEL_PRODUCT_SEO_INVALID');
    this.nullableText(value.title, 180, 'TRAVEL_PRODUCT_SEO_INVALID');
    this.nullableText(value.description, 320, 'TRAVEL_PRODUCT_SEO_INVALID');
    if (value.canonicalPath !== undefined && value.canonicalPath !== null
      && (typeof value.canonicalPath !== 'string'
        || !/^\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/.test(value.canonicalPath))) {
      throw new Error('TRAVEL_PRODUCT_SEO_INVALID');
    }
  }

  private nullableText(value: unknown, max: number, code: string) {
    if (value !== undefined && value !== null) this.text(value, max, code);
  }
  private text(value: unknown, max: number, code: string, required = false) {
    if (typeof value !== 'string' || required && !value.trim() || value.length > max || /<\/?[a-z][^>]*>/i.test(value)) {
      throw new Error(code);
    }
  }
  private onlyKeys(value: RecordValue, allowed: string[], code = 'TRAVEL_PRODUCT_SNAPSHOT_FIELD_INVALID') {
    if (Object.keys(value).some(key => !allowed.includes(key))) throw new Error(code);
  }
  private record(value: unknown): value is RecordValue {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }
}
