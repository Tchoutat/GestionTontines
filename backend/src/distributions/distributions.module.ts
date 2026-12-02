import { Module } from '@nestjs/common';
import { DistributionsController } from './distributions.controller';
import { DistributionsService } from './distributions.service';
import { DrawService } from './draw.service';
import { ContributionsModule } from '../contributions/contributions.module';

@Module({
  imports: [ContributionsModule],
  controllers: [DistributionsController],
  providers: [DistributionsService, DrawService],
  exports: [DistributionsService],
})
export class DistributionsModule {}
