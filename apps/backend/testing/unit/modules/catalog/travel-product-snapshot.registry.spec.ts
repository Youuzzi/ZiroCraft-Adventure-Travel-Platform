import { describe, expect, it } from 'vitest';
import { TravelProductSnapshotRegistry } from '../../../../src/modules/catalog/travel-product-snapshot.registry.js';

const validDraft = {
  schemaVersion: 1,
  templateVersion: 1,
  content: {
    title: 'Pendakian Gunung A',
    shortDescription: 'Petualangan alam.',
    description: 'Perjalanan bersama pemandu NUN ADVENTURE.',
    highlights: [{ title: 'Pemandu', description: 'Tim berpengalaman.' }],
  },
  seo: {
    title: 'Pendakian Gunung A',
    description: 'Informasi perjalanan.',
    canonicalPath: '/trip/gunung-a',
  },
};

const uuid = '123e4567-e89b-42d3-a456-426614174000';

describe('TravelProductSnapshotRegistry', () => {
  const registry = new TravelProductSnapshotRegistry();

  it('accepts the fixed schemaVersion 1 editorial draft and SEO fields', () => {
    expect(registry.validateDraft(validDraft)).toEqual(validDraft);
  });

  it('merges partial editorial changes and preserves every omitted field', () => {
    const result = registry.mergeDraft(validDraft, {
      content: { description: 'Akses dan kondisi jalur terbaru.' },
      seo: { title: 'Informasi terkini Gunung A' },
    });
    expect(result.content.title).toBe(validDraft.content.title);
    expect(result.content.shortDescription).toBe(validDraft.content.shortDescription);
    expect(result.content.highlights).toEqual(validDraft.content.highlights);
    expect(result.content.description).toBe('Akses dan kondisi jalur terbaru.');
    expect(result.seo).toEqual({
      title: 'Informasi terkini Gunung A',
      description: validDraft.seo.description,
      canonicalPath: validDraft.seo.canonicalPath,
    });
  });

  it('rejects unknown versions, fields, and markup', () => {
    expect(() => registry.validateDraft({ ...validDraft, schemaVersion: 2 })).toThrow(
      'TRAVEL_PRODUCT_SNAPSHOT_INVALID',
    );
    expect(() => registry.validateDraft({ ...validDraft, extra: true })).toThrow(
      'TRAVEL_PRODUCT_SNAPSHOT_FIELD_INVALID',
    );
    expect(() =>
      registry.validateDraft({
        ...validDraft,
        content: { ...validDraft.content, html: '<b>x</b>' },
      }),
    ).toThrow('TRAVEL_PRODUCT_SNAPSHOT_FIELD_INVALID');
    expect(() =>
      registry.validateDraft({
        ...validDraft,
        content: { ...validDraft.content, title: '<script>x</script>' },
      }),
    ).toThrow('TRAVEL_PRODUCT_TITLE_INVALID');
  });

  it('validates facilities, requirements, and safety notices in editorial content', () => {
    const value = {
      ...validDraft,
      content: {
        ...validDraft.content,
        facilities: [{ name: 'Tenda', description: 'Tenda untuk peserta.', isIncluded: true }],
        requirements: [{ title: 'Sepatu', description: 'Sepatu trekking.', isMandatory: true }],
        safetyNotices: [{ title: 'Cuaca', content: 'Ikuti arahan guide.', severity: 'WARNING' }],
      },
    };
    expect(registry.validateDraft(value)).toEqual(value);
    expect(() =>
      registry.validateDraft({
        ...value,
        content: {
          ...value.content,
          safetyNotices: [{ title: 'x', content: 'y', severity: 'BAD' }],
        },
      }),
    ).toThrow('TRAVEL_PRODUCT_SAFETY_NOTICE_INVALID');
  });

  it('rejects unsafe SEO paths and markup', () => {
    expect(() =>
      registry.validateDraft({ ...validDraft, seo: { canonicalPath: 'https://example.com' } }),
    ).toThrow('TRAVEL_PRODUCT_SEO_INVALID');
  });

  it('keeps historical published snapshots readable without applying legacy destination policy', () => {
    const snapshot = {
      ...validDraft,
      destinations: [
        {
          id: uuid,
          slug: 'gunung-a',
          name: 'Gunung A',
          region: null,
          registeredAddressPolicy: 'REQUIRED',
        },
      ],
      experienceCategories: [],
      packages: [],
    };
    expect(registry.validatePublished(snapshot)).toEqual(snapshot);
  });

  it('validates a published projection with embedded package tiers and currency', () => {
    const snapshot = {
      ...validDraft,
      destinations: [{ id: uuid, slug: 'gunung-a', name: 'Gunung A', region: 'Jawa Barat' }],
      experienceCategories: [{ id: uuid, slug: 'camping', name: 'Camping' }],
      packages: [
        {
          id: uuid,
          code: 'A',
          name: 'Paket A',
          description: null,
          terms: null,
          pricingUnit: 'PER_PARTICIPANT',
          currency: 'IDR',
          tiers: [{ id: uuid, minParticipants: 1, maxParticipants: null, unitAmount: '250000.00' }],
          inclusions: [],
          exclusions: [],
          meetingPoints: [],
          addOns: [],
          itineraries: [],
        },
      ],
    };
    expect(registry.validatePublished(snapshot)).toEqual(snapshot);
  });

  it('validates the per-Trip participant address requirement and keeps it in the published snapshot', () => {
    const draft = { ...validDraft, participantRequirements: { registeredAddressRequired: true } };
    expect(registry.validateDraft(draft)).toEqual(draft);
    const published = {
      ...draft,
      destinations: [{ id: uuid, slug: 'gunung-a', name: 'Gunung A', region: null }],
      experienceCategories: [],
      packages: [],
    };
    expect(registry.validatePublished(published)).toEqual(published);
    expect(() =>
      registry.validateDraft({
        ...validDraft,
        participantRequirements: { registeredAddressRequired: 'true' },
      }),
    ).toThrow('TRAVEL_PRODUCT_PARTICIPANT_REQUIREMENTS_INVALID');
  });

  it('rejects duplicate package slots and malformed tier money', () => {
    const pkg = {
      id: uuid,
      code: 'A',
      name: 'Paket A',
      description: null,
      terms: null,
      pricingUnit: 'PER_PARTICIPANT',
      currency: 'IDR',
      tiers: [{ id: uuid, minParticipants: 1, maxParticipants: null, unitAmount: '250000.00' }],
      inclusions: [],
      meetingPoints: [],
      addOns: [],
      itineraries: [],
    };
    const base = { ...validDraft, destinations: [], experienceCategories: [], packages: [pkg] };
    expect(() => registry.validatePublished({ ...base, packages: [pkg, { ...pkg }] })).toThrow(
      'TRAVEL_PRODUCT_PACKAGE_INVALID',
    );
    expect(() =>
      registry.validatePublished({
        ...base,
        packages: [{ ...pkg, tiers: [{ ...pkg.tiers[0], unitAmount: '1e6' }] }],
      }),
    ).toThrow('TRAVEL_PRODUCT_TIER_INVALID');
    expect(() =>
      registry.validatePublished({
        ...base,
        packages: [{ ...pkg, currency: 'USD' }],
      }),
    ).toThrow('TRAVEL_PRODUCT_PACKAGE_INVALID');
    expect(() =>
      registry.validatePublished({
        ...base,
        packages: [{ ...pkg, tiers: [{ ...pkg.tiers[0], unitAmount: '250000.01' }] }],
      }),
    ).toThrow('TRAVEL_PRODUCT_TIER_INVALID');
  });
  it('validates every published package child against the V1 contract', () => {
    const pkg = {
      id: uuid,
      code: 'A',
      name: 'Paket A',
      description: null,
      terms: null,
      pricingUnit: 'PER_PARTICIPANT',
      currency: 'IDR',
      tiers: [{ id: uuid, minParticipants: 1, maxParticipants: null, unitAmount: '250000.00' }],
      inclusions: [{ title: 'Guide', description: null, sortOrder: 0 }],
      exclusions: [{ title: 'Transportasi asal', description: null, sortOrder: 0 }],
      meetingPoints: [
        {
          id: uuid,
          code: 'JKT',
          name: 'Jakarta',
          address: 'Jakarta',
          additionalFeePerParticipant: '0.00',
          currency: 'IDR',
        },
      ],
      addOns: [
        {
          productAddOnId: uuid,
          addOnId: '123e4567-e89b-42d3-a456-426614174001',
          code: 'PORTER',
          name: 'Porter',
          pricingUnit: 'PER_GUIDE',
          unitAmount: '100000.00',
          currency: 'IDR',
          minQuantity: 0,
          maxQuantity: 2,
          eligibleDepartureIds: [],
        },
      ],
      itineraries: [
        {
          id: '123e4567-e89b-42d3-a456-426614174002',
          title: 'Dua hari',
          summary: null,
          durationDays: 2,
          days: [
            {
              dayNumber: 1,
              title: 'Hari pertama',
              description: null,
              items: [{ sortOrder: 0, timeLabel: '08:00', title: 'Berangkat', description: null }],
            },
            { dayNumber: 2, title: 'Hari kedua', description: null, items: [] },
          ],
        },
      ],
    };
    expect(
      registry.validatePublished({
        ...validDraft,
        destinations: [],
        experienceCategories: [],
        packages: [pkg],
      }),
    ).toBeTruthy();
    expect(() =>
      registry.validatePublished({
        ...validDraft,
        destinations: [],
        experienceCategories: [],
        packages: [{ ...pkg, meetingPoints: [{ ...pkg.meetingPoints[0], currency: 'USD' }] }],
      }),
    ).toThrow('TRAVEL_PRODUCT_MEETING_POINT_INVALID');
    expect(() =>
      registry.validatePublished({
        ...validDraft,
        destinations: [],
        experienceCategories: [],
        packages: [{ ...pkg, addOns: [{ ...pkg.addOns[0], unitAmount: '100000.50' }] }],
      }),
    ).toThrow('TRAVEL_PRODUCT_ADD_ON_INVALID');
    expect(() =>
      registry.validatePublished({
        ...validDraft,
        destinations: [],
        experienceCategories: [],
        packages: [{ ...pkg, addOns: [{ ...pkg.addOns[0], unitAmount: '1e6' }] }],
      }),
    ).toThrow('TRAVEL_PRODUCT_ADD_ON_INVALID');
    expect(() =>
      registry.validatePublished({
        ...validDraft,
        destinations: [],
        experienceCategories: [],
        packages: [
          {
            ...pkg,
            itineraries: [
              {
                ...pkg.itineraries[0]!,
                days: [
                  { ...pkg.itineraries[0]!.days[0]!, dayNumber: 3 },
                  pkg.itineraries[0]!.days[1]!,
                ],
              },
            ],
          },
        ],
      }),
    ).toThrow('TRAVEL_PRODUCT_ITINERARY_DAY_INVALID');
  });

  it('normalizes legacy published packages without exclusions to an empty list', () => {
    const pkg = {
      id: uuid,
      code: 'A',
      name: 'Paket A',
      description: null,
      terms: null,
      pricingUnit: 'PER_PARTICIPANT',
      currency: 'IDR',
      tiers: [{ id: uuid, minParticipants: 1, maxParticipants: null, unitAmount: '250000.00' }],
      inclusions: [],
      meetingPoints: [],
      addOns: [],
      itineraries: [],
    };
    const result = registry.validatePublished({
      ...validDraft,
      destinations: [],
      experienceCategories: [],
      packages: [pkg],
    }) as { packages: Array<{ exclusions: unknown[] }> };
    expect(result.packages[0]?.exclusions).toEqual([]);
  });

  it('rejects malformed package exclusions', () => {
    const pkg = {
      id: uuid,
      code: 'A',
      name: 'Paket A',
      description: null,
      terms: null,
      pricingUnit: 'PER_PARTICIPANT',
      currency: 'IDR',
      tiers: [{ id: uuid, minParticipants: 1, maxParticipants: null, unitAmount: '250000.00' }],
      inclusions: [],
      exclusions: [{ title: '', description: null, sortOrder: 0 }],
      meetingPoints: [],
      addOns: [],
      itineraries: [],
    };
    expect(() =>
      registry.validatePublished({
        ...validDraft,
        destinations: [],
        experienceCategories: [],
        packages: [pkg],
      }),
    ).toThrow('TRAVEL_PRODUCT_EXCLUSION_INVALID');
  });

  it('rejects overlapping participant tiers in the published snapshot', () => {
    const pkg = {
      id: uuid,
      code: 'A',
      name: 'Paket A',
      description: null,
      terms: null,
      pricingUnit: 'PER_PARTICIPANT',
      currency: 'IDR',
      tiers: [
        { id: uuid, minParticipants: 1, maxParticipants: 5, unitAmount: '250000.00' },
        {
          id: '123e4567-e89b-42d3-a456-426614174001',
          minParticipants: 5,
          maxParticipants: null,
          unitAmount: '225000.00',
        },
      ],
      inclusions: [],
      meetingPoints: [],
      addOns: [],
      itineraries: [],
    };
    expect(() =>
      registry.validatePublished({
        ...validDraft,
        destinations: [],
        experienceCategories: [],
        packages: [pkg],
      }),
    ).toThrow('TRAVEL_PRODUCT_TIER_OVERLAP');
  });
});
