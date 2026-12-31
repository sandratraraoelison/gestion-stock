import {
  CustomerDto,
  PaymentCreatePayload,
  SaleCreatePayload,
  SaleDto,
  StockAdjustPayload,
  SyncConflictDetail,
  SyncOperationType,
} from '@gestion/shared';

export type OutboxStatus = 'pending' | 'conflict';

/** Opération locale en attente d'envoi au serveur (file d'attente hors ligne). */
export interface OutboxRecord {
  id: string;
  type: SyncOperationType;
  createdAt: string;
  payload: unknown;
  status: OutboxStatus;
  /** Entité concernée (produit, vente, client) : sert au calcul de l'état local. */
  entityId: string;
  error?: SyncConflictDetail | null;
  serverValue?: unknown;
  attempts: number;
}

export type SaleSyncState = 'synced' | 'pending' | 'conflict';

export interface LocalSale extends SaleDto {
  syncState: SaleSyncState;
  syncError?: string | null;
}

/**
 * Stock effectif côté client : stock connu du serveur + effets des opérations
 * encore en file d'attente (ventes non synchronisées, ajustements manuels).
 * Les opérations en conflit comptent encore tant qu'elles ne sont pas résolues.
 */
export function effectiveStock(baseStock: number, ops: OutboxRecord[], productId: string): number {
  let stock = baseStock;
  for (const op of ops) {
    if (op.type === 'sale.create') {
      const payload = op.payload as SaleCreatePayload;
      for (const item of payload.sale.items) {
        if (item.productId === productId) stock -= item.quantity;
      }
    } else if (op.type === 'stock.adjust') {
      const payload = op.payload as StockAdjustPayload;
      if (payload.movement.productId === productId) stock += payload.movement.delta;
    }
  }
  return stock;
}

export function salePayloadTotal(payload: SaleCreatePayload): number {
  return payload.sale.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
}

/**
 * Solde crédit effectif d'un client : solde serveur + ventes à crédit encore
 * en file d'attente - paiements encore en file d'attente.
 */
export function effectiveCredit(
  baseCredit: number,
  ops: OutboxRecord[],
  sales: Record<string, SaleDto>,
  customerId: string,
): number {
  let credit = baseCredit;
  for (const op of ops) {
    if (op.type === 'sale.create') {
      const payload = op.payload as SaleCreatePayload;
      if (payload.sale.customerId !== customerId) continue;
      credit += salePayloadTotal(payload) - payload.sale.paidAmount;
    } else if (op.type === 'payment.create') {
      const payload = op.payload as PaymentCreatePayload;
      const sale = sales[payload.payment.saleId];
      if (sale && sale.customerId === customerId) credit -= payload.payment.amount;
    }
  }
  return credit;
}

export function applyStockOverlay(product: { id: string; stockQty: number }, ops: OutboxRecord[]) {
  return { ...product, stockQty: effectiveStock(product.stockQty, ops, product.id) };
}

export function applyCustomerOverlay(customer: CustomerDto, ops: OutboxRecord[], sales: Record<string, SaleDto>): CustomerDto {
  return { ...customer, creditBalance: effectiveCredit(customer.creditBalance, ops, sales, customer.id) };
}

/** Identifiants d'entités dont l'état local ne doit pas être écrasé par un pull. */
export function idsWithPendingOps(ops: OutboxRecord[]) {
  const products = new Set<string>();
  const customers = new Set<string>();
  const sales = new Set<string>();
  for (const op of ops) {
    if (op.type === 'product.create' || op.type === 'product.update' || op.type === 'product.delete') {
      products.add(op.entityId);
    } else if (op.type === 'customer.create' || op.type === 'customer.update') {
      customers.add(op.entityId);
    } else if (op.type === 'sale.create') {
      sales.add(op.entityId);
    } else if (op.type === 'payment.create') {
      const payload = op.payload as PaymentCreatePayload;
      sales.add(payload.payment.saleId);
    }
  }
  return { products, customers, sales };
}
