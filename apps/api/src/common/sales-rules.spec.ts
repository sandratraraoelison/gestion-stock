import { computeSaleStatus, planPayment, planSale, SaleProductInfo } from '@gestion/shared';

const products: Record<string, SaleProductInfo> = {
  p1: { id: 'p1', name: 'Riz 5 kg', price: 18_000, stockQty: 10 },
  p2: { id: 'p2', name: 'Huile 1 L', price: 9_500, stockQty: 2 },
  p3: { id: 'p3', name: 'Savon', price: 2_500, stockQty: 5, deletedAt: '2026-01-01T00:00:00.000Z' },
};

const find = (id: string) => products[id];

describe('Règles métier des ventes (partagées API / web)', () => {
  describe('planSale', () => {
    it('calcule le total et le statut d’une vente payée', () => {
      const result = planSale(
        [
          { productId: 'p1', quantity: 2, unitPrice: 18_000 },
          { productId: 'p2', quantity: 1, unitPrice: 9_500 },
        ],
        find,
        45_500,
      );
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.sale.total).toBe(45_500);
      expect(result.sale.status).toBe('PAID');
      expect(result.sale.remaining).toBe(0);
      expect(result.sale.items.map((i) => i.lineTotal)).toEqual([36_000, 9_500]);
    });

    it('refuse un panier vide', () => {
      const result = planSale([], find, 0);
      expect(result).toMatchObject({ ok: false, code: 'empty_cart' });
    });

    it('refuse une quantité nulle ou négative', () => {
      const result = planSale([{ productId: 'p1', quantity: 0, unitPrice: 18_000 }], find, 0);
      expect(result).toMatchObject({ ok: false, code: 'invalid_quantity' });
    });

    it('refuse un produit supprimé', () => {
      const result = planSale([{ productId: 'p3', quantity: 1, unitPrice: 2_500 }], find, 2_500);
      expect(result).toMatchObject({ ok: false, code: 'product_not_found', productId: 'p3' });
    });

    it('refuse si le stock est insuffisant', () => {
      const result = planSale([{ productId: 'p2', quantity: 3, unitPrice: 9_500 }], find, 0);
      expect(result).toMatchObject({ ok: false, code: 'insufficient_stock', productId: 'p2' });
    });

    it('additionne les lignes d’un même produit pour le contrôle de stock', () => {
      const result = planSale(
        [
          { productId: 'p2', quantity: 2, unitPrice: 9_500 },
          { productId: 'p2', quantity: 1, unitPrice: 9_500 },
        ],
        find,
        0,
      );
      expect(result).toMatchObject({ ok: false, code: 'insufficient_stock' });
    });

    it('refuse un montant payé supérieur au total', () => {
      const result = planSale([{ productId: 'p1', quantity: 1, unitPrice: 18_000 }], find, 20_000);
      expect(result).toMatchObject({ ok: false, code: 'invalid_price' });
    });

    it('déduit le statut crédit quand rien n’est payé', () => {
      const result = planSale([{ productId: 'p1', quantity: 1, unitPrice: 18_000 }], find, 0);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.sale.status).toBe('CREDIT');
      expect(result.sale.remaining).toBe(18_000);
    });
  });

  describe('planPayment', () => {
    it('passe une vente crédit en paiement partiel', () => {
      const result = planPayment(18_000, 0, 5_000);
      expect(result).toMatchObject({ ok: true, paidAmount: 5_000, remaining: 13_000, status: 'PARTIAL' });
    });

    it('solde une vente', () => {
      const result = planPayment(18_000, 5_000, 13_000);
      expect(result).toMatchObject({ ok: true, paidAmount: 18_000, remaining: 0, status: 'PAID' });
    });

    it('refuse un paiement supérieur au reste à payer', () => {
      const result = planPayment(18_000, 5_000, 13_001);
      expect(result).toMatchObject({ ok: false, code: 'overpayment', remaining: 13_000 });
    });

    it('refuse un montant nul ou décimal', () => {
      expect(planPayment(18_000, 0, 0)).toMatchObject({ ok: false, code: 'invalid_amount' });
      expect(planPayment(18_000, 0, 12.5)).toMatchObject({ ok: false, code: 'invalid_amount' });
    });
  });

  describe('computeSaleStatus', () => {
    it('choisit le bon statut', () => {
      expect(computeSaleStatus(10_000, 10_000)).toBe('PAID');
      expect(computeSaleStatus(10_000, 4_000)).toBe('PARTIAL');
      expect(computeSaleStatus(10_000, 0)).toBe('CREDIT');
    });
  });
});
