import { randomUUID } from 'node:crypto';
import { Body, Controller, Get, Injectable, Module, Param, Patch, Post } from '@nestjs/common';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { SupplierDto } from '@gestion/shared';
import { AuthUser } from '../common/auth.types';
import { CurrentUser, Roles } from '../common/decorators';
import { AuditModule, AuditService } from '../audit/audit.service';
import { DomainError } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';

class CreateSupplierDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsString()
  @IsNotEmpty({ message: 'Le nom du fournisseur est obligatoire.' })
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string | null;
}

class UpdateSupplierDto {
  @IsString()
  @IsNotEmpty({ message: 'Le nom du fournisseur est obligatoire.' })
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string | null;
}

function clean(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

@Injectable()
export class SuppliersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(shopId: string): Promise<SupplierDto[]> {
    const [suppliers, totals] = await Promise.all([
      this.prisma.supplier.findMany({ where: { shopId }, orderBy: { name: 'asc' } }),
      this.prisma.purchase.groupBy({
        by: ['supplierId'],
        where: { shopId },
        _sum: { total: true, paidAmount: true },
        _count: { _all: true },
      }),
    ]);
    const bySupplier = new Map(totals.map((row) => [row.supplierId, row]));
    return suppliers.map((supplier) => {
      const agg = bySupplier.get(supplier.id);
      return {
        id: supplier.id,
        name: supplier.name,
        phone: supplier.phone,
        address: supplier.address,
        note: supplier.note,
        debt: (agg?._sum.total ?? 0) - (agg?._sum.paidAmount ?? 0),
        purchasesCount: agg?._count._all ?? 0,
        createdAt: supplier.createdAt.toISOString(),
        updatedAt: supplier.updatedAt.toISOString(),
      };
    });
  }

  async create(shopId: string, dto: CreateSupplierDto, userId?: string): Promise<SupplierDto> {
    const supplier = await this.prisma.supplier.create({
      data: {
        id: dto.id ?? randomUUID(),
        shopId,
        name: dto.name.trim(),
        phone: clean(dto.phone),
        address: clean(dto.address),
        note: clean(dto.note),
      },
    });
    await this.audit.log(this.prisma, shopId, userId, {
      action: 'supplier.create',
      entityType: 'supplier',
      entityId: supplier.id,
      summary: `Fournisseur ajouté : ${supplier.name}`,
    });
    return {
      id: supplier.id,
      name: supplier.name,
      phone: supplier.phone,
      address: supplier.address,
      note: supplier.note,
      debt: 0,
      purchasesCount: 0,
      createdAt: supplier.createdAt.toISOString(),
      updatedAt: supplier.updatedAt.toISOString(),
    };
  }

  async update(shopId: string, id: string, dto: UpdateSupplierDto, userId?: string): Promise<SupplierDto> {
    const existing = await this.prisma.supplier.findFirst({ where: { id, shopId } });
    if (!existing) throw new DomainError(404, 'supplier_not_found', 'Fournisseur introuvable.');
    const supplier = await this.prisma.supplier.update({
      where: { id: existing.id },
      data: {
        name: dto.name.trim(),
        phone: clean(dto.phone),
        address: clean(dto.address),
        note: clean(dto.note),
      },
    });
    await this.audit.log(this.prisma, shopId, userId, {
      action: 'supplier.update',
      entityType: 'supplier',
      entityId: supplier.id,
      summary: `Fournisseur modifié : ${supplier.name}`,
    });
    const all = await this.list(shopId);
    return all.find((item) => item.id === supplier.id) ?? all[0];
  }
}

@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<SupplierDto[]> {
    return this.suppliers.list(user.shopId);
  }

  @Roles('OWNER')
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateSupplierDto): Promise<SupplierDto> {
    return this.suppliers.create(user.shopId, dto, user.userId);
  }

  @Roles('OWNER')
  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateSupplierDto): Promise<SupplierDto> {
    return this.suppliers.update(user.shopId, id, dto, user.userId);
  }
}

@Module({
  imports: [AuditModule],
  controllers: [SuppliersController],
  providers: [SuppliersService],
})
export class SuppliersModule {}
