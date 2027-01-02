import { Body, Controller, Get, Param, Patch, Post, Put, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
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
  VerifyEmailDto,
} from './dto';
import { clearSessionCookie, setSessionCookie } from './session-cookie';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Pose le cookie de session httpOnly et renvoie la réponse (le jeton sert de repli). */
  private withSession(req: Request, res: Response, auth: AuthResponse): AuthResponse {
    setSessionCookie(req, res, auth.token);
    return auth;
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    return this.withSession(req, res, await this.auth.register(dto));
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    return this.withSession(req, res, await this.auth.login(dto));
  }

  /** Crée une boutique de démonstration déjà remplie et ouvre une session patron. */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('demo')
  async demo(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<AuthResponse> {
    return this.withSession(req, res, await this.auth.demo());
  }

  /** Ferme la session : efface le cookie de session. */
  @Public()
  @Post('logout')
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): { ok: true } {
    clearSessionCookie(req, res);
    return { ok: true };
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

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('verify-email')
  async verifyEmail(@Body() dto: VerifyEmailDto): Promise<{ ok: true }> {
    await this.auth.verifyEmail(dto.token);
    return { ok: true };
  }

  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post('resend-verification')
  resendVerification(@CurrentUser() user: AuthUser): Promise<{ sent: boolean }> {
    return this.auth.resendVerification(user.userId);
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
  async switchShop(
    @CurrentUser() user: AuthUser,
    @Body() dto: SwitchShopDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    return this.withSession(req, res, await this.auth.switchShop(user.userId, dto.shopId));
  }

  @Post('change-password')
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    return this.withSession(req, res, await this.auth.changePassword(user.userId, dto.currentPassword, dto.newPassword));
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
