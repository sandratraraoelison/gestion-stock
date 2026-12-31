import { Controller, Get, Query } from '@nestjs/common';
import { DashboardSummary } from '@gestion/shared';
import { AuthUser } from '../common/auth.types';
import { CurrentUser } from '../common/decorators';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  /** tzOffset : décalage du navigateur, comme Date#getTimezoneOffset() (-180 pour Madagascar). */
  @Get('summary')
  summary(@CurrentUser() user: AuthUser, @Query('tzOffset') tzOffset?: string): Promise<DashboardSummary> {
    return this.dashboard.summary(user.shopId, tzOffset);
  }
}
