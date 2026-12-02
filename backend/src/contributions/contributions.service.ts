import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ContributionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PenaltyCalculator, PenaltyRule, isPrincipalPaid } from './penalty-calculator';
import { RecordPaymentDto } from './dto/contribution.dto';
import { closeSettledDeclarations } from '../payment-declarations/close-settled';

@Injectable()
export class ContributionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly penalty: PenaltyCalculator,
  ) {}

  listForCycle(cycleId: string) {
    return this.prisma.contribution.findMany({
      where: { cycleId },
      include: {
        member: {
          include: {
            user: { select: { id: true, firstName: true, lastName: true, email: true } },
          },
        },
      },
      orderBy: { member: { joinedAt: 'asc' } },
    });
  }

  async recordPayment(
    actorUserId: string,
    groupId: string,
    cycleId: string,
    memberId: string,
    dto: RecordPaymentDto,
  ) {
    const contribution = await this.prisma.contribution.findFirst({
      where: { cycleId, memberId, member: { groupId } },
      include: { cycle: { include: { group: true } }, member: { include: { user: true } } },
    });
    if (!contribution) throw new NotFoundException('Cotisation introuvable');
    if (contribution.status === 'PAID') {
      throw new BadRequestException('Cotisation déjà intégralement payée');
    }

    const paidAt = dto.paidAt ?? new Date();
    const rule = (contribution.cycle.group.penaltyRule as PenaltyRule | null) ?? { type: 'NONE' };
    // La pénalité ne diminue jamais (pour la réduire, l'organisateur passe par un
    // mouvement DEBIT du compte de pénalité) et elle est figée dès que la cotisation
    // a été intégralement payée : voir PenaltyCalculator.penaltyAtPayment.
    const existingPenalty = Number(contribution.penaltyApplied);
    const penalty = this.penalty.penaltyAtPayment({
      amountDue: contribution.amountDue,
      amountPaidBefore: contribution.amountPaid,
      existingPenalty,
      dueDate: contribution.cycle.endDate,
      paidAt,
      rule,
    });

    const due = Number(contribution.amountDue) + penalty;
    const remaining = due - Number(contribution.amountPaid);
    if (dto.amount > remaining) {
      throw new BadRequestException(
        `Le montant dépasse le solde restant dû (${remaining.toFixed(2)} ${contribution.cycle.group.currency})`,
      );
    }

    const newAmountPaid = Number(contribution.amountPaid) + dto.amount;
    let status: ContributionStatus;
    if (newAmountPaid >= due) status = 'PAID';
    else if (newAmountPaid > 0) status = 'PARTIAL';
    else status = 'PENDING';

    const updated = await this.prisma.contribution.update({
      where: { id: contribution.id },
      data: {
        amountPaid: newAmountPaid,
        penaltyApplied: penalty,
        // Date du dernier paiement reçu, qu'il solde ou non intégralement la cotisation
        // (affiché notamment dans le compte pénalité pour un règlement partiel).
        paidAt,
        proofUrl: dto.proofUrl ?? contribution.proofUrl,
        notes: dto.notes ?? contribution.notes,
        status,
      },
    });

    await this.audit.log({
      userId: actorUserId,
      action: 'contribution.payment_recorded',
      entityType: 'Contribution',
      entityId: contribution.id,
      payload: {
        amount: dto.amount,
        mode: dto.mode,
        penaltyApplied: penalty,
        newStatus: status,
      },
    });

    if (status === 'PAID') {
      await closeSettledDeclarations(this.prisma, { contributionId: contribution.id }, actorUserId);
      await this.notifications.dispatch({
        userId: contribution.member.user.id,
        email: contribution.member.user.email,
        template: 'contributionValidated',
        context: {
          firstName: contribution.member.user.firstName,
          amount: newAmountPaid,
          currency: contribution.cycle.group.currency,
          cycleNumber: contribution.cycle.number,
          groupName: contribution.cycle.group.name,
        },
      });
    }

    // Uniquement si la pénalité a augmenté avec ce paiement (pas à chaque règlement
    // d'une pénalité déjà figée).
    if (penalty > existingPenalty) {
      await this.notifications.dispatch({
        userId: contribution.member.user.id,
        email: contribution.member.user.email,
        template: 'penaltyApplied',
        context: {
          firstName: contribution.member.user.firstName,
          penalty,
          currency: contribution.cycle.group.currency,
          cycleNumber: contribution.cycle.number,
          groupName: contribution.cycle.group.name,
        },
      });
    }

    return updated;
  }

  async markLatesForCycle(cycleId: string) {
    const cycle = await this.prisma.cycle.findUnique({
      where: { id: cycleId },
      include: { group: true },
    });
    if (!cycle) return;
    if (new Date() <= cycle.endDate) return;

    const pending = await this.prisma.contribution.findMany({
      where: { cycleId, status: { in: ['PENDING', 'PARTIAL'] } },
    });
    const rule = (cycle.group.penaltyRule as PenaltyRule | null) ?? { type: 'NONE' };
    for (const c of pending) {
      // Cotisation déjà intégralement payée, seule la pénalité reste due : la
      // pénalité est figée depuis la date de ce paiement, on n'y touche plus.
      if (isPrincipalPaid(c.amountDue, c.amountPaid)) continue;
      const { penalty } = this.penalty.compute({
        amountDue: c.amountDue,
        dueDate: cycle.endDate,
        paidAt: null,
        rule,
      });
      await this.prisma.contribution.update({
        where: { id: c.id },
        data: { status: 'LATE', penaltyApplied: Math.max(Number(c.penaltyApplied), penalty) },
      });
    }
  }
}
