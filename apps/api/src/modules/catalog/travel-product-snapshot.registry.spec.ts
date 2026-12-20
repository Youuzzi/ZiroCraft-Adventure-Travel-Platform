import { describe, expect, it } from 'vitest';
import { TravelProductSnapshotRegistry } from './travel-product-snapshot.registry.js';

const validDraft = {
  schemaVersion: 1,
  templateVersion: 1,
  content: {
    title: 'Pendakian Gunung A',
    shortDescription: 'Petualangan alam.',
    description: 'Perjalanan bersama pemandu NUN ADVENTURE.',
    highlights: [{ title: 'Pemandu', description: 'Tim berpengalaman.' }],
  },
  seo: { title: 'Pendakian Gunung A', description: 'Informasi perjalanan.', canonicalPath: '/trip/gunung-a' },
};

const uuid = '123e4567-e89b-42d3-a456-426614174000';

describe('TravelProductSnapshotRegistry', () => {
  const registry = new TravelProductSnapshotRegistry();

  it('accepts the fixed schemaVersion 1 editorial draft and SEO fields', () => {
    expect(registry.validateDraft(validDraft)).toEqual(validDraft);
  });

  it('rejects unknown versions, fields, and markup', () => {
    expect(() => registry.validateDraft({ ...validDraft, schemaVersion: 2 })).toThrow('TRAVEL_PRODUCT_SNAPSHOT_INVALID');
    expect(() => registry.validateDraft({ ...validDraft, extra: true })).toThrow('TRAVEL_PRODUCT_SNAPSHOT_FIELD_INVALID');
    expect(() => registry.validateDraft({ ...validDraft, content: { ...validDraft.content, html: '<b>x</b>' } }))
      .toThrow('TRAVEL_PRODUCT_SNAPSHOT_FIELD_INVALID');
    expect(() => registry.validateDraft({ ...validDraft, content: { ...validDraft.content, title: '<script>x</script>' } }))
      .toThrow('TRAVEL_PRODUCT_TITLE_INVALID');
  });

  it('validates facilities, requirements, and safety notices in editorial content', () => {
    const value = { ...validDraft, content: { ...validDraft.content,
      facilities: [{ name: 'Tenda', description: 'Tenda untuk peserta.', isIncluded: true }],
      requirements: [{ title: 'Sepatu', description: 'Sepatu trekking.', isMandatory: true }],
      safetyNotices: [{ title: 'Cuaca', content: 'Ikuti arahan guide.', severity: 'WARNING' }],
    } };
    expect(registry.validateDraft(value)).toEqual(value);
    expect(() => registry.validateDraft({ ...value, content: { ...value.content, safetyNotices: [{ title: 'x', content: 'y', severity: 'BAD' }] } }))
      .toThrow('TRAVEL_PRODUCT_SAFETY_NOTICE_INVALID');
  });

  it('rejects unsafe SEO paths and markup', () => {
    expect(() => registry.validateDraft({ ...validDraft, seo: { canonicalPath: 'https://example.com' } }))
      .toThrow('TRAVEL_PRODUCT_SEO_INVALID');
  });

  it('validates a published projection with embedded package tiers and currency', () => {
    const snapshot = {
      ...validDraft,
      destinations: [{ id: uuid, slug: 'gunung-a', name: 'Gunung A', region: 'Jawa Barat' }],
      experienceCategories: [{ id: uuid, slug: 'camping', name: 'Camping' }],
      packages: [{
        id: uuid, code: 'A', name: 'Paket A', description: null, terms: null,
        pricingUnit: 'PER_PARTICIPANT', currency: 'IDR',
        tiers: [{ id: uuid, minParticipants: 1, maxParticipants: null, unitAmount: '250000.00' }],
        inclusions: [], meetingPoints: [], addOns: [], itineraries: [],
      }],
    };
    expect(registry.validatePublished(snapshot)).toEqual(snapshot);
  });

  it('rejects duplicate package slots and malformed tier money', () => {
    const pkg = {
      id: uuid, code: 'A', name: 'Paket A', description: null, terms: null,
      pricingUnit: 'PER_PARTICIPANT', currency: 'IDR',
      tiers: [{ id: uuid, minParticipants: 1, maxParticipants: null, unitAmount: '250000.00' }],
      inclusions: [], meetingPoints: [], addOns: [], itineraries: [],
    };
    const base = { ...validDraft, destinations: [], experienceCategories: [], packages: [pkg] };
    expect(() => registry.validatePublished({ ...base, packages: [pkg, { ...pkg }] }))
      .toThrow('TRAVEL_PRODUCT_PACKAGE_INVALID');
    expect(() => registry.validatePublished({
      ...base, packages: [{ ...pkg, tiers: [{ ...pkg.tiers[0], unitAmount: '1e6' }] }],
    })).toThrow('TRAVEL_PRODUCT_TIER_INVALID');
  });
});
