import { randomUUID } from 'node:crypto';
import { Body, Controller, Get, Injectable, Module, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { AuditModule, AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/auth.types';
import { CurrentUser, Roles } from '../common/decorators';
import { DomainError } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

function toDate(value: unknown, fallback: Date): Date {
  if (typeof value === 'string' && !Number.isNaN(Date.parse(value))) return new Date(value);
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  return fallback;
}

function seqNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return value;
  return fallback;
}

const SALE_STATUSES = ['PAID', 'PARTIAL', 'CREDIT', 'CANCELLED'];
const PAYMENT_METHODS = ['CASH', 'MOBILE_MONEY', 'CARD'];
const MOVEMENT_TYPES = ['IN', 'OUT', 'ADJUSTMENT'];
const INVENTORY_STATUSES = ['OPEN', 'CLOSED'];

function maxCounter(numbers: string[]): number {
  let max = 0;
  for (const value of numbers) {
    const match = /-(\d+)\s*$/.exec(value ?? '');
    if (match) max = Math.max(max, Number(match[1]));
  }
  return max;
}

@Injectable()
export class BackupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Exporte toutes les données de la boutique courante (format JSON versionné). */
  async export(shopId: string): Promise<Row> {
    const [shop, products, customers, suppliers, purchases, sales, movements, sessions] = await Promise.all([
      this.prisma.shop.findUniqueOrThrow({ where: { id: shopId } }),
      this.prisma.product.findMany({ where: { shopId } }),
      this.prisma.customer.findMany({ where: { shopId } }),
      this.prisma.supplier.findMany({ where: { shopId } }),
      this.prisma.purchase.findMany({
        where: { shopId },
        include: { items: true, payments: { orderBy: { createdAt: 'asc' } } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.sale.findMany({
        where: { shopId },
        include: {
          items: true,
          payments: { orderBy: { createdAt: 'asc' } },
          returns: { include: { items: true }, orderBy: { createdAt: 'asc' } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.stockMovement.findMany({ where: { shopId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.inventorySession.findMany({ where: { shopId }, include: { items: true }, orderBy: { createdAt: 'asc' } }),
    ]);

    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      shop: {
        name: shop.name,
        address: shop.address,
        phone: shop.phone,
        nif: shop.nif,
        stat: shop.stat,
      },
      products: products.map((product) => ({ ...product })),
      customers: customers.map((customer) => ({ ...customer })),
      suppliers: suppliers.map((supplier) => ({ ...supplier })),
      purchases: purchases.map((purchase) => ({ ...purchase, supplierId: purchase.supplierId })),
      sales: sales.map((sale) => ({ ...sale })),
      movements: movements.map((movement) => ({ ...movement })),
      inventorySessions: sessions.map((session) => ({ ...session })),
    };
  }

  /**
   * Restaure une sauvegarde dans la boutique courante. ATTENTION : toutes les
   * données actuelles de cette boutique sont remplacées. Les identifiants sont
   * régénérés et les liens entre objets (articles, paiements, retours) sont
   * conservés. Tout se fait dans une seule transaction.
   */
  async restore(shopId: string, userId: string, raw: unknown): Promise<Record<string, number>> {
    const data = (raw && typeof raw === 'object' && (raw as Row).backup ? (raw as Row).backup : raw) as Row;
    if (!data || typeof data !== 'object' || data.version !== 1) {
      throw new DomainError(400, 'invalid_backup', 'Fichier de sauvegarde invalide ou version non prise en charge.');
    }
    const list = (key: string): Row[] => (Array.isArray(data[key]) ? (data[key] as Row[]) : []);

    const productsIn = list('products');
    const customersIn = list('customers');
    const suppliersIn = list('suppliers');
    const purchasesIn = list('purchases');
    const salesIn = list('sales');
    const movementsIn = list('movements');
    const sessionsIn = list('inventorySessions');
    if (productsIn.length === 0 && salesIn.length === 0 && customersIn.length === 0) {
      throw new DomainError(400, 'invalid_backup', 'La sauvegarde ne contient aucune donnée de boutique.');
    }

    return this.prisma.$transaction(
      async (tx) => {
        const now = new Date();

        // 1. Efface les données actuelles de la boutique.
        await tx.saleReturnItem.deleteMany({ where: { saleReturn: { shopId } } });
        await tx.saleReturn.deleteMany({ where: { shopId } });
        await tx.payment.deleteMany({ where: { shopId } });
        await tx.saleItem.deleteMany({ where: { sale: { shopId } } });
        await tx.sale.deleteMany({ where: { shopId } });
        await tx.stockMovement.deleteMany({ where: { shopId } });
        await tx.purchaseItem.deleteMany({ where: { purchase: { shopId } } });
        await tx.supplierPayment.deleteMany({ where: { shopId } });
        await tx.purchase.deleteMany({ where: { shopId } });
        await tx.product.deleteMany({ where: { shopId } });
        await tx.customer.deleteMany({ where: { shopId } });
        await tx.supplier.deleteMany({ where: { shopId } });
        await tx.inventorySessionItem.deleteMany({ where: { session: { shopId } } });
        await tx.inventorySession.deleteMany({ where: { shopId } });
        await tx.counter.deleteMany({
          where: { name: { in: [`sale:${shopId}`, `return:${shopId}`, `purchase:${shopId}`] } },
        });

        // 2. Produits.
        const productMap = new Map<string, string>();
        for (const row of productsIn) {
          if (!row.id || !row.name || !row.sku) continue;
          const id = randomUUID();
          productMap.set(String(row.id), id);
          await tx.product.create({
            data: {
              id,
              shopId,
              name: String(row.name),
              sku: String(row.sku),
              category: row.category ?? null,
              unit: row.unit ?? 'pièce',
              price: seqNumber(row.price),
              costPrice: row.costPrice === null || row.costPrice === undefined ? null : seqNumber(row.costPrice),
              stockQty: seqNumber(row.stockQty),
              lowStockThreshold: seqNumber(row.lowStockThreshold, 5),
              version: seqNumber(row.version, 1) || 1,
              createdAt: toDate(row.createdAt, now),
              updatedAt: toDate(row.updatedAt, now),
              deletedAt: row.deletedAt ? toDate(row.deletedAt, now) : null,
            },
          });
        }

        // 3. Clients.
        const customerMap = new Map<string, string>();
        for (const row of customersIn) {
          if (!row.id || !row.name) continue;
          const id = randomUUID();
          customerMap.set(String(row.id), id);
          await tx.customer.create({
            data: {
              id,
              shopId,
              name: String(row.name),
              phone: row.phone ?? null,
              address: row.address ?? null,
              creditBalance: Math.trunc(Number(row.creditBalance) || 0),
              createdAt: toDate(row.createdAt, now),
              updatedAt: toDate(row.updatedAt, now),
            },
          });
        }

        // 4. Fournisseurs.
        const supplierMap = new Map<string, string>();
        for (const row of suppliersIn) {
          if (!row.id || !row.name) continue;
          const id = randomUUID();
          supplierMap.set(String(row.id), id);
          await tx.supplier.create({
            data: {
              id,
              shopId,
              name: String(row.name),
              phone: row.phone ?? null,
              address: row.address ?? null,
              note: row.note ?? null,
              createdAt: toDate(row.createdAt, now),
              updatedAt: toDate(row.updatedAt, now),
            },
          });
        }

        // 5. Achats et paiements fournisseurs.
        const purchaseNumbers: string[] = [];
        const returnNumbers: string[] = [];
        const saleNumbers: string[] = [];
        for (const row of purchasesIn) {
          const supplierId = supplierMap.get(String(row.supplierId));
          if (!supplierId || !row.number) continue;
          const purchaseId = randomUUID();
          const createdAt = toDate(row.createdAt, now);
          const items = Array.isArray(row.items) ? (row.items as Row[]) : [];
          await tx.purchase.create({
            data: {
              id: purchaseId,
              shopId,
              supplierId,
              number: String(row.number),
              total: seqNumber(row.total),
              paidAmount: seqNumber(row.paidAmount),
              note: row.note ?? null,
              createdAt,
              updatedAt: toDate(row.updatedAt, now),
              items: {
                create: items.map((item) => ({
                  id: randomUUID(),
                  productId: productMap.get(String(item.productId)) ?? String(item.productId),
                  productName: String(item.productName ?? 'Produit'),
                  unit: item.unit ?? 'pièce',
                  quantity: seqNumber(item.quantity),
                  unitCost: seqNumber(item.unitCost),
                  lineTotal: seqNumber(item.lineTotal),
                })),
              },
            },
          });
          purchaseNumbers.push(String(row.number));
          const payments = Array.isArray(row.payments) ? (row.payments as Row[]) : [];
          for (const payment of payments) {
            await tx.supplierPayment.create({
              data: {
                id: randomUUID(),
                shopId,
                supplierId,
                purchaseId,
                amount: seqNumber(payment.amount),
                method: PAYMENT_METHODS.includes(payment.method) ? payment.method : 'CASH',
                note: payment.note ?? null,
                createdAt: toDate(payment.createdAt, createdAt),
              },
            });
          }
        }

        // 6. Ventes, lignes, paiements et retours.
        let restoredSales = 0;
        for (const row of salesIn) {
          if (!row.number || !Array.isArray(row.items)) continue;
          const saleId = randomUUID();
          const createdAt = toDate(row.createdAt, now);
          const items = (row.items as Row[]).filter((item) => productMap.has(String(item.productId)));
          if (items.length === 0) continue;
          const status = SALE_STATUSES.includes(row.status) ? row.status : 'PAID';
          await tx.sale.create({
            data: {
              id: saleId,
              shopId,
              number: String(row.number),
              customerId: customerMap.get(String(row.customerId)) ?? null,
              userId,
              total: seqNumber(row.total),
              paidAmount: seqNumber(row.paidAmount),
              returnedTotal: seqNumber(row.returnedTotal),
              status,
              note: row.note ?? null,
              vatRate: typeof row.vatRate === 'number' ? row.vatRate : null,
              cancelReason: row.cancelReason ?? null,
              cancelledAt: row.cancelledAt ? toDate(row.cancelledAt, createdAt) : null,
              createdAt,
              updatedAt: toDate(row.updatedAt, now),
              items: {
                create: items.map((item) => ({
                  id: randomUUID(),
                  productId: productMap.get(String(item.productId)) as string,
                  productName: String(item.productName ?? 'Produit'),
                  unit: item.unit ?? 'pièce',
                  quantity: seqNumber(item.quantity),
                  unitPrice: seqNumber(item.unitPrice),
                  lineTotal: seqNumber(item.lineTotal),
                  costPrice: item.costPrice === null || item.costPrice === undefined ? null : seqNumber(item.costPrice),
                  returnedQty: seqNumber(item.returnedQty),
                })),
              },
            },
          });
          saleNumbers.push(String(row.number));
          restoredSales += 1;
          const payments = Array.isArray(row.payments) ? (row.payments as Row[]) : [];
          for (const payment of payments) {
            await tx.payment.create({
              data: {
                id: randomUUID(),
                shopId,
                saleId,
                customerId: customerMap.get(String(payment.customerId)) ?? null,
                amount: seqNumber(payment.amount),
                method: PAYMENT_METHODS.includes(payment.method) ? payment.method : 'CASH',
                createdAt: toDate(payment.createdAt, createdAt),
              },
            });
          }
          const returns = Array.isArray(row.returns) ? (row.returns as Row[]) : [];
          for (const ret of returns) {
            if (!ret.number) continue;
            const returnId = randomUUID();
            const retItems = (Array.isArray(ret.items) ? (ret.items as Row[]) : []).filter((item) =>
              productMap.has(String(item.productId)),
            );
            await tx.saleReturn.create({
              data: {
                id: returnId,
                shopId,
                saleId,
                number: String(ret.number),
                total: seqNumber(ret.total),
                reason: ret.reason ?? null,
                restocked: ret.restocked !== false,
                userId,
                createdAt: toDate(ret.createdAt, createdAt),
                items: {
                  create: retItems.map((item) => ({
                    id: randomUUID(),
                    productId: productMap.get(String(item.productId)) as string,
                    productName: String(item.productName ?? 'Produit'),
                    unit: item.unit ?? 'pièce',
                    quantity: seqNumber(item.quantity),
                    unitPrice: seqNumber(item.unitPrice),
                    lineTotal: seqNumber(item.lineTotal),
                  })),
                },
              },
            });
            returnNumbers.push(String(ret.number));
          }
        }

        // 7. Mouvements de stock.
        const movementsData = movementsIn
          .filter((row) => productMap.has(String(row.productId)))
          .map((row) => ({
            id: randomUUID(),
            shopId,
            productId: productMap.get(String(row.productId)) as string,
            type: MOVEMENT_TYPES.includes(row.type) ? row.type : 'ADJUSTMENT',
            quantity: Math.trunc(Number(row.quantity) || 0),
            reason: row.reason ?? null,
            reference: row.reference ?? null,
            userId: null,
            createdAt: toDate(row.createdAt, now),
          }));
        if (movementsData.length > 0) await tx.stockMovement.createMany({ data: movementsData });

        // 8. Inventaires.
        for (const row of sessionsIn) {
          const sessionId = randomUUID();
          const items = (Array.isArray(row.items) ? (row.items as Row[]) : []).filter((item) =>
            productMap.has(String(item.productId)),
          );
          await tx.inventorySession.create({
            data: {
              id: sessionId,
              shopId,
              status: INVENTORY_STATUSES.includes(row.status) ? row.status : 'CLOSED',
              note: row.note ?? null,
              createdBy: userId,
              createdAt: toDate(row.createdAt, now),
              closedAt: row.closedAt ? toDate(row.closedAt, now) : null,
              items: {
                create: items.map((item) => ({
                  id: randomUUID(),
                  productId: productMap.get(String(item.productId)) as string,
                  productName: String(item.productName ?? 'Produit'),
                  sku: String(item.sku ?? ''),
                  unit: item.unit ?? 'pièce',
                  expectedQty: seqNumber(item.expectedQty),
                  countedQty: item.countedQty === null || item.countedQty === undefined ? null : seqNumber(item.countedQty),
                })),
              },
            },
          });
        }

        // 9. Compteurs de numérotation (pour ne pas réutiliser un numéro).
        const counters: { name: string; value: number }[] = [
          { name: `sale:${shopId}`, value: maxCounter(saleNumbers) },
          { name: `return:${shopId}`, value: maxCounter(returnNumbers) },
          { name: `purchase:${shopId}`, value: maxCounter(purchaseNumbers) },
        ];
        for (const counter of counters) {
          if (counter.value > 0) {
            await tx.counter.upsert({
              where: { name: counter.name },
              create: counter,
              update: { value: counter.value },
            });
          }
        }

        // 10. Informations de la boutique.
        const shop = (data.shop ?? {}) as Row;
        if (shop && typeof shop === 'object') {
          await tx.shop.update({
            where: { id: shopId },
            data: {
              ...(typeof shop.name === 'string' && shop.name.trim() ? { name: shop.name.trim() } : {}),
              ...(shop.address !== undefined ? { address: shop.address ?? null } : {}),
              ...(shop.phone !== undefined ? { phone: shop.phone ?? null } : {}),
              ...(shop.nif !== undefined ? { nif: shop.nif ?? null } : {}),
              ...(shop.stat !== undefined ? { stat: shop.stat ?? null } : {}),
            },
          });
        }

        const andAudit = {
          products: productsIn.length,
          customers: customersIn.length,
          suppliers: suppliersIn.length,
          purchases: purchasesIn.length,
          sales: restoredSales,
          movements: movementsData.length,
          inventorySessions: sessionsIn.length,
        };
        await this.audit.log(tx, shopId, userId, {
          action: 'backup.restore',
          entityType: 'backup',
          summary: `Sauvegarde restaurée : ${restoredSales} vente(s), ${productsIn.length} produit(s), ${customersIn.length} client(s), ${purchasesIn.length} achat(s)`,
          details: andAudit,
        });
        return andAudit;
      },
      { timeout: 120_000 },
    );
  }
}

@Controller('backup')
export class BackupController {
  constructor(private readonly backup: BackupService) {}

  @Roles('OWNER')
  @Get()
  async download(@CurrentUser() user: AuthUser, @Res() res: Response): Promise<void> {
    const data = await this.backup.export(user.shopId);
    const name = `sauvegarde-duka-${new Date().toISOString().slice(0, 10)}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.send(JSON.stringify(data, null, 2));
  }

  @Roles('OWNER')
  @Post('restore')
  restore(@CurrentUser() user: AuthUser, @Body() body: { backup?: unknown }): Promise<Record<string, number>> {
    return this.backup.restore(user.shopId, user.userId, body);
  }
}

@Module({
  imports: [AuditModule],
  controllers: [BackupController],
  providers: [BackupService],
})
export class BackupModule {}
