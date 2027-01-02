import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { SaleDto, ShopDto } from '@gestion/shared';
import { DomainError } from '../common/errors';
import { paymentToDto, saleInclude, saleToDto } from '../common/serialize';
import { PrismaService } from '../prisma/prisma.service';
import { AddPaymentDto, CancelSaleDto, CreateReturnDto, CreateSaleDto } from './dto';
import { InvoiceService, InvoiceShopInfo } from './invoice.service';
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

  async addPayment(shopId: string, saleId: string, dto: AddPaymentDto, userId?: string): Promise<SaleDto> {
    await this.prisma.$transaction((tx) =>
      this.core.addPayment(tx, shopId, { id: dto.id, saleId, amount: dto.amount, method: dto.method, userId: userId ?? null }),
    );
    return this.get(shopId, saleId);
  }

  async cancel(shopId: string, userId: string, saleId: string, dto: CancelSaleDto): Promise<SaleDto> {
    const sale = await this.prisma.$transaction((tx) =>
      this.core.cancelSale(tx, shopId, userId, { saleId, reason: dto.reason ?? null }),
    );
    return saleToDto(sale);
  }

  async createReturn(shopId: string, userId: string, saleId: string, dto: CreateReturnDto): Promise<SaleDto> {
    const { sale } = await this.prisma.$transaction((tx) =>
      this.core.createReturn(tx, shopId, userId, {
        saleId,
        items: dto.items,
        reason: dto.reason ?? null,
        restock: dto.restock,
      }),
    );
    return saleToDto(sale);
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

  private async shopInfo(shopId: string): Promise<InvoiceShopInfo> {
    const shop = await this.prisma.shop.findUnique({ where: { id: shopId } });
    if (!shop) return { name: 'Boutique' };
    return { name: shop.name, address: shop.address, phone: shop.phone, nif: shop.nif, stat: shop.stat };
  }

  async buildInvoice(shopId: string, saleId: string): Promise<{ buffer: Buffer; number: string }> {
    const sale = await this.prisma.sale.findFirst({ where: { id: saleId, shopId }, include: saleInclude });
    if (!sale) throw new DomainError(404, 'sale_not_found', 'Vente introuvable.');
    const info = await this.shopInfo(shopId);
    const buffer = await this.invoice.build(saleToDto(sale), info);
    return { buffer, number: sale.number };
  }

  async buildCreditNote(shopId: string, returnId: string): Promise<{ buffer: Buffer; number: string }> {
    const ret = await this.prisma.saleReturn.findFirst({
      where: { id: returnId, shopId },
      include: { items: true, sale: { include: saleInclude } },
    });
    if (!ret) throw new DomainError(404, 'return_not_found', 'Avoir introuvable.');
    const info = await this.shopInfo(shopId);
    const sale = saleToDto(ret.sale);
    const { sale: _sale, ...returnWithoutSale } = ret;
    const retDto = {
      id: ret.id,
      number: ret.number,
      saleId: ret.saleId,
      total: ret.total,
      reason: ret.reason,
      restocked: ret.restocked,
      createdAt: ret.createdAt.toISOString(),
      items: ret.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        productName: item.productName,
        unit: item.unit,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        lineTotal: item.lineTotal,
      })),
    };
    void returnWithoutSale;
    const buffer = await this.invoice.buildCreditNote(retDto, sale, info);
    return { buffer, number: ret.number };
  }
}

export type { ShopDto };
export { paymentToDto };
