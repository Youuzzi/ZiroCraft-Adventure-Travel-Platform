export type TravelProductDraftSnapshot = {
  schemaVersion: 1;
  templateVersion: 1;
  content: {
    title: string;
    shortDescription?: string | null;
    description: string;
    highlights?: Array<{ title: string; description?: string | null }>;
    facilities?: Array<{ name: string; description?: string | null; isIncluded: boolean }>;
    requirements?: Array<{ title: string; description?: string | null; isMandatory: boolean }>;
    safetyNotices?: Array<{
      title: string;
      content: string;
      severity: 'INFO' | 'WARNING' | 'CRITICAL';
    }>;
  };
  seo?: { title?: string | null; description?: string | null; canonicalPath?: string | null };
  participantRequirements?: { registeredAddressRequired: boolean };
};

type RecordValue = Record<string, unknown>;
const WHOLE_IDR = /^(0|[1-9][0-9]{0,11})(?:\.00)?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class TravelProductSnapshotRegistry {
  validateDraft(value: unknown): TravelProductDraftSnapshot {
    if (!this.record(value)) throw new Error('TRAVEL_PRODUCT_SNAPSHOT_INVALID');
    this.onlyKeys(value, [
      'schemaVersion',
      'templateVersion',
      'content',
      'seo',
      'participantRequirements',
    ]);
    if (value.schemaVersion !== 1 || value.templateVersion !== 1 || !this.record(value.content)) {
      throw new Error('TRAVEL_PRODUCT_SNAPSHOT_INVALID');
    }
    const content = value.content;
    this.onlyKeys(content, [
      'title',
      'shortDescription',
      'description',
      'highlights',
      'facilities',
      'requirements',
      'safetyNotices',
    ]);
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
    if (content.facilities !== undefined)
      this.validateEditorialRows(content.facilities, 'facility');
    if (content.requirements !== undefined)
      this.validateEditorialRows(content.requirements, 'requirement');
    if (content.safetyNotices !== undefined) {
      if (!Array.isArray(content.safetyNotices) || content.safetyNotices.length > 50)
        throw new Error('TRAVEL_PRODUCT_SAFETY_NOTICES_INVALID');
      for (const item of content.safetyNotices) {
        if (!this.record(item)) throw new Error('TRAVEL_PRODUCT_SAFETY_NOTICE_INVALID');
        this.onlyKeys(
          item,
          ['title', 'content', 'severity'],
          'TRAVEL_PRODUCT_SAFETY_NOTICE_INVALID',
        );
        this.text(item.title, 180, 'TRAVEL_PRODUCT_SAFETY_NOTICE_INVALID', true);
        this.text(item.content, 5000, 'TRAVEL_PRODUCT_SAFETY_NOTICE_INVALID', true);
        if (!['INFO', 'WARNING', 'CRITICAL'].includes(String(item.severity)))
          throw new Error('TRAVEL_PRODUCT_SAFETY_NOTICE_INVALID');
      }
    }
    if (value.seo !== undefined) this.validateSeo(value.seo);
    if (value.participantRequirements !== undefined) {
      if (!this.record(value.participantRequirements))
        throw new Error('TRAVEL_PRODUCT_PARTICIPANT_REQUIREMENTS_INVALID');
      this.onlyKeys(
        value.participantRequirements,
        ['registeredAddressRequired'],
        'TRAVEL_PRODUCT_PARTICIPANT_REQUIREMENTS_INVALID',
      );
      if (typeof value.participantRequirements.registeredAddressRequired !== 'boolean')
        throw new Error('TRAVEL_PRODUCT_PARTICIPANT_REQUIREMENTS_INVALID');
    }
    return value as unknown as TravelProductDraftSnapshot;
  }

  mergeDraft(base: unknown, patch: unknown): TravelProductDraftSnapshot {
    const baseDraft = this.validateDraft(base);
    if (!this.record(patch)) throw new Error('TRAVEL_PRODUCT_SNAPSHOT_INVALID');
    this.onlyKeys(patch, [
      'schemaVersion',
      'templateVersion',
      'content',
      'seo',
      'participantRequirements',
    ]);
    const patchContent = patch.content === undefined ? {} : patch.content;
    if (!this.record(patchContent)) throw new Error('TRAVEL_PRODUCT_SNAPSHOT_INVALID');
    const patchSeo = patch.seo;
    if (patchSeo !== undefined && !this.record(patchSeo))
      throw new Error('TRAVEL_PRODUCT_SEO_INVALID');
    const patchRequirements = patch.participantRequirements;
    if (patchRequirements !== undefined && !this.record(patchRequirements))
      throw new Error('TRAVEL_PRODUCT_PARTICIPANT_REQUIREMENTS_INVALID');
    const merged: RecordValue = {
      schemaVersion:
        patch.schemaVersion === undefined ? baseDraft.schemaVersion : patch.schemaVersion,
      templateVersion:
        patch.templateVersion === undefined ? baseDraft.templateVersion : patch.templateVersion,
      content: { ...baseDraft.content, ...patchContent },
    };
    if (baseDraft.seo !== undefined || patchSeo !== undefined) {
      merged.seo = { ...(baseDraft.seo ?? {}), ...(patchSeo ?? {}) };
    }
    if (baseDraft.participantRequirements !== undefined || patchRequirements !== undefined) {
      merged.participantRequirements = {
        ...(baseDraft.participantRequirements ?? {}),
        ...(patchRequirements ?? {}),
      };
    }
    return this.validateDraft(merged);
  }

  validatePublished(value: unknown): RecordValue {
    if (!this.record(value)) throw new Error('TRAVEL_PRODUCT_PUBLISHED_SNAPSHOT_INVALID');
    this.onlyKeys(value, [
      'schemaVersion',
      'templateVersion',
      'content',
      'seo',
      'participantRequirements',
      'destinations',
      'experienceCategories',
      'packages',
    ]);
    const draft = {
      schemaVersion: value.schemaVersion,
      templateVersion: value.templateVersion,
      content: value.content,
      ...(value.seo !== undefined ? { seo: value.seo } : {}),
      ...(value.participantRequirements !== undefined
        ? { participantRequirements: value.participantRequirements }
        : {}),
    };
    this.validateDraft(draft);
    if (
      !Array.isArray(value.destinations) ||
      !Array.isArray(value.experienceCategories) ||
      !Array.isArray(value.packages)
    ) {
      throw new Error('TRAVEL_PRODUCT_PUBLISHED_SNAPSHOT_INVALID');
    }
    for (const item of value.destinations) this.validateDestination(item);
    for (const item of value.experienceCategories) this.validateCategory(item);
    if (value.packages.length > 3) throw new Error('TRAVEL_PRODUCT_PACKAGES_INVALID');
    const codes = new Set<string>();
    for (const item of value.packages) {
      if (!this.record(item)) throw new Error('TRAVEL_PRODUCT_PACKAGE_INVALID');
      this.onlyKeys(
        item,
        [
          'id',
          'code',
          'name',
          'description',
          'terms',
          'pricingUnit',
          'currency',
          'tiers',
          'inclusions',
          'exclusions',
          'meetingPoints',
          'addOns',
          'itineraries',
        ],
        'TRAVEL_PRODUCT_PACKAGE_INVALID',
      );
      // Published revisions created before PackageExclusion existed remain readable.
      if (item.exclusions === undefined) item.exclusions = [];
      if (
        !UUID.test(String(item.id)) ||
        !['A', 'B', 'C'].includes(String(item.code)) ||
        codes.has(String(item.code))
      ) {
        throw new Error('TRAVEL_PRODUCT_PACKAGE_INVALID');
      }
      codes.add(String(item.code));
      this.text(item.name, 180, 'TRAVEL_PRODUCT_PACKAGE_INVALID', true);
      this.nullableText(item.description, 5000, 'TRAVEL_PRODUCT_PACKAGE_INVALID');
      this.nullableText(item.terms, 10000, 'TRAVEL_PRODUCT_PACKAGE_INVALID');
      if (item.pricingUnit !== 'PER_PARTICIPANT' || item.currency !== 'IDR') {
        throw new Error('TRAVEL_PRODUCT_PACKAGE_INVALID');
      }
      if (!Array.isArray(item.tiers) || item.tiers.length < 1)
        throw new Error('TRAVEL_PRODUCT_TIERS_INVALID');
      for (const tier of item.tiers) {
        if (!this.record(tier)) throw new Error('TRAVEL_PRODUCT_TIER_INVALID');
        this.onlyKeys(
          tier,
          ['id', 'minParticipants', 'maxParticipants', 'unitAmount'],
          'TRAVEL_PRODUCT_TIER_INVALID',
        );
        if (
          !UUID.test(String(tier.id)) ||
          !Number.isSafeInteger(tier.minParticipants) ||
          Number(tier.minParticipants) < 1 ||
          (tier.maxParticipants !== null &&
            tier.maxParticipants !== undefined &&
            (!Number.isSafeInteger(tier.maxParticipants) ||
              Number(tier.maxParticipants) < Number(tier.minParticipants))) ||
          typeof tier.unitAmount !== 'string' ||
          !WHOLE_IDR.test(tier.unitAmount)
        ) {
          throw new Error('TRAVEL_PRODUCT_TIER_INVALID');
        }
      }
      this.validatePackageChildren(item);
    }
    return value;
  }

  private validatePackageChildren(pkg: RecordValue) {
    const inclusions = pkg.inclusions;
    if (!Array.isArray(inclusions) || inclusions.length > 100)
      throw new Error('TRAVEL_PRODUCT_INCLUSIONS_INVALID');
    for (const item of inclusions) {
      if (!this.record(item)) throw new Error('TRAVEL_PRODUCT_INCLUSION_INVALID');
      this.onlyKeys(
        item,
        ['title', 'description', 'sortOrder'],
        'TRAVEL_PRODUCT_INCLUSION_INVALID',
      );
      this.text(item.title, 180, 'TRAVEL_PRODUCT_INCLUSION_INVALID', true);
      this.nullableText(item.description, 2000, 'TRAVEL_PRODUCT_INCLUSION_INVALID');
      if (!Number.isSafeInteger(item.sortOrder) || Number(item.sortOrder) < 0)
        throw new Error('TRAVEL_PRODUCT_INCLUSION_INVALID');
    }

    const exclusions = pkg.exclusions;
    if (!Array.isArray(exclusions) || exclusions.length > 100)
      throw new Error('TRAVEL_PRODUCT_EXCLUSIONS_INVALID');
    for (const item of exclusions) {
      if (!this.record(item)) throw new Error('TRAVEL_PRODUCT_EXCLUSION_INVALID');
      this.onlyKeys(
        item,
        ['title', 'description', 'sortOrder'],
        'TRAVEL_PRODUCT_EXCLUSION_INVALID',
      );
      this.text(item.title, 180, 'TRAVEL_PRODUCT_EXCLUSION_INVALID', true);
      this.nullableText(item.description, 2000, 'TRAVEL_PRODUCT_EXCLUSION_INVALID');
      if (!Number.isSafeInteger(item.sortOrder) || Number(item.sortOrder) < 0)
        throw new Error('TRAVEL_PRODUCT_EXCLUSION_INVALID');
    }

    const meetingPoints = pkg.meetingPoints;
    if (!Array.isArray(meetingPoints) || meetingPoints.length > 100)
      throw new Error('TRAVEL_PRODUCT_MEETING_POINTS_INVALID');
    for (const item of meetingPoints) {
      if (!this.record(item)) throw new Error('TRAVEL_PRODUCT_MEETING_POINT_INVALID');
      this.onlyKeys(
        item,
        ['id', 'code', 'name', 'address', 'additionalFeePerParticipant', 'currency'],
        'TRAVEL_PRODUCT_MEETING_POINT_INVALID',
      );
      if (!UUID.test(String(item.id))) throw new Error('TRAVEL_PRODUCT_MEETING_POINT_INVALID');
      this.text(item.code, 64, 'TRAVEL_PRODUCT_MEETING_POINT_INVALID', true);
      this.text(item.name, 180, 'TRAVEL_PRODUCT_MEETING_POINT_INVALID', true);
      this.text(item.address, 5000, 'TRAVEL_PRODUCT_MEETING_POINT_INVALID', true);
      if (
        typeof item.additionalFeePerParticipant !== 'string' ||
        !WHOLE_IDR.test(item.additionalFeePerParticipant) ||
        item.currency !== 'IDR' ||
        item.currency !== pkg.currency
      )
        throw new Error('TRAVEL_PRODUCT_MEETING_POINT_INVALID');
    }

    const addOns = pkg.addOns;
    if (!Array.isArray(addOns) || addOns.length > 100)
      throw new Error('TRAVEL_PRODUCT_ADD_ONS_INVALID');
    const addOnIds = new Set<string>();
    for (const item of addOns) {
      if (!this.record(item)) throw new Error('TRAVEL_PRODUCT_ADD_ON_INVALID');
      this.onlyKeys(
        item,
        [
          'productAddOnId',
          'addOnId',
          'code',
          'name',
          'pricingUnit',
          'unitAmount',
          'currency',
          'minQuantity',
          'maxQuantity',
          'eligibleDepartureIds',
        ],
        'TRAVEL_PRODUCT_ADD_ON_INVALID',
      );
      if (
        !UUID.test(String(item.productAddOnId)) ||
        !UUID.test(String(item.addOnId)) ||
        addOnIds.has(String(item.productAddOnId))
      )
        throw new Error('TRAVEL_PRODUCT_ADD_ON_INVALID');
      addOnIds.add(String(item.productAddOnId));
      this.text(item.code, 64, 'TRAVEL_PRODUCT_ADD_ON_INVALID', true);
      this.text(item.name, 180, 'TRAVEL_PRODUCT_ADD_ON_INVALID', true);
      if (
        !['PER_PARTICIPANT', 'PER_BOOKING', 'PER_UNIT', 'PER_GUIDE'].includes(
          String(item.pricingUnit),
        ) ||
        typeof item.unitAmount !== 'string' ||
        !WHOLE_IDR.test(item.unitAmount) ||
        item.currency !== 'IDR' ||
        item.currency !== pkg.currency ||
        !Number.isSafeInteger(item.minQuantity) ||
        Number(item.minQuantity) < 0 ||
        (item.maxQuantity !== null &&
          item.maxQuantity !== undefined &&
          (!Number.isSafeInteger(item.maxQuantity) ||
            Number(item.maxQuantity) < Number(item.minQuantity))) ||
        !Array.isArray(item.eligibleDepartureIds) ||
        item.eligibleDepartureIds.some((id) => typeof id !== 'string' || !UUID.test(id)) ||
        new Set(item.eligibleDepartureIds).size !== item.eligibleDepartureIds.length
      ) {
        throw new Error('TRAVEL_PRODUCT_ADD_ON_INVALID');
      }
    }

    const itineraries = pkg.itineraries;
    if (!Array.isArray(itineraries) || itineraries.length > 100)
      throw new Error('TRAVEL_PRODUCT_ITINERARIES_INVALID');
    const itineraryIds = new Set<string>();
    for (const item of itineraries) {
      if (!this.record(item)) throw new Error('TRAVEL_PRODUCT_ITINERARY_INVALID');
      this.onlyKeys(
        item,
        ['id', 'title', 'summary', 'durationDays', 'days'],
        'TRAVEL_PRODUCT_ITINERARY_INVALID',
      );
      if (
        !UUID.test(String(item.id)) ||
        itineraryIds.has(String(item.id)) ||
        !Number.isSafeInteger(item.durationDays) ||
        Number(item.durationDays) < 1 ||
        Number(item.durationDays) > 365 ||
        !Array.isArray(item.days) ||
        item.days.length !== Number(item.durationDays)
      )
        throw new Error('TRAVEL_PRODUCT_ITINERARY_INVALID');
      itineraryIds.add(String(item.id));
      this.text(item.title, 200, 'TRAVEL_PRODUCT_ITINERARY_INVALID', true);
      this.nullableText(item.summary, 5000, 'TRAVEL_PRODUCT_ITINERARY_INVALID');
      const dayNumbers = new Set<number>();
      for (const day of item.days) {
        if (!this.record(day)) throw new Error('TRAVEL_PRODUCT_ITINERARY_DAY_INVALID');
        this.onlyKeys(
          day,
          ['dayNumber', 'title', 'description', 'items'],
          'TRAVEL_PRODUCT_ITINERARY_DAY_INVALID',
        );
        if (
          !Number.isSafeInteger(day.dayNumber) ||
          Number(day.dayNumber) < 1 ||
          Number(day.dayNumber) > Number(item.durationDays) ||
          dayNumbers.has(Number(day.dayNumber)) ||
          !Array.isArray(day.items)
        )
          throw new Error('TRAVEL_PRODUCT_ITINERARY_DAY_INVALID');
        dayNumbers.add(Number(day.dayNumber));
        this.text(day.title, 200, 'TRAVEL_PRODUCT_ITINERARY_DAY_INVALID', true);
        this.nullableText(day.description, 5000, 'TRAVEL_PRODUCT_ITINERARY_DAY_INVALID');
        for (const child of day.items) {
          if (!this.record(child)) throw new Error('TRAVEL_PRODUCT_ITINERARY_ITEM_INVALID');
          this.onlyKeys(
            child,
            ['sortOrder', 'timeLabel', 'title', 'description'],
            'TRAVEL_PRODUCT_ITINERARY_ITEM_INVALID',
          );
          if (!Number.isSafeInteger(child.sortOrder) || Number(child.sortOrder) < 0)
            throw new Error('TRAVEL_PRODUCT_ITINERARY_ITEM_INVALID');
          this.nullableText(child.timeLabel, 80, 'TRAVEL_PRODUCT_ITINERARY_ITEM_INVALID');
          this.text(child.title, 200, 'TRAVEL_PRODUCT_ITINERARY_ITEM_INVALID', true);
          this.nullableText(child.description, 5000, 'TRAVEL_PRODUCT_ITINERARY_ITEM_INVALID');
        }
      }
      if (dayNumbers.size !== Number(item.durationDays))
        throw new Error('TRAVEL_PRODUCT_ITINERARY_DAY_INVALID');
    }

    const tiers = pkg.tiers as Array<RecordValue>;
    const sorted = [...tiers].sort((a, b) => Number(a.minParticipants) - Number(b.minParticipants));
    for (let index = 1; index < sorted.length; index += 1) {
      const previous = sorted[index - 1]!;
      const current = sorted[index]!;
      if (
        previous.maxParticipants === null ||
        previous.maxParticipants === undefined ||
        Number(previous.maxParticipants) >= Number(current.minParticipants)
      ) {
        throw new Error('TRAVEL_PRODUCT_TIER_OVERLAP');
      }
    }
  }

  private validateEditorialRows(value: unknown, kind: 'facility' | 'requirement') {
    const code =
      kind === 'facility'
        ? 'TRAVEL_PRODUCT_FACILITIES_INVALID'
        : 'TRAVEL_PRODUCT_REQUIREMENTS_INVALID';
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
    // Historical published revisions may still contain this inert field; new snapshots never write or read it.
    this.onlyKeys(
      value,
      ['id', 'slug', 'name', 'region', 'registeredAddressPolicy'],
      'TRAVEL_PRODUCT_DESTINATION_INVALID',
    );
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
    if (
      value.canonicalPath !== undefined &&
      value.canonicalPath !== null &&
      (typeof value.canonicalPath !== 'string' ||
        !/^\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/.test(value.canonicalPath))
    ) {
      throw new Error('TRAVEL_PRODUCT_SEO_INVALID');
    }
  }

  private nullableText(value: unknown, max: number, code: string) {
    if (value !== undefined && value !== null) this.text(value, max, code);
  }
  private text(value: unknown, max: number, code: string, required = false) {
    if (
      typeof value !== 'string' ||
      (required && !value.trim()) ||
      value.length > max ||
      /<\/?[a-z][^>]*>/i.test(value)
    ) {
      throw new Error(code);
    }
  }
  private onlyKeys(
    value: RecordValue,
    allowed: string[],
    code = 'TRAVEL_PRODUCT_SNAPSHOT_FIELD_INVALID',
  ) {
    if (Object.keys(value).some((key) => !allowed.includes(key))) throw new Error(code);
  }
  private record(value: unknown): value is RecordValue {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }
}
