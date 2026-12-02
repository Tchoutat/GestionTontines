import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { ContributionsService } from './contributions.service';

@Injectable()
export class ContributionLateMarkingService {
  private readonly logger = new Logger(ContributionLateMarkingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly contributions: ContributionsService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_1AM)
  async markLateContributions(): Promise<void> {
    const cycles = await this.prisma.cycle.findMany({
      where: {
        status: { in: ['OPEN', 'COLLECTING', 'READY_FOR_DISTRIBUTION'] },
        endDate: { lt: new Date() },
        contributions: { some: { status: { in: ['PENDING', 'PARTIAL'] } } },
      },
      select: { id: true },
    });

    for (const cycle of cycles) {
      await this.contributions.markLatesForCycle(cycle.id);
    }
    this.logger.log(`Cotisations en retard mises à jour pour ${cycles.length} cycle(s).`);
  }
}
