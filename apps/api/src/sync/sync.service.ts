import { Injectable, Logger } from '@nestjs/common';
import {
  ChangesPayload,
  SyncOperation,
  SyncRequest,
  SyncResponse,
  SyncResult,
} from '@gestion/shared';
import { DomainError } from '../common/errors';
import {
  customerToDto,
  productToDto,
  saleInclude,
  saleToDto,
} from '../common/serialize';
import { CustomersCore } from '../customers/customers.core';
import { InventoryCore } from '../inventory/inventory.core';
import { PrismaService } from '../prisma/prisma.service';
import { SalesCore } from '../sales/sales.core';
import { MAX_OPERATIONS_PER_SYNC, validateOperation } from './sync.validation';

type AppliedStatus = 'applied' | 'duplicate';

/**
 * Synchronisation hors ligne.
 *
 * 1. Push : chaque opération du client est appliquée dans l'ordre, dans sa
 *    propre transaction. Le résultat est renvoyé opération par opération :
 *    - applied   : enregistrée ;
 *    - duplicate : déjà reçue (idempotence grâce aux identifiants générés par
 *      le client) ;
 *    - conflict  : refusée pour cause métier (stock insuffisant, version
 *      dépassée, trop-perçu) ; le client doit résoudre ;
 *    - rejected  : invalide ou introuvable.
 * 2. Pull : renvoie tout ce qui a changé sur le serveur depuis `since`.
 */
@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly salesCore: SalesCore,
    private readonly inventory: InventoryCore,
    private readonly customersCore: CustomersCore,
  ) {}

  async sync(shopId: string, userId: string, request: SyncRequest): Promise<SyncResponse> {
    const operations: unknown[] = Array.isArray(request?.operations)
      ? request.operations.slice(0, MAX_OPERATIONS_PER_SYNC)
      : [];
    const parsedSince = request?.since ? new Date(request.since) : null;
    const since = parsedSince && !Number.isNaN(parsedSince.getTime()) ? parsedSince : null;

    const results: SyncResult[] = [];
    for (const raw of operations) {
      results.push(await this.processOperation(shopId, userId, raw));
    }

    // Horodatage pris après le push : la prochaine synchronisation ne
    // manquera aucune modification concurrente.
    const serverTime = new Date();
    const changes = await this.collectChanges(shopId, since);

    return {
      results,
      changes: { serverTime: serverTime.toISOString(), ...changes },
    };
  }

  private async processOperation(shopId: string, userId: string, raw: unknown): Promise<SyncResult> {
    const validation = validateOperation(raw);
    if (!validation.ok) {
      return {
        operationId: validation.operationId,
        type: validation.type,
        status: 'rejected',
        error: { code: 'invalid_operation', message: validation.message },
      };
    }
    const operation = validation.operation;

    try {
      const status = await this.applyOperation(shopId, userId, operation);
      return { operationId: operation.id, type: operation.type, status };
    } catch (error) {
      if (error instanceof DomainError) {
        return {
          operationId: operation.id,
          type: operation.type,
          status: error.status === 409 ? 'conflict' : 'rejected',
          error: {
            code: error.code,
            message: error.message,
            data: error.data,
            serverValue: error.serverValue,
          },
        };
      }
      this.logger.error(
        `Échec de l'opération ${operation.type} ${operation.id}: ${
          error instanceof Error ? error.stack ?? error.message : String(error)
        }`,
      );
      return {
        operationId: operation.id,
        type: operation.type,
        status: 'rejected',
        error: { code: 'server_error', message: 'Erreur serveur : l’opération sera réessayée.' },
      };
    }
  }

  private async applyOperation(shopId: string, userId: string, op: SyncOperation): Promise<AppliedStatus> {
    switch (op.type) {
      case 'sale.create': {
        const payload = op.payload.sale;
        const existing = await this.prisma.sale.findFirst({
          where: { id: payload.id, shopId },
          select: { id: true },
        });
        if (existing) return 'duplicate';
        await this.prisma.$transaction((tx) =>
          this.salesCore.createSale(tx, shopId, userId, {
            id: payload.id,
            customerId: payload.customerId,
            items: payload.items.map((item) => ({
              id: item.id,
              productId: item.productId,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
            })),
            paidAmount: payload.paidAmount,
            paymentMethod: payload.paymentMethod,
            note: payload.note,
            vatRate: payload.vatRate ?? null,
            createdAt: payload.createdAt,
          }),
        );
        return 'applied';
      }

      case 'payment.create': {
        const payload = op.payload.payment;
        const existing = await this.prisma.payment.findFirst({
          where: { id: payload.id, shopId },
          select: { id: true },
        });
        if (existing) return 'duplicate';
        await this.prisma.$transaction((tx) =>
          this.salesCore.addPayment(tx, shopId, {
            id: payload.id,
            saleId: payload.saleId,
            amount: payload.amount,
            method: payload.method,
            createdAt: payload.createdAt,
            userId,
          }),
        );
        return 'applied';
      }

      case 'product.create': {
        const payload = op.payload.product;
        const existing = await this.prisma.product.findFirst({
          where: { id: payload.id, shopId },
          select: { id: true },
        });
        if (existing) return 'duplicate';
        await this.prisma.$transaction((tx) =>
          this.inventory.createProduct(tx, shopId, {
            id: payload.id,
            name: payload.name,
            sku: payload.sku,
            category: payload.category,
            unit: payload.unit,
            price: payload.price,
            costPrice: payload.costPrice,
            stockQty: payload.stockQty,
            lowStockThreshold: payload.lowStockThreshold,
            createdAt: payload.createdAt,
            userId,
          }),
        );
        return 'applied';
      }

      case 'product.update': {
        const { productId, baseVersion, changes } = op.payload;
        await this.prisma.$transaction((tx) =>
          this.inventory.updateProduct(tx, shopId, productId, changes, baseVersion, userId),
        );
        return 'applied';
      }

      case 'product.delete': {
        const existing = await this.prisma.product.findFirst({
          where: { id: op.payload.productId, shopId },
        });
        if (!existing) throw new DomainError(404, 'product_not_found', 'Produit introuvable.');
        if (existing.deletedAt) return 'duplicate';
        await this.prisma.$transaction((tx) => this.inventory.deleteProduct(tx, shopId, existing.id, userId));
        return 'applied';
      }

      case 'stock.adjust': {
        const payload = op.payload.movement;
        const existing = await this.prisma.stockMovement.findFirst({
          where: { id: payload.id, shopId },
          select: { id: true },
        });
        if (existing) return 'duplicate';
        await this.prisma.$transaction((tx) =>
          this.inventory.adjustStock(tx, shopId, {
            productId: payload.productId,
            delta: payload.delta,
            reason: payload.reason,
            movementId: payload.id,
            createdAt: payload.createdAt,
            userId,
          }),
        );
        return 'applied';
      }

      case 'customer.create': {
        const payload = op.payload.customer;
        const existing = await this.prisma.customer.findFirst({
          where: { id: payload.id, shopId },
          select: { id: true },
        });
        if (existing) return 'duplicate';
        await this.prisma.$transaction((tx) =>
          this.customersCore.create(tx, shopId, {
            id: payload.id,
            name: payload.name,
            phone: payload.phone,
            address: payload.address,
            createdAt: payload.createdAt,
          }),
        );
        return 'applied';
      }

      case 'customer.update': {
        const payload = op.payload.customer;
        await this.prisma.$transaction((tx) =>
          this.customersCore.update(tx, shopId, {
            id: payload.id,
            name: payload.name,
            phone: payload.phone,
            address: payload.address,
          }),
        );
        return 'applied';
      }
    }
  }

  private async collectChanges(shopId: string, since: Date | null): Promise<Omit<ChangesPayload, 'serverTime'>> {
    const updatedFilter = since ? { updatedAt: { gt: since } } : {};
    const [products, customers, sales] = await Promise.all([
      this.prisma.product.findMany({
        where: { shopId, ...updatedFilter },
        orderBy: { updatedAt: 'asc' },
      }),
      this.prisma.customer.findMany({
        where: { shopId, ...updatedFilter },
        orderBy: { updatedAt: 'asc' },
      }),
      this.prisma.sale.findMany({
        where: { shopId, ...updatedFilter },
        include: saleInclude,
        orderBy: { updatedAt: 'asc' },
      }),
    ]);

    return {
      products: products.map(productToDto),
      customers: customers.map(customerToDto),
      sales: sales.map(saleToDto),
    };
  }
}
