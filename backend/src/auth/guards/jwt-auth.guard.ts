import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ALLOW_MFA_PENDING_KEY } from '../decorators/allow-mfa-pending.decorator';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const ok = (await super.canActivate(context)) as boolean;
    if (!ok) return false;

    // Un token émis après le mot de passe mais avant le code TOTP (mfaPassed=false)
    // ne donne accès qu'aux routes explicitement marquées @AllowMfaPending().
    const user = context.switchToHttp().getRequest().user as { mfaPassed?: boolean } | undefined;
    const allowPending = this.reflector.getAllAndOverride<boolean>(ALLOW_MFA_PENDING_KEY, targets);
    if (user?.mfaPassed !== true && !allowPending) {
      throw new UnauthorizedException('Vérification MFA requise');
    }
    return true;
  }
}
