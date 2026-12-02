import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as speakeasy from 'speakeasy';
import * as QRCode from 'qrcode';
import * as crypto from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto, MfaSetupVerifyDto, MfaVerifyDto, RegisterDto } from './dto/auth.dto';
import { User } from '@prisma/client';

const BCRYPT_ROUNDS = 12;
const REFRESH_TTL_DAYS = 7;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email.toLowerCase() } });
    if (existing) throw new ConflictException('E-mail déjà utilisé');

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const user = await this.prisma.user.create({
      data: {
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        email: dto.email.toLowerCase().trim(),
        phone: dto.phone?.trim(),
        passwordHash,
      },
    });

    return this.issueTokens(user, !user.mfaEnabled);
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email.toLowerCase() } });
    if (!user) throw new UnauthorizedException('Identifiants invalides');
    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('Identifiants invalides');

    if (user.mfaEnabled) {
      const pendingToken = await this.signMfaPending(user);
      return { mfaRequired: true, pendingToken };
    }

    return this.issueTokens(user, true);
  }

  async verifyMfa(userId: string, dto: MfaVerifyDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.mfaEnabled || !user.totpSecret) {
      throw new UnauthorizedException('MFA non configurée');
    }
    const valid = speakeasy.totp.verify({
      secret: user.totpSecret,
      encoding: 'base32',
      token: dto.token,
      window: 1,
    });
    if (!valid) throw new UnauthorizedException('Code MFA invalide');
    return this.issueTokens(user, true);
  }

  async setupMfa(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    const secret = speakeasy.generateSecret({
      name: `GCT (${user.email})`,
      issuer: 'GCT',
    });
    // Store tentatively; only activated after verification.
    await this.prisma.user.update({
      where: { id: user.id },
      data: { totpSecret: secret.base32, mfaEnabled: false },
    });
    const qrDataUrl = await QRCode.toDataURL(secret.otpauth_url ?? '');
    return { secret: secret.base32, otpauthUrl: secret.otpauth_url, qrDataUrl };
  }

  async activateMfa(userId: string, dto: MfaSetupVerifyDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.totpSecret) throw new BadRequestException('Initiez la configuration MFA d\'abord');
    const valid = speakeasy.totp.verify({
      secret: user.totpSecret,
      encoding: 'base32',
      token: dto.token,
      window: 1,
    });
    if (!valid) throw new BadRequestException('Code invalide');
    await this.prisma.user.update({ where: { id: user.id }, data: { mfaEnabled: true } });
    return { mfaEnabled: true };
  }

  async refresh(refreshToken: string | undefined | null) {
    if (!refreshToken) throw new UnauthorizedException('Refresh token manquant');
    const hash = this.hashToken(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hash } });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token invalide');
    }
    const user = await this.prisma.user.findUnique({ where: { id: stored.userId } });
    if (!user) throw new UnauthorizedException();
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });
    return this.issueTokens(user, true);
  }

  async logout(refreshToken: string | undefined) {
    if (!refreshToken) return { ok: true };
    const hash = this.hashToken(refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: hash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }

  private async issueTokens(user: User, mfaPassed: boolean) {
    const payload = {
      sub: user.id,
      email: user.email,
      platformRole: user.platformRole,
      mfaPassed,
    };
    const accessToken = await this.jwt.signAsync(payload);
    const refreshToken = crypto.randomBytes(48).toString('hex');
    const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(refreshToken),
        expiresAt,
      },
    });
    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        platformRole: user.platformRole,
        mfaEnabled: user.mfaEnabled,
      },
    };
  }

  private async signMfaPending(user: User) {
    return this.jwt.signAsync(
      { sub: user.id, email: user.email, platformRole: user.platformRole, mfaPassed: false },
      { expiresIn: '5m' },
    );
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }
}
