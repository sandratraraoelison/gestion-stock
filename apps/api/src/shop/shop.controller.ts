import { Body, Controller, Get, Patch } from '@nestjs/common';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { ShopDto } from '@gestion/shared';
import { AuthUser } from '../common/auth.types';
import { CurrentUser, Roles } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

class UpdateShopDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  nif?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  stat?: string | null;
}

function toShopDto(shop: {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  nif: string | null;
  stat: string | null;
}): ShopDto {
  return {
    id: shop.id,
    name: shop.name,
    address: shop.address,
    phone: shop.phone,
    nif: shop.nif,
    stat: shop.stat,
  };
}

function clean(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

@Controller('shop')
export class ShopController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@CurrentUser() user: AuthUser): Promise<ShopDto> {
    const shop = await this.prisma.shop.findUniqueOrThrow({ where: { id: user.shopId } });
    return toShopDto(shop);
  }

  @Roles('OWNER')
  @Patch()
  async update(@CurrentUser() user: AuthUser, @Body() dto: UpdateShopDto): Promise<ShopDto> {
    const data: Record<string, string | null> = {};
    if (dto.name !== undefined && dto.name.trim().length > 0) data.name = dto.name.trim();
    if (dto.address !== undefined) data.address = clean(dto.address);
    if (dto.phone !== undefined) data.phone = clean(dto.phone);
    if (dto.nif !== undefined) data.nif = clean(dto.nif);
    if (dto.stat !== undefined) data.stat = clean(dto.stat);
    const shop = await this.prisma.shop.update({ where: { id: user.shopId }, data });
    return toShopDto(shop);
  }
}
