import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GroupMember, PaymentDeclarationStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ContributionsService } from '../contributions/contributions.service';
import { PenaltyAccountService } from '../penalty-account/penalty-account.service';
import { MemberCashAccountService } from '../member-cash-account/member-cash-account.service';
import { SolidarityCasesService } from '../solidarity-cases/solidarity-cases.service';
import {
  CreatePaymentDeclarationDto,
  RejectPaymentDeclarationDto,
} from './dto/payment-declaration.dto';

const REVIEWER_ROLES = ['ORGANIZER', 'TREASURER'] as const;

const MODE_LABELS: Record<string, string> = {
  MANUAL: 'Espèces / remise en main propre',
  BANK_TRANSFER: 'Virement bancaire',
  MOBILE_MONEY: 'Mobile Money',
  CARD: 'Carte',
};

const declarationInclude = {
  member: { include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } } },
  contribution: { include: { cycle: { select: { id: true, number: true, endDate: true } } } },
  penaltyMovement: { select: { id: true, reason: true, amount: true, paidAmount: true } },
  solidarityCaseContribution: {
    select: {
      id: true,
      caseId: true,
      amountDue: true,
      amountPaid: true,
      penaltyApplied: true,
      solidarityCase: { select: { id: true, title: true, dueDate: true } },
    },
  },
  reviewedBy: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.PaymentDeclarationInclude;

type DeclarationWithRelations = Prisma.PaymentDeclarationGetPayload<{ include: typeof declarationInclude }>;

/**
 * Paiements signalés par les membres. Un membre déclare avoir payé une cotisation
 * (pénalité de retard incluse), une pénalité manuelle, sa contribution à un cas de
 * solidarité, ou un approvisionnement de son fond de caisse ; le trésorier ou
 * l'organisateur confirme — ce qui enregistre réellement le paiement — ou rejette
 * avec un motif.
 */
@Injectable()
export class PaymentDeclarationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly contributions: ContributionsService,
    private readonly penalties: PenaltyAccountService,
    private readonly cashAccounts: MemberCashAccountService,
    private readonly solidarityCases: SolidarityCasesService,
  ) {}

  async declare(userId: string, groupId: string, dto: CreatePaymentDeclarationDto) {
    const member = await this.prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId, userId } },
      include: { user: true, group: true },
    });
    if (!member || member.status !== 'ACTIVE') {
      throw new ForbiddenException('Seuls les membres actifs du groupe peuvent signaler un paiement');
    }

    let label: string;
    const target: {
      contributionId?: string;
      penaltyMovementId?: string;
      solidarityCaseContributionId?: string;
    } = {};
    // Plafond du montant signalable (reste à payer) — null si la déclaration ne vise
    // aucune dette préexistante (ex. approvisionnement libre du fond de caisse).
    let cap: number | null = null;

    if (dto.kind === 'CONTRIBUTION') {
      const c = await this.prisma.contribution.findFirst({
        where: { id: dto.contributionId, memberId: member.id },
        include: { cycle: true },
      });
      if (!c) throw new NotFoundException('Cotisation introuvable pour ce membre');
      if (c.status === 'PAID' || c.status === 'WAIVED') {
        throw new BadRequestException('Cette cotisation est déjà réglée');
      }
      cap = Number(c.amountDue) + Number(c.penaltyApplied) - Number(c.amountPaid);
      label = `cotisation du cycle ${c.cycle.number}`;
      target.contributionId = c.id;
    } else if (dto.kind === 'MANUAL_PENALTY') {
      const p = await this.prisma.penaltyMovement.findFirst({
        where: { id: dto.penaltyMovementId, groupId, memberId: member.id, kind: 'CREDIT' },
      });
      if (!p) throw new NotFoundException('Pénalité introuvable pour ce membre');
      cap = Number(p.amount) - Number(p.paidAmount);
      if (cap <= 0) throw new BadRequestException('Cette pénalité est déjà réglée');
      label = `pénalité « ${p.reason} »`;
      target.penaltyMovementId = p.id;
    } else if (dto.kind === 'SOLIDARITY_CASE') {
      const sc = await this.prisma.solidarityCaseContribution.findFirst({
        where: { id: dto.solidarityCaseContributionId, memberId: member.id },
        include: { solidarityCase: true },
      });
      if (!sc) throw new NotFoundException('Contribution de solidarité introuvable pour ce membre');
      if (sc.solidarityCase.status === 'CLOSED') {
        throw new BadRequestException('Ce cas de solidarité est clos');
      }
      if (sc.status === 'PAID') {
        throw new BadRequestException('Cette contribution est déjà réglée');
      }
      cap = Number(sc.amountDue) + Number(sc.penaltyApplied) - Number(sc.amountPaid);
      label = `cas de solidarité « ${sc.solidarityCase.title} »`;
      target.solidarityCaseContributionId = sc.id;
    } else {
      label = 'approvisionnement du fond de caisse';
    }

    if (cap !== null) {
      // On tient compte des déclarations déjà en attente sur la même dette pour éviter
      // qu'un membre signale plusieurs fois le même paiement.
      const pending = await this.prisma.paymentDeclaration.aggregate({
        where: { ...target, status: 'PENDING' },
        _sum: { amount: true },
      });
      const pendingSum = Number(pending._sum.amount ?? 0);
      const available = round2(cap - pendingSum);
      if (dto.amount > available + 0.0001) {
        throw new BadRequestException(
          pendingSum > 0
            ? `Montant supérieur au reste à payer hors paiements déjà signalés (${available.toFixed(2)} ${member.group.currency})`
            : `Montant supérieur au reste à payer (${available.toFixed(2)} ${member.group.currency})`,
        );
      }
    }

    const declaration = await this.prisma.paymentDeclaration.create({
      data: {
        groupId,
        memberId: member.id,
        kind: dto.kind,
        ...target,
        amount: dto.amount,
        mode: dto.mode ?? 'MANUAL',
        paidAt: dto.paidAt ?? new Date(),
        reference: dto.reference?.trim() || null,
        note: dto.note?.trim() || null,
      },
      include: declarationInclude,
    });

    await this.audit.log({
      userId,
      action: 'payment_declaration.created',
      entityType: 'PaymentDeclaration',
      entityId: declaration.id,
      payload: { groupId, kind: dto.kind, ...target, amount: dto.amount },
    });

    const reviewers = await this.prisma.groupMember.findMany({
      where: { groupId, status: 'ACTIVE', role: { in: [...REVIEWER_ROLES] }, NOT: { id: member.id } },
      include: { user: true },
    });
    for (const r of reviewers) {
      await this.notifications.dispatch({
        userId: r.user.id,
        email: r.user.email,
        template: 'paymentDeclared',
        context: {
          firstName: r.user.firstName,
          memberName: `${member.user.firstName} ${member.user.lastName}`,
          label,
          amount: dto.amount.toFixed(2),
          currency: member.group.currency,
          mode: MODE_LABELS[declaration.mode] ?? declaration.mode,
          paidAt: declaration.paidAt.toLocaleDateString('fr-FR'),
          reference: declaration.reference ?? '',
          groupName: member.group.name,
          groupId,
        },
      });
    }

    return declaration;
  }

  /** Trésorier / organisateur : toutes les déclarations du groupe. Membre : les siennes. */
  async list(groupId: string, membership: GroupMember | null, status?: PaymentDeclarationStatus) {
    const isReviewer = !!membership && (REVIEWER_ROLES as readonly string[]).includes(membership.role);
    if (!isReviewer && !membership?.id) return [];
    return this.prisma.paymentDeclaration.findMany({
      where: { groupId, status, ...(isReviewer ? {} : { memberId: membership!.id }) },
      include: declarationInclude,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 200,
    });
  }

  async confirm(actorUserId: string, groupId: string, id: string) {
    const declaration = await this.findInGroup(groupId, id);
    this.assertNotSelfReview(declaration, actorUserId);

    // Réservation atomique : une seule confirmation/rejet possible par déclaration.
    const claimed = await this.prisma.paymentDeclaration.updateMany({
      where: { id, groupId, status: 'PENDING' },
      data: { status: 'CONFIRMED', reviewedByUserId: actorUserId, reviewedAt: new Date() },
    });
    if (claimed.count === 0) throw new BadRequestException('Ce paiement signalé a déjà été traité');

    try {
      const notes = [
        `Paiement signalé par le membre`,
        declaration.reference ? `réf. ${declaration.reference}` : null,
        declaration.note,
      ]
        .filter(Boolean)
        .join(' — ');
      if (declaration.kind === 'CONTRIBUTION') {
        await this.contributions.recordPayment(
          actorUserId,
          groupId,
          declaration.contribution!.cycleId,
          declaration.memberId,
          { amount: Number(declaration.amount), mode: declaration.mode, paidAt: declaration.paidAt, notes },
        );
      } else if (declaration.kind === 'MANUAL_PENALTY') {
        await this.penalties.recordManualPenaltyPayment(actorUserId, groupId, declaration.penaltyMovementId!, {
          amount: Number(declaration.amount),
          paidAt: declaration.paidAt,
          notes,
        });
      } else if (declaration.kind === 'SOLIDARITY_CASE') {
        await this.solidarityCases.recordPayment(
          actorUserId,
          groupId,
          declaration.solidarityCaseContribution!.caseId,
          declaration.solidarityCaseContributionId!,
          { amount: Number(declaration.amount), paidAt: declaration.paidAt, notes },
        );
      } else {
        await this.cashAccounts.creditFromDeclaration(
          actorUserId,
          groupId,
          declaration.memberId,
          Number(declaration.amount),
          notes,
        );
      }
    } catch (err) {
      // Le paiement n'a pas pu être enregistré (ex. montant devenu supérieur au reste dû
      // après une saisie directe) : on remet la déclaration en attente.
      await this.prisma.paymentDeclaration.update({
        where: { id },
        data: { status: 'PENDING', reviewedByUserId: null, reviewedAt: null },
      });
      throw err;
    }

    await this.audit.log({
      userId: actorUserId,
      action: 'payment_declaration.confirmed',
      entityType: 'PaymentDeclaration',
      entityId: id,
      payload: { groupId, amount: Number(declaration.amount) },
    });
    await this.notifyMember(declaration, 'paymentDeclarationConfirmed');
    return this.prisma.paymentDeclaration.findUniqueOrThrow({ where: { id }, include: declarationInclude });
  }

  async reject(actorUserId: string, groupId: string, id: string, dto: RejectPaymentDeclarationDto) {
    const declaration = await this.findInGroup(groupId, id);
    this.assertNotSelfReview(declaration, actorUserId);
    const reason = dto.reason.trim();
    const claimed = await this.prisma.paymentDeclaration.updateMany({
      where: { id, groupId, status: 'PENDING' },
      data: { status: 'REJECTED', reviewedByUserId: actorUserId, reviewedAt: new Date(), rejectionReason: reason },
    });
    if (claimed.count === 0) throw new BadRequestException('Ce paiement signalé a déjà été traité');

    await this.audit.log({
      userId: actorUserId,
      action: 'payment_declaration.rejected',
      entityType: 'PaymentDeclaration',
      entityId: id,
      payload: { groupId, reason },
    });
    await this.notifyMember(declaration, 'paymentDeclarationRejected', reason);
    return this.prisma.paymentDeclaration.findUniqueOrThrow({ where: { id }, include: declarationInclude });
  }

  /** Le membre retire son propre signalement tant qu'il n'a pas été traité. */
  async cancel(userId: string, groupId: string, id: string) {
    const declaration = await this.findInGroup(groupId, id);
    if (declaration.member.userId !== userId) {
      throw new ForbiddenException('Vous ne pouvez annuler que vos propres paiements signalés');
    }
    const claimed = await this.prisma.paymentDeclaration.updateMany({
      where: { id, groupId, status: 'PENDING' },
      data: { status: 'CANCELLED' },
    });
    if (claimed.count === 0) throw new BadRequestException('Ce paiement signalé a déjà été traité');
    await this.audit.log({
      userId,
      action: 'payment_declaration.cancelled',
      entityType: 'PaymentDeclaration',
      entityId: id,
      payload: { groupId },
    });
    return { ok: true };
  }

  private async findInGroup(groupId: string, id: string): Promise<DeclarationWithRelations> {
    const declaration = await this.prisma.paymentDeclaration.findFirst({
      where: { id, groupId },
      include: declarationInclude,
    });
    if (!declaration) throw new NotFoundException('Paiement signalé introuvable');
    return declaration;
  }

  /** Séparation des tâches : on ne valide pas son propre paiement. */
  private assertNotSelfReview(declaration: DeclarationWithRelations, actorUserId: string) {
    if (declaration.member.userId === actorUserId) {
      throw new ForbiddenException(
        'Vous ne pouvez pas traiter votre propre paiement : un autre trésorier ou organisateur doit le valider',
      );
    }
  }

  private async notifyMember(
    declaration: DeclarationWithRelations,
    template: 'paymentDeclarationConfirmed' | 'paymentDeclarationRejected',
    reason?: string,
  ) {
    const group = await this.prisma.group.findUniqueOrThrow({
      where: { id: declaration.groupId },
      select: { name: true, currency: true },
    });
    const label =
      declaration.kind === 'CONTRIBUTION'
        ? `cotisation du cycle ${declaration.contribution?.cycle.number}`
        : declaration.kind === 'MANUAL_PENALTY'
          ? `pénalité « ${declaration.penaltyMovement?.reason} »`
          : declaration.kind === 'SOLIDARITY_CASE'
            ? `cas de solidarité « ${declaration.solidarityCaseContribution?.solidarityCase.title} »`
            : 'approvisionnement du fond de caisse';
    await this.notifications.dispatch({
      userId: declaration.member.user.id,
      email: declaration.member.user.email,
      template,
      context: {
        firstName: declaration.member.user.firstName,
        label,
        amount: Number(declaration.amount).toFixed(2),
        currency: group.currency,
        groupName: group.name,
        reason: reason ?? '',
        groupId: declaration.groupId,
      },
    });
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
