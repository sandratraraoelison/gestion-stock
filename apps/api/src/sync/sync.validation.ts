import { SyncOperation, SyncOperationType } from '@gestion/shared';

export const MAX_OPERATIONS_PER_SYNC = 200;

const OPERATION_TYPES: SyncOperationType[] = [
  'sale.create',
  'payment.create',
  'product.create',
  'product.update',
  'product.delete',
  'stock.adjust',
  'customer.create',
  'customer.update',
];

const PAYMENT_METHODS = ['CASH', 'MOBILE_MONEY', 'CARD'];

type Rec = Record<string, unknown>;

function isRecord(value: unknown): value is Rec {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 100;
}

function isText(value: unknown, max = 200): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}

function isOptionalText(value: unknown, max = 500): boolean {
  return value === undefined || value === null || (typeof value === 'string' && value.length <= max);
}

function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function fail(operationId: string, type: SyncOperationType, message: string): ValidationResult {
  return { ok: false, operationId, type, message };
}

export type ValidationResult =
  | { ok: true; operation: SyncOperation }
  | { ok: false; operationId: string; type: SyncOperationType; message: string };

/**
 * Valide une opération reçue du client hors ligne. Le client est considéré
 * comme non fiable : chaque champ est contrôlé avant d'atteindre la base.
 */
export function validateOperation(raw: unknown): ValidationResult {
  if (!isRecord(raw)) {
    return { ok: false, operationId: 'unknown', type: 'sale.create', message: 'Opération illisible.' };
  }
  const id = isId(raw.id) ? raw.id : 'unknown';
  const type = OPERATION_TYPES.includes(raw.type as SyncOperationType) ? (raw.type as SyncOperationType) : 'sale.create';
  if (!isId(raw.id)) return fail(id, type, 'Identifiant d’opération manquant.');
  if (!OPERATION_TYPES.includes(raw.type as SyncOperationType)) {
    return fail(id, type, 'Type d’opération inconnu.');
  }
  if (!isDate(raw.createdAt)) return fail(id, type, 'Date de création invalide.');
  if (!isRecord(raw.payload)) return fail(id, type, 'Charge utile manquante.');
  const payload = raw.payload;

  switch (type) {
    case 'sale.create': {
      const sale = payload.sale;
      if (!isRecord(sale)) return fail(id, type, 'Vente manquante.');
      if (!isId(sale.id)) return fail(id, type, 'Identifiant de vente invalide.');
      if (sale.customerId !== undefined && sale.customerId !== null && !isId(sale.customerId)) {
        return fail(id, type, 'Client invalide.');
      }
      if (!isDate(sale.createdAt)) return fail(id, type, 'Date de vente invalide.');
      if (!isInt(sale.paidAmount) || sale.paidAmount < 0) return fail(id, type, 'Montant payé invalide.');
      if (!PAYMENT_METHODS.includes(sale.paymentMethod as string)) return fail(id, type, 'Mode de paiement invalide.');
      if (!isOptionalText(sale.note)) return fail(id, type, 'Note invalide.');
      if (
        sale.vatRate !== undefined &&
        sale.vatRate !== null &&
        (typeof sale.vatRate !== 'number' || !Number.isFinite(sale.vatRate) || sale.vatRate < 0 || sale.vatRate > 100)
      ) {
        return fail(id, type, 'Taux de TVA invalide.');
      }
      if (!Array.isArray(sale.items) || sale.items.length === 0 || sale.items.length > 200) {
        return fail(id, type, 'Articles de vente invalides.');
      }
      for (const item of sale.items) {
        if (!isRecord(item)) return fail(id, type, 'Article invalide.');
        if (!isId(item.id)) return fail(id, type, 'Identifiant d’article invalide.');
        if (!isId(item.productId)) return fail(id, type, 'Produit invalide.');
        if (!isInt(item.quantity) || item.quantity <= 0 || item.quantity > 1_000_000) {
          return fail(id, type, 'Quantité invalide.');
        }
        if (!isInt(item.unitPrice) || item.unitPrice < 0 || item.unitPrice > 1_000_000_000) {
          return fail(id, type, 'Prix unitaire invalide.');
        }
        if (item.unit !== undefined && !isText(item.unit, 20)) {
          return fail(id, type, 'Unité invalide.');
        }
      }
      return { ok: true, operation: raw as unknown as SyncOperation };
    }

    case 'payment.create': {
      const payment = payload.payment;
      if (!isRecord(payment)) return fail(id, type, 'Paiement manquant.');
      if (!isId(payment.id)) return fail(id, type, 'Identifiant de paiement invalide.');
      if (!isId(payment.saleId)) return fail(id, type, 'Vente invalide.');
      if (!isInt(payment.amount) || payment.amount <= 0 || payment.amount > 1_000_000_000) {
        return fail(id, type, 'Montant de paiement invalide.');
      }
      if (!PAYMENT_METHODS.includes(payment.method as string)) return fail(id, type, 'Mode de paiement invalide.');
      if (!isDate(payment.createdAt)) return fail(id, type, 'Date de paiement invalide.');
      return { ok: true, operation: raw as unknown as SyncOperation };
    }

    case 'product.create': {
      const product = payload.product;
      if (!isRecord(product)) return fail(id, type, 'Produit manquant.');
      if (!isId(product.id)) return fail(id, type, 'Identifiant de produit invalide.');
      if (!isText(product.name, 150)) return fail(id, type, 'Nom de produit invalide.');
      if (!isText(product.sku, 60)) return fail(id, type, 'Code produit invalide.');
      if (!isOptionalText(product.category, 80)) return fail(id, type, 'Catégorie invalide.');
      if (product.unit !== undefined && !isText(product.unit, 20)) return fail(id, type, 'Unité invalide.');
      if (!isInt(product.price) || product.price < 0 || product.price > 1_000_000_000) {
        return fail(id, type, 'Prix invalide.');
      }
      if (product.costPrice !== null && product.costPrice !== undefined && (!isInt(product.costPrice) || product.costPrice < 0)) {
        return fail(id, type, 'Prix d’achat invalide.');
      }
      if (!isInt(product.stockQty) || product.stockQty < 0 || product.stockQty > 1_000_000) {
        return fail(id, type, 'Stock initial invalide.');
      }
      if (!isInt(product.lowStockThreshold) || product.lowStockThreshold < 0) {
        return fail(id, type, 'Seuil de stock bas invalide.');
      }
      if (!isDate(product.createdAt)) return fail(id, type, 'Date de création invalide.');
      return { ok: true, operation: raw as unknown as SyncOperation };
    }

    case 'product.update': {
      if (!isId(payload.productId)) return fail(id, type, 'Produit invalide.');
      if (!isInt(payload.baseVersion) || payload.baseVersion < 1) return fail(id, type, 'Version de base invalide.');
      if (!isRecord(payload.changes)) return fail(id, type, 'Modifications manquantes.');
      const changes = payload.changes;
      const allowed = ['name', 'sku', 'category', 'unit', 'price', 'costPrice', 'lowStockThreshold'];
      const keys = Object.keys(changes);
      if (keys.length === 0 || keys.some((key) => !allowed.includes(key))) {
        return fail(id, type, 'Champs de modification invalides.');
      }
      if (changes.name !== undefined && !isText(changes.name, 150)) return fail(id, type, 'Nom invalide.');
      if (changes.sku !== undefined && !isText(changes.sku, 60)) return fail(id, type, 'Code produit invalide.');
      if (changes.category !== undefined && !isOptionalText(changes.category, 80)) return fail(id, type, 'Catégorie invalide.');
      if (changes.unit !== undefined && !isText(changes.unit, 20)) return fail(id, type, 'Unité invalide.');
      if (changes.price !== undefined && (!isInt(changes.price) || changes.price < 0)) return fail(id, type, 'Prix invalide.');
      if (changes.costPrice !== undefined && changes.costPrice !== null && (!isInt(changes.costPrice) || changes.costPrice < 0)) {
        return fail(id, type, 'Prix d’achat invalide.');
      }
      if (changes.lowStockThreshold !== undefined && (!isInt(changes.lowStockThreshold) || changes.lowStockThreshold < 0)) {
        return fail(id, type, 'Seuil de stock bas invalide.');
      }
      return { ok: true, operation: raw as unknown as SyncOperation };
    }

    case 'product.delete': {
      if (!isId(payload.productId)) return fail(id, type, 'Produit invalide.');
      return { ok: true, operation: raw as unknown as SyncOperation };
    }

    case 'stock.adjust': {
      const movement = payload.movement;
      if (!isRecord(movement)) return fail(id, type, 'Mouvement manquant.');
      if (!isId(movement.id)) return fail(id, type, 'Identifiant de mouvement invalide.');
      if (!isId(movement.productId)) return fail(id, type, 'Produit invalide.');
      if (!isInt(movement.delta) || movement.delta === 0 || Math.abs(movement.delta) > 1_000_000) {
        return fail(id, type, 'Quantité ajustée invalide.');
      }
      if (!isOptionalText(movement.reason, 200)) return fail(id, type, 'Motif invalide.');
      if (!isDate(movement.createdAt)) return fail(id, type, 'Date de mouvement invalide.');
      return { ok: true, operation: raw as unknown as SyncOperation };
    }

    case 'customer.create': {
      const customer = payload.customer;
      if (!isRecord(customer)) return fail(id, type, 'Client manquant.');
      if (!isId(customer.id)) return fail(id, type, 'Identifiant de client invalide.');
      if (!isText(customer.name, 120)) return fail(id, type, 'Nom de client invalide.');
      if (!isOptionalText(customer.phone, 40)) return fail(id, type, 'Téléphone invalide.');
      if (!isOptionalText(customer.address, 200)) return fail(id, type, 'Adresse invalide.');
      if (!isDate(customer.createdAt)) return fail(id, type, 'Date de création invalide.');
      return { ok: true, operation: raw as unknown as SyncOperation };
    }

    case 'customer.update': {
      const customer = payload.customer;
      if (!isRecord(customer)) return fail(id, type, 'Client manquant.');
      if (!isId(customer.id)) return fail(id, type, 'Identifiant de client invalide.');
      if (!isText(customer.name, 120)) return fail(id, type, 'Nom de client invalide.');
      if (!isOptionalText(customer.phone, 40)) return fail(id, type, 'Téléphone invalide.');
      if (!isOptionalText(customer.address, 200)) return fail(id, type, 'Adresse invalide.');
      return { ok: true, operation: raw as unknown as SyncOperation };
    }
  }
}
