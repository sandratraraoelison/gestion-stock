import { Module } from '@nestjs/common';
import { InventoryModule } from '../inventory/inventory.module';
import { SalesModule } from '../sales/sales.module';
import { DemoCleanupService } from './demo-cleanup.service';
import { DemoSeeder } from './demo.service';

@Module({
  imports: [InventoryModule, SalesModule],
  providers: [DemoSeeder, DemoCleanupService],
  exports: [DemoSeeder],
})
export class DemoModule {}
