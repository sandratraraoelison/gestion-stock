import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { MovementType, Prisma, Product, StockMovement } from '@prisma/client';
import { DomainError } from '../common/errors';
import { productToDto } from '../common/serialize';
import { AuditService } from '../audit/audit.service';

type Tx = Prisma.TransactionClient;

export const DEFAULT_UNIT = 'pièce';
export const MAX_UNIT_LENGTH = 20;

export interface CreateProductInput {
  id?: string;
  name: string;
  sku: string;
  category?: string | null;
  unit?: string | null;
  price: number;
  costPrice?: number | null;
  stockQty?: number;
  lowStockThreshold?: number;
  createdAt?: string | Date;
  userId?: string | null;
}

export type ProductChanges = Partial<{
  name: string;
  sku: string;
  category: string | null;
  unit: string;
  price: number;
  costPrice: number | null;
  lowStockThreshold: number;
}>;

export interface AdjustStockInput {
  productId: string;
  delta: number;
  reason?: string | null;
  reference?: string | null;
  userId?: string | null;
  movementId?: string;
  createdAt?: string | Date;
  type?: MovementType;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

function cleanText(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeUnit(value: string | null | undefined): string {
  const unit = cleanText(value);
  if (!unit) return DEFAULT_UNIT;
  if (unit.length > MAX_UNIT_LENGTH) {
    throw new DomainError(400, 'invalid_product', `L’unité ne doit pas dépasser ${MAX_UNIT_LENGTH} caractères.`);
  }
  return unit;
}

function parseDate(value: string | Date | undefined, fallback: Date): Date {
  if (!value) return fallback;
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new DomainError(400, 'invalid_date', 'Date invalide.');
  }
  return parsed;
}

/**
 * Cœur métier du stock : création, modification, suppression logique et
 * mouvements. Utilisé par l'API REST et par la synchronisation hors ligne.
 */
@Injectable()
export class InventoryCore {
  constructor(private readonly audit: AuditService) {}

  async createProduct(tx: Tx, shopId: string, input: CreateProductInput): Promise<Product> {
    if (!input.name?.trim()) throw new DomainError(400, 'invalid_product', 'Le nom du produit est obligatoire.');
    if (!input.sku?.trim()) throw new DomainError(400, 'invalid_product', 'Le code (SKU) est obligatoire.');
    if (!Number.isInteger(input.price) || input.price < 0) {
      throw new DomainError(400, 'invalid_product', 'Le prix doit être un entier positif.');
    }
    const stockQty = input.stockQty ?? 0;
    if (!Number.isInteger(stockQty) || stockQty < 0) {
      throw new DomainError(400, 'invalid_product', 'Le stock initial doit être un entier positif.');
    }
    const threshold = input.lowStockThreshold ?? 5;
    if (!Number.isInteger(threshold) || threshold < 0) {
      throw new DomainError(400, 'invalid_product', 'Le seuil de stock bas est invalide.');
    }
    const unit = normalizeUnit(input.unit);

    const now = new Date();
    const createdAt = parseDate(input.createdAt, now);
    const id = input.id ?? randomUUID();

    try {
      const product = await tx.product.create({
        data: {
          id,
          shopId,
          name: input.name.trim(),
          sku: input.sku.trim().toUpperCase(),
          category: cleanText(input.category),
          unit,
          price: input.price,
          costPrice: input.costPrice ?? null,
          stockQty,
          lowStockThreshold: threshold,
          version: 1,
          createdAt,
          updatedAt: now,
        },
      });

      if (stockQty > 0) {
        await tx.stockMovement.create({
          data: {
            id: randomUUID(),
            shopId,
            productId: product.id,
            type: 'IN',
            quantity: stockQty,
            reason: 'Stock initial',
            createdAt: now,
          },
        });
      }
      await this.audit.log(tx, shopId, input.userId, {
        action: 'product.create',
        entityType: 'product',
        entityId: product.id,
        summary: `Produit créé : ${product.name} (${product.sku}), prix ${product.price} Ar, stock initial ${product.stockQty}`,
        details: { price: product.price, costPrice: product.costPrice, stockQty: product.stockQty },
      });
      return product;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new DomainError(409, 'sku_taken', 'Ce code (SKU) est déjà utilisé par un autre produit.');
      }
      throw error;
    }
  }

  async updateProduct(
    tx: Tx,
    shopId: string,
    productId: string,
    changes: ProductChanges,
    baseVersion?: number,
    userId?: string | null,
  ): Promise<Product> {
    const existing = await tx.product.findFirst({ where: { id: productId, shopId } });
    if (!existing || existing.deletedAt) {
      throw new DomainError(404, 'product_not_found', 'Produit introuvable.');
    }
    if (baseVersion !== undefined && existing.version !== baseVersion) {
      throw new DomainError(
        409,
        'stale_version',
        'Ce produit a été modifié ailleurs depuis votre dernière synchronisation.',
        undefined,
        productToDto(existing),
      );
    }

    const data: Prisma.ProductUpdateInput = {};
    if (changes.name !== undefined) {
      if (!changes.name.trim()) throw new DomainError(400, 'invalid_product', 'Le nom du produit est obligatoire.');
      data.name = changes.name.trim();
    }
    if (changes.sku !== undefined) {
      if (!changes.sku.trim()) throw new DomainError(400, 'invalid_product', 'Le code (SKU) est obligatoire.');
      data.sku = changes.sku.trim().toUpperCase();
    }
    if (changes.category !== undefined) data.category = cleanText(changes.category);
    if (changes.unit !== undefined) {
      const unit = cleanText(changes.unit);
      if (!unit) throw new DomainError(400, 'invalid_product', 'L’unité du produit est obligatoire.');
      if (unit.length > MAX_UNIT_LENGTH) {
        throw new DomainError(400, 'invalid_product', `L’unité ne doit pas dépasser ${MAX_UNIT_LENGTH} caractères.`);
      }
      data.unit = unit;
    }
    if (changes.price !== undefined) {
      if (!Number.isInteger(changes.price) || changes.price < 0) {
        throw new DomainError(400, 'invalid_product', 'Le prix doit être un entier positif.');
      }
      data.price = changes.price;
    }
    if (changes.costPrice !== undefined) {
      if (changes.costPrice !== null && (!Number.isInteger(changes.costPrice) || changes.costPrice < 0)) {
        throw new DomainError(400, 'invalid_product', 'Le prix d’achat est invalide.');
      }
      data.costPrice = changes.costPrice;
    }
    if (changes.lowStockThreshold !== undefined) {
      if (!Number.isInteger(changes.lowStockThreshold) || changes.lowStockThreshold < 0) {
        throw new DomainError(400, 'invalid_product', 'Le seuil de stock bas est invalide.');
      }
      data.lowStockThreshold = changes.lowStockThreshold;
    }

    try {
      const updated = await tx.product.update({
        where: { id: existing.id },
        data: { ...data, version: { increment: 1 }, updatedAt: new Date() },
      });
      const parts: string[] = [];
      const details: Record<string, unknown> = {};
      if (changes.name !== undefined && changes.name.trim() !== existing.name) {
        parts.push(`nom : « ${existing.name} » → « ${updated.name} »`);
      }
      if (changes.sku !== undefined && updated.sku !== existing.sku) {
        parts.push(`code : ${existing.sku} → ${updated.sku}`);
      }
      if (changes.price !== undefined && updated.price !== existing.price) {
        parts.push(`prix : ${existing.price} → ${updated.price} Ar`);
        details.priceBefore = existing.price;
        details.priceAfter = updated.price;
      }
      if (changes.costPrice !== undefined && updated.costPrice !== existing.costPrice) {
        parts.push(`prix d’achat : ${existing.costPrice ?? '—'} → ${updated.costPrice ?? '—'} Ar`);
        details.costPriceBefore = existing.costPrice;
        details.costPriceAfter = updated.costPrice;
      }
      if (changes.lowStockThreshold !== undefined && updated.lowStockThreshold !== existing.lowStockThreshold) {
        parts.push(`seuil de stock bas : ${existing.lowStockThreshold} → ${updated.lowStockThreshold}`);
      }
      if (changes.category !== undefined && updated.category !== existing.category) {
        parts.push(`catégorie : ${existing.category ?? '—'} → ${updated.category ?? '—'}`);
      }
      if (changes.unit !== undefined && updated.unit !== existing.unit) {
        parts.push(`unité : ${existing.unit} → ${updated.unit}`);
      }
      if (parts.length > 0) {
        await this.audit.log(tx, shopId, userId, {
          action: 'product.update',
          entityType: 'product',
          entityId: updated.id,
          summary: `Produit modifié : ${updated.name} — ${parts.join(', ')}`,
          details,
        });
      }
      return updated;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new DomainError(409, 'sku_taken', 'Ce code (SKU) est déjà utilisé par un autre produit.');
      }
      throw error;
    }
  }

  async deleteProduct(tx: Tx, shopId: string, productId: string, userId?: string | null): Promise<Product> {
    const existing = await tx.product.findFirst({ where: { id: productId, shopId } });
    if (!existing) throw new DomainError(404, 'product_not_found', 'Produit introuvable.');
    if (existing.deletedAt) return existing;
    const now = new Date();
    const deleted = await tx.product.update({
      where: { id: existing.id },
      data: { deletedAt: now, updatedAt: now, version: { increment: 1 } },
    });
    await this.audit.log(tx, shopId, userId, {
      action: 'product.delete',
      entityType: 'product',
      entityId: existing.id,
      summary: `Produit supprimé : ${existing.name} (${existing.sku})`,
    });
    return deleted;
  }

  async adjustStock(
    tx: Tx,
    shopId: string,
    input: AdjustStockInput,
  ): Promise<{ product: Product; movement: StockMovement }> {
    if (!Number.isInteger(input.delta) || input.delta === 0) {
      throw new DomainError(400, 'invalid_quantity', 'La quantité ajustée doit être un entier non nul.');
    }
    const existing = await tx.product.findFirst({ where: { id: input.productId, shopId } });
    if (!existing || existing.deletedAt) {
      throw new DomainError(404, 'product_not_found', 'Produit introuvable.');
    }

    const now = new Date();
    const updated = await tx.product.updateMany({
      where: {
        id: existing.id,
        shopId,
        deletedAt: null,
        ...(input.delta < 0 ? { stockQty: { gte: -input.delta } } : {}),
      },
      data: { stockQty: { increment: input.delta }, version: { increment: 1 }, updatedAt: now },
    });
    if (updated.count === 0) {
      const current = await tx.product.findFirst({ where: { id: existing.id, shopId } });
      if (!current || current.deletedAt) throw new DomainError(404, 'product_not_found', 'Produit introuvable.');
      throw new DomainError(
        409,
        'insufficient_stock',
        `Stock insuffisant pour « ${current.name} » (disponible : ${current.stockQty}).`,
        { productId: current.id, available: current.stockQty, requested: -input.delta },
      );
    }

    const product = await tx.product.findUniqueOrThrow({ where: { id: existing.id } });
    const movement = await tx.stockMovement.create({
      data: {
        id: input.movementId ?? randomUUID(),
        shopId,
        productId: product.id,
        type: input.type ?? 'ADJUSTMENT',
        quantity: input.delta,
        reason: cleanText(input.reason),
        reference: cleanText(input.reference),
        userId: input.userId ?? null,
        createdAt: parseDate(input.createdAt, now),
      },
    });
    const before = existing.stockQty;
    await this.audit.log(tx, shopId, input.userId, {
      action: 'stock.adjust',
      entityType: 'product',
      entityId: product.id,
      summary: `Stock modifié : ${product.name} ${before} → ${product.stockQty} (${input.delta > 0 ? '+' : ''}${input.delta})${movement.reason ? ` — ${movement.reason}` : ''}`,
      details: { stockBefore: before, stockAfter: product.stockQty, delta: input.delta, reason: movement.reason, type: movement.type },
    });
    return { product, movement };
  }
}
