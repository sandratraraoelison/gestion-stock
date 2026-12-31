import { PaymentCreatePayload, SaleCreatePayload } from '@gestion/shared';
import { effectiveCredit, effectiveStock, idsWithPendingOps, OutboxRecord } from './overlay';

const salePayload: SaleCreatePayload = {
  sale: {
    id: 'sale-1',
    customerId: 'c1',
    items: [
      { id: 'i1', productId: 'p1', productName: 'Riz', unit: 'sac', quantity: 2, unitPrice: 3000, lineTotal: 6000 },
      { id: 'i2', productId: 'p2', productName: 'Huile', unit: 'bouteille', quantity: 1, unitPrice: 9000, lineTotal: 9000 },
    ],
    paidAmount: 5000,
    paymentMethod: 'CASH',
    note: null,
    createdAt: '2026-12-31T10:00:00.000Z',
  },
};

const saleOp: OutboxRecord = {
  id: 'sale-1',
  type: 'sale.create',
  createdAt: '2026-12-31T10:00:00.000Z',
  payload: salePayload,
  status: 'pending',
  entityId: 'sale-1',
  attempts: 0,
};

const adjustOp: OutboxRecord = {
  id: 'adj-1',
  type: 'stock.adjust',
  createdAt: '2026-12-31T10:05:00.000Z',
  payload: { movement: { id: 'adj-1', productId: 'p1', delta: -1, reason: 'Casse', createdAt: '2026-12-31T10:05:00.000Z' } },
  status: 'pending',
  entityId: 'p1',
  attempts: 0,
};

const paymentOp: OutboxRecord = {
  id: 'pay-1',
  type: 'payment.create',
  createdAt: '2026-12-31T11:00:00.000Z',
  payload: { payment: { id: 'pay-1', saleId: 'sale-1', amount: 4000, method: 'CASH', createdAt: '2026-12-31T11:00:00.000Z' } } satisfies PaymentCreatePayload as PaymentCreatePayload,
  status: 'pending',
  entityId: 'sale-1',
  attempts: 0,
};

const sales = {
  'sale-1': {
    id: 'sale-1',
    number: 'V-00001',
    customerId: 'c1',
    customerName: 'Hanitra',
    userId: 'u1',
    sellerName: 'Patron',
    total: 15000,
    paidAmount: 5000,
    status: 'PARTIAL' as const,
    note: null,
    createdAt: '2026-12-31T10:00:00.000Z',
    updatedAt: '2026-12-31T10:00:00.000Z',
    items: [],
    payments: [],
  },
};

describe('calcul de l’état local avec la file d’attente', () => {
  it('déduit le stock des ventes en attente', () => {
    expect(effectiveStock(10, [saleOp], 'p1')).toBe(8);
    expect(effectiveStock(10, [saleOp], 'p2')).toBe(9);
    expect(effectiveStock(10, [saleOp], 'p3')).toBe(10);
  });

  it('applique aussi les ajustements de stock en attente', () => {
    expect(effectiveStock(10, [saleOp, adjustOp], 'p1')).toBe(7);
  });

  it('compte encore une opération en conflit tant qu’elle n’est pas résolue', () => {
    expect(effectiveStock(10, [{ ...saleOp, status: 'conflict' }], 'p1')).toBe(8);
  });

  it('ajoute le crédit d’une vente hors ligne au solde du client', () => {
    // Vente de 15 000, payée 5 000 => +10 000 de crédit.
    expect(effectiveCredit(2000, [saleOp], sales, 'c1')).toBe(12000);
    expect(effectiveCredit(2000, [saleOp], sales, 'c2')).toBe(2000);
  });

  it('déduit un paiement en attente du crédit client', () => {
    expect(effectiveCredit(2000, [saleOp, paymentOp], sales, 'c1')).toBe(8000);
  });

  it('liste les entités à ne pas écraser lors du pull', () => {
    const ids = idsWithPendingOps([saleOp, adjustOp, paymentOp, { ...adjustOp, id: 'del-1', type: 'product.delete', entityId: 'p9' }]);
    expect(Array.from(ids.products)).toEqual(['p9']);
    expect(Array.from(ids.sales)).toEqual(['sale-1']);
    expect(Array.from(ids.customers)).toEqual([]);
  });
});
