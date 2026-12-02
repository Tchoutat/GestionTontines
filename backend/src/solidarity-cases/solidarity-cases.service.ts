import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SolidarityCaseContribStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PenaltyCalculator, PenaltyRule } from '../contributions/penalty-calculator';
import {
  CreateSolidarityCaseDto,
  RecordCasePaymentDto,
  UpdateSolidarityCaseDto,
} from './dto/case.dto';

@Injectable()
export class SolidarityCasesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly penalty: PenaltyCalculator,
  ) {}

  /**
   * Crée un nouveau cas. Le bénéficiaire est **exclu** des contributions :
   * il ne paie pas pour son propre cas de solidarité.
   */
  async create(actorUserId: string, groupId: string, dto: CreateSolidarityCaseDto) {
    const beneficiary = await this.prisma.groupMember.findFirst({
      where: { id: dto.beneficiaryMemberId, groupId, status: 'ACTIVE' },
    });
    if (!beneficiary) {
      throw new BadRequestException(
        "Le bénéficiaire doit être un membre actif du groupe",
      );
    }

    const contributors = await this.prisma.groupMember.findMany({
      where: {
        groupId,
        status: 'ACTIVE',
        isContributor: true,
        NOT: { id: dto.beneficiaryMemberId },
      },
      select: { id: true },
    });

    const created = await this.prisma.solidarityCase.create({
      data: {
        groupId,
        title: dto.title,
        description: dto.description,
        amountPerMember: new Prisma.Decimal(dto.amountPerMember),
        dueDate: dto.dueDate,
        penaltyRule: (dto.penaltyRule ?? { type: 'NONE' }) as any,
        beneficiaryMemberId: dto.beneficiaryMemberId,
        createdByUserId: actorUserId,
        contributions: {
          create: contributors.map((m) => ({
            memberId: m.id,
            amountDue: new Prisma.Decimal(dto.amountPerMember),
          })),
        },
      },
    });

    await this.audit.log({
      userId: actorUserId,
      action: 'solidarity_case.created',
      entityType: 'SolidarityCase',
      entityId: created.id,
      payload: {
        groupId,
        title: dto.title,
        amountPerMember: dto.amountPerMember,
        dueDate: dto.dueDate,
        beneficiaryMemberId: dto.beneficiaryMemberId,
        contributorsCount: contributors.length,
      },
    });

    return created;
  }

  /** Liste les cas du groupe avec leurs agrégats. */
  async listForGroup(groupId: string) {
    const group = await this.prisma.group.findUniqueOrThrow({
      where: { id: groupId },
      select: { currency: true },
    });
    const cases = await this.prisma.solidarityCase.findMany({
      where: { groupId },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { contributions: true } },
        createdBy: { select: { firstName: true, lastName: true } },
        beneficiary: {
          include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
        },
      },
    });

    // Récupérer les contributions pour calculer précisément principal vs pénalité.
    const allContribs = await this.prisma.solidarityCaseContribution.findMany({
      where: { solidarityCase: { groupId } },
      select: {
        caseId: true,
        amountDue: true,
        amountPaid: true,
        penaltyApplied: true,
      },
    });

    const result = cases.map((c) => {
      const contribs = allContribs.filter((x) => x.caseId === c.id);
      let principalDue = 0;
      let principalPaid = 0;
      let penaltyApplied = 0;
      let penaltyPaid = 0;
      for (const x of contribs) {
        const due = Number(x.amountDue);
        const paid = Number(x.amountPaid);
        const pen = Number(x.penaltyApplied);
        principalDue += due;
        principalPaid += Math.min(due, paid);
        penaltyApplied += pen;
        penaltyPaid += Math.max(0, Math.min(pen, paid - due));
      }
      const totalDue = principalDue + penaltyApplied;
      const totalPaid = principalPaid + penaltyPaid;
      return {
        ...c,
        totalDue: round2(totalDue),
        totalPaid: round2(totalPaid),
        totalRemaining: round2(totalDue - totalPaid),
        // Décomposition principal (revient au bénéficiaire) / pénalité (compte pénalité).
        beneficiaryDue: round2(principalDue),
        beneficiaryReceived: round2(principalPaid),
        beneficiaryRemaining: round2(principalDue - principalPaid),
        penaltyApplied: round2(penaltyApplied),
        penaltyPaid: round2(penaltyPaid),
        penaltyRemaining: round2(penaltyApplied - penaltyPaid),
      };
    });

    return { groupId, currency: group.currency, cases: result };
  }

  async getDetail(groupId: string, caseId: string) {
    const c = await this.prisma.solidarityCase.findFirst({
      where: { id: caseId, groupId },
      include: {
        createdBy: { select: { firstName: true, lastName: true } },
        beneficiary: {
          include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
        },
        contributions: {
          include: {
            member: {
              include: {
                user: { select: { id: true, firstName: true, lastName: true, email: true } },
              },
            },
          },
          orderBy: { member: { joinedAt: 'asc' } },
        },
      },
    });
    if (!c) throw new NotFoundException('Cas introuvable');
    const group = await this.prisma.group.findUniqueOrThrow({
      where: { id: groupId },
      select: { currency: true },
    });
    return { ...c, currency: group.currency };
  }

  async update(actorUserId: string, groupId: string, caseId: string, dto: UpdateSolidarityCaseDto) {
    const c = await this.prisma.solidarityCase.findFirst({ where: { id: caseId, groupId } });
    if (!c) throw new NotFoundException();
    if (c.status === 'CLOSED') {
      throw new BadRequestException('Cas clos — modification impossible');
    }

    const data: Prisma.SolidarityCaseUpdateInput = {
      title: dto.title,
      description: dto.description,
      dueDate: dto.dueDate,
    };
    if (dto.amountPerMember !== undefined) {
      data.amountPerMember = new Prisma.Decimal(dto.amountPerMember);
    }
    if (dto.penaltyRule !== undefined) {
      data.penaltyRule = dto.penaltyRule as any;
    }

    const updated = await this.prisma.solidarityCase.update({ where: { id: caseId }, data });

    // Si le montant unitaire change, on met à jour amountDue uniquement pour les
    // contributions PENDING ou PARTIAL (on ne touche pas aux soldées).
    if (dto.amountPerMember !== undefined) {
      await this.prisma.solidarityCaseContribution.updateMany({
        where: { caseId, status: { in: ['PENDING', 'PARTIAL'] } },
        data: { amountDue: new Prisma.Decimal(dto.amountPerMember) },
      });
    }

    await this.audit.log({
      userId: actorUserId,
      action: 'solidarity_case.updated',
      entityType: 'SolidarityCase',
      entityId: caseId,
      payload: dto as any,
    });

    return updated;
  }

  async close(actorUserId: string, groupId: string, caseId: string) {
    const c = await this.prisma.solidarityCase.findFirst({ where: { id: caseId, groupId } });
    if (!c) throw new NotFoundException();
    const closed = await this.prisma.solidarityCase.update({
      where: { id: caseId },
      data: { status: 'CLOSED', closedAt: new Date() },
    });
    await this.audit.log({
      userId: actorUserId,
      action: 'solidarity_case.closed',
      entityType: 'SolidarityCase',
      entityId: caseId,
    });
    return closed;
  }

  async remove(actorUserId: string, groupId: string, caseId: string) {
    const c = await this.prisma.solidarityCase.findFirst({ where: { id: caseId, groupId } });
    if (!c) throw new NotFoundException();
    await this.audit.log({
      userId: actorUserId,
      action: 'solidarity_case.deleted',
      entityType: 'SolidarityCase',
      entityId: caseId,
      payload: { title: c.title },
    });
    await this.prisma.solidarityCase.delete({ where: { id: caseId } });
    return { ok: true };
  }

  /** Enregistre un paiement pour la contribution d'un membre. */
  async recordPayment(
    actorUserId: string,
    groupId: string,
    caseId: string,
    contributionId: string,
    dto: RecordCasePaymentDto,
  ) {
    const contrib = await this.prisma.solidarityCaseContribution.findFirst({
      where: { id: contributionId, caseId, solidarityCase: { groupId } },
      include: { solidarityCase: true, member: { include: { user: true } } },
    });
    if (!contrib) throw new NotFoundException('Contribution introuvable');
    if (contrib.solidarityCase.status === 'CLOSED') {
      throw new BadRequestException('Cas clos');
    }

    const paidAt = dto.paidAt ?? new Date();
    const rule = (contrib.solidarityCase.penaltyRule as PenaltyRule | null) ?? { type: 'NONE' };
    // Même règle que les cotisations de cycle : la pénalité ne diminue pas et elle
    // est figée dès que le montant dû a été intégralement payé.
    const penalty = this.penalty.penaltyAtPayment({
      amountDue: contrib.amountDue,
      amountPaidBefore: contrib.amountPaid,
      existingPenalty: contrib.penaltyApplied,
      dueDate: contrib.solidarityCase.dueDate,
      paidAt,
      rule,
    });

    const totalDue = Number(contrib.amountDue) + penalty;
    const remaining = totalDue - Number(contrib.amountPaid);
    if (dto.amount > remaining) {
      throw new BadRequestException(
        `Le montant dépasse le solde restant dû (${remaining.toFixed(2)})`,
      );
    }

    const newAmountPaid = Number(contrib.amountPaid) + dto.amount;
    let status: SolidarityCaseContribStatus;
    if (newAmountPaid >= totalDue) status = 'PAID';
    else if (newAmountPaid > 0) status = 'PARTIAL';
    else status = 'PENDING';

    const updated = await this.prisma.solidarityCaseContribution.update({
      where: { id: contrib.id },
      data: {
        amountPaid: new Prisma.Decimal(newAmountPaid),
        penaltyApplied: new Prisma.Decimal(penalty),
        // Date du dernier paiement reçu, qu'il solde ou non intégralement la contribution.
        paidAt,
        notes: dto.notes ?? contrib.notes,
        status,
      },
    });

    await this.audit.log({
      userId: actorUserId,
      action: 'solidarity_case.payment_recorded',
      entityType: 'SolidarityCaseContribution',
      entityId: contrib.id,
      payload: {
        caseId,
        memberId: contrib.memberId,
        amount: dto.amount,
        penalty,
        newStatus: status,
      },
    });

    return updated;
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
