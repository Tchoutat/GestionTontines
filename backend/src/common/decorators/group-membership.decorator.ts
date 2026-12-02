import { ExecutionContext, createParamDecorator } from '@nestjs/common';
import { GroupMember } from '@prisma/client';

/**
 * Renvoie le `GroupMember` (rôle, statut, ordre…) du user courant dans le groupe.
 * Renseigné par GroupRoleGuard via req.groupMembership.
 */
export const CurrentGroupMembership = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): GroupMember | null => {
    const req = ctx.switchToHttp().getRequest();
    return (req.groupMembership as GroupMember | undefined) ?? null;
  },
);
