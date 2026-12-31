import { SaleStatus } from './types';

export interface SaleLineInput {
  productId: string;
  quantity: number;
  unitPrice: number;
}

export interface SaleProductInfo {
  id: string;
  name: string;
  price: number;
  stockQty: number;
  deletedAt?: string | null;
}

export interface PlannedSaleItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface PlannedSale {
  items: PlannedSaleItem[];
  total: number;
  paidAmount: number;
  remaining: number;
  status: SaleStatus;
}

export type PlanSaleFailureCode =
  | 'empty_cart'
  | 'invalid_quantity'
  | 'invalid_price'
  | 'product_not_found'
  | 'insufficient_stock';

export type PlanSaleResult =
  | { ok: true; sale: PlannedSale }
  | {
      ok: false;
      code: PlanSaleFailureCode;
      message: string;
      productId?: string;
    };

export function computeSaleStatus(total: number, paid: number): SaleStatus {
  if (paid >= total) return 'PAID';
  if (paid <= 0) return 'CREDIT';
  return 'PARTIAL';
}

export function computeRemaining(total: number, paid: number): number {
  return Math.max(0, total - paid);
}

export interface PaymentPlan {
  paidAmount: number;
  remaining: number;
  status: SaleStatus;
}

export type PlanPaymentResult =
  | ({ ok: true } & PaymentPlan)
  | { ok: false; code: 'invalid_amount' | 'overpayment'; message: string; remaining: number };

/**
 * Règle métier : un paiement est un entier positif, et il ne peut pas dépasser
 * le reste à payer de la vente.
 */
export function planPayment(total: number, currentPaid: number, amount: number): PlanPaymentResult {
  const remaining = computeRemaining(total, currentPaid);
  if (!Number.isInteger(amount) || amount <= 0) {
    return { ok: false, code: 'invalid_amount', message: 'Le montant doit être un entier positif.', remaining };
  }
  if (amount > remaining) {
    return {
      ok: false,
      code: 'overpayment',
      message: `Le montant dépasse le reste à payer (${remaining} Ar).`,
      remaining,
    };
  }
  const paidAmount = currentPaid + amount;
  return { ok: true, paidAmount, remaining: computeRemaining(total, paidAmount), status: computeSaleStatus(total, paidAmount) };
}

/**
 * Calcule une vente complète à partir du panier et de l'état du stock.
 * Fonction pure, utilisée par le serveur (source de vérité) et par le client
 * (vente hors ligne). Le stock est contrôlé ligne par ligne.
 */
export function planSale(
  lines: SaleLineInput[],
  findProduct: (productId: string) => SaleProductInfo | undefined,
  paidAmount: number,
): PlanSaleResult {
  if (lines.length === 0) {
    return { ok: false, code: 'empty_cart', message: 'Le panier est vide.' };
  }
  if (!Number.isInteger(paidAmount) || paidAmount < 0) {
    return { ok: false, code: 'invalid_price', message: 'Le montant payé est invalide.' };
  }

  const requestedByProduct = new Map<string, number>();
  const items: PlannedSaleItem[] = [];

  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
      return { ok: false, code: 'invalid_quantity', message: 'La quantité doit être un entier positif.', productId: line.productId };
    }
    if (!Number.isInteger(line.unitPrice) || line.unitPrice < 0) {
      return { ok: false, code: 'invalid_price', message: 'Le prix unitaire est invalide.', productId: line.productId };
    }
    const product = findProduct(line.productId);
    if (!product || product.deletedAt) {
      return { ok: false, code: 'product_not_found', message: 'Produit introuvable.', productId: line.productId };
    }
    const alreadyRequested = requestedByProduct.get(line.productId) ?? 0;
    const requested = alreadyRequested + line.quantity;
    requestedByProduct.set(line.productId, requested);
    if (requested > product.stockQty) {
      return {
        ok: false,
        code: 'insufficient_stock',
        message: `Stock insuffisant pour « ${product.name} » (disponible : ${product.stockQty}).`,
        productId: line.productId,
      };
    }
    items.push({
      productId: product.id,
      productName: product.name,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      lineTotal: line.quantity * line.unitPrice,
    });
  }

  const total = items.reduce((sum, item) => sum + item.lineTotal, 0);
  if (paidAmount > total) {
    return { ok: false, code: 'invalid_price', message: 'Le montant payé dépasse le total de la vente.' };
  }

  return {
    ok: true,
    sale: {
      items,
      total,
      paidAmount,
      remaining: computeRemaining(total, paidAmount),
      status: computeSaleStatus(total, paidAmount),
    },
  };
}
