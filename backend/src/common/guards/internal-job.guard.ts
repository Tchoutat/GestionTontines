import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';

/**
 * Protège les endpoints destinés à être appelés par un déclencheur externe
 * (Cloud Scheduler) plutôt que par un utilisateur authentifié. Exige l'en-tête
 * `X-Internal-Job-Secret` égal à `INTERNAL_JOBS_SECRET` ; refuse tout si cette
 * variable d'environnement n'est pas définie (pas de secret = pas d'accès).
 */
@Injectable()
export class InternalJobGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.INTERNAL_JOBS_SECRET;
    if (!expected) {
      throw new UnauthorizedException('INTERNAL_JOBS_SECRET non configuré');
    }
    const req = context.switchToHttp().getRequest();
    const provided = req.headers['x-internal-job-secret'];
    if (provided !== expected) {
      throw new UnauthorizedException('Secret interne invalide');
    }
    return true;
  }
}
