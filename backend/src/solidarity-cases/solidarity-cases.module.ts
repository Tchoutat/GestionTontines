import { Module } from '@nestjs/common';
import { ContributionsModule } from '../contributions/contributions.module';
import { SolidarityCasesController } from './solidarity-cases.controller';
import { SolidarityCasesService } from './solidarity-cases.service';

@Module({
  imports: [ContributionsModule],
  controllers: [SolidarityCasesController],
  providers: [SolidarityCasesService],
  exports: [SolidarityCasesService],
})
export class SolidarityCasesModule {}
