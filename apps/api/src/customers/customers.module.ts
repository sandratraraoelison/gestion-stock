import { Module } from '@nestjs/common';
import { CustomersController } from './customers.controller';
import { CustomersCore } from './customers.core';
import { CustomersService } from './customers.service';

@Module({
  controllers: [CustomersController],
  providers: [CustomersCore, CustomersService],
  exports: [CustomersCore],
})
export class CustomersModule {}
