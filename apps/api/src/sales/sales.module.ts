import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.service';
import { InvoiceService } from './invoice.service';
import { SalesController } from './sales.controller';
import { SalesCore } from './sales.core';
import { SalesService } from './sales.service';

@Module({
  imports: [AuditModule],
  controllers: [SalesController],
  providers: [SalesCore, SalesService, InvoiceService],
  exports: [SalesCore],
})
export class SalesModule {}
