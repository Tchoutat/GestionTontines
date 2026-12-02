import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { DrawService } from './draw.service';
import { DrawDto } from './dto/distribution.dto';
import { addPeriods } from '../common/periodicity';

@Injectable()
export class DistributionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly draw: DrawService,
  ) {}

  /**
   * Tire l'ordre des bénéficiaires pour tout un groupe. Chaque membre actif obtient
   * un beneficiaryOrder et le champ beneficiaryMemberId de chaque cycle est rempli.
   */
  async drawBeneficiaries(actorUserId: string, groupId: string, dto: DrawDto) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      include: {
        members: {
          where: { status: 'ACTIVE', isContributor: true },
          orderBy: { joinedAt: 'asc' },
        },
        cycles: { orderBy: { number: 'asc' } },
      },
    });
    if (!group) throw new NotFoundException();
    if (group.members.some((m) => m.beneficiaryOrder != null)) {
      throw new BadRequestException('L\'ordre des bénéficiaires est déjà fixé');
    }
    if (group.cycles.length === 0) throw new BadRequestException('Aucun cycle à assigner');

    let ordered = group.members.slice();
    let seed: string | null = null;

    if (dto.mode === 'MANUAL') {
      if (!dto.manualOrder || dto.manualOrder.length !== group.members.length) {
        throw new BadRequestException('manualOrder doit lister tous les membres actifs');
      }
      const byId = new Map(group.members.map((m) => [m.id, m]));
      ordered = dto.manualOrder.map((id) => {
        const m = byId.get(id);
        if (!m) throw new BadRequestException(`Membre ${id} introuvable`);
        return m;
      });
    } else {
      const result = this.draw.shuffle({ items: group.members, seed: dto.seed });
      ordered = result.ordered;
      seed = result.seed;
    }

    await this.prisma.$transaction(async (tx) => {
      for (let i = 0; i < ordered.length; i++) {
        await tx.groupMember.update({
          where: { id: ordered[i].id },
          data: { beneficiaryOrder: i + 1 },
        });
      }
      // Assigne chaque membre à son cycle existant…
      for (let i = 0; i < Math.min(ordered.length, group.cycles.length); i++) {
        await tx.cycle.update({
          where: { id: group.cycles[i].id },
          data: {
            beneficiaryMemberId: ordered[i].id,
            drawSeed: seed,
            drawAt: new Date(),
          },
        });
      }
      // …et crée les cycles supplémentaires si plus de membres que de cycles.
      if (ordered.length > group.cycles.length) {
        const lastCycle = group.cycles[group.cycles.length - 1];
        let lastEnd = lastCycle?.endDate ?? group.startDate;
        let nextNumber = (lastCycle?.number ?? 0) + 1;
        for (let i = group.cycles.length; i < ordered.length; i++) {
          const start = lastEnd;
          const end = addPeriods(start, group.periodicity, 1);
          await tx.cycle.create({
            data: {
              groupId,
              number: nextNumber,
              startDate: start,
              endDate: end,
              status: 'SCHEDULED',
              beneficiaryMemberId: ordered[i].id,
              drawSeed: seed,
              drawAt: new Date(),
            },
          });
          lastEnd = end;
          nextNumber += 1;
        }
        await tx.group.update({
          where: { id: groupId },
          data: { plannedCycles: ordered.length },
        });
      }
    });

    await this.audit.log({
      userId: actorUserId,
      action: 'draw.performed',
      entityType: 'Group',
      entityId: groupId,
      payload: {
        mode: dto.mode,
        seed,
        order: ordered.map((m, idx) => ({ rank: idx + 1, memberId: m.id })),
      },
    });

    return { seed, order: ordered.map((m, idx) => ({ rank: idx + 1, memberId: m.id })) };
  }

  /**
   * Prépare une distribution (étape 1/2 de la double validation §4.4).
   * Calcule le montant, crée une Distribution en statut PREVIEW avec confirmationToken.
   */
  async preview(actorUserId: string, groupId: string, cycleId: string) {
    const cycle = await this.prisma.cycle.findFirst({
      where: { id: cycleId, groupId },
      include: {
        contributions: true,
        beneficiary: { include: { user: true } },
        group: true,
      },
    });
    if (!cycle) throw new NotFoundException();
    if (!cycle.beneficiaryMemberId || !cycle.beneficiary) {
      throw new BadRequestException("Aucun bénéficiaire assigné à ce cycle");
    }
    if (cycle.status === 'DISTRIBUTED' || cycle.status === 'CLOSED') {
      throw new BadRequestException('Cycle déjà distribué');
    }

    // Cagnotte distribuée = cotisations principales versées, hors pénalités
    // (les pénalités appliquées sont créditées séparément au compte de pénalité
    // du groupe, cf. PenaltyAccountService — les inclure ici les compterait deux fois).
    const amount = cycle.contributions
      .filter((c) => c.status === 'PAID' || c.status === 'PARTIAL')
      .reduce((sum, c) => sum + Math.min(Number(c.amountPaid), Number(c.amountDue)), 0);

    // Supprime un éventuel preview précédent pour ce cycle.
    await this.prisma.distribution.deleteMany({
      where: { cycleId, status: 'PREVIEW' },
    });

    const token = randomBytes(24).toString('hex');
    const distribution = await this.prisma.distribution.create({
      data: {
        cycleId,
        beneficiaryMemberId: cycle.beneficiaryMemberId,
        amount: new Prisma.Decimal(amount),
        confirmationToken: token,
        status: 'PREVIEW',
      },
    });

    await this.audit.log({
      userId: actorUserId,
      action: 'distribution.previewed',
      entityType: 'Distribution',
      entityId: distribution.id,
      payload: { cycleId, amount, confirmationToken: '[redacted]' },
    });

    return {
      id: distribution.id,
      confirmationToken: token,
      amount,
      currency: cycle.group.currency,
      beneficiary: {
        memberId: cycle.beneficiary.id,
        firstName: cycle.beneficiary.user.firstName,
        lastName: cycle.beneficiary.user.lastName,
      },
    };
  }

  /**
   * Confirme et exécute la distribution (étape 2/2).
   */
  async confirm(
    actorUserId: string,
    groupId: string,
    cycleId: string,
    confirmationToken: string,
  ) {
    const distribution = await this.prisma.distribution.findFirst({
      where: { cycleId, confirmationToken, status: 'PREVIEW' },
      include: {
        cycle: {
          include: {
            group: { include: { members: { include: { user: true } } } },
          },
        },
        beneficiary: { include: { user: true } },
      },
    });
    if (!distribution) throw new BadRequestException('Token de confirmation invalide ou expiré');

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.distribution.update({
        where: { id: distribution.id },
        data: {
          status: 'PAID',
          paidAt: now,
          confirmationToken: null,
        },
      }),
      this.prisma.cycle.update({
        where: { id: cycleId },
        data: { status: 'DISTRIBUTED' },
      }),
    ]);

    await this.audit.log({
      userId: actorUserId,
      action: 'distribution.confirmed',
      entityType: 'Distribution',
      entityId: distribution.id,
      payload: {
        cycleId,
        amount: Number(distribution.amount),
        beneficiaryMemberId: distribution.beneficiaryMemberId,
      },
    });

    for (const m of distribution.cycle.group.members) {
      await this.notifications.dispatch({
        userId: m.user.id,
        email: m.user.email,
        template: 'distributionPaid',
        context: {
          cycleNumber: distribution.cycle.number,
          groupName: distribution.cycle.group.name,
          beneficiaryName: `${distribution.beneficiary.user.firstName} ${distribution.beneficiary.user.lastName}`,
          amount: Number(distribution.amount),
          currency: distribution.cycle.group.currency,
        },
      });
    }

    return { ok: true, distributionId: distribution.id, paidAt: now };
  }

  certificate(distributionId: string) {
    return this.prisma.distribution.findUnique({
      where: { id: distributionId },
      include: {
        beneficiary: { include: { user: true } },
        cycle: { include: { group: true } },
      },
    });
  }

  async swapTurns(
    actorUserId: string,
    groupId: string,
    cycleAId: string,
    cycleBId: string,
  ) {
    const [a, b] = await Promise.all([
      this.prisma.cycle.findFirst({ where: { id: cycleAId, groupId } }),
      this.prisma.cycle.findFirst({ where: { id: cycleBId, groupId } }),
    ]);
    if (!a || !b) throw new NotFoundException();
    if (a.status === 'DISTRIBUTED' || b.status === 'DISTRIBUTED') {
      throw new BadRequestException('Impossible d\'échanger un cycle déjà distribué');
    }
    await this.prisma.$transaction([
      this.prisma.cycle.update({
        where: { id: a.id },
        data: { beneficiaryMemberId: b.beneficiaryMemberId },
      }),
      this.prisma.cycle.update({
        where: { id: b.id },
        data: { beneficiaryMemberId: a.beneficiaryMemberId },
      }),
    ]);
    await this.audit.log({
      userId: actorUserId,
      action: 'cycle.swap',
      entityType: 'Cycle',
      entityId: a.id,
      payload: { swappedWith: b.id },
    });
    return { ok: true };
  }
}
