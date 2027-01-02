import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { SaleDto } from '@gestion/shared';
import { AuthUser } from '../common/auth.types';
import { CurrentUser, Roles } from '../common/decorators';
import { AddPaymentDto, CancelSaleDto, CreateReturnDto, CreateSaleDto } from './dto';
import { SalesService } from './sales.service';

@Controller('sales')
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('customerId') customerId?: string,
  ): Promise<SaleDto[]> {
    return this.sales.list(user.shopId, { from, to, customerId });
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateSaleDto): Promise<SaleDto> {
    return this.sales.create(user.shopId, user.userId, dto);
  }

  /** Avoir PDF d'un retour. Déclaré avant :id pour ne pas être capturé par :id. */
  @Get('returns/:returnId/pdf')
  async creditNote(
    @CurrentUser() user: AuthUser,
    @Param('returnId') returnId: string,
    @Res() res: Response,
  ): Promise<void> {
    const { buffer, number } = await this.sales.buildCreditNote(user.shopId, returnId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="avoir-${number}.pdf"`);
    res.setHeader('Content-Length', buffer.length);
    res.send(buffer);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<SaleDto> {
    return this.sales.get(user.shopId, id);
  }

  @Post(':id/payments')
  addPayment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: AddPaymentDto,
  ): Promise<SaleDto> {
    return this.sales.addPayment(user.shopId, id, dto, user.userId);
  }

  /** Annule la vente et remet les articles en stock (patron uniquement). */
  @Roles('OWNER')
  @Post(':id/cancel')
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: CancelSaleDto): Promise<SaleDto> {
    return this.sales.cancel(user.shopId, user.userId, id, dto);
  }

  /** Retour partiel ou total : crée un avoir et remet les articles en stock (patron uniquement). */
  @Roles('OWNER')
  @Post(':id/returns')
  createReturn(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: CreateReturnDto): Promise<SaleDto> {
    return this.sales.createReturn(user.shopId, user.userId, id, dto);
  }

  /** Facture PDF de la vente. */
  @Get(':id/invoice')
  async invoice(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Res() res: Response,
  ): Promise<void> {
    const { buffer, number } = await this.sales.buildInvoice(user.shopId, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="facture-${number}.pdf"`);
    res.setHeader('Content-Length', buffer.length);
    res.send(buffer);
  }
}
