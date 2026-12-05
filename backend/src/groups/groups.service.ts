import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GroupMemberRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateGroupDto, UpdateGroupDto } from './dto/group.dto';
import { buildCycleDates } from '../common/periodicity';

@Injectable()
export class GroupsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  async create(userId: string, dto: CreateGroupDto) {
    if (dto.type !== 'ROTATIVE') {
      throw new BadRequestException('Seule la tontine rotative est supportée dans ce MVP');
    }
    const cycles = buildCycleDates(dto.startDate, dto.periodicity, dto.plannedCycles);
    const group = await this.prisma.group.create({
      data: {
        name: dto.name,
        description: dto.description,
        photoUrl: dto.photoUrl,
        type: dto.type,
        currency: dto.currency,
        contributionAmount: dto.contributionAmount,
        periodicity: dto.periodicity,
        startDate: dto.startDate,
        plannedCycles: dto.plannedCycles,
        penaltyRule: (dto.penaltyRule ?? { type: 'NONE' }) as any,
        solidarityPercent: dto.solidarityPercent,
        drawMode: dto.drawMode,
        members: {
          create: {
            userId,
            role: GroupMemberRole.ORGANIZER,
            status: 'ACTIVE',
            isContributor: dto.organizerIsContributor ?? true,
          },
        },
        cycles: {
          create: cycles.map((c) => ({
            number: c.number,
            startDate: c.startDate,
            endDate: c.endDate,
            status: c.number === 1 ? 'OPEN' : 'SCHEDULED',
          })),
        },
      },
      include: { members: true, cycles: true },
    });

    // Le cycle 1 est OPEN dès la création : on crée la ligne de cotisation de
    // l'organisateur seulement s'il participe (isContributor).
    const firstCycle = group.cycles.find((c) => c.status === 'OPEN');
    const organizerMember = group.members[0];
    if (firstCycle && organizerMember && organizerMember.isContributor) {
      await this.prisma.contribution.create({
        data: {
          cycleId: firstCycle.id,
          memberId: organizerMember.id,
          amountDue: dto.contributionAmount,
        },
      });
    }

    await this.audit.log({
      userId,
      action: 'group.created',
      entityType: 'Group',
      entityId: group.id,
      payload: { name: group.name, plannedCycles: group.plannedCycles },
    });

    return group;
  }

  async listForUser(userId: string, platformRole: 'SUPER_ADMIN' | 'ORGANIZER' | 'USER' = 'USER') {
    const where = platformRole === 'SUPER_ADMIN' ? {} : { members: { some: { userId } } };
    return this.prisma.group.findMany({
      where,
      include: {
        _count: { select: { members: true, cycles: true } },
        members: {
          where: { userId },
          select: { role: true },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(
    userId: string,
    groupId: string,
    platformRole: 'SUPER_ADMIN' | 'ORGANIZER' | 'USER' = 'USER',
  ) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      include: {
        members: { include: { user: { select: { id: true, firstName: true, lastName: true, email: true, photoUrl: true } } } },
        cycles: { orderBy: { number: 'asc' } },
      },
    });
    if (!group) throw new NotFoundException();
    const isMember = group.members.some((m) => m.userId === userId);
    if (!isMember && platformRole !== 'SUPER_ADMIN') {
      throw new ForbiddenException();
    }
    return group;
  }

  async update(userId: string, groupId: string, dto: UpdateGroupDto) {
    const updated = await this.prisma.group.update({
      where: { id: groupId },
      data: {
        name: dto.name,
        description: dto.description,
        photoUrl: dto.photoUrl,
        penaltyRule: dto.penaltyRule ? (dto.penaltyRule as any) : undefined,
        drawMode: dto.drawMode,
        solidarityPercent: dto.solidarityPercent,
        cashAccountMinimum: dto.cashAccountMinimum,
      },
    });
    await this.audit.log({
      userId,
      action: 'group.updated',
      entityType: 'Group',
      entityId: groupId,
      payload: dto as any,
    });
    return updated;
  }

  async close(userId: string, groupId: string) {
    const group = await this.prisma.group.update({
      where: { id: groupId },
      data: { status: 'CLOSED' },
    });
    await this.audit.log({
      userId,
      action: 'group.closed',
      entityType: 'Group',
      entityId: groupId,
    });
    return group;
  }

  /**
   * Suppression définitive d'un groupe et de toutes ses données (cycles,
   * cotisations, distributions, invitations) via cascade Prisma.
   * L'audit log est écrit AVANT la suppression et conservé séparément.
   */
  async remove(userId: string, groupId: string) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      include: { _count: { select: { members: true, cycles: true } } },
    });
    if (!group) throw new NotFoundException();

    await this.audit.log({
      userId,
      action: 'group.deleted',
      entityType: 'Group',
      entityId: groupId,
      payload: {
        name: group.name,
        memberCount: group._count.members,
        cycleCount: group._count.cycles,
        deletedAt: new Date().toISOString(),
      },
    });

    await this.prisma.group.delete({ where: { id: groupId } });
    return { ok: true, deletedGroupId: groupId };
  }

  async dashboard(
    userId: string,
    groupId: string,
    platformRole: 'SUPER_ADMIN' | 'ORGANIZER' | 'USER' = 'USER',
  ) {
    const group = await this.findOne(userId, groupId, platformRole);
    const currentCycle = group.cycles.find((c) => c.status === 'OPEN' || c.status === 'COLLECTING');
    const [contribStats, totalsForCycle] = currentCycle
      ? await Promise.all([
          this.prisma.contribution.groupBy({
            by: ['status'],
            where: { cycleId: currentCycle.id },
            _count: { status: true },
          }),
          this.prisma.contribution.aggregate({
            where: { cycleId: currentCycle.id },
            _sum: { amountDue: true, amountPaid: true, penaltyApplied: true },
          }),
        ])
      : [[], { _sum: { amountDue: null, amountPaid: null, penaltyApplied: null } }];

    const totalDistributed = await this.prisma.distribution.aggregate({
      where: { cycle: { groupId }, status: 'PAID' },
      _sum: { amount: true },
    });
    // Cotisations principales versées, hors pénalités (cf. DistributionsService.preview
    // pour le même raisonnement : amountPaid peut inclure une pénalité réglée en même
    // temps que la cotisation, il ne faut pas la compter dans le total cotisé).
    const allContributions = await this.prisma.contribution.findMany({
      where: { cycle: { groupId } },
      select: { amountPaid: true, amountDue: true },
    });
    const totalContributed = allContributions.reduce(
      (sum, c) => sum + Math.min(Number(c.amountPaid), Number(c.amountDue)),
      0,
    );

    return {
      group: {
        id: group.id,
        name: group.name,
        currency: group.currency,
        contributionAmount: group.contributionAmount,
        periodicity: group.periodicity,
        status: group.status,
      },
      members: {
        total: group.members.length,
        active: group.members.filter((m) => m.status === 'ACTIVE' && m.isContributor).length,
      },
      currentCycle: currentCycle
        ? {
            id: currentCycle.id,
            number: currentCycle.number,
            status: currentCycle.status,
            endDate: currentCycle.endDate,
            contribStats,
            totalDue: Number(totalsForCycle._sum.amountDue ?? 0),
            totalPaid: Number(totalsForCycle._sum.amountPaid ?? 0),
            totalPenalties: Number(totalsForCycle._sum.penaltyApplied ?? 0),
          }
        : null,
      totalDistributed: Number(totalDistributed._sum.amount ?? 0),
      totalContributed,
    };
  }
}
