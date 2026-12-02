import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { GroupMemberRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateInvitationDto } from './dto/member.dto';
import { addPeriods } from '../common/periodicity';

const INVITATION_TTL_DAYS = 7;

@Injectable()
export class InvitationsService {
  private readonly logger = new Logger(InvitationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async invite(userId: string, groupId: string, dto: CreateInvitationDto) {
    const group = await this.prisma.group.findUnique({ where: { id: groupId } });
    if (!group) throw new NotFoundException('Groupe introuvable');
    const inviter = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!inviter) throw new NotFoundException();

    const email = dto.email.toLowerCase().trim();
    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      const existingMembership = await this.prisma.groupMember.findUnique({
        where: { groupId_userId: { groupId, userId: existingUser.id } },
      });
      if (existingMembership) throw new ConflictException('Cet utilisateur est déjà membre du groupe');
    }

    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000);
    const invitation = await this.prisma.invitation.create({
      data: {
        groupId,
        email,
        phone: dto.phone,
        role: dto.role ?? GroupMemberRole.MEMBER,
        token,
        inviterUserId: userId,
        expiresAt,
      },
    });

    const frontendUrl = process.env.FRONTEND_URL ?? 'http://localhost:5173';
    const acceptUrl = `${frontendUrl}/invite/${token}`;

    if (existingUser) {
      await this.notifications.dispatch({
        userId: existingUser.id,
        email: existingUser.email,
        template: 'invitation',
        context: {
          groupName: group.name,
          inviterName: `${inviter.firstName} ${inviter.lastName}`,
          acceptUrl,
          expiresInDays: INVITATION_TTL_DAYS,
        },
      });
    } else {
      // Invité externe : envoi direct par e-mail sans persister de notification liée à un user.
      // L'invitation est déjà enregistrée : un échec SMTP ne doit pas faire échouer la requête
      // (même comportement que NotificationsService.dispatch pour les utilisateurs existants).
      await this.notifications['mailer'].send({
        to: email,
        subject: `Invitation à rejoindre "${group.name}"`,
        html: `<p>Bonjour,</p>
               <p><strong>${inviter.firstName} ${inviter.lastName}</strong> vous invite à rejoindre le groupe <strong>${group.name}</strong> sur GCT.</p>
               <p><a href="${acceptUrl}">Accepter l'invitation</a> (valable ${INVITATION_TTL_DAYS} jours).</p>`,
      }).catch((err: unknown) => {
        this.logger.warn(
          `Invitation ${invitation.id} enregistrée mais e-mail non envoyé à ${email} : ${err instanceof Error ? err.message : err}`,
        );
      });
    }

    await this.audit.log({
      userId,
      action: 'invitation.sent',
      entityType: 'Invitation',
      entityId: invitation.id,
      payload: { email, groupId },
    });

    return { id: invitation.id, email, role: invitation.role, expiresAt };
  }

  listPendingForGroup(groupId: string) {
    return this.prisma.invitation.findMany({
      where: { groupId, acceptedAt: null, expiresAt: { gt: new Date() } },
      select: {
        id: true,
        email: true,
        phone: true,
        role: true,
        expiresAt: true,
        createdAt: true,
        inviter: { select: { firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revoke(actorUserId: string, groupId: string, invitationId: string) {
    const invitation = await this.prisma.invitation.findFirst({
      where: { id: invitationId, groupId, acceptedAt: null },
    });
    if (!invitation) throw new NotFoundException('Invitation introuvable');
    await this.prisma.invitation.update({
      where: { id: invitationId },
      data: { expiresAt: new Date(0) },
    });
    await this.audit.log({
      userId: actorUserId,
      action: 'invitation.revoked',
      entityType: 'Invitation',
      entityId: invitationId,
      payload: { groupId, email: invitation.email },
    });
    return { ok: true };
  }

  async preview(token: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { token },
      include: { group: { select: { id: true, name: true, description: true, photoUrl: true } } },
    });
    if (!invitation) throw new NotFoundException('Invitation introuvable');
    if (invitation.acceptedAt) throw new BadRequestException('Invitation déjà utilisée');
    if (invitation.expiresAt < new Date()) throw new BadRequestException('Invitation expirée');
    return {
      email: invitation.email,
      group: invitation.group,
      expiresAt: invitation.expiresAt,
    };
  }

  async accept(token: string, userId: string) {
    const invitation = await this.prisma.invitation.findUnique({ where: { token } });
    if (!invitation) throw new NotFoundException();
    if (invitation.acceptedAt) throw new BadRequestException('Invitation déjà utilisée');
    if (invitation.expiresAt < new Date()) throw new BadRequestException('Invitation expirée');

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException();
    if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
      throw new BadRequestException('Cette invitation ne correspond pas à votre compte');
    }

    const group = await this.prisma.group.findUniqueOrThrow({
      where: { id: invitation.groupId },
    });

    const [membership] = await this.prisma.$transaction([
      this.prisma.groupMember.create({
        data: {
          groupId: invitation.groupId,
          userId,
          role: invitation.role,
          status: 'ACTIVE',
        },
      }),
      this.prisma.invitation.update({
        where: { id: invitation.id },
        data: { acceptedAt: new Date() },
      }),
    ]);

    // Crée les lignes de cotisation pour les cycles déjà ouverts (le nouveau membre
    // doit pouvoir cotiser sur le cycle en cours).
    const openCycles = await this.prisma.cycle.findMany({
      where: {
        groupId: invitation.groupId,
        status: { in: ['OPEN', 'COLLECTING'] },
      },
      select: { id: true },
    });
    if (openCycles.length > 0) {
      await this.prisma.contribution.createMany({
        data: openCycles.map((c) => ({
          cycleId: c.id,
          memberId: membership.id,
          amountDue: group.contributionAmount,
        })),
        skipDuplicates: true,
      });
    }

    // Si le tirage des bénéficiaires a déjà eu lieu, on ajoute le nouveau membre
    // à la fin de la file et on crée un cycle supplémentaire pour son tour.
    const lastOrdered = await this.prisma.groupMember.findFirst({
      where: {
        groupId: invitation.groupId,
        status: 'ACTIVE',
        beneficiaryOrder: { not: null },
        NOT: { id: membership.id },
      },
      orderBy: { beneficiaryOrder: 'desc' },
    });

    if (lastOrdered?.beneficiaryOrder != null) {
      const newOrder = lastOrdered.beneficiaryOrder + 1;

      // Priorité 1 : remplir un cycle planifié existant qui n'a pas encore
      // de bénéficiaire (cas du tirage fait avec moins de membres que de cycles).
      const orphanCycle = await this.prisma.cycle.findFirst({
        where: {
          groupId: invitation.groupId,
          beneficiaryMemberId: null,
          status: 'SCHEDULED',
        },
        orderBy: { number: 'asc' },
      });

      if (orphanCycle) {
        await this.prisma.$transaction([
          this.prisma.groupMember.update({
            where: { id: membership.id },
            data: { beneficiaryOrder: newOrder },
          }),
          this.prisma.cycle.update({
            where: { id: orphanCycle.id },
            data: { beneficiaryMemberId: membership.id },
          }),
        ]);
        await this.audit.log({
          userId,
          action: 'draw.member_assigned_to_orphan_cycle',
          entityType: 'GroupMember',
          entityId: membership.id,
          payload: { beneficiaryOrder: newOrder, cycleNumber: orphanCycle.number },
        });
      } else {
        // Priorité 2 : tous les cycles ont un bénéficiaire → on étend le groupe.
        const lastCycle = await this.prisma.cycle.findFirst({
          where: { groupId: invitation.groupId },
          orderBy: { number: 'desc' },
        });
        if (lastCycle) {
          const newStart = lastCycle.endDate;
          const newEnd = addPeriods(newStart, group.periodicity, 1);
          await this.prisma.$transaction([
            this.prisma.groupMember.update({
              where: { id: membership.id },
              data: { beneficiaryOrder: newOrder },
            }),
            this.prisma.cycle.create({
              data: {
                groupId: invitation.groupId,
                number: lastCycle.number + 1,
                startDate: newStart,
                endDate: newEnd,
                status: 'SCHEDULED',
                beneficiaryMemberId: membership.id,
              },
            }),
            this.prisma.group.update({
              where: { id: invitation.groupId },
              data: { plannedCycles: { increment: 1 } },
            }),
          ]);
          await this.audit.log({
            userId,
            action: 'draw.member_appended',
            entityType: 'GroupMember',
            entityId: membership.id,
            payload: { beneficiaryOrder: newOrder, cycleNumber: lastCycle.number + 1 },
          });
        }
      }
    }

    // Prévient l'organisateur du nouveau membre.
    const organizer = await this.prisma.groupMember.findFirst({
      where: { groupId: invitation.groupId, role: 'ORGANIZER' },
      include: { user: true, group: true },
    });
    if (organizer) {
      await this.notifications.dispatch({
        userId: organizer.userId,
        email: organizer.user.email,
        template: 'memberJoined',
        context: {
          groupName: organizer.group.name,
          memberName: `${user.firstName} ${user.lastName}`,
        },
      });
    }

    await this.audit.log({
      userId,
      action: 'invitation.accepted',
      entityType: 'Invitation',
      entityId: invitation.id,
      payload: { groupId: invitation.groupId },
    });

    return membership;
  }
}
