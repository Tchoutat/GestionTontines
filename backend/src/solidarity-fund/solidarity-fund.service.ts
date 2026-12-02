import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateSolidarityMovementDto } from './dto/solidarity-movement.dto';

@Injectable()
export class SolidarityFundService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  /**
   * Vue d'ensemble du fonds de solidarité d'un groupe :
   * - Crédits automatiques = solidarityPercent % × somme des cotisations payées
   * - Crédits manuels      = mouvements CREDIT saisis par l'organisateur
   * - Débits               = mouvements DEBIT (aides versées, retraits)
   * - Solde                = autoCredits + manualCredits − debits
   * - Par membre           = ce que chaque membre a apporté (auto) et reçu (debit)
   */
  async overview(groupId: string) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      select: { id: true, currency: true, solidarityPercent: true },
    });
    if (!group) throw new NotFoundException('Groupe introuvable');

    const solidarityPercent = Number(group.solidarityPercent ?? 0);

    // Crédits automatiques : pour chaque membre, sa contribution = amountPaid × % / 100.
    // On plafonne amountPaid à amountDue pour exclure toute pénalité réglée en même
    // temps que la cotisation (cf. GroupsService.dashboard / DistributionsService.preview
    // pour le même raisonnement : les pénalités ne doivent pas alimenter le fonds).
    const contributions = await this.prisma.contribution.findMany({
      where: { cycle: { groupId } },
      select: { memberId: true, amountPaid: true, amountDue: true },
    });
    const paidByMemberMap = new Map<string, number>();
    for (const c of contributions) {
      const principal = Math.min(Number(c.amountPaid), Number(c.amountDue));
      paidByMemberMap.set(c.memberId, (paidByMemberMap.get(c.memberId) ?? 0) + principal);
    }

    const totalAmountPaid = Array.from(paidByMemberMap.values()).reduce((sum, v) => sum + v, 0);
    const autoCredits = round2((totalAmountPaid * solidarityPercent) / 100);

    const [movementsAgg, movements] = await Promise.all([
      this.prisma.solidarityMovement.groupBy({
        by: ['kind'],
        where: { groupId },
        _sum: { amount: true },
      }),
      this.prisma.solidarityMovement.findMany({
        where: { groupId },
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: {
          performedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
          member: {
            include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
          },
        },
      }),
    ]);
    const manualCredits = Number(
      movementsAgg.find((m) => m.kind === 'CREDIT')?._sum.amount ?? 0,
    );
    const debits = Number(movementsAgg.find((m) => m.kind === 'DEBIT')?._sum.amount ?? 0);

    // Agrégation par membre : auto-contribution + crédits manuels − débits/aides reçues
    const members = await this.prisma.groupMember.findMany({
      where: { groupId },
      include: {
        user: { select: { id: true, firstName: true, lastName: true, email: true } },
      },
      orderBy: { joinedAt: 'asc' },
    });

    const manualByMember = await this.prisma.solidarityMovement.groupBy({
      by: ['memberId', 'kind'],
      where: { groupId, memberId: { not: null } },
      _sum: { amount: true },
    });
    const byMember = members.map((m) => {
      const paid = paidByMemberMap.get(m.id) ?? 0;
      const autoContrib = round2((paid * solidarityPercent) / 100);
      const manualCredit = Number(
        manualByMember.find((x) => x.memberId === m.id && x.kind === 'CREDIT')?._sum.amount ?? 0,
      );
      const aidReceived = Number(
        manualByMember.find((x) => x.memberId === m.id && x.kind === 'DEBIT')?._sum.amount ?? 0,
      );
      return {
        memberId: m.id,
        user: m.user,
        role: m.role,
        status: m.status,
        contribAuto: autoContrib,
        contribManual: manualCredit,
        contribTotal: round2(autoContrib + manualCredit),
        aidReceived,
        net: round2(autoContrib + manualCredit - aidReceived),
      };
    });

    return {
      groupId: group.id,
      currency: group.currency,
      solidarityPercent,
      balance: round2(autoCredits + manualCredits - debits),
      autoCredits,
      manualCredits,
      debits,
      totalContributionsCollected: round2(totalAmountPaid),
      movements,
      byMember,
    };
  }

  async addMovement(actorUserId: string, groupId: string, dto: CreateSolidarityMovementDto) {
    if (dto.memberId) {
      const member = await this.prisma.groupMember.findFirst({
        where: { id: dto.memberId, groupId },
      });
      if (!member) throw new BadRequestException("Ce membre n'appartient pas au groupe");
    }

    if (dto.kind === 'DEBIT') {
      const ov = await this.overview(groupId);
      if (dto.amount > ov.balance) {
        throw new BadRequestException(
          `Solde insuffisant : le fonds dispose de ${ov.balance.toFixed(2)} ${ov.currency}`,
        );
      }
    }

    const movement = await this.prisma.solidarityMovement.create({
      data: {
        groupId,
        kind: dto.kind,
        amount: new Prisma.Decimal(dto.amount),
        reason: dto.reason,
        performedByUserId: actorUserId,
        memberId: dto.memberId,
      },
    });

    await this.audit.log({
      userId: actorUserId,
      action: dto.kind === 'CREDIT' ? 'solidarity.credit_added' : 'solidarity.aid_paid',
      entityType: 'SolidarityMovement',
      entityId: movement.id,
      payload: {
        groupId,
        kind: dto.kind,
        amount: dto.amount,
        reason: dto.reason,
        memberId: dto.memberId ?? null,
      },
    });

    return movement;
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
