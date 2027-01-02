import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Payment, PaymentMethod, Prisma, SaleStatus } from '@prisma/client';
import { PaymentMethod as SharedPaymentMethod, planPayment, planSale } from '@gestion/shared';
import { AuditService } from '../audit/audit.service';
import { DomainError } from '../common/errors';
import { saleInclude, SaleWithRelations } from '../common/serialize';

type Tx = Prisma.TransactionClient;

export interface SaleLineCoreInput {
  id?: string;
  productId: string;
  quantity: number;
  unitPrice: number;
}

export interface CreateSaleCoreInput {
  id?: string;
  customerId?: string | null;
  items: SaleLineCoreInput[];
  paidAmount: number;
  paymentMethod?: SharedPaymentMethod;
  paymentId?: string;
  note?: string | null;
  vatRate?: number | null;
  createdAt?: string | Date;
}

export interface AddPaymentCoreInput {
  id?: string;
  saleId: string;
  amount: number;
  method: SharedPaymentMethod;
  createdAt?: string | Date;
  userId?: string | null;
}

export interface ReturnLineCoreInput {
  saleItemId: string;
  quantity: number;
}

export interface CreateReturnCoreInput {
  saleId: string;
  items: ReturnLineCoreInput[];
  reason?: string | null;
  restock?: boolean;
}

function parseDate(value: string | Date | undefined, fallback: Date): Date {
  if (!value) return fallback;
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new DomainError(400, 'invalid_date', 'Date invalide.');
  return parsed;
}

function cleanText(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Cœur métier des ventes. Toutes les écritures passent par une transaction :
 * vente, lignes, paiement, crédit client, stock et mouvements sont cohérents
 * ensemble, ou rien n'est écrit.
 */
@Injectable()
export class SalesCore {
  constructor(private readonly audit: AuditService) {}

  async createSale(tx: Tx, shopId: string, userId: string, input: CreateSaleCoreInput): Promise<SaleWithRelations> {
    if (!Array.isArray(input.items) || input.items.length === 0) {
      throw new DomainError(400, 'empty_cart', 'La vente doit contenir au moins un article.');
    }
    const now = new Date();
    const createdAt = parseDate(input.createdAt, now);

    // 1. Client (obligatoire pour une vente à crédit).
    let customer = null;
    if (input.customerId) {
      customer = await tx.customer.findFirst({ where: { id: input.customerId, shopId } });
      if (!customer) throw new DomainError(404, 'customer_not_found', 'Client introuvable.');
    }

    // 2. Produits et calcul de la vente (règles partagées avec le client).
    const productIds = Array.from(new Set(input.items.map((item) => item.productId)));
    const products = await tx.product.findMany({ where: { shopId, id: { in: productIds } } });
    const productById = new Map(products.map((product) => [product.id, product]));
    const plan = planSale(
      input.items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      })),
      (id) => {
        const product = productById.get(id);
        if (!product) return undefined;
        return {
          id: product.id,
          name: product.name,
          price: product.price,
          stockQty: product.stockQty,
          deletedAt: product.deletedAt ? product.deletedAt.toISOString() : null,
        };
      },
      input.paidAmount,
    );
    if (!plan.ok) {
      const status = plan.code === 'product_not_found' ? 404 : plan.code === 'insufficient_stock' ? 409 : 400;
      throw new DomainError(status, plan.code, plan.message, { productId: plan.productId });
    }
    if (plan.sale.remaining > 0 && !customer) {
      throw new DomainError(400, 'customer_required', 'Une vente à crédit nécessite un client.');
    }

    // 3. Sortie de stock conditionnelle : protège contre deux ventes simultanées.
    for (const item of plan.sale.items) {
      const updated = await tx.product.updateMany({
        where: {
          id: item.productId,
          shopId,
          deletedAt: null,
          stockQty: { gte: item.quantity },
        },
        data: { stockQty: { decrement: item.quantity }, version: { increment: 1 }, updatedAt: now },
      });
      if (updated.count === 0) {
        const current = productById.get(item.productId);
        throw new DomainError(
          409,
          'insufficient_stock',
          `Stock insuffisant pour « ${item.productName} » (disponible : ${current?.stockQty ?? 0}).`,
          { productId: item.productId, available: current?.stockQty ?? 0, requested: item.quantity },
        );
      }
    }

    // 4. Numéro de facture séquentiel par boutique.
    const counter = await tx.counter.upsert({
      where: { name: `sale:${shopId}` },
      create: { name: `sale:${shopId}`, value: 1 },
      update: { value: { increment: 1 } },
    });
    const number = `V-${String(counter.value).padStart(5, '0')}`;

    // 5. Vente, lignes et paiement initial.
    const saleId = input.id ?? randomUUID();
    await tx.sale.create({
      data: {
        id: saleId,
        shopId,
        number,
        customerId: customer?.id ?? null,
        userId,
        total: plan.sale.total,
        paidAmount: plan.sale.paidAmount,
        status: plan.sale.status as SaleStatus,
        note: input.note?.trim() ? input.note.trim() : null,
        vatRate: typeof input.vatRate === 'number' && Number.isFinite(input.vatRate) && input.vatRate > 0 && input.vatRate <= 100
          ? Math.round(input.vatRate * 100) / 100
          : null,
        createdAt,
        updatedAt: now,
        items: {
          create: plan.sale.items.map((item, index) => ({
            id: input.items[index]?.id ?? randomUUID(),
            productId: item.productId,
            productName: item.productName,
            unit: productById.get(item.productId)?.unit ?? 'pièce',
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            lineTotal: item.lineTotal,
            costPrice: productById.get(item.productId)?.costPrice ?? null,
          })),
        },
      },
    });

    if (plan.sale.paidAmount > 0) {
      await tx.payment.create({
        data: {
          id: input.paymentId ?? randomUUID(),
          shopId,
          saleId,
          customerId: customer?.id ?? null,
          amount: plan.sale.paidAmount,
          method: (input.paymentMethod ?? 'CASH') as PaymentMethod,
          createdAt,
        },
      });
    }

    // 6. Crédit client et mouvements de stock.
    if (customer && plan.sale.remaining > 0) {
      await tx.customer.update({
        where: { id: customer.id },
        data: { creditBalance: { increment: plan.sale.remaining }, updatedAt: now },
      });
    }

    if (plan.sale.items.length > 0) {
      await tx.stockMovement.createMany({
        data: plan.sale.items.map((item) => ({
          id: randomUUID(),
          shopId,
          productId: item.productId,
          type: 'OUT' as const,
          quantity: -item.quantity,
          reason: `Vente ${number}`,
          reference: saleId,
          userId,
          createdAt: now,
        })),
      });
    }

    await this.audit.log(tx, shopId, userId, {
      action: 'sale.create',
      entityType: 'sale',
      entityId: saleId,
      summary: `Vente ${number} : ${plan.sale.total} Ar, ${plan.sale.items.length} article(s), payé ${plan.sale.paidAmount} Ar`,
      details: { number, total: plan.sale.total, paidAmount: plan.sale.paidAmount, customerId: customer?.id ?? null },
    });

    return tx.sale.findUniqueOrThrow({ where: { id: saleId }, include: saleInclude });
  }

  async addPayment(tx: Tx, shopId: string, input: AddPaymentCoreInput): Promise<Payment> {
    const sale = await tx.sale.findFirst({ where: { id: input.saleId, shopId } });
    if (!sale) throw new DomainError(404, 'sale_not_found', 'Vente introuvable.');
    if (sale.status === 'CANCELLED') {
      throw new DomainError(409, 'sale_cancelled', 'Cette vente est annulée : aucun paiement ne peut être encaissé.');
    }

    const plan = planPayment(sale.total, sale.paidAmount, input.amount);
    if (!plan.ok) {
      throw new DomainError(409, plan.code, plan.message, { remaining: plan.remaining, saleId: sale.id });
    }

    const now = new Date();
    const createdAt = parseDate(input.createdAt, now);
    const payment = await tx.payment.create({
      data: {
        id: input.id ?? randomUUID(),
        shopId,
        saleId: sale.id,
        customerId: sale.customerId,
        amount: input.amount,
        method: input.method as PaymentMethod,
        createdAt,
      },
    });

    await tx.sale.update({
      where: { id: sale.id },
      data: { paidAmount: plan.paidAmount, status: plan.status as SaleStatus, updatedAt: now },
    });

    if (sale.customerId) {
      await tx.customer.update({
        where: { id: sale.customerId },
        data: { creditBalance: { decrement: input.amount }, updatedAt: now },
      });
    }

    await this.audit.log(tx, shopId, input.userId ?? null, {
      action: 'payment.create',
      entityType: 'sale',
      entityId: sale.id,
      summary: `Paiement de ${input.amount} Ar sur la vente ${sale.number} (${input.method})`,
      details: { saleId: sale.id, amount: input.amount, method: input.method },
    });

    return payment;
  }

  /**
   * Annule une vente : remet les articles en stock, efface la dette du client
   * et marque la vente « Annulée ». L'argent déjà encaissé est à rendre au
   * client (hors application).
   */
  async cancelSale(
    tx: Tx,
    shopId: string,
    userId: string,
    input: { saleId: string; reason?: string | null },
  ): Promise<SaleWithRelations> {
    const sale = await tx.sale.findFirst({
      where: { id: input.saleId, shopId },
      include: { items: true },
    });
    if (!sale) throw new DomainError(404, 'sale_not_found', 'Vente introuvable.');
    if (sale.status === 'CANCELLED') {
      throw new DomainError(409, 'already_cancelled', 'Cette vente est déjà annulée.');
    }
    if (sale.returnedTotal > 0) {
      throw new DomainError(
        409,
        'has_returns',
        'Cette vente a déjà des retours. Utilisez un nouveau retour pour le reste des articles.',
      );
    }

    const now = new Date();
    for (const item of sale.items) {
      await tx.product.updateMany({
        where: { id: item.productId, shopId },
        data: { stockQty: { increment: item.quantity }, version: { increment: 1 }, updatedAt: now },
      });
    }
    if (sale.items.length > 0) {
      await tx.stockMovement.createMany({
        data: sale.items.map((item) => ({
          id: randomUUID(),
          shopId,
          productId: item.productId,
          type: 'IN' as const,
          quantity: item.quantity,
          reason: `Annulation ${sale.number}`,
          reference: sale.id,
          userId,
          createdAt: now,
        })),
      });
    }

    const remaining = Math.max(0, sale.total - sale.paidAmount);
    if (sale.customerId && remaining > 0) {
      await tx.customer.update({
        where: { id: sale.customerId },
        data: { creditBalance: { decrement: remaining }, updatedAt: now },
      });
    }

    await tx.sale.update({
      where: { id: sale.id },
      data: {
        status: 'CANCELLED',
        cancelledAt: now,
        cancelReason: cleanText(input.reason),
        updatedAt: now,
      },
    });

    await this.audit.log(tx, shopId, userId, {
      action: 'sale.cancel',
      entityType: 'sale',
      entityId: sale.id,
      summary: `Vente ${sale.number} annulée : ${sale.total} Ar, ${sale.items.length} article(s) remis en stock, crédit effacé ${remaining} Ar`,
      details: { number: sale.number, total: sale.total, paidAmount: sale.paidAmount, reason: cleanText(input.reason) },
    });

    return tx.sale.findUniqueOrThrow({ where: { id: sale.id }, include: saleInclude });
  }

  /**
   * Retour (partiel ou total) : crée un avoir numéroté AV-xxxxx, remet les
   * articles retournés en stock et crédite le montant au compte du client
   * (la dette du client baisse d'abord, puis le reste devient un avoir).
   */
  async createReturn(
    tx: Tx,
    shopId: string,
    userId: string,
    input: CreateReturnCoreInput,
  ): Promise<{ sale: SaleWithRelations; returnId: string; number: string }> {
    const sale = await tx.sale.findFirst({
      where: { id: input.saleId, shopId },
      include: { items: true },
    });
    if (!sale) throw new DomainError(404, 'sale_not_found', 'Vente introuvable.');
    if (sale.status === 'CANCELLED') {
      throw new DomainError(409, 'sale_cancelled', 'Cette vente est annulée : aucun retour possible.');
    }
    if (!Array.isArray(input.items) || input.items.length === 0) {
      throw new DomainError(400, 'empty_return', 'Choisissez au moins un article à retourner.');
    }

    const merged = new Map<string, number>();
    for (const line of input.items) {
      if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
        throw new DomainError(400, 'invalid_quantity', 'La quantité retournée doit être un entier positif.');
      }
      merged.set(line.saleItemId, (merged.get(line.saleItemId) ?? 0) + line.quantity);
    }

    const planned: { item: (typeof sale.items)[number]; quantity: number }[] = [];
    for (const [saleItemId, quantity] of merged) {
      const item = sale.items.find((candidate) => candidate.id === saleItemId);
      if (!item) throw new DomainError(404, 'sale_item_not_found', 'Article de vente introuvable.');
      const remaining = item.quantity - (item.returnedQty ?? 0);
      if (quantity > remaining) {
        throw new DomainError(
          409,
          'return_exceeds_quantity',
          `Quantité retournée trop élevée pour « ${item.productName} » (reste : ${remaining}).`,
        );
      }
      planned.push({ item, quantity });
    }

    const now = new Date();
    const total = planned.reduce((sum, entry) => sum + entry.quantity * entry.item.unitPrice, 0);
    const restocked = input.restock !== false;

    const counter = await tx.counter.upsert({
      where: { name: `return:${shopId}` },
      create: { name: `return:${shopId}`, value: 1 },
      update: { value: { increment: 1 } },
    });
    const number = `AV-${String(counter.value).padStart(5, '0')}`;
    const returnId = randomUUID();

    await tx.saleReturn.create({
      data: {
        id: returnId,
        shopId,
        saleId: sale.id,
        number,
        total,
        reason: cleanText(input.reason),
        restocked,
        userId,
        createdAt: now,
        items: {
          create: planned.map(({ item, quantity }) => ({
            id: randomUUID(),
            productId: item.productId,
            productName: item.productName,
            unit: item.unit,
            quantity,
            unitPrice: item.unitPrice,
            lineTotal: quantity * item.unitPrice,
          })),
        },
      },
    });

    for (const { item, quantity } of planned) {
      await tx.saleItem.update({ where: { id: item.id }, data: { returnedQty: { increment: quantity } } });
      if (restocked) {
        await tx.product.updateMany({
          where: { id: item.productId, shopId },
          data: { stockQty: { increment: quantity }, version: { increment: 1 }, updatedAt: now },
        });
      }
    }
    if (restocked && planned.length > 0) {
      await tx.stockMovement.createMany({
        data: planned.map(({ item, quantity }) => ({
          id: randomUUID(),
          shopId,
          productId: item.productId,
          type: 'IN' as const,
          quantity,
          reason: `Retour ${number}`,
          reference: sale.id,
          userId,
          createdAt: now,
        })),
      });
    }

    await tx.sale.update({
      where: { id: sale.id },
      data: { returnedTotal: { increment: total }, updatedAt: now },
    });

    if (sale.customerId && total > 0) {
      await tx.customer.update({
        where: { id: sale.customerId },
        data: { creditBalance: { decrement: total }, updatedAt: now },
      });
    }

    await this.audit.log(tx, shopId, userId, {
      action: 'sale.return',
      entityType: 'sale',
      entityId: sale.id,
      summary: `Retour sur la vente ${sale.number} : avoir ${number} de ${total} Ar${restocked ? ' (articles remis en stock)' : ''}`,
      details: { number, saleNumber: sale.number, total, restocked, reason: cleanText(input.reason) },
    });

    const updated = await tx.sale.findUniqueOrThrow({ where: { id: sale.id }, include: saleInclude });
    return { sale: updated, returnId, number };
  }
}
