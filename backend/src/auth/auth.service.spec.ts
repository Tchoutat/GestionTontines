import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import * as speakeasy from 'speakeasy';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';

type MockPrisma = {
  user: {
    findUnique: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
  };
  refreshToken: {
    findUnique: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
  };
};

function buildUser(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'user-1',
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@gct.local',
    phone: null,
    passwordHash: 'hash',
    totpSecret: null,
    mfaEnabled: false,
    platformRole: 'USER',
    photoUrl: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('AuthService', () => {
  let prisma: MockPrisma;
  let jwt: { signAsync: jest.Mock };
  let service: AuthService;

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
      refreshToken: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    };
    jwt = { signAsync: jest.fn().mockResolvedValue('signed.jwt.token') };
    service = new AuthService(prisma as unknown as PrismaService, jwt as any);
    prisma.refreshToken.create.mockResolvedValue({});
  });

  describe('register', () => {
    it('rejects a duplicate e-mail', async () => {
      prisma.user.findUnique.mockResolvedValue(buildUser());
      await expect(
        service.register({
          firstName: 'Ada',
          lastName: 'Lovelace',
          email: 'ada@gct.local',
          password: 'Password1!',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('creates a user with a hashed password and issues tokens', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      const created = buildUser({ email: 'new@gct.local' });
      prisma.user.create.mockResolvedValue(created);

      const result = await service.register({
        firstName: '  Ada  ',
        lastName: '  Lovelace ',
        email: 'NEW@gct.local',
        password: 'Password1!',
      });

      expect(prisma.user.create).toHaveBeenCalledTimes(1);
      const data = prisma.user.create.mock.calls[0][0].data;
      expect(data.email).toBe('new@gct.local');
      expect(data.firstName).toBe('Ada');
      expect(data.passwordHash).not.toBe('Password1!');
      expect(await bcrypt.compare('Password1!', data.passwordHash)).toBe(true);

      expect(result.accessToken).toBe('signed.jwt.token');
      expect(result.refreshToken).toMatch(/^[a-f0-9]{96}$/);
      expect(result.user).toEqual({
        id: created.id,
        email: created.email,
        firstName: created.firstName,
        lastName: created.lastName,
        platformRole: created.platformRole,
        mfaEnabled: created.mfaEnabled,
      });
      expect(prisma.refreshToken.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('login', () => {
    it('rejects an unknown e-mail', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.login({ email: 'ghost@gct.local', password: 'x' })).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('rejects an invalid password', async () => {
      const passwordHash = await bcrypt.hash('correct-password', 12);
      prisma.user.findUnique.mockResolvedValue(buildUser({ passwordHash }));
      await expect(
        service.login({ email: 'ada@gct.local', password: 'wrong-password' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('issues tokens directly when MFA is disabled', async () => {
      const passwordHash = await bcrypt.hash('correct-password', 12);
      prisma.user.findUnique.mockResolvedValue(buildUser({ passwordHash, mfaEnabled: false }));

      const result = await service.login({ email: 'ada@gct.local', password: 'correct-password' });

      expect(result).toHaveProperty('accessToken');
      expect(result).toHaveProperty('refreshToken');
      expect(prisma.refreshToken.create).toHaveBeenCalledTimes(1);
    });

    it('returns a pending token when MFA is enabled, without issuing a refresh token', async () => {
      const passwordHash = await bcrypt.hash('correct-password', 12);
      prisma.user.findUnique.mockResolvedValue(
        buildUser({ passwordHash, mfaEnabled: true, totpSecret: 'SECRET' }),
      );

      const result = await service.login({ email: 'ada@gct.local', password: 'correct-password' });

      expect(result).toEqual({ mfaRequired: true, pendingToken: 'signed.jwt.token' });
      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
      const [, options] = jwt.signAsync.mock.calls[0];
      expect(options).toEqual({ expiresIn: '5m' });
    });
  });

  describe('verifyMfa', () => {
    it('rejects when MFA is not configured for the user', async () => {
      prisma.user.findUnique.mockResolvedValue(buildUser({ mfaEnabled: false, totpSecret: null }));
      await expect(service.verifyMfa('user-1', { token: '123456' })).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('rejects an invalid TOTP code', async () => {
      const secret = speakeasy.generateSecret().base32;
      prisma.user.findUnique.mockResolvedValue(buildUser({ mfaEnabled: true, totpSecret: secret }));
      await expect(service.verifyMfa('user-1', { token: '000000' })).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('issues tokens for a valid TOTP code', async () => {
      const secret = speakeasy.generateSecret().base32;
      const token = speakeasy.totp({ secret, encoding: 'base32' });
      prisma.user.findUnique.mockResolvedValue(buildUser({ mfaEnabled: true, totpSecret: secret }));

      const result = await service.verifyMfa('user-1', { token });

      expect(result).toHaveProperty('accessToken');
      expect(prisma.refreshToken.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('setupMfa / activateMfa', () => {
    it('generates a pending TOTP secret without enabling MFA yet', async () => {
      prisma.user.findUnique.mockResolvedValue(buildUser());
      prisma.user.update.mockResolvedValue({});

      const result = await service.setupMfa('user-1');

      expect(result.secret).toEqual(expect.any(String));
      expect(result.qrDataUrl).toMatch(/^data:image\/png;base64,/);
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { totpSecret: result.secret, mfaEnabled: false },
      });
    });

    it('rejects activation before setup', async () => {
      prisma.user.findUnique.mockResolvedValue(buildUser({ totpSecret: null }));
      await expect(service.activateMfa('user-1', { token: '123456' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('rejects activation with an invalid code', async () => {
      const secret = speakeasy.generateSecret().base32;
      prisma.user.findUnique.mockResolvedValue(buildUser({ totpSecret: secret }));
      await expect(service.activateMfa('user-1', { token: '000000' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('enables MFA once the code is verified', async () => {
      const secret = speakeasy.generateSecret().base32;
      const token = speakeasy.totp({ secret, encoding: 'base32' });
      prisma.user.findUnique.mockResolvedValue(buildUser({ totpSecret: secret }));
      prisma.user.update.mockResolvedValue({});

      const result = await service.activateMfa('user-1', { token });

      expect(result).toEqual({ mfaEnabled: true });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { mfaEnabled: true },
      });
    });
  });

  describe('refresh', () => {
    it('rejects when no refresh token is provided', async () => {
      await expect(service.refresh(undefined)).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rejects an unknown refresh token', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(null);
      await expect(service.refresh('unknown-token')).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rejects a revoked refresh token', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: 'rt-1',
        userId: 'user-1',
        revokedAt: new Date(),
        expiresAt: new Date(Date.now() + 1000),
      });
      await expect(service.refresh('revoked-token')).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rejects an expired refresh token', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: 'rt-1',
        userId: 'user-1',
        revokedAt: null,
        expiresAt: new Date(Date.now() - 1000),
      });
      await expect(service.refresh('expired-token')).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rotates the refresh token and issues a new access token', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue({
        id: 'rt-1',
        userId: 'user-1',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 1000 * 60),
      });
      prisma.user.findUnique.mockResolvedValue(buildUser());
      prisma.refreshToken.update.mockResolvedValue({});

      const result = await service.refresh('valid-token');

      expect(prisma.refreshToken.update).toHaveBeenCalledWith({
        where: { id: 'rt-1' },
        data: { revokedAt: expect.any(Date) },
      });
      expect(result).toHaveProperty('accessToken');
      expect(prisma.refreshToken.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('logout', () => {
    it('is a no-op when no refresh token is present', async () => {
      const result = await service.logout(undefined);
      expect(result).toEqual({ ok: true });
      expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();
    });

    it('revokes the matching refresh token', async () => {
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });
      const result = await service.logout('some-token');
      expect(result).toEqual({ ok: true });
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { tokenHash: expect.any(String), revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
    });
  });
});
