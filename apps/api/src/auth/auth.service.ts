import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, Shop, User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { AuthResponse, Role, UserDto } from '@gestion/shared';
import { DomainError } from '../common/errors';
import { DemoSeeder } from '../demo/demo.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSellerDto, LoginDto, RegisterDto } from './dto';

type UserWithShop = User & { shop: Shop };

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly demoSeeder: DemoSeeder,
  ) {}

  private toUserDto(user: User, shopName: string): UserDto {
    return { id: user.id, name: user.name, email: user.email, role: user.role, shopName };
  }

  private issueSession(user: UserWithShop): AuthResponse {
    const token = this.jwt.sign({ sub: user.id, shopId: user.shopId, role: user.role, name: user.name });
    return { token, user: this.toUserDto(user, user.shop.name) };
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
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
      throw new DomainError(401, 'invalid_credentials', 'E-mail ou mot de passe incorrect.');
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

  async createSeller(shopId: string, dto: CreateSellerDto): Promise<UserDto> {
    const email = this.normalizeEmail(dto.email);
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new DomainError(409, 'email_taken', 'Cette adresse e-mail est déjà utilisée.');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    try {
      const user = await this.prisma.user.create({
        data: { shopId, name: dto.name.trim(), email, passwordHash, role: 'SELLER' satisfies Role },
      });
      return this.toUserDto(user, '');
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new DomainError(409, 'email_taken', 'Cette adresse e-mail est déjà utilisée.');
      }
      throw error;
    }
  }
}
