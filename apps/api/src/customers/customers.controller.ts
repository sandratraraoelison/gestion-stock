import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { CustomerDto } from '@gestion/shared';
import { AuthUser } from '../common/auth.types';
import { CurrentUser } from '../common/decorators';
import { CreateCustomerDto, UpdateCustomerDto } from './dto';
import { CustomersService } from './customers.service';

@Controller('customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<CustomerDto[]> {
    return this.customers.list(user.shopId);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<CustomerDto> {
    return this.customers.get(user.shopId, id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateCustomerDto): Promise<CustomerDto> {
    return this.customers.create(user.shopId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateCustomerDto,
  ): Promise<CustomerDto> {
    return this.customers.update(user.shopId, id, dto);
  }
}
