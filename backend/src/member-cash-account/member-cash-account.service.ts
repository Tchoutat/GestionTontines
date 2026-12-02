import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CashAccountMovementKind, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateCashMovementDto } from './dto/cash-movement.dto';

@Injectable()
export class MemberCashAccountService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  /**
   * Vue d'ensemble des fonds de caisse de tous les membres d'un groupe :
   * solde, dernier mouvement, indication de manquement par rapport au minimum
   * configuré sur le groupe (`cashAccountMinimum`).
   */
  async overview(groupId: string) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      select: { id: true, currency: true, cashAccountMinimum: true },
    });
    if (!group) throw new NotFoundException('Groupe introuvable');

    const members = await this.prisma.groupMember.findMany({
      where: { groupId },
      include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
      orderBy: { joinedAt: 'asc' },
    });

    const aggregates = await this.prisma.memberCashMovement.groupBy({
      by: ['memberId', 'kind'],
      where: { groupId },
      _sum: { amount: true },
    });

    const lastMovements = await this.prisma.memberCashMovement.findMany({
      where: { groupId },
      orderBy: { createdAt: 'desc' },
      distinct: ['memberId'],
      take: members.length,
      select: { memberId: true, createdAt: true, kind: true, amount: true },
    });

    const minimum = Number(group.cashAccountMinimum ?? 0);
    const balances = members.map((m) => {
      const credits = Number(
        aggregates.find((a) => a.memberId === m.id && a.kind === 'CREDIT')?._sum.amount ?? 0,
      );
      const debits = Number(
        aggregates.find((a) => a.memberId === m.id && a.kind === 'DEBIT')?._sum.amount ?? 0,
      );
      const balance = round2(credits - debits);
      const shortfall = round2(Math.max(0, minimum - balance));
      const last = lastMovements.find((l) => l.memberId === m.id);
      return {
        memberId: m.id,
        user: m.user,
        role: m.role,
        status: m.status,
        credits,
        debits,
        balance,
        shortfall,
        belowMinimum: balance < minimum,
        lastMovementAt: last?.createdAt ?? null,
      };
    });

    return {
      groupId: group.id,
      currency: group.currency,
      minimum,
      members: balances,
      totalBalance: round2(balances.reduce((sum, b) => sum + b.balance, 0)),
    };
  }

  /** Détail des mouvements d'un membre donné. */
  async memberDetail(groupId: string, memberId: string) {
    const member = await this.prisma.groupMember.findFirst({
      where: { id: memberId, groupId },
      include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
    });
    if (!member) throw new NotFoundException("Membre introuvable dans ce groupe");

    const group = await this.prisma.group.findUniqueOrThrow({
      where: { id: groupId },
      select: { currency: true, cashAccountMinimum: true },
    });
    const minimum = Number(group.cashAccountMinimum ?? 0);

    const movements = await this.prisma.memberCashMovement.findMany({
      where: { memberId },
      orderBy: { createdAt: 'desc' },
      include: {
        performedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
      },
    });

    const credits = movements
      .filter((m) => m.kind === 'CREDIT')
      .reduce((s, m) => s + Number(m.amount), 0);
    const debits = movements
      .filter((m) => m.kind === 'DEBIT')
      .reduce((s, m) => s + Number(m.amount), 0);
    const balance = round2(credits - debits);

    return {
      member,
      currency: group.currency,
      minimum,
      credits: round2(credits),
      debits: round2(debits),
      balance,
      shortfall: round2(Math.max(0, minimum - balance)),
      belowMinimum: balance < minimum,
      movements,
    };
  }

  /**
   * Création d'un mouvement.
   *  - CREDIT : comme les cotisations, seul le trésorier ou l'organisateur peut
   *             approvisionner le fond de caisse d'un membre. Un membre ne peut
   *             pas créditer son propre compte directement : il doit signaler
   *             son paiement (PaymentDeclarationsService), qui appelle
   *             `creditFromDeclaration` une fois confirmé.
   *  - DEBIT  : seul l'organisateur peut effectuer un prélèvement (assistance),
   *             et uniquement si le solde le permet.
   */
  async addMovement(
    actorUserId: string,
    actorRole: 'ORGANIZER' | 'TREASURER' | 'MEMBER' | 'AUDITOR' | null,
    actorPlatformRole: 'SUPER_ADMIN' | 'ORGANIZER' | 'USER',
    groupId: string,
    memberId: string,
    dto: CreateCashMovementDto,
  ) {
    const member = await this.prisma.groupMember.findFirst({
      where: { id: memberId, groupId },
    });
    if (!member) throw new NotFoundException();

    const isOrganizer = actorRole === 'ORGANIZER' || actorPlatformRole === 'SUPER_ADMIN';
    const isTreasurer = actorRole === 'TREASURER';

    if (dto.kind === 'DEBIT' && !isOrganizer) {
      throw new ForbiddenException("Seul l'organisateur peut prélever une assistance");
    }
    if (dto.kind === 'CREDIT' && !isOrganizer && !isTreasurer) {
      throw new ForbiddenException(
        "Seul le trésorier ou l'organisateur peut approvisionner le fond de caisse",
      );
    }

    // Pour les débits, le solde doit couvrir le montant.
    if (dto.kind === 'DEBIT') {
      const detail = await this.memberDetail(groupId, memberId);
      if (dto.amount > detail.balance) {
        throw new BadRequestException(
          `Solde insuffisant : le fond dispose de ${detail.balance.toFixed(2)} ${detail.currency}`,
        );
      }
    }

    return this.createMovement(actorUserId, groupId, memberId, dto.kind, dto.amount, dto.reason);
  }

  /**
   * Crédite le fond de caisse d'un membre suite à la confirmation d'un paiement
   * qu'il a lui-même signalé (PaymentDeclarationsService.confirm). L'autorisation
   * (trésorier/organisateur) a déjà été vérifiée par le guard de la route de
   * confirmation ; cette méthode ne refait donc pas le contrôle de rôle.
   */
  async creditFromDeclaration(
    actorUserId: string,
    groupId: string,
    memberId: string,
    amount: number,
    reason: string,
  ) {
    const member = await this.prisma.groupMember.findFirst({
      where: { id: memberId, groupId },
    });
    if (!member) throw new NotFoundException();
    return this.createMovement(actorUserId, groupId, memberId, 'CREDIT', amount, reason);
  }

  private async createMovement(
    actorUserId: string,
    groupId: string,
    memberId: string,
    kind: CashAccountMovementKind,
    amount: number,
    reason: string,
  ) {
    const movement = await this.prisma.memberCashMovement.create({
      data: {
        groupId,
        memberId,
        kind,
        amount: new Prisma.Decimal(amount),
        reason,
        performedByUserId: actorUserId,
      },
    });

    await this.audit.log({
      userId: actorUserId,
      action: kind === 'CREDIT' ? 'cash_account.topup' : 'cash_account.aid_withdrawn',
      entityType: 'MemberCashMovement',
      entityId: movement.id,
      payload: { groupId, memberId, kind, amount, reason },
    });

    return movement;
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
