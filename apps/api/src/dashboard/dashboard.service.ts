import { Injectable } from '@nestjs/common';
import { DailyPoint, DashboardSummary, SaleDto } from '@gestion/shared';
import { DAY_MS, localDateKey, normalizeTzOffset, startOfLocalDay } from '../common/dates';
import { productToDto, saleInclude, saleToDto } from '../common/serialize';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(shopId: string, rawTzOffset: unknown): Promise<DashboardSummary> {
    const tzOffset = normalizeTzOffset(rawTzOffset);
    const now = new Date();
    const startOfToday = startOfLocalDay(now, tzOffset);
    const startOfWindow = new Date(startOfToday.getTime() - 6 * DAY_MS);

    const [products, customers, todaySales, todayPayments, recentSales, windowSales] = await Promise.all([
      this.prisma.product.findMany({ where: { shopId, deletedAt: null } }),
      this.prisma.customer.findMany({ where: { shopId }, select: { creditBalance: true } }),
      this.prisma.sale.findMany({
        where: { shopId, createdAt: { gte: startOfToday } },
        select: { total: true, paidAmount: true, status: true },
      }),
      this.prisma.payment.aggregate({
        where: { shopId, createdAt: { gte: startOfToday } },
        _sum: { amount: true },
      }),
      this.prisma.sale.findMany({
        where: { shopId },
        include: saleInclude,
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      this.prisma.sale.findMany({
        where: { shopId, createdAt: { gte: startOfWindow } },
        include: { items: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const lowStock = products
      .filter((product) => product.stockQty <= product.lowStockThreshold)
      .sort((a, b) => a.stockQty - b.stockQty)
      .slice(0, 8)
      .map(productToDto);

    // Série journalière sur 7 jours (jours sans vente inclus).
    const buckets = new Map<string, DailyPoint>();
    for (let i = 0; i < 7; i++) {
      const key = localDateKey(new Date(startOfWindow.getTime() + i * DAY_MS), tzOffset);
      buckets.set(key, { date: key, total: 0, count: 0 });
    }
    const productTotals = new Map<string, { productName: string; quantity: number; revenue: number }>();
    for (const sale of windowSales) {
      const key = localDateKey(sale.createdAt, tzOffset);
      const bucket = buckets.get(key);
      if (bucket) {
        bucket.total += sale.total;
        bucket.count += 1;
      }
      for (const item of sale.items) {
        const current = productTotals.get(item.productId) ?? {
          productName: item.productName,
          quantity: 0,
          revenue: 0,
        };
        current.quantity += item.quantity;
        current.revenue += item.lineTotal;
        productTotals.set(item.productId, current);
      }
    }

    const topProducts = Array.from(productTotals.entries())
      .map(([productId, value]) => ({ productId, ...value }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);

    const recent: SaleDto[] = recentSales.map(saleToDto);

    return {
      todaySalesTotal: todaySales.reduce((sum, sale) => sum + sale.total, 0),
      todaySalesCount: todaySales.length,
      todayCollected: todayPayments._sum.amount ?? 0,
      totalCredit: customers.reduce((sum, customer) => sum + customer.creditBalance, 0),
      productsCount: products.length,
      customersCount: customers.length,
      lowStock,
      recentSales: recent,
      topProducts,
      daily: Array.from(buckets.values()),
    };
  }
}
