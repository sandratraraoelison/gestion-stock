import { Controller, Get, Injectable, Module, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  PaymentMethod,
  PeriodReportDto,
  StockValuationDto,
} from '@gestion/shared';
import { AuthUser } from '../common/auth.types';
import { DAY_MS, localDateKey, normalizeTzOffset } from '../common/dates';
import { CurrentUser, Roles } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

const EMPTY_REPORT = (from: string, to: string): PeriodReportDto => ({
  from,
  to,
  salesCount: 0,
  revenue: 0,
  cost: 0,
  profit: 0,
  marginRate: 0,
  returnsTotal: 0,
  collected: 0,
  credit: 0,
  daily: [],
  topProducts: [],
  byPaymentMethod: { CASH: 0, MOBILE_MONEY: 0, CARD: 0 },
  bySeller: [],
});

function parseRange(fromRaw?: string, toRaw?: string): { from: Date; to: Date } {
  const now = new Date();
  const to = toRaw && !Number.isNaN(Date.parse(toRaw)) ? new Date(toRaw) : now;
  let from: Date;
  if (fromRaw && !Number.isNaN(Date.parse(fromRaw))) {
    from = new Date(fromRaw);
  } else {
    from = new Date(to.getTime() - 29 * DAY_MS);
  }
  if (from.getTime() > to.getTime()) {
    return { from: to, to: from };
  }
  return { from, to };
}

function csvCell(value: string | number | null | undefined): string {
  return `"${String(value ?? '').replaceAll('"', '""')}"`;
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async period(shopId: string, fromRaw?: string, toRaw?: string, tzRaw?: unknown): Promise<PeriodReportDto> {
    const { from, to } = parseRange(fromRaw, toRaw);
    const tzOffset = normalizeTzOffset(tzRaw);

    const [sales, payments] = await Promise.all([
      this.prisma.sale.findMany({
        where: { shopId, status: { not: 'CANCELLED' }, createdAt: { gte: from, lte: to } },
        include: { items: true, user: { select: { name: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.payment.findMany({
        where: { shopId, createdAt: { gte: from, lte: to } },
        select: { amount: true, method: true, sale: { select: { status: true } } },
      }),
    ]);

    if (sales.length === 0 && payments.length === 0) {
      return EMPTY_REPORT(from.toISOString(), to.toISOString());
    }

    const bucket = new Map<string, { date: string; revenue: number; profit: number; count: number }>();
    // Table journalière sur toute la période (jours sans vente inclus).
    const startKey = new Date(from.getTime() - tzOffset * 60_000);
    const startUtc = Date.UTC(startKey.getUTCFullYear(), startKey.getUTCMonth(), startKey.getUTCDate());
    const dayCount = Math.min(370, Math.floor((to.getTime() - from.getTime()) / DAY_MS) + 1);
    for (let i = 0; i < dayCount; i++) {
      const key = new Date(startUtc + i * DAY_MS).toISOString().slice(0, 10);
      bucket.set(key, { date: key, revenue: 0, profit: 0, count: 0 });
    }

    const products = new Map<string, { productId: string; productName: string; quantity: number; revenue: number; profit: number }>();
    const sellers = new Map<string, { name: string; count: number; revenue: number }>();
    const byMethod: Record<PaymentMethod, number> = { CASH: 0, MOBILE_MONEY: 0, CARD: 0 };

    let revenue = 0;
    let cost = 0;
    let returnsTotal = 0;
    let credit = 0;

    for (const sale of sales) {
      const returned = sale.returnedTotal ?? 0;
      const net = sale.total - returned;
      let saleCost = 0;
      for (const item of sale.items) {
        const netQty = item.quantity - (item.returnedQty ?? 0);
        if (netQty <= 0) continue;
        const unitCost = item.costPrice ?? 0;
        const itemRevenue = netQty * item.unitPrice;
        const itemProfit = itemRevenue - netQty * unitCost;
        saleCost += netQty * unitCost;
        const current = products.get(item.productId) ?? {
          productId: item.productId,
          productName: item.productName,
          quantity: 0,
          revenue: 0,
          profit: 0,
        };
        current.quantity += netQty;
        current.revenue += itemRevenue;
        current.profit += itemProfit;
        products.set(item.productId, current);
      }

      revenue += net;
      cost += saleCost;
      returnsTotal += returned;
      credit += Math.max(0, net - sale.paidAmount);

      const key = localDateKey(sale.createdAt, tzOffset);
      const day = bucket.get(key);
      if (day) {
        day.revenue += net;
        day.profit += net - saleCost;
        day.count += 1;
      }
      const sellerName = sale.user?.name ?? '—';
      const seller = sellers.get(sellerName) ?? { name: sellerName, count: 0, revenue: 0 };
      seller.count += 1;
      seller.revenue += net;
      sellers.set(sellerName, seller);
    }

    let collected = 0;
    for (const payment of payments) {
      if (payment.sale?.status === 'CANCELLED') continue;
      byMethod[payment.method] += payment.amount;
      collected += payment.amount;
    }

    const profit = revenue - cost;
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      salesCount: sales.length,
      revenue,
      cost,
      profit,
      marginRate: revenue > 0 ? Math.round((profit / revenue) * 1000) / 10 : 0,
      returnsTotal,
      collected,
      credit,
      daily: Array.from(bucket.values()),
      topProducts: Array.from(products.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 10),
      byPaymentMethod: byMethod,
      bySeller: Array.from(sellers.values()).sort((a, b) => b.revenue - a.revenue),
    };
  }

  async stockValuation(shopId: string): Promise<StockValuationDto> {
    const products = await this.prisma.product.findMany({
      where: { shopId, deletedAt: null },
      orderBy: { name: 'asc' },
    });
    const items = products.map((product) => ({
      productId: product.id,
      name: product.name,
      sku: product.sku,
      unit: product.unit,
      stockQty: product.stockQty,
      costPrice: product.costPrice,
      value: product.stockQty * (product.costPrice ?? 0),
      lowStock: product.stockQty <= product.lowStockThreshold,
    }));
    return {
      totalValue: items.reduce((sum, item) => sum + item.value, 0),
      totalUnits: items.reduce((sum, item) => sum + item.stockQty, 0),
      productsCount: items.length,
      missingCostCount: items.filter((item) => item.costPrice === null && item.stockQty > 0).length,
      lowStockCount: items.filter((item) => item.lowStock).length,
      items,
    };
  }

  async salesCsv(shopId: string, fromRaw?: string, toRaw?: string): Promise<{ csv: string; from: Date; to: Date }> {
    const { from, to } = parseRange(fromRaw, toRaw);
    const sales = await this.prisma.sale.findMany({
      where: { shopId, createdAt: { gte: from, lte: to } },
      include: { customer: { select: { name: true } }, user: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    const lines: string[] = [];
    lines.push(
      ['Numéro', 'Date', 'Client', 'Vendeur', 'Statut', 'Total', 'Retourné', 'Net', 'Payé', 'Reste à payer']
        .map(csvCell)
        .join(';'),
    );
    for (const sale of sales) {
      const returned = sale.returnedTotal ?? 0;
      const net = sale.total - returned;
      const remaining = Math.max(0, net - sale.paidAmount);
      lines.push(
        [
          sale.number,
          sale.createdAt.toISOString(),
          sale.customer?.name ?? '',
          sale.user?.name ?? '',
          sale.status,
          sale.total,
          returned,
          net,
          sale.paidAmount,
          remaining,
        ]
          .map(csvCell)
          .join(';'),
      );
    }
    return { csv: `\uFEFF${lines.join('\r\n')}`, from, to };
  }
}

@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Roles('OWNER')
  @Get('period')
  period(
    @CurrentUser() user: AuthUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('tzOffset') tzOffset?: string,
  ): Promise<PeriodReportDto> {
    return this.reports.period(user.shopId, from, to, tzOffset);
  }

  @Roles('OWNER')
  @Get('stock')
  stock(@CurrentUser() user: AuthUser): Promise<StockValuationDto> {
    return this.reports.stockValuation(user.shopId);
  }

  @Roles('OWNER')
  @Get('sales.csv')
  async salesCsv(
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): Promise<void> {
    const { csv, from: start } = await this.reports.salesCsv(user.shopId, from, to);
    const name = `ventes-${start.toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.send(csv);
  }
}

@Module({
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
