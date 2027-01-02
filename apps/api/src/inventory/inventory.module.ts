import { Module } from '@nestjs/common';
import { InventoryCore } from './inventory.core';
import { InventorySessionsController, InventorySessionsService } from './inventory-sessions.controller';

@Module({
  controllers: [InventorySessionsController],
  providers: [InventoryCore, InventorySessionsService],
  exports: [InventoryCore],
})
export class InventoryModule {}
