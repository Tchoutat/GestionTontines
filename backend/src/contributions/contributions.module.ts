import { Module } from '@nestjs/common';
import { ContributionsController } from './contributions.controller';
import { ContributionsService } from './contributions.service';
import { PenaltyCalculator } from './penalty-calculator';
import { ContributionRemindersService } from './reminder.service';
import { ContributionLateMarkingService } from './late-marking.service';

@Module({
  controllers: [ContributionsController],
  providers: [
    ContributionsService,
    PenaltyCalculator,
    ContributionRemindersService,
    ContributionLateMarkingService,
  ],
  exports: [ContributionsService, PenaltyCalculator],
})
export class ContributionsModule {}
