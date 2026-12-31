import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';

function contextFor(user: unknown): ExecutionContext {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

function guardWith(required: string[] | undefined): RolesGuard {
  const reflector = { getAllAndOverride: () => required } as unknown as Reflector;
  return new RolesGuard(reflector);
}

describe('RolesGuard', () => {
  it('laisse passer quand aucun rôle n’est exigé', () => {
    expect(guardWith(undefined).canActivate(contextFor(undefined))).toBe(true);
  });

  it('autorise le patron sur une route patron', () => {
    const user = { userId: 'u1', shopId: 's1', role: 'OWNER', name: 'Patron' };
    expect(guardWith(['OWNER']).canActivate(contextFor(user))).toBe(true);
  });

  it('refuse le vendeur sur une route patron', () => {
    const user = { userId: 'u2', shopId: 's1', role: 'SELLER', name: 'Vendeur' };
    expect(() => guardWith(['OWNER']).canActivate(contextFor(user))).toThrow(ForbiddenException);
  });

  it('refuse un utilisateur absent', () => {
    expect(() => guardWith(['OWNER', 'SELLER']).canActivate(contextFor(undefined))).toThrow(ForbiddenException);
  });
});
