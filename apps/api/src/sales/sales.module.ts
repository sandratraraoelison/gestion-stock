import { Module } from '@nestjs/common';
import { InvoiceService } from './invoice.service';
import { SalesController } from './sales.controller';
import { SalesCore } from './sales.core';
import { SalesService } from './sales.service';

@Module({
  controllers: [SalesController],
  providers: [SalesCore, SalesService, InvoiceService],
  exports: [SalesCore],
})
export class SalesModule {}
