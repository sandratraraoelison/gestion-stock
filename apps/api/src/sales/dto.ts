import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaymentMethod } from '@gestion/shared';

const PAYMENT_METHODS: PaymentMethod[] = ['CASH', 'MOBILE_MONEY', 'CARD'];

export class SaleLineDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsString()
  @IsNotEmpty()
  productId: string;

  @IsInt()
  @Min(1)
  quantity: number;

  @IsInt()
  @Min(0)
  unitPrice: number;
}

export class CreateSaleDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsOptional()
  @IsString()
  customerId?: string | null;

  @IsArray()
  @ArrayMinSize(1, { message: 'La vente doit contenir au moins un article.' })
  @ValidateNested({ each: true })
  @Type(() => SaleLineDto)
  items: SaleLineDto[];

  @IsInt()
  @Min(0)
  paidAmount: number;

  @IsOptional()
  @IsIn(PAYMENT_METHODS)
  paymentMethod?: PaymentMethod;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  vatRate?: number;
}

export class AddPaymentDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsInt()
  @Min(1, { message: 'Le montant doit être supérieur à zéro.' })
  amount: number;

  @IsIn(PAYMENT_METHODS)
  method: PaymentMethod;
}

export class CancelSaleDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class ReturnLineDto {
  @IsString()
  @IsNotEmpty()
  saleItemId: string;

  @IsInt()
  @Min(1)
  quantity: number;
}

export class CreateReturnDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'Choisissez au moins un article à retourner.' })
  @ValidateNested({ each: true })
  @Type(() => ReturnLineDto)
  items: ReturnLineDto[];

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;

  @IsOptional()
  @IsBoolean()
  restock?: boolean;
}
