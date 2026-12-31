import { Body, Controller, Post } from '@nestjs/common';
import { SyncRequest, SyncResponse } from '@gestion/shared';
import { AuthUser } from '../common/auth.types';
import { CurrentUser } from '../common/decorators';
import { SyncService } from './sync.service';

@Controller('sync')
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  @Post()
  run(@CurrentUser() user: AuthUser, @Body() body: SyncRequest): Promise<SyncResponse> {
    return this.sync.sync(user.shopId, user.userId, body);
  }
}
