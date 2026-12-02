import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, tap } from 'rxjs';
import { AuditService } from './audit.service';

export const AUDIT_META = 'auditAction';

export interface AuditMeta {
  action: string;
  entityType: string;
  extractEntityId?: (req: any, body: any, result: any) => string | undefined;
}

export const Audited =
  (meta: AuditMeta): MethodDecorator =>
  (_target, _key, descriptor) => {
    Reflect.defineMetadata(AUDIT_META, meta, descriptor.value as object);
    return descriptor;
  };

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector, private readonly audit: AuditService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const meta = this.reflector.get<AuditMeta | undefined>(AUDIT_META, ctx.getHandler());
    if (!meta) return next.handle();

    const req = ctx.switchToHttp().getRequest();
    return next.handle().pipe(
      tap((result: any) => {
        void this.audit.log({
          userId: req.user?.sub,
          action: meta.action,
          entityType: meta.entityType,
          entityId: meta.extractEntityId?.(req, req.body, result) ?? result?.id,
          payload: { params: req.params, body: sanitize(req.body) },
          ipAddress: req.ip,
          userAgent: req.headers['user-agent'],
        });
      }),
    );
  }
}

function sanitize(obj: unknown): unknown {
  if (!obj || typeof obj !== 'object') return obj;
  const clone: Record<string, unknown> = { ...(obj as Record<string, unknown>) };
  for (const key of ['password', 'currentPassword', 'newPassword', 'token', 'refreshToken']) {
    if (key in clone) clone[key] = '[redacted]';
  }
  return clone;
}
