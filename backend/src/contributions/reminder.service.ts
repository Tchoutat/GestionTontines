import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

const ONE_DAY = 24 * 60 * 60 * 1000;

@Injectable()
export class ContributionRemindersService {
  private readonly logger = new Logger(ContributionRemindersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_8AM)
  async sendReminders(): Promise<void> {
    const now = Date.now();
    const cycles = await this.prisma.cycle.findMany({
      where: { status: { in: ['OPEN', 'COLLECTING'] } },
      include: {
        group: true,
        contributions: {
          where: { status: { in: ['PENDING', 'PARTIAL'] } },
          include: { member: { include: { user: true } } },
        },
      },
    });

    for (const cycle of cycles) {
      const daysToDue = Math.round((cycle.endDate.getTime() - now) / ONE_DAY);
      let urgency: string | null = null;
      if (daysToDue === 3) urgency = 'Votre paiement est attendu dans 3 jours.';
      else if (daysToDue === 1) urgency = "Votre paiement est attendu demain.";
      else if (daysToDue === -1) urgency = "Votre paiement est en retard depuis hier.";
      else continue;

      for (const c of cycle.contributions) {
        await this.notifications.dispatch({
          userId: c.member.user.id,
          email: c.member.user.email,
          template: 'contributionReminder',
          context: {
            firstName: c.member.user.firstName,
            amount: Number(c.amountDue),
            currency: cycle.group.currency,
            cycleNumber: cycle.number,
            groupName: cycle.group.name,
            dueDate: cycle.endDate.toISOString().slice(0, 10),
            urgency,
          },
        });
      }
    }
    this.logger.log(`Rappels envoyés pour ${cycles.length} cycle(s).`);
  }
}
