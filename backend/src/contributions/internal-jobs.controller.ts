import { Controller, Post, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { InternalJobGuard } from '../common/guards/internal-job.guard';
import { ContributionLateMarkingService } from './late-marking.service';

/** Déclenché par Cloud Scheduler (ou tout autre ordonnanceur externe) — voir `INTERNAL_JOBS_SECRET`. */
@ApiExcludeController()
@Public()
@UseGuards(InternalJobGuard)
@Controller('internal/jobs')
export class InternalJobsController {
  constructor(private readonly lateMarking: ContributionLateMarkingService) {}

  @Post('mark-lates')
  markLates() {
    return this.lateMarking.run();
  }
}
