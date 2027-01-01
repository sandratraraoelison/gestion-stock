import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { SaleDto } from '@gestion/shared';
import { DomainError } from '../common/errors';
import { paymentToDto, saleInclude, saleToDto } from '../common/serialize';
import { PrismaService } from '../prisma/prisma.service';
import { AddPaymentDto, CreateSaleDto } from './dto';
import { InvoiceService } from './invoice.service';
import { SalesCore } from './sales.core';

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly core: SalesCore,
    private readonly invoice: InvoiceService,
  ) {}

  async create(shopId: string, userId: string, dto: CreateSaleDto): Promise<SaleDto> {
    const sale = await this.prisma.$transaction((tx) =>
      this.core.createSale(tx, shopId, userId, {
        id: dto.id,
        customerId: dto.customerId ?? null,
        items: dto.items,
        paidAmount: dto.paidAmount,
        paymentMethod: dto.paymentMethod,
        note: dto.note ?? null,
        vatRate: dto.vatRate ?? null,
      }),
    );
    return saleToDto(sale);
  }

  async addPayment(shopId: string, saleId: string, dto: AddPaymentDto): Promise<SaleDto> {
    await this.prisma.$transaction((tx) =>
      this.core.addPayment(tx, shopId, { id: dto.id, saleId, amount: dto.amount, method: dto.method }),
    );
    return this.get(shopId, saleId);
  }

  async list(shopId: string, filters: { from?: string; to?: string; customerId?: string }): Promise<SaleDto[]> {
    const where: Prisma.SaleWhereInput = { shopId };
    if (filters.customerId) where.customerId = filters.customerId;
    if (filters.from || filters.to) {
      where.createdAt = {};
      if (filters.from && !Number.isNaN(Date.parse(filters.from))) where.createdAt.gte = new Date(filters.from);
      if (filters.to && !Number.isNaN(Date.parse(filters.to))) where.createdAt.lte = new Date(filters.to);
    }
    const sales = await this.prisma.sale.findMany({
      where,
      include: saleInclude,
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    return sales.map(saleToDto);
  }

  async get(shopId: string, saleId: string): Promise<SaleDto> {
    const sale = await this.prisma.sale.findFirst({ where: { id: saleId, shopId }, include: saleInclude });
    if (!sale) throw new DomainError(404, 'sale_not_found', 'Vente introuvable.');
    return saleToDto(sale);
  }

  async buildInvoice(shopId: string, saleId: string): Promise<{ buffer: Buffer; number: string }> {
    const sale = await this.prisma.sale.findFirst({ where: { id: saleId, shopId }, include: saleInclude });
    if (!sale) throw new DomainError(404, 'sale_not_found', 'Vente introuvable.');
    const shop = await this.prisma.shop.findUnique({ where: { id: shopId } });
    const buffer = await this.invoice.build(saleToDto(sale), shop?.name ?? 'Boutique');
    return { buffer, number: sale.number };
  }
}

export { paymentToDto };
