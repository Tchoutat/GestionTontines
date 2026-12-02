import { Module } from '@nestjs/common';
import { ContributionsModule } from '../contributions/contributions.module';
import { PenaltyAccountModule } from '../penalty-account/penalty-account.module';
import { MemberCashAccountModule } from '../member-cash-account/member-cash-account.module';
import { SolidarityCasesModule } from '../solidarity-cases/solidarity-cases.module';
import { PaymentDeclarationsController } from './payment-declarations.controller';
import { PaymentDeclarationsService } from './payment-declarations.service';

@Module({
  imports: [ContributionsModule, PenaltyAccountModule, MemberCashAccountModule, SolidarityCasesModule],
  controllers: [PaymentDeclarationsController],
  providers: [PaymentDeclarationsService],
})
export class PaymentDeclarationsModule {}
