import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AuthUser, JwtPayload } from '../auth.types';
import { IS_PUBLIC_KEY } from '../decorators';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<{ headers: Record<string, string | undefined>; user?: AuthUser }>();
    const header = request.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
    if (!token) throw new UnauthorizedException('Jeton d’authentification manquant.');

    let payload: JwtPayload;
    try {
      payload = this.jwt.verify<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Session expirée ou invalide.');
    }

    // Un compte désactivé perd immédiatement l'accès, même avec un jeton valide.
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, shopId: true, role: true, name: true, active: true },
    });
    if (!user || !user.active) {
      throw new UnauthorizedException('Compte désactivé ou session invalide.');
    }

    // Le jeton porte le point de vente actif : il doit être accessible par l'utilisateur.
    const shopId = payload.shopId ?? user.shopId;
    if (shopId !== user.shopId) {
      const access = await this.prisma.userShop.findUnique({
        where: { userId_shopId: { userId: user.id, shopId } },
        select: { id: true },
      });
      if (!access) throw new UnauthorizedException('Accès refusé à ce point de vente.');
    }
    request.user = { userId: user.id, shopId, role: user.role, name: user.name };
    return true;
  }
}
