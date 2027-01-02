import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, Shop, User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { AuthResponse, Role, ShopPointDto, UserDto } from '@gestion/shared';
import { AuditService } from '../audit/audit.service';
import { DomainError } from '../common/errors';
import { DemoSeeder } from '../demo/demo.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSellerDto, LoginDto, RegisterDto } from './dto';

type UserWithShop = Pick<User, 'id' | 'shopId' | 'role' | 'name' | 'email'> & {
  active?: boolean;
  shop: Pick<Shop, 'name'>;
  shops?: { shopId: string }[];
};

const RESET_TTL_MS = 30 * 60 * 1000;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly demoSeeder: DemoSeeder,
    private readonly audit: AuditService,
  ) {}

  private toUserDto(
    user: Pick<User, 'id' | 'name' | 'email' | 'role' | 'shopId'> & {
      active?: boolean;
      shops?: { shopId: string }[];
    },
    shopName: string,
  ): UserDto {
    const extra = (user.shops ?? []).map((link) => link.shopId).filter((id) => id !== user.shopId);
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      shopName,
      shopId: user.shopId,
      shopIds: [user.shopId, ...extra],
      active: user.active ?? true,
    };
  }

  /** Boutique principale du compte : sert de référence pour gérer les vendeurs. */
  private async homeShopId(actorId: string): Promise<string> {
    const actor = await this.prisma.user.findUnique({ where: { id: actorId }, select: { shopId: true, role: true } });
    if (!actor) throw new DomainError(401, 'invalid_session', 'Session invalide.');
    if (actor.role !== 'OWNER') throw new DomainError(403, 'owner_only', 'Réservé au patron.');
    return actor.shopId;
  }

  private issueSession(user: UserWithShop): AuthResponse {
    const token = this.jwt.sign({ sub: user.id, shopId: user.shopId, role: user.role, name: user.name });
    return { token, user: this.toUserDto(user, user.shop.name) };
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private async emailConfigured(): Promise<boolean> {
    return Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
  }

  async register(dto: RegisterDto): Promise<AuthResponse> {
    const email = this.normalizeEmail(dto.email);
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new DomainError(409, 'email_taken', 'Cette adresse e-mail est déjà utilisée.');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const shop = await this.prisma.shop.create({
      data: {
        name: dto.shopName.trim(),
        users: {
          create: {
            name: dto.name.trim(),
            email,
            passwordHash,
            role: 'OWNER',
          },
        },
      },
      include: { users: true },
    });
    const owner = shop.users[0];
    return this.issueSession({ ...owner, shop });
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const user = await this.prisma.user.findUnique({
      where: { email: this.normalizeEmail(dto.email) },
      include: { shop: true },
    });
    const valid = user ? await bcrypt.compare(dto.password, user.passwordHash) : false;
    if (!user || !valid) {
      if (user) {
        await this.audit.log(this.prisma, user.shopId, null, {
          action: 'auth.login-failed',
          entityType: 'user',
          entityId: user.id,
          summary: `Connexion échouée : ${user.email} (mot de passe incorrect)`,
        });
      } else {
        this.logger.warn(`Connexion échouée pour une adresse inconnue : ${this.normalizeEmail(dto.email)}`);
      }
      throw new DomainError(401, 'invalid_credentials', 'E-mail ou mot de passe incorrect.');
    }
    if (!user.active) {
      await this.audit.log(this.prisma, user.shopId, null, {
        action: 'auth.login-failed',
        entityType: 'user',
        entityId: user.id,
        summary: `Connexion refusée : ${user.email} (compte désactivé)`,
      });
      throw new DomainError(403, 'account_disabled', 'Ce compte est désactivé. Contactez le patron de la boutique.');
    }
    return this.issueSession(user);
  }

  async demo(): Promise<AuthResponse> {
    const seeded = await this.demoSeeder.seed();
    return this.issueSession({ ...seeded.user, shop: seeded.shop });
  }

  async me(userId: string): Promise<UserDto> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: { shop: true } });
    if (!user) throw new DomainError(401, 'invalid_session', 'Session invalide.');
    return this.toUserDto(user, user.shop.name);
  }

  async createSeller(actorId: string, dto: CreateSellerDto): Promise<UserDto> {
    const shopId = await this.homeShopId(actorId);
    const email = this.normalizeEmail(dto.email);
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new DomainError(409, 'email_taken', 'Cette adresse e-mail est déjà utilisée.');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    try {
      const user = await this.prisma.user.create({
        data: { shopId, name: dto.name.trim(), email, passwordHash, role: 'SELLER' satisfies Role },
      });
      const shop = await this.prisma.shop.findUnique({ where: { id: shopId } });
      await this.audit.log(this.prisma, shopId, null, {
        action: 'user.create',
        entityType: 'user',
        entityId: user.id,
        summary: `Compte vendeur créé : ${user.name} (${user.email})`,
      });
      return this.toUserDto(user, shop?.name ?? '');
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new DomainError(409, 'email_taken', 'Cette adresse e-mail est déjà utilisée.');
      }
      throw error;
    }
  }

  async listUsers(actorId: string): Promise<UserDto[]> {
    const shopId = await this.homeShopId(actorId);
    const [shop, users] = await Promise.all([
      this.prisma.shop.findUnique({ where: { id: shopId } }),
      this.prisma.user.findMany({
        where: { shopId },
        include: { shops: { select: { shopId: true } } },
        orderBy: [{ role: 'asc' }, { name: 'asc' }],
      }),
    ]);
    return users.map((user) => this.toUserDto(user, shop?.name ?? ''));
  }

  /** Donne ou retire l'accès d'un vendeur aux points de vente du compte (patron). */
  async setUserShops(actorId: string, userId: string, shopIds: string[]): Promise<UserDto> {
    const homeId = await this.homeShopId(actorId);
    const target = await this.prisma.user.findFirst({
      where: { id: userId, shopId: homeId },
      include: { shop: true, shops: { select: { shopId: true } } },
    });
    if (!target) throw new DomainError(404, 'user_not_found', 'Utilisateur introuvable.');
    if (target.role === 'OWNER') {
      throw new DomainError(400, 'owner_shops', 'Le patron a déjà accès à tous les points de vente.');
    }

    const ownerLinks = await this.prisma.userShop.findMany({ where: { userId: actorId }, select: { shopId: true } });
    const allowed = new Set<string>([homeId, ...ownerLinks.map((link) => link.shopId)]);
    const requested = Array.from(new Set(shopIds)).filter((id) => allowed.has(id) && id !== homeId);

    await this.prisma.$transaction([
      this.prisma.userShop.deleteMany({ where: { userId: target.id, shopId: { not: homeId } } }),
      ...requested.map((shopId) =>
        this.prisma.userShop.upsert({
          where: { userId_shopId: { userId: target.id, shopId } },
          create: { userId: target.id, shopId },
          update: {},
        }),
      ),
    ]);

    const shops = await this.prisma.shop.findMany({
      where: { id: { in: [homeId, ...requested] } },
      select: { id: true, name: true },
    });
    const names = [homeId, ...requested].map((id) => shops.find((shop) => shop.id === id)?.name).filter(Boolean);
    await this.audit.log(this.prisma, homeId, actorId, {
      action: 'user.shops',
      entityType: 'user',
      entityId: target.id,
      summary: `Points de vente de ${target.name} : ${names.join(', ')}`,
      details: { shopIds: [homeId, ...requested] },
    });
    return this.toUserDto({ ...target, shops: requested.map((shopId) => ({ shopId })) }, target.shop.name);
  }

  async setUserActive(actorId: string, userId: string, active: boolean): Promise<UserDto> {
    if (actorId === userId) {
      throw new DomainError(400, 'cannot_disable_self', 'Vous ne pouvez pas désactiver votre propre compte.');
    }
    const shopId = await this.homeShopId(actorId);
    const user = await this.prisma.user.findFirst({
      where: { id: userId, shopId },
      include: { shop: true, shops: { select: { shopId: true } } },
    });
    if (!user) throw new DomainError(404, 'user_not_found', 'Utilisateur introuvable.');
    const updated = await this.prisma.user.update({ where: { id: user.id }, data: { active } });
    await this.audit.log(this.prisma, shopId, actorId, {
      action: 'user.active',
      entityType: 'user',
      entityId: user.id,
      summary: active ? `Compte vendeur réactivé : ${user.name}` : `Compte vendeur désactivé : ${user.name}`,
    });
    return this.toUserDto({ ...updated, shops: user.shops }, user.shop.name);
  }

  async resetUserPassword(actorId: string, userId: string, password: string): Promise<UserDto> {
    const shopId = await this.homeShopId(actorId);
    const user = await this.prisma.user.findFirst({
      where: { id: userId, shopId },
      include: { shop: true, shops: { select: { shopId: true } } },
    });
    if (!user) throw new DomainError(404, 'user_not_found', 'Utilisateur introuvable.');
    const passwordHash = await bcrypt.hash(password, 10);
    const updated = await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    await this.audit.log(this.prisma, shopId, null, {
      action: 'user.password-reset',
      entityType: 'user',
      entityId: user.id,
      summary: `Mot de passe réinitialisé pour ${user.name} (${user.email})`,
    });
    return this.toUserDto({ ...updated, shops: user.shops }, user.shop.name);
  }

  /** Points de vente accessibles : boutique principale + points ajoutés par le patron. */
  async listPoints(userId: string): Promise<ShopPointDto[]> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { shop: true, shops: { include: { shop: true } } },
    });
    if (!user) throw new DomainError(401, 'invalid_session', 'Session invalide.');
    const points: ShopPointDto[] = [
      { id: user.shop.id, name: user.shop.name, address: user.shop.address, isHome: true },
    ];
    for (const link of user.shops) {
      if (link.shopId === user.shopId) continue;
      points.push({ id: link.shop.id, name: link.shop.name, address: link.shop.address, isHome: false });
    }
    return points;
  }

  /** Crée un nouveau point de vente rattaché au compte du patron (sans basculer dessus). */
  async createPoint(userId: string, input: { name: string; address?: string | null }): Promise<ShopPointDto> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new DomainError(401, 'invalid_session', 'Session invalide.');
    if (user.role !== 'OWNER') {
      throw new DomainError(403, 'owner_only', 'Seul le patron peut créer un point de vente.');
    }
    const name = input.name?.trim();
    if (!name) throw new DomainError(400, 'invalid_shop', 'Le nom du point de vente est obligatoire.');
    const address = input.address?.trim() ? input.address.trim() : null;
    const shop = await this.prisma.shop.create({
      data: { name, address, userShops: { create: { userId } } },
    });
    await this.audit.log(this.prisma, user.shopId, userId, {
      action: 'shop.create',
      entityType: 'shop',
      entityId: shop.id,
      summary: `Point de vente créé : ${shop.name}`,
    });
    return { id: shop.id, name: shop.name, address: shop.address, isHome: false };
  }

  /** Bascule la session sur un autre point de vente accessible (nouveau jeton). */
  async switchShop(userId: string, shopId: string): Promise<AuthResponse> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: { shop: true } });
    if (!user || !user.active) throw new DomainError(401, 'invalid_session', 'Session invalide.');
    let target: { id: string; name: string } = user.shop;
    if (shopId !== user.shopId) {
      const access = await this.prisma.userShop.findUnique({
        where: { userId_shopId: { userId, shopId } },
        include: { shop: true },
      });
      if (!access) throw new DomainError(403, 'shop_forbidden', 'Vous n’avez pas accès à ce point de vente.');
      target = access.shop;
    }
    return this.issueSession({ ...user, shopId: target.id, shop: { name: target.name } });
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new DomainError(401, 'invalid_session', 'Session invalide.');
    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) throw new DomainError(400, 'invalid_password', 'Le mot de passe actuel est incorrect.');
    const same = await bcrypt.compare(newPassword, user.passwordHash);
    if (same) throw new DomainError(400, 'same_password', 'Le nouveau mot de passe doit être différent de l’actuel.');
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
  }

  private async sendResetEmail(to: string, link: string): Promise<boolean> {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.MAIL_FROM;
    if (!apiKey || !from) return false;
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from,
          to: [to],
          subject: 'Duka — réinitialisation de votre mot de passe',
          text: `Bonjour,\n\nPour choisir un nouveau mot de passe Duka, ouvrez ce lien (valable 30 minutes) :\n${link}\n\nSi vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.`,
        }),
      });
      if (!response.ok) {
        this.logger.warn(`Envoi de l’e-mail de réinitialisation refusé (${response.status}).`);
        return false;
      }
      return true;
    } catch (error) {
      this.logger.warn(`Envoi de l’e-mail de réinitialisation impossible : ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }

  /**
   * Demande de réinitialisation : envoie un lien par e-mail si le service
   * d'e-mail est configuré (RESEND_API_KEY + MAIL_FROM). Sinon, écrit le lien
   * dans les journaux du serveur et l'interface invite à contacter le support.
   */
  async forgotPassword(emailRaw: string): Promise<{ emailConfigured: boolean }> {
    const email = this.normalizeEmail(emailRaw);
    const configured = await this.emailConfigured();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && user.active) {
      const token = randomBytes(32).toString('hex');
      const now = new Date();
      await this.prisma.passwordReset.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(token),
          expiresAt: new Date(now.getTime() + RESET_TTL_MS),
        },
      });
      const base = (process.env.WEB_ORIGIN ?? 'http://localhost:3000').split(',')[0].trim().replace(/\.$/, '').replace(/\*$/, '').replace(/\/+$/, '');
      const link = `${base || 'http://localhost:3000'}/reset-password?token=${token}`;
      if (configured) {
        const sent = await this.sendResetEmail(user.email, link);
        if (!sent) this.logger.warn(`Lien de réinitialisation non envoyé pour ${user.email} : ${link}`);
      } else {
        // Sans service d'e-mail, le lien reste disponible pour l'administrateur dans les journaux.
        this.logger.log(`Lien de réinitialisation pour ${user.email} : ${link}`);
      }
    }
    return { emailConfigured: configured };
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const record = await this.prisma.passwordReset.findFirst({
      where: { tokenHash: hashToken(token), usedAt: null, expiresAt: { gt: new Date() } },
    });
    if (!record) {
      throw new DomainError(400, 'invalid_token', 'Ce lien de réinitialisation est invalide ou expiré.');
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      this.prisma.passwordReset.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    ]);
  }
}
