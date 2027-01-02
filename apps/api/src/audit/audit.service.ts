import { Injectable, Module } from '@nestjs/common';
import { Controller, Get, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditLogDto } from '@gestion/shared';
import { AuthUser } from '../common/auth.types';
import { CurrentUser, Roles } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

export interface AuditEntry {
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  details?: Record<string, unknown>;
}

type DbClient = Prisma.TransactionClient;

@Injectable()
export class AuditService {
  private readonly names = new Map<string, string>();

  constructor(private readonly prisma: PrismaService) {}

  /** Écrit une ligne d'audit. N'interrompt jamais l'opération métier en cours. */
  async log(
    client: DbClient,
    shopId: string,
    userId: string | null | undefined,
    entry: AuditEntry,
  ): Promise<void> {
    try {
      let userName = 'Système';
      if (userId) {
        const cached = this.names.get(userId);
        if (cached) {
          userName = cached;
        } else {
          const user = await client.user.findUnique({ where: { id: userId }, select: { name: true } });
          userName = user?.name ?? 'Utilisateur';
          if (user) this.names.set(userId, user.name);
        }
      }
      await client.auditLog.create({
        data: {
          shopId,
          userId: userId ?? null,
          userName,
          action: entry.action,
          entityType: entry.entityType,
          entityId: entry.entityId ?? null,
          summary: entry.summary,
          details: entry.details ? (entry.details as Prisma.InputJsonValue) : undefined,
        },
      });
    } catch {
      // Le journal ne doit jamais bloquer une vente ou un ajustement.
    }
  }

  async list(
    shopId: string,
    filters: { from?: string; to?: string; action?: string; search?: string },
  ): Promise<AuditLogDto[]> {
    const where: Prisma.AuditLogWhereInput = { shopId };
    if (filters.action) where.action = filters.action;
    if (filters.from || filters.to) {
      where.createdAt = {};
      if (filters.from && !Number.isNaN(Date.parse(filters.from))) where.createdAt.gte = new Date(filters.from);
      if (filters.to && !Number.isNaN(Date.parse(filters.to))) where.createdAt.lte = new Date(filters.to);
    }
    if (filters.search?.trim()) {
      const search = filters.search.trim();
      where.OR = [
        { summary: { contains: search, mode: 'insensitive' } },
        { userName: { contains: search, mode: 'insensitive' } },
      ];
    }
    const logs = await this.prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    return logs.map((log) => ({
      id: log.id,
      userId: log.userId,
      userName: log.userName,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      summary: log.summary,
      details: (log.details && typeof log.details === 'object' ? log.details : null) as Record<string, unknown> | null,
      createdAt: log.createdAt.toISOString(),
    }));
  }
}

@Controller('audit')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Roles('OWNER')
  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('action') action?: string,
    @Query('search') search?: string,
  ): Promise<AuditLogDto[]> {
    return this.audit.list(user.shopId, { from, to, action, search });
  }
}

@Module({
  controllers: [AuditController],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
