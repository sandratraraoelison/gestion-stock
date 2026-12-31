import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ProductDto, StockMovementDto } from '@gestion/shared';
import { AuthUser } from '../common/auth.types';
import { CurrentUser, Roles } from '../common/decorators';
import { AdjustStockDto, CreateProductDto, UpdateProductDto } from './dto';
import { ProductsService } from './products.service';

@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<ProductDto[]> {
    return this.products.list(user.shopId);
  }

  @Get('movements')
  movements(@CurrentUser() user: AuthUser, @Query('productId') productId?: string): Promise<StockMovementDto[]> {
    return this.products.movements(user.shopId, productId);
  }

  @Roles('OWNER')
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProductDto): Promise<ProductDto> {
    return this.products.create(user.shopId, dto);
  }

  @Roles('OWNER')
  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
  ): Promise<ProductDto> {
    return this.products.update(user.shopId, id, dto);
  }

  @Roles('OWNER')
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<ProductDto> {
    return this.products.remove(user.shopId, id);
  }

  @Roles('OWNER')
  @Post(':id/adjust-stock')
  adjustStock(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: AdjustStockDto,
  ): Promise<ProductDto> {
    return this.products.adjustStock(user.shopId, id, dto, user.userId);
  }
}
