import { CustomerDto, ProductDto, SaleDto } from '@gestion/shared';
import { computeDashboardSummary } from './dashboard';

const product = (overrides: Partial<ProductDto>): ProductDto => ({
  id: 'p1',
  name: 'Riz',
  sku: 'RIZ',
  category: 'Épicerie',
  unit: 'pièce',
  price: 3000,
  costPrice: 2500,
  stockQty: 10,
  lowStockThreshold: 5,
  version: 1,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  deletedAt: null,
  ...overrides,
});

const sale = (overrides: Partial<SaleDto>): SaleDto => ({
  id: 's1',
  number: 'V-00001',
  customerId: null,
  customerName: null,
  userId: 'u1',
  sellerName: 'Patron',
  total: 6000,
  paidAmount: 6000,
  status: 'PAID',
  note: null,
  createdAt: '2026-12-31T09:00:00.000Z',
  updatedAt: '2026-12-31T09:00:00.000Z',
  items: [{ id: 'i1', productId: 'p1', productName: 'Riz', unit: 'pièce', quantity: 2, unitPrice: 3000, lineTotal: 6000 }],
  payments: [{ id: 'pay1', saleId: 's1', customerId: null, amount: 6000, method: 'CASH', createdAt: '2026-12-31T09:00:00.000Z' }],
  ...overrides,
});

const customer: CustomerDto = {
  id: 'c1',
  name: 'Hanitra',
  phone: null,
  address: null,
  creditBalance: 4000,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

describe('tableau de bord local', () => {
  const now = new Date('2026-12-31T12:00:00.000Z'); // 15 h à Madagascar

  it('agrège les ventes et encaissements du jour', () => {
    const summary = computeDashboardSummary([product({})], [customer], [sale({})], now, -180);
    expect(summary.todaySalesTotal).toBe(6000);
    expect(summary.todaySalesCount).toBe(1);
    expect(summary.todayCollected).toBe(6000);
  });

  it('sépare le jour local du jour UTC', () => {
    // 22 h UTC le 30 = 1 h le 31 à Madagascar : compte pour le 31.
    const lateSale = sale({ id: 's2', createdAt: '2026-12-30T22:00:00.000Z', payments: [] });
    const summary = computeDashboardSummary([product({})], [], [lateSale], now, -180);
    expect(summary.todaySalesTotal).toBe(6000);
    expect(summary.todaySalesCount).toBe(1);
  });

  it('additionne le crédit client et repère les stocks bas', () => {
    const products = [product({ id: 'p1', stockQty: 2 }), product({ id: 'p2', name: 'Huile', stockQty: 20 })];
    const summary = computeDashboardSummary(products, [customer], [sale({})], now, -180);
    expect(summary.totalCredit).toBe(4000);
    expect(summary.lowStock.map((p) => p.id)).toEqual(['p1']);
    expect(summary.productsCount).toBe(2);
    expect(summary.customersCount).toBe(1);
  });

  it('retourne 7 jours de série, jours vides compris', () => {
    const summary = computeDashboardSummary([product({})], [], [sale({})], now, -180);
    expect(summary.daily).toHaveLength(7);
    expect(summary.daily[6].date).toBe('2026-12-31');
    expect(summary.daily[6].total).toBe(6000);
    expect(summary.daily[0].total).toBe(0);
  });

  it('classe les meilleurs produits sur la fenêtre', () => {
    const sales = [
      sale({ id: 's1' }),
      sale({
        id: 's2',
        createdAt: '2026-12-30T09:00:00.000Z',
        items: [{ id: 'i2', productId: 'p2', productName: 'Huile', unit: 'pièce', quantity: 5, unitPrice: 1000, lineTotal: 5000 }],
        total: 5000,
        payments: [],
      }),
    ];
    const summary = computeDashboardSummary([product({})], [], sales, now, -180);
    expect(summary.topProducts[0]).toMatchObject({ productId: 'p2', quantity: 5 });
    expect(summary.recentSales[0].id).toBe('s1');
  });
});
