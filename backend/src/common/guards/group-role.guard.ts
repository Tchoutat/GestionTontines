import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GroupMemberRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export const GROUP_ROLES_KEY = 'groupRoles';
export const GroupRoles = (...roles: GroupMemberRole[]) => SetMetadata(GROUP_ROLES_KEY, roles);

@Injectable()
export class GroupRoleGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<GroupMemberRole[]>(GROUP_ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);

    const req = ctx.switchToHttp().getRequest();
    const user = req.user;
    if (!user) throw new ForbiddenException();

    const groupId: string | undefined = req.params.groupId ?? req.params.id;
    if (!groupId) return true;

    if (user.platformRole === 'SUPER_ADMIN') {
      req.groupMembership = { role: 'ORGANIZER', groupId };
      return true;
    }

    const membership = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId: user.sub } },
    });
    if (!membership || membership.status !== 'ACTIVE') {
      throw new ForbiddenException("Vous n'appartenez pas à ce groupe");
    }

    if (required && required.length > 0 && !required.includes(membership.role)) {
      throw new ForbiddenException('Rôle de groupe insuffisant pour cette action');
    }

    req.groupMembership = membership;
    return true;
  }
}
