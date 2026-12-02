import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { closeSettledDeclarations } from '../payment-declarations/close-settled';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreatePenaltyMovementDto } from './dto/penalty-movement.dto';

@Injectable()
export class PenaltyAccountService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  /**
   * Vue d'ensemble du compte de pénalité d'un groupe :
   * - Crédits automatiques = somme des `penaltyApplied` des cotisations soldées
   * - Crédits manuels      = somme des PenaltyMovement (kind=CREDIT)
   * - Débits               = somme des PenaltyMovement (kind=DEBIT)
   * - Solde                = autoCredits + manualCredits − debits
   */
  async overview(groupId: string) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      select: { id: true, currency: true },
    });
    if (!group) throw new NotFoundException('Groupe introuvable');

    const [autoAgg, caseAutoAgg, movementsAgg, movements] = await Promise.all([
      this.prisma.contribution.aggregate({
        where: {
          cycle: { groupId },
          status: { in: ['PAID', 'PARTIAL', 'LATE'] },
        },
        _sum: { penaltyApplied: true },
      }),
      this.prisma.solidarityCaseContribution.aggregate({
        where: { solidarityCase: { groupId } },
        _sum: { penaltyApplied: true },
      }),
      this.prisma.penaltyMovement.groupBy({
        by: ['kind'],
        where: { groupId },
        _sum: { amount: true },
      }),
      this.prisma.penaltyMovement.findMany({
        where: { groupId },
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: {
          performedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
          member: { include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } } },
        },
      }),
    ]);

    // Crédits auto = pénalités appliquées sur cotisations (cycles) +
    // pénalités appliquées sur contributions de cas de solidarité.
    const autoCredits = round2(
      Number(autoAgg._sum.penaltyApplied ?? 0) +
        Number(caseAutoAgg._sum.penaltyApplied ?? 0),
    );
    const manualCredits = Number(
      movementsAgg.find((m) => m.kind === 'CREDIT')?._sum.amount ?? 0,
    );
    const debits = Number(movementsAgg.find((m) => m.kind === 'DEBIT')?._sum.amount ?? 0);

    // Liste détaillée des pénalités manuelles (CREDIT) — pour la vue par membre.
    const manualPenalties = await this.prisma.penaltyMovement.findMany({
      where: { groupId, kind: 'CREDIT' },
      orderBy: { createdAt: 'desc' },
    });

    // Contributions de cycle avec pénalité.
    const allWithPenalty = await this.prisma.contribution.findMany({
      where: { cycle: { groupId }, penaltyApplied: { gt: 0 } },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        memberId: true,
        amountDue: true,
        amountPaid: true,
        penaltyApplied: true,
        paidAt: true,
        status: true,
        updatedAt: true,
        cycle: { select: { number: true, endDate: true } },
      },
    });

    // Contributions de cas de solidarité avec pénalité.
    const caseContribsWithPenalty = await this.prisma.solidarityCaseContribution.findMany({
      where: { solidarityCase: { groupId }, penaltyApplied: { gt: 0 } },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        memberId: true,
        amountDue: true,
        amountPaid: true,
        penaltyApplied: true,
        paidAt: true,
        status: true,
        solidarityCase: { select: { id: true, title: true, dueDate: true } },
      },
    });

    // Aperçu par membre : dû / payé / restant pour les pénalités.
    // Hypothèse : un membre solde d'abord son principal, puis la pénalité.
    //   penaltyPaid     = max(0, min(penaltyApplied, amountPaid − amountDue))
    //   penaltyRemain   = penaltyApplied − penaltyPaid
    const groupMembers = await this.prisma.groupMember.findMany({
      where: { groupId },
      include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
      orderBy: { joinedAt: 'asc' },
    });

    const byMember = groupMembers.map((m) => {
      const memberContribs = allWithPenalty.filter((c) => c.memberId === m.id);
      let applied = 0;
      let paid = 0;
      let lastPaidAt: Date | null = null;

      // 1. Pénalités automatiques issues des cotisations en retard.
      const detailsAuto = memberContribs.map((c) => {
        const due = Number(c.amountDue);
        const amtPaid = Number(c.amountPaid);
        const pen = Number(c.penaltyApplied);
        const penPaid = Math.max(0, Math.min(pen, amtPaid - due));
        const penRemaining = round2(pen - penPaid);
        applied = round2(applied + pen);
        paid = round2(paid + penPaid);
        if (penPaid > 0 && c.paidAt) {
          if (!lastPaidAt || c.paidAt > lastPaidAt) lastPaidAt = c.paidAt;
        }
        return {
          source: 'CONTRIBUTION' as const,
          contributionId: c.id,
          cycleNumber: c.cycle.number,
          cycleEndDate: c.cycle.endDate,
          penaltyApplied: pen,
          penaltyPaid: round2(penPaid),
          penaltyRemaining: penRemaining,
          paidAt: c.paidAt,
          status: c.status as string,
        };
      });

      // 2. Pénalités manuelles ajoutées par l'organisateur (CREDIT lié à ce membre).
      const memberManual = manualPenalties.filter((p) => p.memberId === m.id);
      const detailsManual = memberManual.map((p) => {
        const pen = Number(p.amount);
        const penPaid = Number(p.paidAmount);
        const penRemaining = round2(pen - penPaid);
        applied = round2(applied + pen);
        paid = round2(paid + penPaid);
        if (penPaid > 0 && p.paidAt) {
          if (!lastPaidAt || p.paidAt > lastPaidAt) lastPaidAt = p.paidAt;
        }
        const status = penPaid >= pen ? 'PAID' : penPaid > 0 ? 'PARTIAL' : 'PENDING';
        return {
          source: 'MANUAL' as const,
          movementId: p.id,
          reason: p.reason,
          createdAt: p.createdAt,
          penaltyApplied: pen,
          penaltyPaid: round2(penPaid),
          penaltyRemaining: penRemaining,
          paidAt: p.paidAt,
          status,
        };
      });

      // 3. Pénalités sur contributions de cas de solidarité.
      const memberCaseContribs = caseContribsWithPenalty.filter((cc) => cc.memberId === m.id);
      const detailsCase = memberCaseContribs.map((cc) => {
        const due = Number(cc.amountDue);
        const amtPaid = Number(cc.amountPaid);
        const pen = Number(cc.penaltyApplied);
        const penPaid = Math.max(0, Math.min(pen, amtPaid - due));
        const penRemaining = round2(pen - penPaid);
        applied = round2(applied + pen);
        paid = round2(paid + penPaid);
        if (penPaid > 0 && cc.paidAt) {
          if (!lastPaidAt || cc.paidAt > lastPaidAt) lastPaidAt = cc.paidAt;
        }
        return {
          source: 'CASE' as const,
          caseContributionId: cc.id,
          caseId: cc.solidarityCase.id,
          caseTitle: cc.solidarityCase.title,
          caseDueDate: cc.solidarityCase.dueDate,
          penaltyApplied: pen,
          penaltyPaid: round2(penPaid),
          penaltyRemaining: penRemaining,
          paidAt: cc.paidAt,
          status: cc.status as string,
        };
      });

      return {
        memberId: m.id,
        user: m.user,
        role: m.role,
        status: m.status,
        totalApplied: applied,
        totalPaid: paid,
        totalRemaining: round2(applied - paid),
        lastPaidAt,
        details: [...detailsAuto, ...detailsCase, ...detailsManual],
      };
    });

    // Agrégats globaux dérivés de la vue par membre.
    const totalApplied = round2(byMember.reduce((s, m) => s + m.totalApplied, 0));
    const totalPaid = round2(byMember.reduce((s, m) => s + m.totalPaid, 0));
    const totalOpen = round2(byMember.reduce((s, m) => s + m.totalRemaining, 0));
    // Solde réellement encaissé = pénalités payées (auto + manuelles) − débits.
    const collectedBalance = round2(totalPaid - debits);

    return {
      groupId: group.id,
      currency: group.currency,
      // Conservé pour compatibilité : montant théorique si toutes les pénalités étaient réglées.
      balance: round2(autoCredits + manualCredits - debits),
      // Nouveaux agrégats clairs :
      totalApplied,
      totalPaid,
      totalOpen,
      collectedBalance,
      autoCredits,
      manualCredits,
      debits,
      movements,
      byMember,
    };
  }

  async addMovement(actorUserId: string, groupId: string, dto: CreatePenaltyMovementDto) {
    if (dto.memberId) {
      const member = await this.prisma.groupMember.findFirst({
        where: { id: dto.memberId, groupId },
      });
      if (!member) throw new BadRequestException("Ce membre n'appartient pas au groupe");
    }

    // Pour les débits, on s'assure que le solde reste positif.
    if (dto.kind === 'DEBIT') {
      const ov = await this.overview(groupId);
      if (dto.amount > ov.balance) {
        throw new BadRequestException(
          `Solde insuffisant : le compte dispose de ${ov.balance.toFixed(2)} ${ov.currency}`,
        );
      }
    }

    const movement = await this.prisma.penaltyMovement.create({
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
      action: dto.kind === 'CREDIT' ? 'penalty.credit_added' : 'penalty.debit_added',
      entityType: 'PenaltyMovement',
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

  /**
   * Enregistre un paiement (total ou partiel) sur une pénalité manuelle (CREDIT)
   * affectée à un membre. La pénalité est considérée comme réglée quand
   * paidAmount >= amount.
   */
  async recordManualPenaltyPayment(
    actorUserId: string,
    groupId: string,
    movementId: string,
    payload: { amount: number; paidAt?: Date; notes?: string },
  ) {
    const movement = await this.prisma.penaltyMovement.findFirst({
      where: { id: movementId, groupId, kind: 'CREDIT' },
    });
    if (!movement) throw new NotFoundException('Pénalité manuelle introuvable');
    if (!movement.memberId) {
      throw new BadRequestException(
        "Cette pénalité n'est rattachée à aucun membre, paiement impossible",
      );
    }

    const currentPaid = Number(movement.paidAmount);
    const total = Number(movement.amount);
    const remaining = total - currentPaid;
    if (payload.amount > remaining + 0.0001) {
      throw new BadRequestException(
        `Montant supérieur au reste à payer (${remaining.toFixed(2)})`,
      );
    }

    const newPaid = round2(currentPaid + payload.amount);
    const paidAt = payload.paidAt ?? new Date();

    const updated = await this.prisma.penaltyMovement.update({
      where: { id: movement.id },
      data: {
        paidAmount: new Prisma.Decimal(newPaid),
        paidAt,
        reason: payload.notes
          ? `${movement.reason} | Paiement : ${payload.notes}`
          : movement.reason,
      },
    });

    await this.audit.log({
      userId: actorUserId,
      action: 'penalty.manual_payment_recorded',
      entityType: 'PenaltyMovement',
      entityId: movement.id,
      payload: {
        groupId,
        memberId: movement.memberId,
        amount: payload.amount,
        totalApplied: total,
        newPaidAmount: newPaid,
        fullyPaid: newPaid >= total,
      },
    });

    if (newPaid >= total) {
      await closeSettledDeclarations(this.prisma, { penaltyMovementId: movement.id }, actorUserId);
    }

    return updated;
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
