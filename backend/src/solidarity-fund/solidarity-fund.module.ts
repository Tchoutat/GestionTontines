import { Module } from '@nestjs/common';
import { SolidarityFundController } from './solidarity-fund.controller';
import { SolidarityFundService } from './solidarity-fund.service';

@Module({
  controllers: [SolidarityFundController],
  providers: [SolidarityFundService],
  exports: [SolidarityFundService],
})
export class SolidarityFundModule {}
