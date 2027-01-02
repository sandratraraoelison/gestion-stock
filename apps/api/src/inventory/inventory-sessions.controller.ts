import { randomUUID } from 'node:crypto';
import { Type } from 'class-transformer';
import { IsArray, IsInt, IsOptional, IsString, MaxLength, Min, ValidateNested } from 'class-validator';
import { Body, Controller, Delete, Get, Injectable, Param, Patch, Post } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { InventorySessionDto } from '@gestion/shared';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/auth.types';
import { CurrentUser, Roles } from '../common/decorators';
import { DomainError } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';
import { InventoryCore } from './inventory.core';

class CreateInventorySessionDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

class CountLineDto {
  @IsString()
  productId: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  countedQty?: number | null;
}

class UpdateCountsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CountLineDto)
  items: CountLineDto[];
}

const sessionInclude = {
  user: { select: { name: true } },
  items: { orderBy: { productName: 'asc' as const } },
} as const;

type SessionWithItems = Prisma.InventorySessionGetPayload<{ include: typeof sessionInclude }>;

function toDto(session: SessionWithItems): InventorySessionDto {
  return {
    id: session.id,
    status: session.status,
    note: session.note,
    createdByName: session.user?.name ?? null,
    createdAt: session.createdAt.toISOString(),
    closedAt: session.closedAt ? session.closedAt.toISOString() : null,
    items: session.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      sku: item.sku,
      unit: item.unit,
      expectedQty: item.expectedQty,
      countedQty: item.countedQty,
      gap: item.countedQty === null || item.countedQty === undefined ? null : item.countedQty - item.expectedQty,
    })),
  };
}

@Injectable()
export class InventorySessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryCore,
    private readonly audit: AuditService,
  ) {}

  async list(shopId: string): Promise<InventorySessionDto[]> {
    const sessions = await this.prisma.inventorySession.findMany({
      where: { shopId },
      include: sessionInclude,
      orderBy: { createdAt: 'desc' },
      take: 60,
    });
    return sessions.map((session) => toDto(session as SessionWithItems));
  }

  async get(shopId: string, id: string): Promise<InventorySessionDto> {
    const session = await this.prisma.inventorySession.findFirst({
      where: { id, shopId },
      include: sessionInclude,
    });
    if (!session) throw new DomainError(404, 'inventory_not_found', 'Inventaire introuvable.');
    return toDto(session as SessionWithItems);
  }

  async create(shopId: string, userId: string, dto: CreateInventorySessionDto): Promise<InventorySessionDto> {
    const products = await this.prisma.product.findMany({
      where: { shopId, deletedAt: null },
      orderBy: { name: 'asc' },
    });
    if (products.length === 0) {
      throw new DomainError(400, 'no_products', 'Aucun produit à inventorier.');
    }
    const session = await this.prisma.inventorySession.create({
      data: {
        id: randomUUID(),
        shopId,
        note: dto.note?.trim() ? dto.note.trim() : null,
        createdBy: userId,
        items: {
          create: products.map((product) => ({
            id: randomUUID(),
            productId: product.id,
            productName: product.name,
            sku: product.sku,
            unit: product.unit,
            expectedQty: product.stockQty,
          })),
        },
      },
      include: sessionInclude,
    });
    return toDto(session as SessionWithItems);
  }

  async updateCounts(shopId: string, id: string, dto: UpdateCountsDto): Promise<InventorySessionDto> {
    const session = await this.prisma.inventorySession.findFirst({ where: { id, shopId } });
    if (!session) throw new DomainError(404, 'inventory_not_found', 'Inventaire introuvable.');
    if (session.status !== 'OPEN') {
      throw new DomainError(409, 'inventory_closed', 'Cet inventaire est clôturé : il ne peut plus être modifié.');
    }
    for (const line of dto.items ?? []) {
      if (line.countedQty !== null && line.countedQty !== undefined) {
        if (!Number.isInteger(line.countedQty) || line.countedQty < 0) {
          throw new DomainError(400, 'invalid_quantity', 'La quantité comptée doit être un entier positif.');
        }
      }
      await this.prisma.inventorySessionItem.updateMany({
        where: { sessionId: session.id, productId: line.productId },
        data: { countedQty: line.countedQty ?? null },
      });
    }
    return this.get(shopId, session.id);
  }

  async close(shopId: string, userId: string, id: string): Promise<InventorySessionDto> {
    await this.prisma.$transaction(async (tx) => {
      const session = await tx.inventorySession.findFirst({ where: { id, shopId }, include: { items: true } });
      if (!session) throw new DomainError(404, 'inventory_not_found', 'Inventaire introuvable.');
      if (session.status !== 'OPEN') {
        throw new DomainError(409, 'inventory_closed', 'Cet inventaire est déjà clôturé.');
      }
      const counted = session.items.filter((item) => item.countedQty !== null);
      if (counted.length === 0) {
        throw new DomainError(400, 'nothing_counted', 'Saisissez au moins une quantité comptée avant de clôturer.');
      }
      const now = new Date();
      for (const item of counted) {
        const gap = (item.countedQty ?? 0) - item.expectedQty;
        if (gap === 0) continue;
        await this.inventory.adjustStock(tx, shopId, {
          productId: item.productId,
          delta: gap,
          reason: `Inventaire du ${now.toLocaleDateString('fr-FR')}`,
          reference: session.id,
          userId,
          createdAt: now,
        });
      }
      await tx.inventorySession.update({
        where: { id: session.id },
        data: { status: 'CLOSED', closedAt: now },
      });
      const gapCount = counted.filter((item) => (item.countedQty ?? 0) !== item.expectedQty).length;
      await this.audit.log(tx, shopId, userId, {
        action: 'inventory.close',
        entityType: 'inventory',
        entityId: session.id,
        summary: `Inventaire clôturé : ${counted.length} produit(s) compté(s), ${gapCount} écart(s) appliqué(s) au stock`,
        details: { counted: counted.length, gaps: gapCount },
      });
    });
    return this.get(shopId, id);
  }

  async remove(shopId: string, id: string): Promise<{ ok: true }> {
    const session = await this.prisma.inventorySession.findFirst({ where: { id, shopId } });
    if (!session) throw new DomainError(404, 'inventory_not_found', 'Inventaire introuvable.');
    if (session.status !== 'OPEN') {
      throw new DomainError(409, 'inventory_closed', 'Un inventaire clôturé ne peut pas être supprimé.');
    }
    await this.prisma.inventorySession.delete({ where: { id: session.id } });
    return { ok: true };
  }
}

@Controller('inventory-sessions')
export class InventorySessionsController {
  constructor(private readonly sessions: InventorySessionsService) {}

  @Roles('OWNER')
  @Get()
  list(@CurrentUser() user: AuthUser): Promise<InventorySessionDto[]> {
    return this.sessions.list(user.shopId);
  }

  @Roles('OWNER')
  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<InventorySessionDto> {
    return this.sessions.get(user.shopId, id);
  }

  @Roles('OWNER')
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateInventorySessionDto): Promise<InventorySessionDto> {
    return this.sessions.create(user.shopId, user.userId, dto);
  }

  @Roles('OWNER')
  @Patch(':id/items')
  updateCounts(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateCountsDto): Promise<InventorySessionDto> {
    return this.sessions.updateCounts(user.shopId, id, dto);
  }

  @Roles('OWNER')
  @Post(':id/close')
  close(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<InventorySessionDto> {
    return this.sessions.close(user.shopId, user.userId, id);
  }

  @Roles('OWNER')
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<{ ok: true }> {
    return this.sessions.remove(user.shopId, id);
  }
}
