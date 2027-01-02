import { Injectable } from '@nestjs/common';
import { ProductDto, ProductImportResultDto, StockMovementDto } from '@gestion/shared';
import { AuditService } from '../audit/audit.service';
import { movementToDto, productToDto } from '../common/serialize';
import { InventoryCore, ProductChanges } from '../inventory/inventory.core';
import { PrismaService } from '../prisma/prisma.service';
import { AdjustStockDto, CreateProductDto, UpdateProductDto } from './dto';

export interface ProductImportInput {
  name: string;
  sku: string;
  category?: string | null;
  unit?: string | null;
  price: number;
  costPrice?: number | null;
  stockQty?: number;
  lowStockThreshold?: number;
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryCore,
    private readonly audit: AuditService,
  ) {}

  async list(shopId: string): Promise<ProductDto[]> {
    const products = await this.prisma.product.findMany({
      where: { shopId, deletedAt: null },
      orderBy: { name: 'asc' },
    });
    return products.map(productToDto);
  }

  async create(shopId: string, dto: CreateProductDto, userId?: string): Promise<ProductDto> {
    const product = await this.prisma.$transaction((tx) =>
      this.inventory.createProduct(tx, shopId, { ...dto, userId: userId ?? null }),
    );
    return productToDto(product);
  }

  async importRows(shopId: string, userId: string, rows: ProductImportInput[]): Promise<ProductImportResultDto> {
    const existing = await this.prisma.product.findMany({ where: { shopId }, select: { sku: true } });
    const usedSkus = new Set(existing.map((product) => product.sku.toUpperCase()));
    const skipped: string[] = [];
    const errors: { line: number; message: string }[] = [];
    let created = 0;

    for (let index = 0; index < rows.length; index++) {
      const row = rows[index];
      const sku = row.sku?.trim().toUpperCase() ?? '';
      if (!row.name?.trim() || !sku) {
        errors.push({ line: index + 2, message: 'Nom ou code (SKU) manquant.' });
        continue;
      }
      if (usedSkus.has(sku)) {
        skipped.push(sku);
        continue;
      }
      try {
        await this.prisma.$transaction((tx) =>
          this.inventory.createProduct(tx, shopId, {
            name: row.name,
            sku,
            category: row.category ?? null,
            unit: row.unit ?? null,
            price: row.price,
            costPrice: row.costPrice ?? null,
            stockQty: row.stockQty ?? 0,
            lowStockThreshold: row.lowStockThreshold,
            userId,
          }),
        );
        usedSkus.add(sku);
        created += 1;
      } catch (error) {
        errors.push({ line: index + 2, message: error instanceof Error ? error.message : 'Ligne invalide.' });
      }
    }

    await this.audit.log(this.prisma, shopId, userId, {
      action: 'product.import',
      entityType: 'product',
      summary: `Import CSV : ${created} produit(s) créé(s), ${skipped.length} code(s) déjà existant(s) ignoré(s), ${errors.length} erreur(s)`,
      details: { created, skipped, errors: errors.length },
    });

    return { created, skipped, errors };
  }

  async update(shopId: string, productId: string, dto: UpdateProductDto, userId?: string): Promise<ProductDto> {
    const { baseVersion, ...changes } = dto;
    const product = await this.prisma.$transaction((tx) =>
      this.inventory.updateProduct(tx, shopId, productId, changes as ProductChanges, baseVersion, userId ?? null),
    );
    return productToDto(product);
  }

  async remove(shopId: string, productId: string, userId?: string): Promise<ProductDto> {
    const product = await this.prisma.$transaction((tx) =>
      this.inventory.deleteProduct(tx, shopId, productId, userId ?? null),
    );
    return productToDto(product);
  }

  async adjustStock(shopId: string, productId: string, dto: AdjustStockDto, userId: string): Promise<ProductDto> {
    const { product } = await this.prisma.$transaction((tx) =>
      this.inventory.adjustStock(tx, shopId, {
        productId,
        delta: dto.delta,
        reason: dto.reason,
        userId,
      }),
    );
    return productToDto(product);
  }

  async movements(shopId: string, productId?: string): Promise<StockMovementDto[]> {
    const movements = await this.prisma.stockMovement.findMany({
      where: { shopId, ...(productId ? { productId } : {}) },
      include: { product: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 60,
    });
    return movements.map(movementToDto);
  }
}
