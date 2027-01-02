import { randomUUID } from 'node:crypto';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Body, Controller, Get, Injectable, Module, Param, Post, Query } from '@nestjs/common';
import { PaymentMethod, PurchaseDto } from '@gestion/shared';
import { AuthUser } from '../common/auth.types';
import { CurrentUser, Roles } from '../common/decorators';
import { AuditModule, AuditService } from '../audit/audit.service';
import { DomainError } from '../common/errors';
import { InventoryCore } from '../inventory/inventory.core';
import { InventoryModule } from '../inventory/inventory.module';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';

const PAYMENT_METHODS: PaymentMethod[] = ['CASH', 'MOBILE_MONEY', 'CARD'];

class PurchaseLineDto {
  @IsString()
  @IsNotEmpty()
  productId: string;

  @IsInt()
  @Min(1)
  quantity: number;

  @IsInt()
  @Min(0)
  unitCost: number;
}

class CreatePurchaseDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsString()
  @IsNotEmpty({ message: 'Choisissez un fournisseur.' })
  supplierId: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Ajoutez au moins un article.' })
  @ValidateNested({ each: true })
  @Type(() => PurchaseLineDto)
  items: PurchaseLineDto[];

  @IsOptional()
  @IsInt()
  @Min(0)
  paidAmount?: number;

  @IsOptional()
  @IsIn(PAYMENT_METHODS)
  paymentMethod?: PaymentMethod;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

class AddSupplierPaymentDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsInt()
  @Min(1, { message: 'Le montant doit être supérieur à zéro.' })
  amount: number;

  @IsIn(PAYMENT_METHODS)
  method: PaymentMethod;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

const purchaseInclude = {
  supplier: { select: { name: true } },
  items: { orderBy: { productName: 'asc' as const } },
  payments: { orderBy: { createdAt: 'asc' as const } },
} as const;

type PurchaseWithRelations = Prisma.PurchaseGetPayload<{ include: typeof purchaseInclude }>;

function purchaseToDto(purchase: PurchaseWithRelations): PurchaseDto {
  return {
    id: purchase.id,
    number: purchase.number,
    supplierId: purchase.supplierId,
    supplierName: purchase.supplier.name,
    total: purchase.total,
    paidAmount: purchase.paidAmount,
    remaining: Math.max(0, purchase.total - purchase.paidAmount),
    note: purchase.note,
    createdAt: purchase.createdAt.toISOString(),
    items: purchase.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      unit: item.unit,
      quantity: item.quantity,
      unitCost: item.unitCost,
      lineTotal: item.lineTotal,
    })),
    payments: purchase.payments.map((payment) => ({
      id: payment.id,
      purchaseId: payment.purchaseId,
      supplierId: payment.supplierId,
      amount: payment.amount,
      method: payment.method,
      note: payment.note,
      createdAt: payment.createdAt.toISOString(),
    })),
  };
}

@Injectable()
export class PurchasesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryCore,
    private readonly audit: AuditService,
  ) {}

  async list(shopId: string, supplierId?: string): Promise<PurchaseDto[]> {
    const purchases = await this.prisma.purchase.findMany({
      where: { shopId, ...(supplierId ? { supplierId } : {}) },
      include: purchaseInclude,
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    return purchases.map(purchaseToDto);
  }

  async get(shopId: string, id: string): Promise<PurchaseDto> {
    const purchase = await this.prisma.purchase.findFirst({ where: { id, shopId }, include: purchaseInclude });
    if (!purchase) throw new DomainError(404, 'purchase_not_found', 'Achat introuvable.');
    return purchaseToDto(purchase);
  }

  async create(shopId: string, userId: string, dto: CreatePurchaseDto): Promise<PurchaseDto> {
    if (!Array.isArray(dto.items) || dto.items.length === 0) {
      throw new DomainError(400, 'empty_purchase', 'Ajoutez au moins un article.');
    }
    const purchase = await this.prisma.$transaction(async (tx) => {
      const supplier = await tx.supplier.findFirst({ where: { id: dto.supplierId, shopId } });
      if (!supplier) throw new DomainError(404, 'supplier_not_found', 'Fournisseur introuvable.');

      const productIds = Array.from(new Set(dto.items.map((item) => item.productId)));
      const products = await tx.product.findMany({ where: { shopId, id: { in: productIds } } });
      const byId = new Map(products.map((product) => [product.id, product]));

      const lines: { productId: string; productName: string; unit: string; quantity: number; unitCost: number; lineTotal: number }[] = [];
      for (const line of dto.items) {
        if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
          throw new DomainError(400, 'invalid_quantity', 'La quantité doit être un entier positif.');
        }
        if (!Number.isInteger(line.unitCost) || line.unitCost < 0) {
          throw new DomainError(400, 'invalid_price', 'Le prix d’achat est invalide.');
        }
        const product = byId.get(line.productId);
        if (!product || product.deletedAt) {
          throw new DomainError(404, 'product_not_found', 'Produit introuvable.');
        }
        lines.push({
          productId: product.id,
          productName: product.name,
          unit: product.unit,
          quantity: line.quantity,
          unitCost: line.unitCost,
          lineTotal: line.quantity * line.unitCost,
        });
      }

      const total = lines.reduce((sum, line) => sum + line.lineTotal, 0);
      const paidAmount = dto.paidAmount ?? 0;
      if (!Number.isInteger(paidAmount) || paidAmount < 0) {
        throw new DomainError(400, 'invalid_price', 'Le montant payé est invalide.');
      }
      if (paidAmount > total) {
        throw new DomainError(400, 'overpayment', 'Le montant payé dépasse le total de l’achat.');
      }

      const now = new Date();
      const counter = await tx.counter.upsert({
        where: { name: `purchase:${shopId}` },
        create: { name: `purchase:${shopId}`, value: 1 },
        update: { value: { increment: 1 } },
      });
      const number = `A-${String(counter.value).padStart(5, '0')}`;
      const purchaseId = dto.id ?? randomUUID();

      await tx.purchase.create({
        data: {
          id: purchaseId,
          shopId,
          supplierId: supplier.id,
          number,
          total,
          paidAmount,
          note: dto.note?.trim() ? dto.note.trim() : null,
          createdAt: now,
          updatedAt: now,
          items: {
            create: lines.map((line) => ({ id: randomUUID(), ...line })),
          },
        },
      });

      // Entrée en stock + mise à jour du prix d'achat (dernier prix payé).
      for (const line of lines) {
        await this.inventory.adjustStock(tx, shopId, {
          productId: line.productId,
          delta: line.quantity,
          reason: `Achat ${number}`,
          reference: purchaseId,
          userId,
          type: 'IN',
          createdAt: now,
        });
        await tx.product.update({
          where: { id: line.productId },
          data: { costPrice: line.unitCost, updatedAt: now },
        });
      }

      if (paidAmount > 0) {
        await tx.supplierPayment.create({
          data: {
            id: randomUUID(),
            shopId,
            supplierId: supplier.id,
            purchaseId,
            amount: paidAmount,
            method: (dto.paymentMethod ?? 'CASH') as PaymentMethod,
            createdAt: now,
          },
        });
      }

      await this.audit.log(tx, shopId, userId, {
        action: 'purchase.create',
        entityType: 'purchase',
        entityId: purchaseId,
        summary: `Achat ${number} chez ${supplier.name} : ${total} Ar, payé ${paidAmount} Ar (${lines.length} article(s))`,
        details: { number, supplier: supplier.name, total, paidAmount },
      });

      return tx.purchase.findUniqueOrThrow({ where: { id: purchaseId }, include: purchaseInclude });
    });
    return purchaseToDto(purchase);
  }

  async addPayment(shopId: string, purchaseId: string, dto: AddSupplierPaymentDto, userId?: string): Promise<PurchaseDto> {
    await this.prisma.$transaction(async (tx) => {
      const purchase = await tx.purchase.findFirst({ where: { id: purchaseId, shopId } });
      if (!purchase) throw new DomainError(404, 'purchase_not_found', 'Achat introuvable.');
      const remaining = purchase.total - purchase.paidAmount;
      if (dto.amount > remaining) {
        throw new DomainError(409, 'overpayment', `Le montant dépasse le reste à payer (${remaining} Ar).`);
      }
      const now = new Date();
      await tx.supplierPayment.create({
        data: {
          id: dto.id ?? randomUUID(),
          shopId,
          supplierId: purchase.supplierId,
          purchaseId: purchase.id,
          amount: dto.amount,
          method: dto.method as PaymentMethod,
          note: dto.note?.trim() ? dto.note.trim() : null,
          createdAt: now,
        },
      });
      await tx.purchase.update({
        where: { id: purchase.id },
        data: { paidAmount: { increment: dto.amount }, updatedAt: now },
      });
      await this.audit.log(tx, shopId, userId, {
        action: 'purchase.payment',
        entityType: 'purchase',
        entityId: purchase.id,
        summary: `Paiement fournisseur de ${dto.amount} Ar sur l’achat ${purchase.number}`,
        details: { number: purchase.number, amount: dto.amount, method: dto.method },
      });
    });
    return this.get(shopId, purchaseId);
  }
}

@Controller('purchases')
export class PurchasesController {
  constructor(private readonly purchases: PurchasesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query('supplierId') supplierId?: string): Promise<PurchaseDto[]> {
    return this.purchases.list(user.shopId, supplierId);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<PurchaseDto> {
    return this.purchases.get(user.shopId, id);
  }

  @Roles('OWNER')
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePurchaseDto): Promise<PurchaseDto> {
    return this.purchases.create(user.shopId, user.userId, dto);
  }

  @Roles('OWNER')
  @Post(':id/payments')
  addPayment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: AddSupplierPaymentDto,
  ): Promise<PurchaseDto> {
    return this.purchases.addPayment(user.shopId, id, dto, user.userId);
  }
}

@Module({
  imports: [InventoryModule, AuditModule],
  controllers: [PurchasesController],
  providers: [PurchasesService],
})
export class PurchasesModule {}
