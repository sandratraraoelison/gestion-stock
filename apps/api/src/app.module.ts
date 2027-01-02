import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuditModule } from './audit/audit.service';
import { AuthModule } from './auth/auth.module';
import { BackupModule } from './backup/backup.controller';
import { DomainErrorFilter } from './common/errors';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { CustomersModule } from './customers/customers.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { HealthController } from './health/health.controller';
import { InventoryModule } from './inventory/inventory.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProductsModule } from './products/products.module';
import { PurchasesModule } from './purchases/purchases.controller';
import { ReportsModule } from './reports/reports.controller';
import { SalesModule } from './sales/sales.module';
import { ShopModule } from './shop/shop.module';
import { SuppliersModule } from './suppliers/suppliers.controller';
import { SyncModule } from './sync/sync.module';

@Module({
  imports: [
    PrismaModule,
    // Limite globale : 300 requêtes par minute et par adresse IP.
    // Les routes sensibles (connexion, démo, inscription) sont plus strictes.
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 300 }]),
    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET ?? 'duka-dev-secret-change-me',
      signOptions: { expiresIn: '7d' },
    }),
    AuthModule,
    InventoryModule,
    ProductsModule,
    CustomersModule,
    SalesModule,
    SyncModule,
    DashboardModule,
    ShopModule,
    SuppliersModule,
    PurchasesModule,
    ReportsModule,
    AuditModule,
    BackupModule,
  ],
  controllers: [HealthController],
  providers: [
    // L'ordre compte : débit, puis authentification, puis contrôle des rôles.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: DomainErrorFilter },
  ],
})
export class AppModule {}
