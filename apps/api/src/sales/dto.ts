import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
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
