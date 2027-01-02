import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.service';
import { InventoryCore } from './inventory.core';
import { InventorySessionsController, InventorySessionsService } from './inventory-sessions.controller';

@Module({
  imports: [AuditModule],
  controllers: [InventorySessionsController],
  providers: [InventoryCore, InventorySessionsService],
  exports: [InventoryCore],
})
export class InventoryModule {}
