import { Module } from '@nestjs/common';
import { PenaltyAccountController } from './penalty-account.controller';
import { PenaltyAccountService } from './penalty-account.service';

@Module({
  controllers: [PenaltyAccountController],
  providers: [PenaltyAccountService],
  exports: [PenaltyAccountService],
})
export class PenaltyAccountModule {}
