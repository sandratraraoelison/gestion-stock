import { Body, Controller, Get, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthResponse, UserDto } from '@gestion/shared';
import { AuthUser } from '../common/auth.types';
import { CurrentUser, Public, Roles } from '../common/decorators';
import { AuthService } from './auth.service';
import { CreateSellerDto, LoginDto, RegisterDto } from './dto';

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

  @Get('me')
  me(@CurrentUser() user: AuthUser): Promise<UserDto> {
    return this.auth.me(user.userId);
  }

  @Roles('OWNER')
  @Post('users')
  createSeller(@CurrentUser() user: AuthUser, @Body() dto: CreateSellerDto): Promise<UserDto> {
    return this.auth.createSeller(user.shopId, dto);
  }
}
