import { Module } from '@nestjs/common';
import { InventoryCore } from './inventory.core';

@Module({
  providers: [InventoryCore],
  exports: [InventoryCore],
})
export class InventoryModule {}
