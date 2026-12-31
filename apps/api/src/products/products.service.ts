import { Injectable } from '@nestjs/common';
import { ProductDto, StockMovementDto } from '@gestion/shared';
import { movementToDto, productToDto } from '../common/serialize';
import { InventoryCore, ProductChanges } from '../inventory/inventory.core';
import { PrismaService } from '../prisma/prisma.service';
import { AdjustStockDto, CreateProductDto, UpdateProductDto } from './dto';

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryCore,
  ) {}

  async list(shopId: string): Promise<ProductDto[]> {
    const products = await this.prisma.product.findMany({
      where: { shopId, deletedAt: null },
      orderBy: { name: 'asc' },
    });
    return products.map(productToDto);
  }

  async create(shopId: string, dto: CreateProductDto): Promise<ProductDto> {
    const product = await this.prisma.$transaction((tx) =>
      this.inventory.createProduct(tx, shopId, { ...dto }),
    );
    return productToDto(product);
  }

  async update(shopId: string, productId: string, dto: UpdateProductDto): Promise<ProductDto> {
    const { baseVersion, ...changes } = dto;
    const product = await this.prisma.$transaction((tx) =>
      this.inventory.updateProduct(tx, shopId, productId, changes as ProductChanges, baseVersion),
    );
    return productToDto(product);
  }

  async remove(shopId: string, productId: string): Promise<ProductDto> {
    const product = await this.prisma.$transaction((tx) => this.inventory.deleteProduct(tx, shopId, productId));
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
