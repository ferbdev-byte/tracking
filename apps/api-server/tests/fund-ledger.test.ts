import { FundService, FundServiceError, LedgerRowInput } from '../src/services/FundService';
import { createFundTransactionSchema } from '../src/utils/validation';
import { uploadFundProofBuffer, deleteFundProofObject } from '../src/utils/storage';

jest.mock('../src/db', () => ({ prisma: {} }));
jest.mock('../src/services/notification', () => ({ sendPushNotification: jest.fn() }));
jest.mock('../src/services/SocketService', () => ({
  getIO: jest.fn(() => ({ to: jest.fn(() => ({ emit: jest.fn() })) }))
}));
jest.mock('../src/utils/storage', () => ({
  uploadFundProofBuffer: jest.fn().mockResolvedValue(undefined),
  deleteFundProofObject: jest.fn().mockResolvedValue(undefined),
  getFundProofSignedUrl: jest.fn().mockResolvedValue('https://signed.example/proof')
}));

const ORG = 'org-1';
const d = (iso: string) => new Date(iso);
const row = (over: Partial<LedgerRowInput> & { id: string }): LedgerRowInput => ({
  type: 'OUT',
  amount: BigInt(0),
  transactionDate: d('2026-11-01T08:00:00+07:00'),
  createdAt: d('2026-11-01T08:00:00+07:00'),
  bankBalanceAfter: null,
  voidedAt: null,
  ...over
});

const jpg = { buffer: Buffer.from('img'), mimetype: 'image/jpeg', originalname: 'bienlai.jpg', size: 3 };

const OUT_CATEGORY = { id: 'cat-ops', type: 'OUT', isActive: true };

function makeDb(overrides: any = {}) {
  return {
    fundCategory: {
      findFirst: jest.fn().mockResolvedValue(OUT_CATEGORY),
      count: jest.fn().mockResolvedValue(0),
      createMany: jest.fn().mockResolvedValue({ count: 7 }),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      update: jest.fn(),
      ...overrides.fundCategory
    },
    fundTransaction: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn(),
      findFirstOrThrow: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
      ...overrides.fundTransaction
    },
    user: {
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      ...overrides.user
    }
  } as any;
}

describe('FundService.computeLedger', () => {
  test('running balance follows transactionDate order, not entry order', () => {
    const ledger = FundService.computeLedger([
      row({ id: 'out-late', type: 'OUT', amount: BigInt(2_000_000), transactionDate: d('2026-11-03T10:00:00+07:00'), createdAt: d('2026-11-03T10:05:00+07:00') }),
      row({ id: 'in', type: 'IN', amount: BigInt(100_000_000), transactionDate: d('2026-11-01T09:00:00+07:00') }),
      // Entered last but happened on 02/11
      row({ id: 'out-backdated', type: 'OUT', amount: BigInt(12_500_000), transactionDate: d('2026-11-02T09:00:00+07:00'), createdAt: d('2026-11-04T09:00:00+07:00') })
    ]);
    expect(ledger.get('in')!.balanceAfter).toBe(100_000_000);
    expect(ledger.get('out-backdated')!.balanceAfter).toBe(87_500_000);
    expect(ledger.get('out-late')!.balanceAfter).toBe(85_500_000);
  });

  test('flags mismatch against the bank balance typed by the accountant', () => {
    const ledger = FundService.computeLedger([
      row({ id: 'in', type: 'IN', amount: 100_000_000, bankBalanceAfter: 100_000_000, transactionDate: d('2026-11-01T09:00:00+07:00') }),
      row({ id: 'ok', type: 'OUT', amount: 2_000_000, bankBalanceAfter: 98_000_000, transactionDate: d('2026-11-02T09:00:00+07:00') }),
      row({ id: 'bad', type: 'OUT', amount: 3_000_000, bankBalanceAfter: 93_500_000, transactionDate: d('2026-11-03T09:00:00+07:00') }),
      row({ id: 'none', type: 'OUT', amount: 1_000_000, transactionDate: d('2026-11-04T09:00:00+07:00') })
    ]);
    expect(ledger.get('in')!.isMatched).toBe(true);
    expect(ledger.get('ok')!.isMatched).toBe(true);
    expect(ledger.get('bad')!.isMatched).toBe(false);
    expect(ledger.get('bad')!.mismatchAmount).toBe(-1_500_000);
    expect(ledger.get('none')!.isMatched).toBeNull();
  });

  test('voided rows do not move the balance, so later rows match again', () => {
    const ledger = FundService.computeLedger([
      row({ id: 'in', type: 'IN', amount: 50_000_000, transactionDate: d('2026-11-01T09:00:00+07:00') }),
      row({ id: 'typo', type: 'OUT', amount: 5_000_000, voidedAt: d('2026-11-02T12:00:00+07:00'), transactionDate: d('2026-11-02T09:00:00+07:00') }),
      row({ id: 'real', type: 'OUT', amount: 500_000, bankBalanceAfter: 49_500_000, transactionDate: d('2026-11-02T09:30:00+07:00') })
    ]);
    expect(ledger.get('typo')!.isMatched).toBeNull();
    expect(ledger.get('typo')!.balanceAfter).toBe(50_000_000);
    expect(ledger.get('real')!.balanceAfter).toBe(49_500_000);
    expect(ledger.get('real')!.isMatched).toBe(true);
  });
});

describe('createFundTransactionSchema', () => {
  const base = { type: 'OUT', categoryId: 'cat-ops', amount: '2000000', transactionDate: '2026-11-01T09:00:00+07:00', description: 'A mua đồ' };

  test('accepts thousand separators from the form', () => {
    const parsed = createFundTransactionSchema.parse({ ...base, amount: '2.000.000', bankBalanceAfter: '81.000.000' });
    expect(parsed.amount).toBe(2_000_000);
    expect(parsed.bankBalanceAfter).toBe(81_000_000);
  });

  test('rejects zero / negative amount and a missing category', () => {
    expect(createFundTransactionSchema.safeParse({ ...base, amount: '0' }).success).toBe(false);
    expect(createFundTransactionSchema.safeParse({ ...base, amount: '-5' }).success).toBe(false);
    expect(createFundTransactionSchema.safeParse({ ...base, categoryId: '' }).success).toBe(false);
    expect(createFundTransactionSchema.safeParse({ ...base, type: 'TRANSFER' }).success).toBe(false);
  });

  test('rejects future dates and empty description', () => {
    const future = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    expect(createFundTransactionSchema.safeParse({ ...base, transactionDate: future }).success).toBe(false);
    expect(createFundTransactionSchema.safeParse({ ...base, description: '   ' }).success).toBe(false);
  });
});

describe('FundService.createTransaction', () => {
  const input = {
    type: 'OUT' as const,
    categoryId: 'cat-ops',
    amount: 2_000_000,
    transactionDate: '2026-11-01T09:00:00+07:00',
    description: 'A mua đồ'
  };

  beforeEach(() => jest.clearAllMocks());

  test('requires an image proof', async () => {
    const service = new FundService(makeDb());
    await expect(service.createTransaction(ORG, 'acc', input, undefined)).rejects.toBeInstanceOf(FundServiceError);
    await expect(
      service.createTransaction(ORG, 'acc', input, { ...jpg, mimetype: 'application/pdf', originalname: 'x.pdf' })
    ).rejects.toThrow('JPG, PNG hoặc WEBP');
    expect(uploadFundProofBuffer).not.toHaveBeenCalled();
  });

  test('rejects a category of another organization, a hidden one, or the wrong type', async () => {
    const otherOrg = makeDb({ fundCategory: { findFirst: jest.fn().mockResolvedValue(null) } });
    await expect(new FundService(otherOrg).createTransaction(ORG, 'acc', input, jpg)).rejects.toThrow('Hạng mục không tồn tại');
    expect(otherOrg.fundCategory.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'cat-ops', organizationId: ORG } }));

    const hidden = makeDb({ fundCategory: { findFirst: jest.fn().mockResolvedValue({ ...OUT_CATEGORY, isActive: false }) } });
    await expect(new FundService(hidden).createTransaction(ORG, 'acc', input, jpg)).rejects.toThrow('đã bị ẩn');

    const inCategory = makeDb({ fundCategory: { findFirst: jest.fn().mockResolvedValue({ ...OUT_CATEGORY, type: 'IN' }) } });
    await expect(new FundService(inCategory).createTransaction(ORG, 'acc', input, jpg)).rejects.toThrow('không dùng cho khoản CHI');

    expect(uploadFundProofBuffer).not.toHaveBeenCalled();
  });

  test('rejects a recipient from another organization', async () => {
    const db = makeDb({ user: { findFirst: jest.fn().mockResolvedValue(null) } });
    const service = new FundService(db);
    await expect(service.createTransaction(ORG, 'acc', { ...input, recipientUserId: 'other-org-user' }, jpg)).rejects.toThrow(
      'Người nhận không thuộc tổ chức'
    );
    expect(db.user.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'other-org-user', organizationId: ORG } }));
    expect(db.fundTransaction.create).not.toHaveBeenCalled();
  });

  test('removes the uploaded proof when the DB write fails', async () => {
    const db = makeDb({ fundTransaction: { create: jest.fn().mockRejectedValue(new Error('db down')) } });
    const service = new FundService(db);
    await expect(service.createTransaction(ORG, 'acc', input, jpg)).rejects.toThrow('db down');
    expect(uploadFundProofBuffer).toHaveBeenCalledTimes(1);
    const objectKey = (uploadFundProofBuffer as jest.Mock).mock.calls[0][1];
    expect(objectKey.startsWith(`${ORG}/2026-11/`)).toBe(true);
    expect(deleteFundProofObject).toHaveBeenCalledWith(objectKey);
  });

  test('stores amounts as BigInt scoped to the organization', async () => {
    const created = {
      id: 'tx-1', organizationId: ORG, type: 'OUT', categoryId: 'cat-ops',
      category: { id: 'cat-ops', name: 'Chi vận hành', code: 'OPERATIONS', type: 'OUT' }, amount: BigInt(2_000_000),
      transactionDate: d(input.transactionDate), createdAt: d(input.transactionDate), description: 'A mua đồ',
      recipientUserId: null, recipientName: null, bankBalanceAfter: BigInt(-2_000_000), proofObjectKey: 'k',
      voidedAt: null, voidReason: null
    };
    const db = makeDb({
      fundTransaction: {
        create: jest.fn().mockResolvedValue(created),
        findMany: jest.fn().mockResolvedValue([created])
      }
    });
    const service = new FundService(db);
    const result = await service.createTransaction(ORG, 'acc', { ...input, bankBalanceAfter: -2_000_000 }, jpg);

    const data = db.fundTransaction.create.mock.calls[0][0].data;
    expect(data.organizationId).toBe(ORG);
    expect(data.categoryId).toBe('cat-ops');
    expect(result.categoryLabel).toBe('Chi vận hành');
    expect(data.amount).toBe(BigInt(2_000_000));
    expect(data.bankBalanceAfter).toBe(BigInt(-2_000_000));
    expect(result.balanceAfter).toBe(-2_000_000);
    expect(result.isMatched).toBe(true);
  });
});

describe('FundService.listTransactions summary', () => {
  test('compares the latest bank balance with the system balance at that same row', async () => {
    const rows = [
      row({ id: 'in', type: 'IN', categoryId: 'cat-top', amount: BigInt(100_000_000), bankBalanceAfter: BigInt(100_000_000), transactionDate: d('2026-11-02T09:00:00+07:00') } as any),
      // Newer CHI entered without a bank balance must not create a fake mismatch
      row({ id: 'out', type: 'OUT', categoryId: 'cat-ops', amount: BigInt(2_000_000), transactionDate: d('2026-11-03T09:00:00+07:00') } as any),
      row({ id: 'void', type: 'OUT', categoryId: 'cat-ops', amount: BigInt(9_000_000), voidedAt: d('2026-11-03T10:00:00+07:00'), transactionDate: d('2026-11-03T09:30:00+07:00') } as any)
    ];
    const db = makeDb({
      fundTransaction: { findMany: jest.fn().mockResolvedValueOnce(rows).mockResolvedValueOnce([]) },
      fundCategory: { findMany: jest.fn().mockResolvedValue([{ id: 'cat-top', name: 'Nạp quỹ' }, { id: 'cat-ops', name: 'Chi vận hành' }]) }
    });

    const { summary } = await new FundService(db).listTransactions(ORG, { from: '2026-11-02', to: '2026-11-08', type: 'OUT' });

    expect(summary.currentBalance).toBe(98_000_000);
    expect(summary.lastBankBalance).toBe(100_000_000);
    expect(summary.lastBankSystemBalance).toBe(100_000_000);
    expect(summary.lastBankDiff).toBe(0);
    // Totals ignore the type filter and skip voided rows
    expect(summary.totalIn).toBe(100_000_000);
    expect(summary.totalOut).toBe(2_000_000);
    expect(summary.totalsByCategory).toEqual([
      { categoryId: 'cat-top', name: 'Nạp quỹ', type: 'IN', total: 100_000_000 },
      { categoryId: 'cat-ops', name: 'Chi vận hành', type: 'OUT', total: 2_000_000 }
    ]);
  });
});

describe('FundService categories', () => {
  test('seeds default categories once per organization', async () => {
    const db = makeDb();
    await new FundService(db).listCategories(ORG);
    const seeded = db.fundCategory.createMany.mock.calls[0][0];
    expect(seeded.skipDuplicates).toBe(true);
    expect(seeded.data.every((c: any) => c.organizationId === ORG)).toBe(true);
    expect(seeded.data.map((c: any) => c.code)).toEqual(
      expect.arrayContaining(['TOP_UP', 'OPENING_BALANCE', 'OPERATIONS', 'SALARY', 'ADVANCE'])
    );

    const seededDb = makeDb({ fundCategory: { count: jest.fn().mockResolvedValue(7) } });
    await new FundService(seededDb).listCategories(ORG);
    expect(seededDb.fundCategory.createMany).not.toHaveBeenCalled();
  });

  test('refuses a duplicate name (case-insensitive) within the same type', async () => {
    const db = makeDb({ fundCategory: { findFirst: jest.fn().mockResolvedValue({ id: 'existing' }) } });
    await expect(new FundService(db).createCategory(ORG, { type: 'OUT', name: 'xăng xe' })).rejects.toMatchObject({ status: 409 });
    expect(db.fundCategory.create).not.toHaveBeenCalled();
  });
});

describe('FundService.voidTransaction', () => {
  test('refuses to void twice', async () => {
    const db = makeDb({ fundTransaction: { findFirst: jest.fn().mockResolvedValue({ id: 'tx', voidedAt: new Date() }) } });
    await expect(new FundService(db).voidTransaction(ORG, 'tx', 'acc', 'nhập sai')).rejects.toMatchObject({ status: 409 });
    expect(db.fundTransaction.updateMany).not.toHaveBeenCalled();
  });

  test('404 for a transaction of another organization', async () => {
    const db = makeDb({ fundTransaction: { findFirst: jest.fn().mockResolvedValue(null) } });
    await expect(new FundService(db).voidTransaction(ORG, 'tx', 'acc', 'nhập sai')).rejects.toMatchObject({ status: 404 });
  });
});
