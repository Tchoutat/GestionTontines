import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class CyclesService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  async listForGroup(groupId: string) {
    const cycles = await this.prisma.cycle.findMany({
      where: { groupId },
      orderBy: { number: 'asc' },
      include: {
        beneficiary: { include: { user: { select: { firstName: true, lastName: true } } } },
        _count: { select: { contributions: true } },
      },
    });

    const sums = await this.prisma.contribution.groupBy({
      by: ['cycleId'],
      where: { cycle: { groupId } },
      _sum: { amountDue: true, amountPaid: true, penaltyApplied: true },
    });
    const sumByCycle = new Map(sums.map((s) => [s.cycleId, s._sum]));

    return cycles.map((c) => {
      const s = sumByCycle.get(c.id);
      return {
        ...c,
        totalDue: Number(s?.amountDue ?? 0),
        totalPaid: Number(s?.amountPaid ?? 0),
        totalPenalties: Number(s?.penaltyApplied ?? 0),
      };
    });
  }

  async getDetail(groupId: string, cycleId: string, currentUserRole: string | null = null) {
    const cycle = await this.prisma.cycle.findFirst({
      where: { id: cycleId, groupId },
      include: {
        group: true,
        beneficiary: { include: { user: true } },
        contributions: {
          include: {
            member: { include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } } },
          },
          orderBy: { member: { joinedAt: 'asc' } },
        },
        distributions: true,
      },
    });
    if (!cycle) throw new NotFoundException();
    return { ...cycle, currentUserRole };
  }

  async update(
    actorUserId: string,
    groupId: string,
    cycleId: string,
    dto: { startDate?: Date; endDate?: Date },
  ) {
    const cycle = await this.prisma.cycle.findFirst({ where: { id: cycleId, groupId } });
    if (!cycle) throw new NotFoundException();
    if (cycle.status === 'DISTRIBUTED' || cycle.status === 'CLOSED') {
      throw new BadRequestException('Impossible de modifier un cycle déjà distribué');
    }

    const newStart = dto.startDate ?? cycle.startDate;
    const newEnd = dto.endDate ?? cycle.endDate;
    if (newEnd <= newStart) {
      throw new BadRequestException("L'échéance doit être strictement postérieure à la date de début");
    }

    const updated = await this.prisma.cycle.update({
      where: { id: cycleId },
      data: { startDate: newStart, endDate: newEnd },
    });

    await this.audit.log({
      userId: actorUserId,
      action: 'cycle.dates_updated',
      entityType: 'Cycle',
      entityId: cycleId,
      payload: {
        before: { startDate: cycle.startDate, endDate: cycle.endDate },
        after: { startDate: updated.startDate, endDate: updated.endDate },
      },
    });

    return updated;
  }

  async open(actorUserId: string, groupId: string, cycleId: string) {
    const cycle = await this.prisma.cycle.findFirst({ where: { id: cycleId, groupId } });
    if (!cycle) throw new NotFoundException();
    if (cycle.status !== 'SCHEDULED') {
      throw new BadRequestException('Le cycle n\'est pas à l\'état SCHEDULED');
    }

    const members = await this.prisma.groupMember.findMany({
      where: { groupId, status: 'ACTIVE', isContributor: true },
    });
    const group = await this.prisma.group.findUniqueOrThrow({ where: { id: groupId } });

    // skipDuplicates : si certains membres ont déjà une ligne (créée à la
    // création du groupe ou à l'acceptation d'invitation), on complète sans
    // dupliquer grâce à la contrainte unique (cycleId, memberId).
    await this.prisma.contribution.createMany({
      data: members.map((m) => ({
        cycleId,
        memberId: m.id,
        amountDue: group.contributionAmount,
      })),
      skipDuplicates: true,
    });

    const updated = await this.prisma.cycle.update({
      where: { id: cycleId },
      data: { status: 'OPEN' },
    });
    await this.audit.log({
      userId: actorUserId,
      action: 'cycle.opened',
      entityType: 'Cycle',
      entityId: cycleId,
      payload: { number: cycle.number, memberCount: members.length },
    });
    return updated;
  }
}
