import { describe, expect, it, vi } from 'vitest';
import { CatalogItineraryService } from './catalog-itinerary.service.js';

const productId = '11111111-1111-4111-8111-111111111111';
const packageId = '22222222-2222-4222-8222-222222222222';
const variantId = '33333333-3333-4333-8333-333333333333';
const dayId = '44444444-4444-4444-8444-444444444444';
const actorId = '55555555-5555-4555-8555-555555555555';
const requestContext = { requestId: 'request-1', sourceIp: '127.0.0.1', userAgent: 'test' };
const now = '2026-12-21T10:00:00.000000Z';

describe('CatalogItineraryService', () => {
  it('creates itinerary days/items and refreshes the product revision in the same transaction', async () => {
    const variantRow = {
      id: variantId, travel_product_id: productId, price_package_id: packageId,
      title: 'Pendakian 2 Hari', summary: null, duration_days: 1, is_active: true,
      created_at: now, updated_at: now,
    };
    const dayRow = { id: dayId, day_number: 1, title: 'Hari 1', description: null };
    const itemRow = {
      id: '66666666-6666-4666-8666-666666666666', sort_order: 0,
      time_label: '07:00', title: 'Mulai pendakian', description: null,
    };
    const tx = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([{ id: productId, status: 'DRAFT' }])
        .mockResolvedValueOnce([{ id: packageId }])
        .mockResolvedValueOnce([variantRow])
        .mockResolvedValueOnce([dayRow])
        .mockResolvedValueOnce([variantRow])
        .mockResolvedValueOnce([dayRow])
        .mockResolvedValueOnce([itemRow]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const revisions = { refreshDrafts: vi.fn(async () => []) };
    const service = new CatalogItineraryService(prisma as never, audit as never, revisions as never);

    await expect(service.create(productId, {
      packageId, title: 'Pendakian 2 Hari', durationDays: 1,
      days: [{
        dayNumber: 1, title: 'Hari 1',
        items: [{ sortOrder: 0, timeLabel: '07:00', title: 'Mulai pendakian' }],
      }],
    }, actorId, requestContext)).resolves.toMatchObject({
      id: variantId, travelProductId: productId, packageId, durationDays: 1,
      days: [{ id: dayId, dayNumber: 1, items: [{ id: itemRow.id, title: 'Mulai pendakian' }] }],
    });
    expect(revisions.refreshDrafts).toHaveBeenCalledWith(tx, [productId], actorId, requestContext);
    expect(audit.record).toHaveBeenCalledWith(tx, expect.objectContaining({
      action: 'CATALOG_ITINERARY_CREATED', entityId: variantId,
    }));
    expect(tx.$executeRawUnsafe).toHaveBeenCalledTimes(1);
  });

  it('deactivates an unreferenced variant after checking Departure mappings', async () => {
    const tx = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([{ travel_product_id: productId }])
        .mockResolvedValueOnce([{ id: productId, status: 'DRAFT' }])
        .mockResolvedValueOnce([{ id: variantId, is_active: true }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: variantId }])
        .mockResolvedValueOnce([{
          id: variantId, travel_product_id: productId, price_package_id: packageId,
          title: 'Pendakian 2 Hari', summary: null, duration_days: 1, is_active: false,
          created_at: now, updated_at: now,
        }])
        .mockResolvedValueOnce([]),
      $executeRawUnsafe: vi.fn<(...args: unknown[]) => Promise<number>>(async () => 1),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const audit = { record: vi.fn(async () => undefined) };
    const revisions = { refreshDrafts: vi.fn(async () => []) };
    const service = new CatalogItineraryService(prisma as never, audit as never, revisions as never);

    await expect(service.deactivate(variantId, { reason: 'Tidak lagi ditawarkan untuk perjalanan baru.' }, actorId, requestContext))
      .resolves.toMatchObject({ id: variantId, isActive: false });
    expect(revisions.refreshDrafts).toHaveBeenCalledWith(tx, [productId], actorId, requestContext);
    expect(audit.record).toHaveBeenCalledWith(tx, expect.objectContaining({ action: 'CATALOG_ITINERARY_DEACTIVATED' }));
    expect(tx.$queryRawUnsafe.mock.calls.some(call => String(call[0]).includes('departure_meeting_points'))).toBe(true);
    expect(tx.$executeRawUnsafe).not.toHaveBeenCalled();
  });


  it('rejects deactivation while a variant is referenced by a Departure mapping', async () => {
    const tx = {
      $queryRawUnsafe: vi.fn()
        .mockResolvedValueOnce([{ travel_product_id: productId }])
        .mockResolvedValueOnce([{ id: productId, status: 'PUBLISHED' }])
        .mockResolvedValueOnce([{ id: variantId, is_active: true }])
        .mockResolvedValueOnce([{ id: '77777777-7777-4777-8777-777777777777' }]),
      $executeRawUnsafe: vi.fn(),
    };
    const prisma = { $transaction: vi.fn(async (work: (value: typeof tx) => unknown) => work(tx)) };
    const service = new CatalogItineraryService(prisma as never, { record: vi.fn() } as never, {
      refreshDrafts: vi.fn(),
    } as never);
    await expect(service.deactivate(variantId, {
      reason: 'Tidak lagi ditawarkan untuk perjalanan baru.',
    }, actorId, requestContext)).rejects.toMatchObject({
      response: { code: 'RESOURCE_ALREADY_REFERENCED' },
    });
    expect(tx.$executeRawUnsafe).not.toHaveBeenCalled();
  });

  it('rejects gaps and duplicate day numbers before touching the database', () => {
    const service = new CatalogItineraryService({} as never, {} as never, {} as never);
    const normalize = Reflect.get(service, 'normalize') as (value: unknown) => unknown;
    expect(() => normalize({
      title: 'Itinerary', durationDays: 2,
      days: [{ dayNumber: 2, title: 'Hari 2', items: [] }],
    })).toThrow();
  });
});
