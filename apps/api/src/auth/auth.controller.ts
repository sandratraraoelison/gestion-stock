import { Body, Controller, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthResponse, ShopPointDto, UserDto } from '@gestion/shared';
import { AuthUser } from '../common/auth.types';
import { CurrentUser, Public, Roles } from '../common/decorators';
import { AuthService } from './auth.service';
import {
  ChangePasswordDto,
  CreatePointDto,
  CreateSellerDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  ResetUserPasswordDto,
  SetUserShopsDto,
  SwitchShopDto,
  UpdateUserActiveDto,
} from './dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register')
  register(@Body() dto: RegisterDto): Promise<AuthResponse> {
    return this.auth.register(dto);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  login(@Body() dto: LoginDto): Promise<AuthResponse> {
    return this.auth.login(dto);
  }

  /** Crée une boutique de démonstration déjà remplie et ouvre une session patron. */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('demo')
  demo(): Promise<AuthResponse> {
    return this.auth.demo();
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto): Promise<{ emailConfigured: boolean }> {
    return this.auth.forgotPassword(dto.email);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('reset-password')
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<{ ok: true }> {
    await this.auth.resetPassword(dto.token, dto.password);
    return { ok: true };
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser): Promise<UserDto> {
    return this.auth.me(user.userId);
  }

  /** Liste des points de vente accessibles par le compte connecté. */
  @Get('points')
  listPoints(@CurrentUser() user: AuthUser): Promise<ShopPointDto[]> {
    return this.auth.listPoints(user.userId);
  }

  /** Crée un point de vente supplémentaire (patron). */
  @Roles('OWNER')
  @Post('points')
  createPoint(@CurrentUser() user: AuthUser, @Body() dto: CreatePointDto): Promise<ShopPointDto> {
    return this.auth.createPoint(user.userId, dto);
  }

  /** Bascule la session sur un autre point de vente (nouveau jeton). */
  @Post('switch-shop')
  switchShop(@CurrentUser() user: AuthUser, @Body() dto: SwitchShopDto): Promise<AuthResponse> {
    return this.auth.switchShop(user.userId, dto.shopId);
  }

  @Post('change-password')
  async changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto): Promise<{ ok: true }> {
    await this.auth.changePassword(user.userId, dto.currentPassword, dto.newPassword);
    return { ok: true };
  }

  @Roles('OWNER')
  @Get('users')
  listUsers(@CurrentUser() user: AuthUser): Promise<UserDto[]> {
    return this.auth.listUsers(user.userId);
  }

  @Roles('OWNER')
  @Post('users')
  createSeller(@CurrentUser() user: AuthUser, @Body() dto: CreateSellerDto): Promise<UserDto> {
    return this.auth.createSeller(user.userId, dto);
  }

  @Roles('OWNER')
  @Patch('users/:id')
  setActive(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateUserActiveDto,
  ): Promise<UserDto> {
    return this.auth.setUserActive(user.userId, id, dto.active);
  }

  @Roles('OWNER')
  @Put('users/:id/shops')
  setUserShops(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: SetUserShopsDto,
  ): Promise<UserDto> {
    return this.auth.setUserShops(user.userId, id, dto.shopIds);
  }

  @Roles('OWNER')
  @Post('users/:id/reset-password')
  resetUserPassword(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ResetUserPasswordDto,
  ): Promise<UserDto> {
    return this.auth.resetUserPassword(user.userId, id, dto.password);
  }
}
