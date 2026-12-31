import { validateOperation } from './sync.validation';

const now = '2026-12-31T10:00:00.000Z';

function saleOp(overrides: Record<string, unknown> = {}) {
  return {
    id: 'sale-1',
    type: 'sale.create',
    createdAt: now,
    payload: {
      sale: {
        id: 'sale-1',
        customerId: null,
        items: [{ id: 'it-1', productId: 'p-1', productName: 'Riz', unit: 'sac', quantity: 2, unitPrice: 3000, lineTotal: 6000 }],
        paidAmount: 6000,
        paymentMethod: 'CASH',
        note: null,
        createdAt: now,
      },
      ...overrides,
    },
  };
}

describe('validateOperation', () => {
  it('accepte une vente hors ligne valide', () => {
    const result = validateOperation(saleOp());
    expect(result.ok).toBe(true);
  });

  it('refuse un type inconnu', () => {
    const result = validateOperation({ ...saleOp(), type: 'evil.drop' });
    expect(result).toMatchObject({ ok: false, message: 'Type d’opération inconnu.' });
  });

  it('refuse une quantité nulle ou négative', () => {
    const op = saleOp();
    (op.payload.sale.items[0] as { quantity: number }).quantity = 0;
    expect(validateOperation(op)).toMatchObject({ ok: false, message: 'Quantité invalide.' });
  });

  it('refuse un prix négatif', () => {
    const op = saleOp();
    (op.payload.sale.items[0] as { unitPrice: number }).unitPrice = -100;
    expect(validateOperation(op)).toMatchObject({ ok: false, message: 'Prix unitaire invalide.' });
  });

  it('refuse un mode de paiement inconnu', () => {
    const op = saleOp();
    (op.payload.sale as { paymentMethod: string }).paymentMethod = 'BITCOIN';
    expect(validateOperation(op)).toMatchObject({ ok: false, message: 'Mode de paiement invalide.' });
  });

  it('refuse une vente sans articles', () => {
    const op = saleOp();
    (op.payload.sale as { items: unknown[] }).items = [];
    expect(validateOperation(op)).toMatchObject({ ok: false, message: 'Articles de vente invalides.' });
  });

  it('refuse une charge utile non objet', () => {
    expect(validateOperation({ id: 'x', type: 'product.delete', createdAt: now, payload: 'oops' })).toMatchObject({
      ok: false,
    });
  });

  it('refuse une mise à jour de produit avec un champ interdit', () => {
    const result = validateOperation({
      id: 'op-2',
      type: 'product.update',
      createdAt: now,
      payload: { productId: 'p-1', baseVersion: 1, changes: { stockQty: 99 } },
    });
    expect(result).toMatchObject({ ok: false, message: 'Champs de modification invalides.' });
  });

  it('accepte un ajustement de stock négatif', () => {
    const result = validateOperation({
      id: 'op-3',
      type: 'stock.adjust',
      createdAt: now,
      payload: { movement: { id: 'op-3', productId: 'p-1', delta: -2, reason: 'Casse', createdAt: now } },
    });
    expect(result.ok).toBe(true);
  });

  it('refuse un ajustement de stock nul', () => {
    const result = validateOperation({
      id: 'op-4',
      type: 'stock.adjust',
      createdAt: now,
      payload: { movement: { id: 'op-4', productId: 'p-1', delta: 0, reason: null, createdAt: now } },
    });
    expect(result).toMatchObject({ ok: false, message: 'Quantité ajustée invalide.' });
  });

  it('accepte une création de produit avec unité', () => {
    const result = validateOperation({
      id: 'op-5',
      type: 'product.create',
      createdAt: now,
      payload: {
        product: {
          id: 'p-5',
          name: 'Riz Makalioka 5 kg',
          sku: 'RIZ-5K',
          category: 'Épicerie',
          unit: 'sac',
          price: 18500,
          costPrice: 15000,
          stockQty: 10,
          lowStockThreshold: 5,
          createdAt: now,
        },
      },
    });
    expect(result.ok).toBe(true);
  });

  it('refuse une unité de produit trop longue', () => {
    const result = validateOperation({
      id: 'op-6',
      type: 'product.update',
      createdAt: now,
      payload: { productId: 'p-1', baseVersion: 1, changes: { unit: 'x'.repeat(21) } },
    });
    expect(result).toMatchObject({ ok: false, message: 'Unité invalide.' });
  });

  it('refuse une unité vide sur une ligne de vente', () => {
    const op = saleOp();
    (op.payload.sale.items[0] as { unit: string }).unit = '';
    expect(validateOperation(op)).toMatchObject({ ok: false, message: 'Unité invalide.' });
  });
});
