import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from './jwt-auth.guard';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ALLOW_MFA_PENDING_KEY } from '../decorators/allow-mfa-pending.decorator';

function buildContext(user: unknown): ExecutionContext {
  return {
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  const parentProto = Object.getPrototypeOf(JwtAuthGuard.prototype);
  let reflector: Reflector;
  let guard: JwtAuthGuard;
  let meta: Record<string, boolean>;

  beforeEach(() => {
    meta = {};
    reflector = { getAllAndOverride: jest.fn((key: string) => meta[key]) } as unknown as Reflector;
    guard = new JwtAuthGuard(reflector);
    jest.spyOn(parentProto, 'canActivate').mockResolvedValue(true);
  });

  afterEach(() => jest.restoreAllMocks());

  it('laisse passer les routes publiques sans valider le JWT', async () => {
    meta[IS_PUBLIC_KEY] = true;
    await expect(guard.canActivate(buildContext(undefined))).resolves.toBe(true);
    expect(parentProto.canActivate).not.toHaveBeenCalled();
  });

  it('accepte un token dont la MFA est validée', async () => {
    await expect(guard.canActivate(buildContext({ sub: 'u', mfaPassed: true }))).resolves.toBe(true);
  });

  it('refuse un token « MFA en attente » sur une route normale', async () => {
    await expect(guard.canActivate(buildContext({ sub: 'u', mfaPassed: false }))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('refuse un token sans champ mfaPassed', async () => {
    await expect(guard.canActivate(buildContext({ sub: 'u' }))).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('accepte un token « MFA en attente » sur une route @AllowMfaPending()', async () => {
    meta[ALLOW_MFA_PENDING_KEY] = true;
    await expect(guard.canActivate(buildContext({ sub: 'u', mfaPassed: false }))).resolves.toBe(true);
  });

  it('propage le refus du JWT lui-même', async () => {
    jest.spyOn(parentProto, 'canActivate').mockResolvedValue(false);
    await expect(guard.canActivate(buildContext(undefined))).resolves.toBe(false);
  });
});
