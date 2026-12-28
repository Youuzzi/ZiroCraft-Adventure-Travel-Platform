import { describe, expect, it, vi } from 'vitest';
import { CmsSourceService } from '../../../../src/modules/cms/cms-source.service.js';

const context = { requestId: 'request' };
function createFaqReplayHarness() {
  const records = new Map<
    string,
    { requestHash: string; snapshot: unknown | null; expired: boolean }
  >();
  let faqInserts = 0;
  let currentQuestion = 'Question';
  const audit = { record: vi.fn(async () => undefined) };
  const tx = {
    $queryRaw: vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const sql = strings.join('?');
      if (sql.includes('INSERT INTO idempotency_records')) {
        const recordKey = `${String(values[0])}:${String(values[1])}`;
        if (records.has(recordKey)) return [];
        records.set(recordKey, { requestHash: String(values[2]), snapshot: null, expired: false });
        return [{ id: 'idempotency-row' }];
      }
      if (sql.includes('SELECT request_hash,expires_at')) {
        const row = records.get(`${String(values[0])}:${String(values[1])}`);
        return row ? [{ request_hash: row.requestHash, expired: row.expired }] : [];
      }
      if (sql.includes('SELECT response_snapshot')) {
        const row = records.get(`${String(values[0])}:${String(values[1])}`);
        return row ? [{ response_snapshot: row.snapshot }] : [];
      }
      if (sql.includes('SELECT id FROM faq_items WHERE sort_order')) return [];
      if (sql.includes('INSERT INTO faq_items')) {
        faqInserts += 1;
        currentQuestion = String(values[1]);
        return [
          {
            id: String(values[0]),
            question: String(values[1]),
            answer: String(values[2]),
            category: values[3],
            sort_order: values[4],
            is_published: values[5],
            created_at: 'first-created',
            updated_at: 'first-updated',
          },
        ];
      }
      return [];
    }),
    $executeRaw: vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const sql = strings.join('?');
      if (sql.includes('UPDATE idempotency_records SET response_snapshot')) {
        const row = records.get(`${String(values[1])}:${String(values[2])}`);
        if (!row || row.snapshot !== null) return 0;
        row.snapshot = JSON.parse(String(values[0]));
        return 1;
      }
      return 0;
    }),
  };
  let transactionQueue = Promise.resolve();
  const prisma = {
    $transaction: vi.fn(async (work: (executor: typeof tx) => unknown) => {
      const previous = transactionQueue;
      let release!: () => void;
      transactionQueue = new Promise<void>((resolve) => {
        release = resolve;
      });
      await previous;
      try {
        return await work(tx);
      } finally {
        release();
      }
    }),
  };
  return {
    service: new CmsSourceService(prisma as never, audit as never),
    records,
    faqInserts: () => faqInserts,
    audit,
    mutateCurrent: () => {
      currentQuestion = 'Changed current database state';
    },
    currentQuestion: () => currentQuestion,
  };
}
function stubResolvedMethod(target: object, key: string, value: unknown) {
  Reflect.set(target, key, vi.fn().mockResolvedValue(value));
}

describe('CmsSourceService input boundaries', () => {
  it('rejects legacy parentId payloads because navigation is flat', async () => {
    const tx = vi.fn();
    const svc = new CmsSourceService({ $transaction: tx } as never, { record: vi.fn() } as never);
    const item = {
      id: '00000000-0000-4000-8000-000000000001',
      parentId: null,
      label: 'Item',
      targetType: 'PAGE' as const,
      targetValue: 'home',
      sortOrder: 0,
      isActive: true,
    };
    await expect(
      svc.replaceNavigation(
        '00000000-0000-4000-8000-000000000002',
        [item] as never,
        'user',
        'idempotency-key',
        context,
      ),
    ).rejects.toMatchObject({ response: { code: 'CMS_NAVIGATION_ITEM_INVALID' } });
    expect(tx).not.toHaveBeenCalled();
  });

  it('preserves idempotency hashes for existing parentless navigation requests', async () => {
    const menuId = '00000000-0000-4000-8000-000000000002';
    const tx = { $queryRaw: vi.fn().mockResolvedValue([{ id: menuId }]) };
    const service = new CmsSourceService(
      { $transaction: vi.fn((work: (executor: typeof tx) => unknown) => work(tx)) } as never,
      { record: vi.fn() } as never,
    );
    const consume = vi.fn().mockResolvedValue(true);
    Reflect.set(service, 'consumeIdempotency', consume);
    stubResolvedMethod(service, 'loadResponseSnapshot', []);
    const item = {
      label: 'Existing item',
      targetType: 'URL' as const,
      targetValue: 'https://example.test',
      sortOrder: 0,
      isActive: true,
    };
    await service.replaceNavigation(menuId, [item], 'user', 'existing-navigation-key', context);
    const hash = Reflect.get(service, 'hash') as (value: unknown) => string;
    expect(consume.mock.calls[0]?.[3]).toBe(hash([{ ...item, parentId: null }]));
  });

  it('rejects non-HTTPS navigation targets without touching storage', async () => {
    const tx = vi.fn();
    const svc = new CmsSourceService({ $transaction: tx } as never, { record: vi.fn() } as never);
    await expect(
      svc.replaceNavigation(
        '00000000-0000-4000-8000-000000000002',
        [
          {
            label: 'Bad',
            targetType: 'URL',
            targetValue: 'javascript:alert(1)',
            sortOrder: 0,
            isActive: true,
          },
        ],
        'user',
        'idempotency-key',
        context,
      ),
    ).rejects.toMatchObject({ response: { code: 'CMS_NAVIGATION_TARGET_INVALID' } });
    expect(tx).not.toHaveBeenCalled();
  });

  it('rejects duplicate navigation IDs and sort positions before storage access', async () => {
    const tx = vi.fn();
    const svc = new CmsSourceService({ $transaction: tx } as never, { record: vi.fn() } as never);
    const id = '00000000-0000-4000-8000-000000000001';
    const item = {
      id,
      label: 'Item',
      targetType: 'PAGE' as const,
      targetValue: 'home',
      sortOrder: 0,
      isActive: true,
    };
    await expect(
      svc.replaceNavigation(
        '00000000-0000-4000-8000-000000000003',
        [item, item],
        'user',
        'idempotency-key',
        context,
      ),
    ).rejects.toMatchObject({ response: { code: 'CMS_NAVIGATION_ORDER_INVALID' } });
    await expect(
      svc.replaceNavigation(
        '00000000-0000-4000-8000-000000000003',
        [item, { ...item, id: '00000000-0000-4000-8000-000000000002' }],
        'user',
        'idempotency-key',
        context,
      ),
    ).rejects.toMatchObject({ response: { code: 'CMS_NAVIGATION_ORDER_INVALID' } });
    expect(tx).not.toHaveBeenCalled();
  });

  it('rejects PAGE navigation targets unless the Page has a published revision', async () => {
    const menuId = '00000000-0000-4000-8000-000000000052';
    const tx = {
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([]) // Navigation advisory lock
        .mockResolvedValueOnce([{ id: menuId }]) // Menu lock
        .mockResolvedValueOnce([]), // No published Page revision
      $executeRaw: vi.fn().mockResolvedValue(0),
    };
    const service = new CmsSourceService(
      { $transaction: vi.fn((work: (executor: typeof tx) => unknown) => work(tx)) } as never,
      { record: vi.fn() } as never,
    );
    stubResolvedMethod(service, 'consumeIdempotency', false);
    await expect(
      service.replaceNavigation(
        menuId,
        [
          {
            label: 'About',
            targetType: 'PAGE',
            targetValue: 'about',
            sortOrder: 0,
            isActive: true,
          },
        ],
        'user',
        'published-page-key',
        context,
      ),
    ).rejects.toMatchObject({ response: { code: 'CMS_NAVIGATION_PAGE_TARGET_INVALID' } });
    const pageLookup = tx.$queryRaw.mock.calls[2];
    expect(pageLookup?.[0].join(' ')).toContain("page.status='PUBLISHED'");
    expect(pageLookup?.[0].join(' ')).toContain("revision.publication_state='PUBLISHED'");
  });

  it('accepts HTTP and HTTPS absolute URLs for navigation', () => {
    const validate = Reflect.get(
      new CmsSourceService({} as never, {} as never),
      'validateNavigationTarget',
    ) as (type: string, value: string) => void;
    expect(() => validate('URL', 'http://example.test/contact')).not.toThrow();
    expect(() => validate('URL', 'https://example.test/contact')).not.toThrow();
  });

  it('accepts only the allowlisted TRIP_CATALOG system route', () => {
    const validate = Reflect.get(
      new CmsSourceService({} as never, {} as never),
      'validateNavigationTarget',
    ) as (type: string, value: string) => void;
    expect(() => validate('SYSTEM_ROUTE', 'TRIP_CATALOG')).not.toThrow();
    expect(() => validate('SYSTEM_ROUTE', 'ADMIN_DATABASE')).toThrow();
    expect(() => validate('SYSTEM_ROUTE', '/trips')).toThrow();
  });

  it('rejects non-HTTP(S), credential-bearing, and unknown navigation targets', () => {
    const validate = Reflect.get(
      new CmsSourceService({} as never, {} as never),
      'validateNavigationTarget',
    ) as (type: string, value: string) => void;
    for (const value of [
      'javascript:alert(1)',
      'mailto:test@example.test',
      'https://user:pass@example.test',
    ]) {
      expect(() => validate('URL', value)).toThrow();
    }
    expect(() => validate('UNKNOWN', 'value')).toThrow();
  });

  it('rejects whitespace-only idempotency keys', async () => {
    const svc = new CmsSourceService(
      { $transaction: vi.fn() } as never,
      { record: vi.fn() } as never,
    );
    await expect(svc.reorderFaq([], 'user', '        ', context)).rejects.toMatchObject({
      response: { code: 'IDEMPOTENCY_KEY_REQUIRED' },
    });
  });

  it('rejects duplicate FAQ ordering IDs before starting a transaction', async () => {
    const tx = vi.fn();
    const svc = new CmsSourceService({ $transaction: tx } as never, { record: vi.fn() } as never);
    await expect(
      svc.reorderFaq(
        ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001'],
        'user',
        'idempotency-key',
        context,
      ),
    ).rejects.toMatchObject({ response: { code: 'CMS_FAQ_REORDER_INVALID' } });
    expect(tx).not.toHaveBeenCalled();
  });

  it('rejects a duplicate FAQ sort position under the ordering transaction lock', async () => {
    const tx = {
      $executeRaw: vi.fn().mockResolvedValue(0),
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([]) // FAQ ordering advisory lock
        .mockResolvedValueOnce([]) // idempotency advisory lock
        .mockResolvedValueOnce([{ id: 'idempotency-record' }]) // idempotency insert
        .mockResolvedValueOnce([{ id: 'existing-faq' }]), // duplicate sort order
    };
    const prisma = { $transaction: vi.fn((work: (value: typeof tx) => unknown) => work(tx)) };
    const svc = new CmsSourceService(prisma as never, { record: vi.fn() } as never);
    await expect(
      svc.createFaq(
        { question: 'Question', answer: 'Answer', sortOrder: 2, isPublished: false },
        'user',
        'idempotency-key',
        context,
      ),
    ).rejects.toMatchObject({ response: { code: 'CMS_FAQ_SORT_ORDER_CONFLICT' } });
  });

  it('returns the original FAQ create snapshot on replay without a second mutation or audit', async () => {
    const h = createFaqReplayHarness();
    const input = {
      question: 'Question',
      answer: 'First answer',
      sortOrder: 3,
      isPublished: false,
    };
    const first = await h.service.createFaq(input, 'user', 'faq-create-key', context);
    h.mutateCurrent();
    const replay = await h.service.createFaq(input, 'user', 'faq-create-key', context);
    expect(replay).toEqual(first);
    expect(h.currentQuestion()).toBe('Changed current database state');
    expect(h.faqInserts()).toBe(1);
    expect(h.audit.record).toHaveBeenCalledTimes(1);
  });

  it('coalesces concurrent same-key FAQ create requests to one business mutation', async () => {
    const h = createFaqReplayHarness();
    const input = {
      question: 'Concurrent question',
      answer: 'Answer',
      sortOrder: 7,
      isPublished: false,
    };
    const [first, second] = await Promise.all([
      h.service.createFaq(input, 'user', 'faq-concurrent-key', context),
      h.service.createFaq(input, 'user', 'faq-concurrent-key', context),
    ]);
    expect(second).toEqual(first);
    expect(h.faqInserts()).toBe(1);
    expect(h.audit.record).toHaveBeenCalledTimes(1);
  });

  it('fails closed for a legacy FAQ idempotency record without a response snapshot', async () => {
    const h = createFaqReplayHarness();
    const input = { question: 'Question', answer: 'Answer', sortOrder: 4, isPublished: false };
    await h.service.createFaq(input, 'user', 'faq-create-key', context);
    [...h.records.values()][0]!.snapshot = null;
    await expect(
      h.service.createFaq(input, 'user', 'faq-create-key', context),
    ).rejects.toMatchObject({ response: { code: 'IDEMPOTENCY_RESULT_UNAVAILABLE' } });
    expect(h.faqInserts()).toBe(1);
    expect(h.audit.record).toHaveBeenCalledTimes(1);
  });

  it('rejects changed FAQ payload and expired keys before another mutation', async () => {
    const conflictHarness = createFaqReplayHarness();
    await conflictHarness.service.createFaq(
      { question: 'Question', answer: 'Original', sortOrder: 5, isPublished: false },
      'user',
      'faq-create-key',
      context,
    );
    await expect(
      conflictHarness.service.createFaq(
        { question: 'Question', answer: 'Changed', sortOrder: 5, isPublished: false },
        'user',
        'faq-create-key',
        context,
      ),
    ).rejects.toMatchObject({ response: { code: 'IDEMPOTENCY_CONFLICT' } });
    expect(conflictHarness.faqInserts()).toBe(1);
    expect(conflictHarness.audit.record).toHaveBeenCalledTimes(1);

    const expiredHarness = createFaqReplayHarness();
    await expiredHarness.service.createFaq(
      { question: 'Question', answer: 'Original', sortOrder: 6, isPublished: false },
      'user',
      'faq-create-key',
      context,
    );
    [...expiredHarness.records.values()][0]!.expired = true;
    await expect(
      expiredHarness.service.createFaq(
        { question: 'Question', answer: 'Original', sortOrder: 6, isPublished: false },
        'user',
        'faq-create-key',
        context,
      ),
    ).rejects.toMatchObject({ response: { code: 'IDEMPOTENCY_KEY_EXPIRED' } });
    expect(expiredHarness.faqInserts()).toBe(1);
    expect(expiredHarness.audit.record).toHaveBeenCalledTimes(1);
  });

  it('replays Navigation replacement from its saved result without mutation or audit', async () => {
    const item = {
      id: '00000000-0000-4000-8000-000000000011',
      menuId: '00000000-0000-4000-8000-000000000012',
      parentId: null,
      label: 'Saved',
      targetType: 'URL',
      targetValue: 'https://example.test',
      sortOrder: 0,
      isActive: true,
      createdAt: 'first',
      updatedAt: 'first',
    };
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: item.menuId }]),
      $executeRaw: vi.fn(),
    };
    const audit = { record: vi.fn() };
    const service = new CmsSourceService(
      { $transaction: vi.fn((work: (executor: typeof tx) => unknown) => work(tx)) } as never,
      audit as never,
    );
    stubResolvedMethod(service, 'consumeIdempotency', true);
    stubResolvedMethod(service, 'loadResponseSnapshot', [item]);
    await expect(
      service.replaceNavigation(item.menuId, [], 'user', 'navigation-key', context),
    ).resolves.toEqual([
      {
        id: item.id,
        menuId: item.menuId,
        label: item.label,
        targetType: item.targetType,
        targetValue: item.targetValue,
        sortOrder: item.sortOrder,
        isActive: item.isActive,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      },
    ]);
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('replays FAQ update snapshot without reading current content or updating again', async () => {
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: 'faq-id' }]),
      $queryRawUnsafe: vi.fn(),
      $executeRaw: vi.fn(),
    };
    const audit = { record: vi.fn() };
    const service = new CmsSourceService(
      { $transaction: vi.fn((work: (executor: typeof tx) => unknown) => work(tx)) } as never,
      audit as never,
    );
    stubResolvedMethod(service, 'consumeIdempotency', true);
    stubResolvedMethod(service, 'loadResponseSnapshot', {
      id: 'faq-id',
      question: 'Original',
      answer: 'Saved result',
    });
    await expect(
      service.updateFaq(
        '00000000-0000-4000-8000-000000000021',
        { answer: 'Saved result' },
        'user',
        'faq-update-key',
        context,
      ),
    ).resolves.toEqual({ id: 'faq-id', question: 'Original', answer: 'Saved result' });
    expect(tx.$queryRawUnsafe).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('replays FAQ reorder with the original response shape and no second update', async () => {
    const tx = { $queryRaw: vi.fn().mockResolvedValue([]), $executeRaw: vi.fn() };
    const audit = { record: vi.fn() };
    const service = new CmsSourceService(
      { $transaction: vi.fn((work: (executor: typeof tx) => unknown) => work(tx)) } as never,
      audit as never,
    );
    stubResolvedMethod(service, 'consumeIdempotency', true);
    const ids = ['00000000-0000-4000-8000-000000000031'];
    await expect(service.reorderFaq(ids, 'user', 'faq-reorder-key', context)).resolves.toEqual({
      faqIds: ids,
    });
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('replays Gallery create from its snapshot and Gallery item replacement deterministically', async () => {
    const album = {
      id: '00000000-0000-4000-8000-000000000041',
      slug: 'saved-gallery',
      title: 'Saved',
      description: null,
      status: 'DRAFT',
    };
    const createTx = { $queryRaw: vi.fn() };
    const createAudit = { record: vi.fn() };
    const createService = new CmsSourceService(
      {
        $transaction: vi.fn((work: (executor: typeof createTx) => unknown) => work(createTx)),
      } as never,
      createAudit as never,
    );
    stubResolvedMethod(createService, 'consumeIdempotency', true);
    stubResolvedMethod(createService, 'loadResponseSnapshot', album);
    await expect(
      createService.createGallery(
        { slug: 'saved-gallery', title: 'Saved' },
        'user',
        'gallery-create-key',
        context,
      ),
    ).resolves.toEqual(album);
    expect(createAudit.record).not.toHaveBeenCalled();

    const itemTx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: album.id }]),
      $executeRaw: vi.fn(),
    };
    const itemAudit = { record: vi.fn() };
    const itemService = new CmsSourceService(
      {
        $transaction: vi.fn((work: (executor: typeof itemTx) => unknown) => work(itemTx)),
      } as never,
      itemAudit as never,
    );
    stubResolvedMethod(itemService, 'consumeIdempotency', true);
    const items = [
      { mediaAssetId: '00000000-0000-4000-8000-000000000042', sortOrder: 0, caption: 'Caption' },
    ];
    await expect(
      itemService.replaceGalleryItems(album.id, items, 'user', 'gallery-items-key', context),
    ).resolves.toEqual(items);
    expect(itemTx.$executeRaw).not.toHaveBeenCalled();
    expect(itemAudit.record).not.toHaveBeenCalled();
  });

  it('rejects duplicate gallery media and duplicate sort positions before storage access', async () => {
    const tx = vi.fn();
    const svc = new CmsSourceService({ $transaction: tx } as never, { record: vi.fn() } as never);
    const mediaAssetId = '00000000-0000-4000-8000-000000000001';
    await expect(
      svc.replaceGalleryItems(
        '00000000-0000-4000-8000-000000000002',
        [
          { mediaAssetId, sortOrder: 0 },
          { mediaAssetId, sortOrder: 1 },
        ],
        'user',
        'idempotency-key',
        context,
      ),
    ).rejects.toMatchObject({ response: { code: 'CMS_GALLERY_ITEMS_INVALID' } });
    expect(tx).not.toHaveBeenCalled();
  });
});
