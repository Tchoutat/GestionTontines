import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { UpdateMemberDto } from './dto/member.dto';

@Injectable()
export class MembersService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  listForGroup(groupId: string) {
    return this.prisma.groupMember.findMany({
      where: { groupId },
      include: {
        user: {
          select: { id: true, firstName: true, lastName: true, email: true, phone: true, photoUrl: true },
        },
      },
      orderBy: { joinedAt: 'asc' },
    });
  }

  async myContributions(groupId: string, userId: string) {
    const member = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });
    if (!member) throw new NotFoundException();

    return this.prisma.contribution.findMany({
      where: { memberId: member.id },
      include: {
        cycle: { select: { id: true, number: true, startDate: true, endDate: true, status: true } },
      },
      orderBy: { cycle: { number: 'asc' } },
    });
  }

  /**
   * Positions ouvertes d'un membre dans le groupe : tout ce qui reste dû, toutes
   * sources confondues (cotisations de cycle, cas de solidarité, pénalités
   * manuelles, manque sur le fond de caisse minimum).
   */
  async openPositions(groupId: string, userId: string) {
    const member = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });
    if (!member) throw new NotFoundException();

    const [contributions, caseContributions, manualPenalties, group, cashMovements] =
      await Promise.all([
        this.prisma.contribution.findMany({
          where: { memberId: member.id, status: { in: ['PENDING', 'PARTIAL', 'LATE'] } },
          include: { cycle: { select: { number: true, endDate: true } } },
          orderBy: { cycle: { number: 'asc' } },
        }),
        this.prisma.solidarityCaseContribution.findMany({
          where: { memberId: member.id, status: { in: ['PENDING', 'PARTIAL', 'LATE'] } },
          include: { solidarityCase: { select: { id: true, title: true, dueDate: true } } },
        }),
        this.prisma.penaltyMovement.findMany({
          where: { groupId, memberId: member.id, kind: 'CREDIT' },
        }),
        this.prisma.group.findUniqueOrThrow({
          where: { id: groupId },
          select: { currency: true, cashAccountMinimum: true },
        }),
        this.prisma.memberCashMovement.findMany({ where: { groupId, memberId: member.id } }),
      ]);

    const cycleContributions = contributions.map((c) => ({
      contributionId: c.id,
      cycleNumber: c.cycle.number,
      dueDate: c.cycle.endDate,
      remaining: round2(Number(c.amountDue) + Number(c.penaltyApplied) - Number(c.amountPaid)),
      status: c.status,
    }));

    const solidarityCases = caseContributions.map((c) => ({
      contributionId: c.id,
      caseId: c.solidarityCase.id,
      title: c.solidarityCase.title,
      dueDate: c.solidarityCase.dueDate,
      remaining: round2(Number(c.amountDue) + Number(c.penaltyApplied) - Number(c.amountPaid)),
      status: c.status,
    }));

    const manualPenaltiesOpen = manualPenalties
      .map((p) => ({
        movementId: p.id,
        reason: p.reason,
        remaining: round2(Number(p.amount) - Number(p.paidAmount)),
        createdAt: p.createdAt,
      }))
      .filter((p) => p.remaining > 0);

    const minimum = Number(group.cashAccountMinimum ?? 0);
    const cashBalance = round2(
      cashMovements.reduce(
        (sum, m) => sum + (m.kind === 'CREDIT' ? Number(m.amount) : -Number(m.amount)),
        0,
      ),
    );
    const cashShortfall = round2(Math.max(0, minimum - cashBalance));

    const totalOpen = round2(
      cycleContributions.reduce((s, c) => s + c.remaining, 0) +
        solidarityCases.reduce((s, c) => s + c.remaining, 0) +
        manualPenaltiesOpen.reduce((s, p) => s + p.remaining, 0),
    );

    return {
      currency: group.currency,
      cycleContributions,
      solidarityCases,
      manualPenalties: manualPenaltiesOpen,
      cashShortfall,
      totalOpen,
    };
  }

  async update(actorUserId: string, groupId: string, memberId: string, dto: UpdateMemberDto) {
    const member = await this.prisma.groupMember.findUnique({ where: { id: memberId } });
    if (!member || member.groupId !== groupId) throw new NotFoundException();
    if (member.role === 'ORGANIZER' && dto.role && dto.role !== 'ORGANIZER') {
      throw new ForbiddenException('Impossible de rétrograder l\'organisateur principal');
    }

    const updated = await this.prisma.groupMember.update({
      where: { id: memberId },
      data: {
        role: dto.role,
        status: dto.status,
        suspendedAt: dto.status === 'SUSPENDED' ? new Date() : undefined,
        suspensionReason: dto.status === 'SUSPENDED' ? dto.suspensionReason : null,
      },
    });

    await this.audit.log({
      userId: actorUserId,
      action: 'member.updated',
      entityType: 'GroupMember',
      entityId: memberId,
      payload: { before: member, after: updated },
    });

    return updated;
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
