import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ProductDto, ProductImportResultDto, StockMovementDto } from '@gestion/shared';
import { AuthUser } from '../common/auth.types';
import { CurrentUser, Roles } from '../common/decorators';
import { AdjustStockDto, CreateProductDto, UpdateProductDto } from './dto';
import { ProductsService } from './products.service';

class ImportProductRowDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  sku: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  unit?: string | null;

  @IsInt()
  @Min(0)
  price: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  costPrice?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  stockQty?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  lowStockThreshold?: number;
}

class ImportProductsDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'Le fichier ne contient aucun produit.' })
  @ArrayMaxSize(1000, { message: 'Import limité à 1000 produits à la fois.' })
  @ValidateNested({ each: true })
  @Type(() => ImportProductRowDto)
  rows: ImportProductRowDto[];
}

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
    return this.products.create(user.shopId, dto, user.userId);
  }

  /** Import en masse depuis un fichier CSV (le client lit le fichier et envoie les lignes). */
  @Roles('OWNER')
  @Post('import')
  importCsv(@CurrentUser() user: AuthUser, @Body() dto: ImportProductsDto): Promise<ProductImportResultDto> {
    return this.products.importRows(user.shopId, user.userId, dto.rows);
  }

  @Roles('OWNER')
  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
  ): Promise<ProductDto> {
    return this.products.update(user.shopId, id, dto, user.userId);
  }

  @Roles('OWNER')
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<ProductDto> {
    return this.products.remove(user.shopId, id, user.userId);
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
