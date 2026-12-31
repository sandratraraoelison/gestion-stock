import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DEMO_SHOP_NAME } from './demo.service';

/** Durée de vie d'une boutique de démonstration. */
export const DEMO_SHOP_TTL_MS = 24 * 60 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000;

/**
 * Purge les boutiques de démonstration de plus de 24 h pour garder la base
 * légère. La suppression est explicite et ordonnée (les ventes référencent
 * l'utilisateur en RESTRICT) : ventes, mouvements, paiements, clients,
 * produits, utilisateurs, puis la boutique.
 */
@Injectable()
export class DemoCleanupService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(DemoCleanupService.name);
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap(): void {
    void this.purgeExpired().catch((error: unknown) => {
      this.logger.warn(`Purge des boutiques démo impossible au démarrage : ${error instanceof Error ? error.message : String(error)}`);
    });
    this.timer = setInterval(() => {
      void this.purgeExpired().catch((error: unknown) => {
        this.logger.warn(`Purge des boutiques démo impossible : ${error instanceof Error ? error.message : String(error)}`);
      });
    }, CLEANUP_INTERVAL_MS);
    // Ne bloque pas l'arrêt du processus.
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Supprime les boutiques de démo créées avant `now - 24 h`. Renvoie le nombre supprimé. */
  async purgeExpired(now: Date = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - DEMO_SHOP_TTL_MS);
    const shops = await this.prisma.shop.findMany({
      where: { name: DEMO_SHOP_NAME, createdAt: { lt: cutoff } },
      select: { id: true },
    });
    for (const shop of shops) {
      await this.prisma.$transaction([
        this.prisma.sale.deleteMany({ where: { shopId: shop.id } }),
        this.prisma.payment.deleteMany({ where: { shopId: shop.id } }),
        this.prisma.stockMovement.deleteMany({ where: { shopId: shop.id } }),
        this.prisma.customer.deleteMany({ where: { shopId: shop.id } }),
        this.prisma.product.deleteMany({ where: { shopId: shop.id } }),
        this.prisma.user.deleteMany({ where: { shopId: shop.id } }),
        this.prisma.shop.delete({ where: { id: shop.id } }),
      ]);
    }
    if (shops.length > 0) {
      this.logger.log(`${shops.length} boutique(s) de démonstration expirée(s) supprimée(s).`);
    }
    return shops.length;
  }
}
