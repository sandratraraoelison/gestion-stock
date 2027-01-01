import {
  ChangesPayload,
  computeSaleStatus,
  CustomerDto,
  PaymentCreatePayload,
  PaymentMethod,
  planPayment,
  planSale,
  ProductDto,
  ProductUpdatableFields,
  ProductUpdatePayload,
  SaleCreatePayload,
  SaleDto,
  SaleItemDto,
  SaleLineInput,
  StockAdjustPayload,
  SyncOperation,
  SyncResult,
} from '@gestion/shared';
import { newId } from '../id';
import { DEFAULT_UNIT, MAX_UNIT_LENGTH } from '../labels';
import { getDb, setMeta } from './db';
import { emitLocalChange } from './events';
import {
  applyCustomerOverlay,
  effectiveStock,
  idsWithPendingOps,
  LocalSale,
  OutboxRecord,
} from './overlay';

export interface CreateSaleLocalInput {
  customerId: string | null;
  items: SaleLineInput[];
  paidAmount: number;
  paymentMethod: PaymentMethod;
  note?: string | null;
  /** Taux de TVA figé sur la vente (null = pas de TVA). */
  vatRate?: number | null;
}

export interface ProductLocalInput {
  name: string;
  sku: string;
  category: string | null;
  unit: string;
  price: number;
  costPrice: number | null;
  stockQty: number;
  lowStockThreshold: number;
}

export interface CustomerLocalInput {
  name: string;
  phone: string | null;
  address: string | null;
}

function clean(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toOperation(record: OutboxRecord): SyncOperation {
  return {
    id: record.id,
    type: record.type,
    createdAt: record.createdAt,
    payload: record.payload,
  } as SyncOperation;
}

async function getActiveOps(): Promise<OutboxRecord[]> {
  const db = await getDb();
  return db.getAll('outbox');
}

// ---------------------------------------------------------------------------
// Lectures (état effectif = état serveur + file d'attente locale)
// ---------------------------------------------------------------------------

export async function listProducts(): Promise<ProductDto[]> {
  const db = await getDb();
  const [products, ops] = await Promise.all([db.getAll('products'), getActiveOps()]);
  const hidden = new Set(ops.filter((op) => op.type === 'product.delete').map((op) => op.entityId));
  return products
    .filter((product) => !hidden.has(product.id) && !product.deletedAt)
    .map((product) => ({ ...product, stockQty: effectiveStock(product.stockQty, ops, product.id) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

export async function listCustomers(): Promise<CustomerDto[]> {
  const db = await getDb();
  const [customers, ops, sales] = await Promise.all([db.getAll('customers'), getActiveOps(), db.getAll('sales')]);
  const salesById: Record<string, SaleDto> = {};
  for (const sale of sales) salesById[sale.id] = sale;
  return customers
    .map((customer) => applyCustomerOverlay(customer, ops, salesById))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

export async function listSales(): Promise<LocalSale[]> {
  const db = await getDb();
  const sales = await db.getAll('sales');
  return sales.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getSale(id: string): Promise<LocalSale | null> {
  const db = await getDb();
  return (await db.get('sales', id)) ?? null;
}

export async function getCustomer(id: string): Promise<CustomerDto | null> {
  const customers = await listCustomers();
  return customers.find((customer) => customer.id === id) ?? null;
}

export async function listOutbox(): Promise<OutboxRecord[]> {
  const ops = await getActiveOps();
  return ops.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function getMetaValue(key: string): Promise<string | null> {
  const db = await getDb();
  const record = await db.get('meta', key);
  return record?.value ?? null;
}

// ---------------------------------------------------------------------------
// Mutations locales : écriture immédiate + opération dans la file d'attente
// ---------------------------------------------------------------------------

export async function createSaleLocal(
  input: CreateSaleLocalInput,
  user: { id: string; name: string },
): Promise<LocalSale> {
  const db = await getDb();
  const tx = db.transaction(['products', 'customers', 'sales', 'outbox'], 'readwrite');
  const [products, customers, ops] = await Promise.all([
    tx.objectStore('products').getAll(),
    tx.objectStore('customers').getAll(),
    tx.objectStore('outbox').getAll(),
  ]);

  const effective = new Map(
    products.map((product) => [product.id, { ...product, stockQty: effectiveStock(product.stockQty, ops, product.id) }]),
  );
  const plan = planSale(input.items, (id) => effective.get(id), input.paidAmount);
  if (!plan.ok) throw new Error(plan.message);

  const customer = input.customerId ? customers.find((c) => c.id === input.customerId) : null;
  if (input.customerId && !customer) throw new Error('Client introuvable.');
  if (plan.sale.remaining > 0 && !customer) {
    throw new Error('Choisissez un client pour une vente à crédit.');
  }

  const id = newId();
  const now = new Date().toISOString();
  const items: SaleItemDto[] = plan.sale.items.map((item) => ({
    id: newId(),
    ...item,
    unit: effective.get(item.productId)?.unit ?? DEFAULT_UNIT,
  }));
  const payments = plan.sale.paidAmount > 0
    ? [
        {
          id: newId(),
          saleId: id,
          customerId: customer?.id ?? null,
          amount: plan.sale.paidAmount,
          method: input.paymentMethod,
          createdAt: now,
        },
      ]
    : [];

  const sale: LocalSale = {
    id,
    number: `SYNC-${id.slice(0, 6).toUpperCase()}`,
    customerId: customer?.id ?? null,
    customerName: customer?.name ?? null,
    userId: user.id,
    sellerName: user.name,
    total: plan.sale.total,
    paidAmount: plan.sale.paidAmount,
    status: plan.sale.status,
    note: clean(input.note),
    vatRate:
      typeof input.vatRate === 'number' && Number.isFinite(input.vatRate) && input.vatRate > 0 && input.vatRate <= 100
        ? Math.round(input.vatRate * 100) / 100
        : null,
    createdAt: now,
    updatedAt: now,
    items,
    payments,
    syncState: 'pending',
    syncError: null,
  };

  const payload: SaleCreatePayload = {
    sale: {
      id,
      customerId: sale.customerId,
      items,
      paidAmount: plan.sale.paidAmount,
      paymentMethod: input.paymentMethod,
      note: sale.note,
      vatRate: sale.vatRate ?? null,
      createdAt: now,
    },
  };

  await tx.objectStore('sales').put(sale);
  await tx.objectStore('outbox').put({
    id,
    type: 'sale.create',
    createdAt: now,
    payload,
    status: 'pending',
    entityId: id,
    attempts: 0,
  } satisfies OutboxRecord);
  await tx.done;
  emitLocalChange();
  return sale;
}

export async function addPaymentLocal(saleId: string, amount: number, method: PaymentMethod): Promise<LocalSale> {
  const db = await getDb();
  const tx = db.transaction(['sales', 'outbox'], 'readwrite');
  const sale = await tx.objectStore('sales').get(saleId);
  if (!sale) throw new Error('Vente introuvable.');
  const plan = planPayment(sale.total, sale.paidAmount, amount);
  if (!plan.ok) throw new Error(plan.message);

  const now = new Date().toISOString();
  const payment = { id: newId(), saleId, customerId: sale.customerId, amount, method, createdAt: now };
  const updated: LocalSale = {
    ...sale,
    paidAmount: plan.paidAmount,
    status: plan.status,
    updatedAt: now,
    payments: [...sale.payments, payment],
    syncState: 'pending',
    syncError: null,
  };
  const payload: PaymentCreatePayload = {
    payment: { id: payment.id, saleId, amount, method, createdAt: now },
  };

  await tx.objectStore('sales').put(updated);
  await tx.objectStore('outbox').put({
    id: payment.id,
    type: 'payment.create',
    createdAt: now,
    payload,
    status: 'pending',
    entityId: saleId,
    attempts: 0,
  } satisfies OutboxRecord);
  await tx.done;
  emitLocalChange();
  return updated;
}

function normalizeUnit(value: string | null | undefined): string {
  const unit = (value ?? '').trim();
  if (!unit) throw new Error('L’unité du produit est obligatoire.');
  if (unit.length > MAX_UNIT_LENGTH) throw new Error(`L’unité ne doit pas dépasser ${MAX_UNIT_LENGTH} caractères.`);
  return unit;
}

function validateProductFields(input: { name: string; sku: string; unit: string; price: number; costPrice: number | null; lowStockThreshold: number }) {
  if (!input.name.trim()) throw new Error('Le nom du produit est obligatoire.');
  if (!input.sku.trim()) throw new Error('Le code (SKU) est obligatoire.');
  normalizeUnit(input.unit);
  if (!Number.isInteger(input.price) || input.price < 0) throw new Error('Le prix doit être un entier positif.');
  if (input.costPrice !== null && (!Number.isInteger(input.costPrice) || input.costPrice < 0)) {
    throw new Error('Le prix d’achat est invalide.');
  }
  if (!Number.isInteger(input.lowStockThreshold) || input.lowStockThreshold < 0) {
    throw new Error('Le seuil de stock bas est invalide.');
  }
}

export async function createProductLocal(input: ProductLocalInput): Promise<ProductDto> {
  if (!Number.isInteger(input.stockQty) || input.stockQty < 0) throw new Error('Le stock initial doit être un entier positif.');
  validateProductFields(input);

  const db = await getDb();
  const tx = db.transaction(['products', 'outbox'], 'readwrite');
  const existing = await tx.objectStore('products').getAll();
  const sku = input.sku.trim().toUpperCase();
  if (existing.some((product) => !product.deletedAt && product.sku.toUpperCase() === sku)) {
    throw new Error('Ce code (SKU) est déjà utilisé par un autre produit.');
  }

  const now = new Date().toISOString();
  const unit = normalizeUnit(input.unit);
  const product: ProductDto = {
    id: newId(),
    name: input.name.trim(),
    sku,
    category: clean(input.category),
    unit,
    price: input.price,
    costPrice: input.costPrice,
    stockQty: input.stockQty,
    lowStockThreshold: input.lowStockThreshold,
    version: 1,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await tx.objectStore('products').put(product);
  await tx.objectStore('outbox').put({
    id: product.id,
    type: 'product.create',
    createdAt: now,
    entityId: product.id,
    status: 'pending',
    attempts: 0,
    payload: {
      product: {
        id: product.id,
        name: product.name,
        sku: product.sku,
        category: product.category,
        unit: product.unit,
        price: product.price,
        costPrice: product.costPrice,
        stockQty: product.stockQty,
        lowStockThreshold: product.lowStockThreshold,
        createdAt: now,
      },
    },
  } satisfies OutboxRecord);
  await tx.done;
  emitLocalChange();
  return product;
}

export async function updateProductLocal(id: string, rawChanges: Partial<ProductUpdatableFields>): Promise<ProductDto> {
  const db = await getDb();
  const tx = db.transaction(['products', 'outbox'], 'readwrite');
  const product = await tx.objectStore('products').get(id);
  if (!product) throw new Error('Produit introuvable.');

  const changes: Partial<ProductUpdatableFields> = {};
  if (rawChanges.name !== undefined) {
    if (!rawChanges.name.trim()) throw new Error('Le nom du produit est obligatoire.');
    changes.name = rawChanges.name.trim();
  }
  if (rawChanges.sku !== undefined) {
    if (!rawChanges.sku.trim()) throw new Error('Le code (SKU) est obligatoire.');
    changes.sku = rawChanges.sku.trim().toUpperCase();
  }
  if (rawChanges.category !== undefined) changes.category = clean(rawChanges.category);
  if (rawChanges.unit !== undefined) changes.unit = normalizeUnit(rawChanges.unit);
  if (rawChanges.price !== undefined || rawChanges.costPrice !== undefined || rawChanges.lowStockThreshold !== undefined) {
    validateProductFields({
      name: changes.name ?? product.name,
      sku: changes.sku ?? product.sku,
      unit: changes.unit ?? product.unit,
      price: rawChanges.price ?? product.price,
      costPrice: rawChanges.costPrice !== undefined ? rawChanges.costPrice : product.costPrice,
      lowStockThreshold: rawChanges.lowStockThreshold ?? product.lowStockThreshold,
    });
    if (rawChanges.price !== undefined) changes.price = rawChanges.price;
    if (rawChanges.costPrice !== undefined) changes.costPrice = rawChanges.costPrice;
    if (rawChanges.lowStockThreshold !== undefined) changes.lowStockThreshold = rawChanges.lowStockThreshold;
  }
  if (Object.keys(changes).length === 0) return product;

  const now = new Date().toISOString();
  const updated: ProductDto = { ...product, ...changes, updatedAt: now };
  await tx.objectStore('products').put(updated);

  // Fusionne avec une modification déjà en attente pour le même produit : une
  // seule opération par produit, avec la version de base d'origine.
  const ops = await tx.objectStore('outbox').getAll();
  const existingOp = ops.find(
    (op) => op.entityId === id && (op.type === 'product.update' || (op.type === 'product.create' && op.status === 'pending')),
  );
  if (existingOp && existingOp.type === 'product.update') {
    const payload = existingOp.payload as ProductUpdatePayload;
    await tx.objectStore('outbox').put({
      ...existingOp,
      status: 'pending',
      error: null,
      serverValue: undefined,
      createdAt: now,
      payload: { ...payload, changes: { ...payload.changes, ...changes } },
    } satisfies OutboxRecord);
  } else if (!existingOp) {
    await tx.objectStore('outbox').put({
      id: newId(),
      type: 'product.update',
      createdAt: now,
      entityId: id,
      status: 'pending',
      attempts: 0,
      payload: { productId: id, baseVersion: product.version, changes } satisfies ProductUpdatePayload,
    } satisfies OutboxRecord);
  }
  await tx.done;
  emitLocalChange();
  return updated;
}

export async function deleteProductLocal(id: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['products', 'outbox'], 'readwrite');
  const product = await tx.objectStore('products').get(id);
  if (!product) return;

  await tx.objectStore('products').delete(id);
  const ops = await tx.objectStore('outbox').getAll();
  const related = ops.filter((op) => op.entityId === id);
  await Promise.all(related.map((op) => tx.objectStore('outbox').delete(op.id)));

  const neverSynced = related.some((op) => op.type === 'product.create');
  if (!neverSynced) {
    const now = new Date().toISOString();
    await tx.objectStore('outbox').put({
      id: newId(),
      type: 'product.delete',
      createdAt: now,
      entityId: id,
      status: 'pending',
      attempts: 0,
      payload: { productId: id },
    } satisfies OutboxRecord);
  }
  await tx.done;
  emitLocalChange();
}

export async function adjustStockLocal(productId: string, newStock: number, reason: string | null): Promise<void> {
  if (!Number.isInteger(newStock) || newStock < 0) throw new Error('La quantité doit être un entier positif.');
  const db = await getDb();
  const tx = db.transaction(['products', 'outbox'], 'readwrite');
  const [product, ops] = await Promise.all([
    tx.objectStore('products').get(productId),
    tx.objectStore('outbox').getAll(),
  ]);
  if (!product) throw new Error('Produit introuvable.');
  const current = effectiveStock(product.stockQty, ops, productId);
  const delta = newStock - current;
  if (delta === 0) {
    await tx.done;
    return;
  }

  const now = new Date().toISOString();
  const movementId = newId();
  await tx.objectStore('outbox').put({
    id: movementId,
    type: 'stock.adjust',
    createdAt: now,
    entityId: productId,
    status: 'pending',
    attempts: 0,
    payload: {
      movement: { id: movementId, productId, delta, reason: clean(reason), createdAt: now },
    } satisfies StockAdjustPayload,
  } satisfies OutboxRecord);
  await tx.done;
  emitLocalChange();
}

export async function createCustomerLocal(input: CustomerLocalInput): Promise<CustomerDto> {
  if (!input.name.trim()) throw new Error('Le nom du client est obligatoire.');
  const db = await getDb();
  const tx = db.transaction(['customers', 'outbox'], 'readwrite');
  const now = new Date().toISOString();
  const customer: CustomerDto = {
    id: newId(),
    name: input.name.trim(),
    phone: clean(input.phone),
    address: clean(input.address),
    creditBalance: 0,
    createdAt: now,
    updatedAt: now,
  };
  await tx.objectStore('customers').put(customer);
  await tx.objectStore('outbox').put({
    id: customer.id,
    type: 'customer.create',
    createdAt: now,
    entityId: customer.id,
    status: 'pending',
    attempts: 0,
    payload: {
      customer: {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        address: customer.address,
        createdAt: now,
      },
    },
  } satisfies OutboxRecord);
  await tx.done;
  emitLocalChange();
  return customer;
}

export async function updateCustomerLocal(id: string, input: CustomerLocalInput): Promise<CustomerDto> {
  if (!input.name.trim()) throw new Error('Le nom du client est obligatoire.');
  const db = await getDb();
  const tx = db.transaction(['customers', 'outbox'], 'readwrite');
  const customer = await tx.objectStore('customers').get(id);
  if (!customer) throw new Error('Client introuvable.');

  const now = new Date().toISOString();
  const updated: CustomerDto = {
    ...customer,
    name: input.name.trim(),
    phone: clean(input.phone),
    address: clean(input.address),
    updatedAt: now,
  };
  await tx.objectStore('customers').put(updated);

  const ops = await tx.objectStore('outbox').getAll();
  const existingOp = ops.find((op) => op.entityId === id && (op.type === 'customer.update' || op.type === 'customer.create'));
  const payload = {
    customer: { id, name: updated.name, phone: updated.phone, address: updated.address },
  };
  if (existingOp) {
    // Un client créé hors ligne : sa création porte déjà nom/téléphone/adresse.
    const mergedPayload = existingOp.type === 'customer.create'
      ? { customer: { ...(existingOp.payload as { customer: Record<string, unknown> }).customer, name: updated.name, phone: updated.phone, address: updated.address } }
      : payload;
    await tx.objectStore('outbox').put({ ...existingOp, payload: mergedPayload, createdAt: now } satisfies OutboxRecord);
  } else {
    await tx.objectStore('outbox').put({
      id: newId(),
      type: 'customer.update',
      createdAt: now,
      entityId: id,
      status: 'pending',
      attempts: 0,
      payload,
    } satisfies OutboxRecord);
  }
  await tx.done;
  emitLocalChange();
  return updated;
}

// ---------------------------------------------------------------------------
// Application des résultats de synchronisation
// ---------------------------------------------------------------------------

/**
 * Applique la réponse du serveur :
 * - les opérations appliquées ou déjà connues quittent la file d'attente ;
 * - les conflits restent dans la file avec leur motif, pour être résolus ;
 * - les changements serveur sont fusionnés sans écraser les entités qui ont
 *   encore une opération locale active.
 */
export async function applySyncResults(results: SyncResult[], changes: ChangesPayload): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['outbox', 'sales', 'products', 'customers'], 'readwrite');
  const outboxStore = tx.objectStore('outbox');

  for (const result of results) {
    const record = await outboxStore.get(result.operationId);
    if (!record) continue;

    if (result.status === 'applied' || result.status === 'duplicate') {
      await outboxStore.delete(record.id);
      continue;
    }

    const error = result.error ?? { code: 'conflict', message: 'Conflit sans détail.' };
    await outboxStore.put({
      ...record,
      status: 'conflict',
      error,
      serverValue: error.serverValue,
      attempts: record.attempts + 1,
    } satisfies OutboxRecord);

    if (record.type === 'sale.create' || record.type === 'payment.create') {
      const saleId = record.type === 'sale.create' ? record.entityId : (record.payload as PaymentCreatePayload).payment.saleId;
      const sale = await tx.objectStore('sales').get(saleId);
      if (sale) {
        await tx.objectStore('sales').put({ ...sale, syncState: 'conflict', syncError: error.message } satisfies LocalSale);
      }
    }
  }

  const remainingOps = await outboxStore.getAll();
  const skip = idsWithPendingOps(remainingOps);

  for (const product of changes.products) {
    if (skip.products.has(product.id)) continue;
    if (product.deletedAt) {
      await tx.objectStore('products').delete(product.id);
    } else {
      await tx.objectStore('products').put(product);
    }
  }

  for (const customer of changes.customers) {
    if (skip.customers.has(customer.id)) continue;
    await tx.objectStore('customers').put(customer);
  }

  for (const sale of changes.sales) {
    if (skip.sales.has(sale.id)) continue;
    await tx.objectStore('sales').put({ ...sale, syncState: 'synced', syncError: null } satisfies LocalSale);
  }

  // Une vente locale dont toutes les opérations sont passées est synchronisée.
  const localSales = await tx.objectStore('sales').getAll();
  for (const sale of localSales) {
    if (!skip.sales.has(sale.id) && sale.syncState !== 'synced') {
      await tx.objectStore('sales').put({ ...sale, syncState: 'synced', syncError: null } satisfies LocalSale);
    }
  }

  await tx.done;
  emitLocalChange();
}

// ---------------------------------------------------------------------------
// Résolution des conflits
// ---------------------------------------------------------------------------

export type ConflictAction = 'retry' | 'keep-local' | 'keep-server';

/**
 * - retry       : remettre l'opération en attente (nouvel essai au prochain sync) ;
 * - keep-local  : conflit de version produit, réappliquer ma version sur la
 *                 dernière version du serveur ;
 * - keep-server : abandonner ma modification locale (ou annuler la vente / le
 *                 paiement refusé) et reprendre l'état du serveur.
 */
export async function resolveConflict(operationId: string, action: ConflictAction): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['outbox', 'sales', 'products', 'customers'], 'readwrite');
  const outboxStore = tx.objectStore('outbox');
  const record = await outboxStore.get(operationId);
  if (!record) {
    await tx.done;
    return;
  }

  if (action === 'retry') {
    await outboxStore.put({ ...record, status: 'pending', error: null, serverValue: undefined, attempts: record.attempts + 1 } satisfies OutboxRecord);
    if (record.type === 'sale.create' || record.type === 'payment.create') {
      const saleId = record.type === 'sale.create' ? record.entityId : (record.payload as PaymentCreatePayload).payment.saleId;
      const sale = await tx.objectStore('sales').get(saleId);
      if (sale) await tx.objectStore('sales').put({ ...sale, syncState: 'pending', syncError: null } satisfies LocalSale);
    }
    await tx.done;
    emitLocalChange();
    return;
  }

  if (action === 'keep-local' && record.type === 'product.update') {
    const payload = record.payload as ProductUpdatePayload;
    const serverValue = record.serverValue as ProductDto | undefined;
    await outboxStore.put({
      ...record,
      status: 'pending',
      error: null,
      serverValue: undefined,
      createdAt: new Date().toISOString(),
      payload: { ...payload, baseVersion: serverValue?.version ?? payload.baseVersion },
    } satisfies OutboxRecord);
    await tx.done;
    emitLocalChange();
    return;
  }

  // keep-server : abandon de l'opération locale.
  switch (record.type) {
    case 'sale.create': {
      await tx.objectStore('sales').delete(record.entityId);
      const allOps = await outboxStore.getAll();
      for (const op of allOps) {
        if (op.type === 'payment.create' && (op.payload as PaymentCreatePayload).payment.saleId === record.entityId) {
          await outboxStore.delete(op.id);
        }
      }
      break;
    }
    case 'payment.create': {
      const payload = record.payload as PaymentCreatePayload;
      const sale = await tx.objectStore('sales').get(payload.payment.saleId);
      if (sale) {
        const payments = sale.payments.filter((payment) => payment.id !== payload.payment.id);
        const paidAmount = payments.reduce((sum, payment) => sum + payment.amount, 0);
        await tx.objectStore('sales').put({
          ...sale,
          payments,
          paidAmount,
          status: computeSaleStatus(sale.total, paidAmount),
          syncState: 'synced',
          syncError: null,
        } satisfies LocalSale);
      }
      break;
    }
    case 'product.update': {
      const serverValue = record.serverValue as ProductDto | undefined;
      if (serverValue) {
        if (serverValue.deletedAt) await tx.objectStore('products').delete(serverValue.id);
        else await tx.objectStore('products').put(serverValue);
      }
      break;
    }
    case 'product.create': {
      await tx.objectStore('products').delete(record.entityId);
      break;
    }
    case 'customer.create': {
      await tx.objectStore('customers').delete(record.entityId);
      break;
    }
    default:
      break;
  }

  await outboxStore.delete(record.id);
  await tx.done;
  emitLocalChange();
}

export { toOperation };
