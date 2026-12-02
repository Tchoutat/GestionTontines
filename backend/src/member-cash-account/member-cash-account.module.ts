import { Module } from '@nestjs/common';
import { MemberCashAccountController } from './member-cash-account.controller';
import { MemberCashAccountService } from './member-cash-account.service';

@Module({
  controllers: [MemberCashAccountController],
  providers: [MemberCashAccountService],
  exports: [MemberCashAccountService],
})
export class MemberCashAccountModule {}
