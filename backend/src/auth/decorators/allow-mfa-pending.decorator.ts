import { SetMetadata } from '@nestjs/common';

export const ALLOW_MFA_PENDING_KEY = 'allowMfaPending';

/** Autorise un token « MFA en attente » (mot de passe validé, code TOTP pas encore saisi). */
export const AllowMfaPending = (): MethodDecorator & ClassDecorator =>
  SetMetadata(ALLOW_MFA_PENDING_KEY, true);
