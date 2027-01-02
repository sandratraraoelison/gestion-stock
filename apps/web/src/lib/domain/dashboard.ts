import { CustomerDto, DailyPoint, DashboardSummary, ProductDto, SaleDto } from '@gestion/shared';

const DAY_MS = 24 * 60 * 60 * 1000;

function localDayKey(date: Date, tzOffsetMinutes: number): string {
  return new Date(date.getTime() - tzOffsetMinutes * 60_000).toISOString().slice(0, 10);
}

/**
 * Calcule le tableau de bord à partir des données locales (IndexedDB).
 * Fonction pure : le tableau de bord reste donc disponible hors ligne.
 */
export function computeDashboardSummary(
  products: ProductDto[],
  customers: CustomerDto[],
  sales: SaleDto[],
  now: Date = new Date(),
  tzOffsetMinutes: number = new Date().getTimezoneOffset(),
): DashboardSummary {
  const activeProducts = products.filter((product) => !product.deletedAt);
  const todayKey = localDayKey(now, tzOffsetMinutes);

  const dayKeys: string[] = [];
  for (let i = 6; i >= 0; i--) {
    dayKeys.push(localDayKey(new Date(now.getTime() - i * DAY_MS), tzOffsetMinutes));
  }
  const windowStart = new Date(now.getTime() - 6 * DAY_MS);
  const previousWindowStart = new Date(now.getTime() - 13 * DAY_MS);
  let previousWeekTotal = 0;
  const buckets = new Map<string, DailyPoint>(dayKeys.map((key) => [key, { date: key, total: 0, count: 0 }]));

  let todaySalesTotal = 0;
  let todaySalesCount = 0;
  let todayCollected = 0;
  let todayCredit = 0;
  const productTotals = new Map<string, { productName: string; quantity: number; revenue: number }>();

  for (const sale of sales) {
    // Une vente annulée ne compte ni dans le chiffre d'affaires ni dans le crédit.
    if (sale.status === 'CANCELLED') continue;
    const net = sale.total - (sale.returnedTotal ?? 0);
    const createdKey = localDayKey(new Date(sale.createdAt), tzOffsetMinutes);
    if (createdKey === todayKey) {
      todaySalesTotal += net;
      todaySalesCount += 1;
      todayCredit += Math.max(0, net - sale.paidAmount);
    }
    const createdTime = new Date(sale.createdAt).getTime();
    if (createdTime >= previousWindowStart.getTime() && createdTime < windowStart.getTime()) {
      previousWeekTotal += net;
    }
    if (createdTime >= windowStart.getTime()) {
      const bucket = buckets.get(createdKey);
      if (bucket) {
        bucket.total += net;
        bucket.count += 1;
      }
      for (const item of sale.items) {
        const netQty = item.quantity - (item.returnedQty ?? 0);
        if (netQty <= 0) continue;
        const current = productTotals.get(item.productId) ?? { productName: item.productName, quantity: 0, revenue: 0 };
        current.quantity += netQty;
        current.revenue += netQty * item.unitPrice;
        productTotals.set(item.productId, current);
      }
    }
    for (const payment of sale.payments) {
      if (localDayKey(new Date(payment.createdAt), tzOffsetMinutes) === todayKey) {
        todayCollected += payment.amount;
      }
    }
  }

  const lowStock = activeProducts
    .filter((product) => product.stockQty <= product.lowStockThreshold)
    .sort((a, b) => a.stockQty - b.stockQty)
    .slice(0, 8);

  const recentSales = [...sales].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);

  const topProducts = Array.from(productTotals.entries())
    .map(([productId, value]) => ({ productId, ...value }))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  return {
    todaySalesTotal,
    todaySalesCount,
    todayCollected,
    todayAverageBasket: todaySalesCount > 0 ? Math.round(todaySalesTotal / todaySalesCount) : 0,
    todayCredit,
    previousWeekTotal,
    totalCredit: customers.reduce((sum, customer) => sum + customer.creditBalance, 0),
    productsCount: activeProducts.length,
    customersCount: customers.length,
    lowStock,
    recentSales,
    topProducts,
    daily: Array.from(buckets.values()),
  };
}
